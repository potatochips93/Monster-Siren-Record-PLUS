package com.msrp.player.data

import android.content.Context
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import com.msrp.player.model.Catalog
import com.msrp.player.model.DownloadStatus
import com.msrp.player.model.DownloadTaskState
import com.msrp.player.model.DownloadedTrack
import com.msrp.player.model.Song
import com.msrp.player.util.AudioUtils
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream

class DownloadRepository(
    private val context: Context,
    private val http: OkHttpClient,
    private val api: MsrApiClient,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val semaphore = Semaphore(3)

    private val offlineDir = File(context.getExternalFilesDir(null) ?: context.filesDir, "offline")
        .apply { mkdirs() }
    private val indexFile = File(context.filesDir, "cache/downloaded-index.json")

    private val _downloadedMap = MutableStateFlow<Map<String, DownloadedTrack>>(loadIndex())
    val downloadedMap: StateFlow<Map<String, DownloadedTrack>> = _downloadedMap.asStateFlow()

    private val _downloadStates = MutableStateFlow<Map<String, DownloadTaskState>>(emptyMap())
    val downloadStates: StateFlow<Map<String, DownloadTaskState>> = _downloadStates.asStateFlow()

    private fun loadIndex(): Map<String, DownloadedTrack> = try {
        if (indexFile.exists()) {
            val map = json.decodeFromString<Map<String, DownloadedTrack>>(indexFile.readText())
            map.filterValues { rec ->
                if (rec.isExternal) true
                else {
                    val path = Uri.parse(rec.uriString).path
                    path != null && File(path).exists()
                }
            }
        } else {
            emptyMap()
        }
    } catch (_: Exception) {
        emptyMap()
    }

    private fun persistIndex(map: Map<String, DownloadedTrack>) {
        try {
            indexFile.parentFile?.mkdirs()
            indexFile.writeText(json.encodeToString(map))
        } catch (_: Exception) {
        }
    }

    fun enqueueDownload(
        songs: List<Song>,
        albumName: String,
        onTrackDone: ((Song) -> Unit)? = null,
    ) {
        for (song in songs) {
            if (_downloadedMap.value.containsKey(song.cid)) continue
            val existing = _downloadStates.value[song.cid]
            if (existing?.status == DownloadStatus.QUEUED || existing?.status == DownloadStatus.DOWNLOADING) continue

            _downloadStates.update {
                it + (song.cid to DownloadTaskState(song.cid, song.albumCid, DownloadStatus.QUEUED, 0))
            }

            scope.launch {
                semaphore.withPermit {
                    performDownload(song, albumName, onTrackDone)
                }
            }
        }
    }

    private suspend fun performDownload(
        song: Song,
        albumName: String,
        onTrackDone: ((Song) -> Unit)?,
    ) {
        try {
            _downloadStates.update {
                it + (song.cid to DownloadTaskState(song.cid, song.albumCid, DownloadStatus.DOWNLOADING, 1))
            }

            val detail = api.getSongDetail(song.cid)
                ?: throw IllegalStateException("No audio source URL")
            if (detail.sourceUrl.isBlank()) throw IllegalStateException("Empty URL")

            val isHls = detail.mimeType == "application/x-mpegURL" || detail.sourceUrl.contains(".m3u8", true)
            val ext = when {
                isHls -> "ts"
                detail.source == "ytm" && detail.sourceUrl.contains("mime=audio%2Fmp4", true) -> "m4a"
                detail.source == "ytm" -> "webm"
                detail.sourceUrl.substringBefore("?").endsWith(".mp3", true) -> "mp3"
                detail.sourceUrl.substringBefore("?").endsWith(".flac", true) -> "flac"
                else -> "wav"
            }

            val albumFolder = File(offlineDir, AudioUtils.sanitizeFileName(albumName.ifEmpty { song.albumCid }))
                .apply { mkdirs() }
            val prefix = if (song.trackNumber > 0) "${song.trackNumber.toString().padStart(2, '0')} - " else ""
            val safeBase = "$prefix${AudioUtils.sanitizeFileName(song.name)}"
            var targetFile = File(albumFolder, "$safeBase.$ext")
            val tempFile = File(albumFolder, ".$safeBase.part")

            // Download lyrics alongside audio if available
            var lrcPath: String? = null
            if (!detail.lyricUrl.isNullOrBlank()) {
                val lrcText = api.fetchLyricsText(song.cid, detail.lyricUrl, null)
                if (!lrcText.isNullOrBlank()) {
                    val lrcFile = File(albumFolder, "$safeBase.lrc")
                    lrcFile.writeText(lrcText)
                    lrcPath = lrcFile.absolutePath
                }
            }

            val ua = detail.userAgent ?: "MSRP-Android/1.1.0"
            var finalFormat = ext.uppercase()

            if (isHls) {
                // Download all HLS audio segments cleanly into a single offline file (zero 403!)
                val plReq = Request.Builder().url(detail.sourceUrl).header("User-Agent", ua).build()
                val playlistText = http.newCall(plReq).execute().use { resp ->
                    if (!resp.isSuccessful) throw IllegalStateException("HLS HTTP ${resp.code}")
                    resp.body?.string().orEmpty()
                }
                val initUri = Regex("""#EXT-X-MAP:URI="([^"]+)"""").find(playlistText)?.groupValues?.get(1)
                val segUrls = playlistText.lineSequence().map { it.trim() }.filter { it.startsWith("http") }.toList()
                if (segUrls.isEmpty()) throw IllegalStateException("Empty HLS playlist")
                if (initUri != null) {
                    targetFile = File(albumFolder, "$safeBase.m4a")
                    finalFormat = "M4A"
                } else {
                    finalFormat = "AAC"
                }

                val allSegs = buildList {
                    if (initUri != null) add(initUri)
                    addAll(segUrls)
                }
                FileOutputStream(tempFile).use { out ->
                    allSegs.forEachIndexed { idx, segUrl ->
                        val sReq = Request.Builder().url(segUrl).header("User-Agent", ua).build()
                        http.newCall(sReq).execute().use { sResp ->
                            if (!sResp.isSuccessful) throw IllegalStateException("Segment HTTP ${sResp.code}")
                            sResp.body?.byteStream()?.copyTo(out)
                        }
                        val pct = (((idx + 1) * 100) / allSegs.size).coerceIn(1, 99)
                        _downloadStates.update {
                            it + (song.cid to DownloadTaskState(song.cid, song.albumCid, DownloadStatus.DOWNLOADING, pct, 0L))
                        }
                    }
                }
            } else {
                val reqBuilder = Request.Builder()
                    .url(detail.sourceUrl)
                    .header("User-Agent", ua)
                http.newCall(reqBuilder.build()).execute().use { resp ->
                    if (!resp.isSuccessful) throw IllegalStateException("HTTP ${resp.code}")
                    val body = resp.body ?: throw IllegalStateException("Empty audio stream")
                    val total = body.contentLength()
                    var loaded = 0L
                    var lastEmit = System.currentTimeMillis()
                    var lastBytes = 0L

                    FileOutputStream(tempFile).use { out ->
                        body.byteStream().use { input ->
                            val buf = ByteArray(32 * 1024)
                            while (true) {
                                val read = input.read(buf)
                                if (read == -1) break
                                out.write(buf, 0, read)
                                loaded += read
                                val now = System.currentTimeMillis()
                                if (now - lastEmit >= 180L) {
                                    val dt = (now - lastEmit) / 1000.0
                                    val speed = if (dt > 0) ((loaded - lastBytes) / dt).toLong() else 0L
                                    val pct = if (total > 0) ((loaded * 100) / total).toInt().coerceIn(1, 99) else 50
                                    _downloadStates.update {
                                        it + (song.cid to DownloadTaskState(song.cid, song.albumCid, DownloadStatus.DOWNLOADING, pct, speed))
                                    }
                                    lastEmit = now
                                    lastBytes = loaded
                                }
                            }
                        }
                    }
                }
            }

            if (targetFile.exists()) targetFile.delete()
            tempFile.renameTo(targetFile)

            val record = DownloadedTrack(
                songCid = song.cid,
                uriString = Uri.fromFile(targetFile).toString(),
                lrcPath = lrcPath,
                format = finalFormat,
                sizeBytes = targetFile.length(),
                isExternal = false,
            )
            _downloadedMap.update { current ->
                val next = current + (song.cid to record)
                persistIndex(next)
                next
            }
            _downloadStates.update { it - song.cid }
            onTrackDone?.invoke(song)
        } catch (e: Exception) {
            _downloadStates.update {
                it + (song.cid to DownloadTaskState(song.cid, song.albumCid, DownloadStatus.ERROR, 0, 0, e.message))
            }
        }
    }

    suspend fun deleteLocalTrack(songCid: String): Boolean = withContext(Dispatchers.IO) {
        val rec = _downloadedMap.value[songCid] ?: return@withContext false
        if (!rec.isExternal) {
            try {
                Uri.parse(rec.uriString).path?.let { File(it).delete() }
                rec.lrcPath?.let { File(it).delete() }
            } catch (_: Exception) {
            }
        }
        _downloadedMap.update { cur ->
            val next = cur - songCid
            persistIndex(next)
            next
        }
        true
    }

    /**
     * Scans a user-chosen external phone folder (via Storage Access Framework) so FLACs copied from PC MSRP
     * are instantly matched and played offline without re-downloading!
     */
    suspend fun scanExternalFolder(treeUriString: String, catalog: Catalog): Int = withContext(Dispatchers.IO) {
        val treeUri = Uri.parse(treeUriString)
        val rootDoc = DocumentFile.fromTreeUri(context, treeUri) ?: return@withContext 0

        // Build lookup maps by normalized song name & album+song key
        val songsByNormName = HashMap<String, MutableList<Song>>()
        val albumNameByCid = catalog.albums.associate { it.cid to AudioUtils.normalizeForMatch(it.name) }
        for (s in catalog.songsByCid.values) {
            val norm = AudioUtils.normalizeForMatch(s.name)
            if (norm.isNotEmpty()) songsByNormName.getOrPut(norm) { mutableListOf() }.add(s)
        }

        val audioExts = setOf("flac", "wav", "mp3", "m4a", "ogg", "opus", "webm")
        val matched = HashMap<String, DownloadedTrack>()

        fun walk(dir: DocumentFile, parentFolderNorm: String) {
            for (child in dir.listFiles()) {
                val name = child.name ?: continue
                if (child.isDirectory) {
                    walk(child, AudioUtils.normalizeForMatch(name))
                    continue
                }
                val dot = name.lastIndexOf('.')
                if (dot <= 0) continue
                val ext = name.substring(dot + 1).lowercase()
                if (ext !in audioExts) continue

                val stem = name.substring(0, dot)
                    .replace(Regex("""^\d{1,2}\s*[-._]\s*"""), "")
                    .trim()
                val normStem = AudioUtils.normalizeForMatch(stem)
                val candidates = songsByNormName[normStem] ?: continue

                val bestSong = if (candidates.size == 1) {
                    candidates.first()
                } else {
                    candidates.find { albumNameByCid[it.albumCid] == parentFolderNorm } ?: candidates.first()
                }

                matched[bestSong.cid] = DownloadedTrack(
                    songCid = bestSong.cid,
                    uriString = child.uri.toString(),
                    lrcPath = null,
                    format = ext.uppercase(),
                    sizeBytes = child.length(),
                    isExternal = true,
                )
            }
        }

        walk(rootDoc, "")

        if (matched.isNotEmpty()) {
            _downloadedMap.update { cur ->
                val next = cur.toMutableMap()
                for ((cid, rec) in matched) {
                    if (!next.containsKey(cid) || next[cid]?.isExternal == true) {
                        next[cid] = rec
                    }
                }
                persistIndex(next)
                next
            }
        }
        matched.size
    }
}
