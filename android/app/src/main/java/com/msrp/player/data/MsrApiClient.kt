package com.msrp.player.data

import android.content.Context
import com.msrp.player.model.Album
import com.msrp.player.model.AlbumDetail
import com.msrp.player.model.Catalog
import com.msrp.player.model.Song
import com.msrp.player.model.SongDetail
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.util.concurrent.ConcurrentHashMap

data class SyncResult(
    val catalog: Catalog,
    val newAlbumsCount: Int,
)

class MsrApiClient(
    private val context: Context,
    private val http: OkHttpClient,
    val jpClient: JpMusicClient,
) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val cacheDir = File(context.filesDir, "cache").apply { mkdirs() }
    private val catalogCacheFile = File(cacheDir, "catalog.json")
    private val detailsCacheFile = File(cacheDir, "album-details.json")
    private val lyricsCacheDir = File(cacheDir, "lyrics").apply { mkdirs() }

    private val albumDetailCache = ConcurrentHashMap<String, AlbumDetail>()
    private val songDetailCache = ConcurrentHashMap<String, SongDetail>()

    @Volatile
    private var rawCatalog: Catalog? = null

    init {
        loadDetailsFromDisk()
    }

    companion object {
        private const val API_BASE = "https://monster-siren.hypergryph.com/api"
        private const val USER_AGENT = "MSRP-Android/1.1.0"
    }

    private fun loadDetailsFromDisk() {
        try {
            if (detailsCacheFile.exists()) {
                val map = json.decodeFromString<Map<String, AlbumDetail>>(detailsCacheFile.readText())
                albumDetailCache.putAll(map)
            }
        } catch (_: Exception) {
        }
    }

    private fun saveDetailsToDisk() {
        try {
            detailsCacheFile.writeText(json.encodeToString(albumDetailCache.toMap()))
        } catch (_: Exception) {
        }
    }

    private fun loadRawCatalogFromDisk(): Catalog? = try {
        if (catalogCacheFile.exists()) json.decodeFromString<Catalog>(catalogCacheFile.readText()) else null
    } catch (_: Exception) {
        null
    }

    private fun saveRawCatalogToDisk(cat: Catalog) {
        try {
            catalogCacheFile.writeText(json.encodeToString(cat))
        } catch (_: Exception) {
        }
    }

    private fun fetchDataJson(url: String): JsonObject {
        var lastErr: Exception? = null
        for (attempt in 1..3) {
            try {
                val req = Request.Builder()
                    .url(url)
                    .header("User-Agent", USER_AGENT)
                    .header("Accept", "application/json")
                    .build()
                http.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) throw IllegalStateException("HTTP ${resp.code}")
                    val raw = resp.body?.string() ?: throw IllegalStateException("Empty body")
                    val root = json.parseToJsonElement(raw).jsonObject
                    val code = root["code"]?.jsonPrimitive?.intOrNull ?: 0
                    if (code != 0) throw IllegalStateException("API error $code")
                    return root
                }
            } catch (e: Exception) {
                lastErr = e
                if (attempt < 3) Thread.sleep(450L * attempt)
            }
        }
        throw lastErr ?: IllegalStateException("Network error")
    }

    private fun extractDateNum(coverUrl: String, releaseDate: String? = null): Int {
        if (!releaseDate.isNullOrBlank()) {
            val clean = releaseDate.replace("-", "")
            if (clean.length == 8 && clean.all { it.isDigit() }) return clean.toInt()
        }
        val m = Regex("""/(\d{8})/""").find(coverUrl)
        return m?.groupValues?.get(1)?.toIntOrNull() ?: 0
    }

    fun applyCategoriesAndMergeJp(base: Catalog, overrides: Map<String, String>): Catalog {
        val songsMap = base.songsByCid.toMutableMap()
        val msrWithDate = base.albums.map { a ->
            val detail = albumDetailCache[a.cid]
            val songNames = a.songCids.mapNotNull { songsMap[it]?.name }
            val cat = AlbumClassifier.classify(
                album = a,
                overrides = overrides,
                songNames = songNames,
                intro = detail?.intro.orEmpty(),
            )
            a.copy(
                displayName = AlbumClassifier.getDisplayName(a.cid, a.name),
                category = cat,
                isManualCategory = overrides.containsKey(a.cid),
                isJpExclusive = false,
                source = "msr",
            ) to extractDateNum(a.coverUrl)
        }

        val jpWithDate = jpClient.getAllJpAlbums().map { jp ->
            val scids = mutableListOf<String>()
            for (s in jp.songs) {
                scids.add(s.cid)
                songsMap[s.cid] = Song(
                    cid = s.cid,
                    name = s.name,
                    albumCid = jp.cid,
                    artists = s.artists,
                    isInstrumental = false,
                    trackNumber = s.trackNumber,
                    source = "ytm",
                    videoId = s.videoId,
                )
            }
            val overrideCat = overrides[jp.cid]
            Album(
                cid = jp.cid,
                index = 0,
                name = jp.name,
                displayName = jp.name,
                coverUrl = jp.coverUrl,
                artistes = listOf("Yostar / Arknights JP"),
                songCids = scids,
                songCount = scids.size,
                instrumentalCount = 0,
                category = overrideCat ?: "special",
                isManualCategory = overrideCat != null,
                isJpExclusive = true,
                source = "ytm",
                releaseDate = jp.releaseDate,
            ) to extractDateNum(jp.coverUrl, jp.releaseDate)
        }

        val combined = msrWithDate.toMutableList()
        for (jpPair in jpWithDate) {
            val idx = combined.indexOfFirst { it.second > 0 && it.second < jpPair.second }
            if (idx == -1) combined.add(jpPair) else combined.add(idx, jpPair)
        }

        val finalAlbums = combined.mapIndexed { idx, pair -> pair.first.copy(index = idx) }
        return base.copy(albums = finalAlbums, songsByCid = songsMap)
    }

    suspend fun getCachedCatalog(overrides: Map<String, String>): Catalog? = withContext(Dispatchers.IO) {
        val base = rawCatalog ?: loadRawCatalogFromDisk()?.also { rawCatalog = it } ?: return@withContext null
        applyCategoriesAndMergeJp(base, overrides)
    }

    suspend fun syncCatalog(overrides: Map<String, String>): SyncResult = withContext(Dispatchers.IO) {
        val prevCids = rawCatalog?.albums?.map { it.cid }?.toSet().orEmpty()
        val albumsRoot = fetchDataJson("$API_BASE/albums")
        val songsRoot = fetchDataJson("$API_BASE/songs")

        val songsArr = songsRoot["data"]?.jsonObject?.get("list")?.jsonArray ?: emptyList()
        val songsByAlbum = HashMap<String, MutableList<Song>>()
        val songsByCid = HashMap<String, Song>()

        for (el in songsArr) {
            val obj = el.jsonObject
            val cid = obj["cid"]?.jsonPrimitive?.contentOrNull ?: continue
            val albumCid = obj["albumCid"]?.jsonPrimitive?.contentOrNull ?: continue
            val name = obj["name"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
            val artists = obj["artists"]?.jsonArray
                ?.mapNotNull { it.jsonPrimitive.contentOrNull }
                ?.takeIf { it.isNotEmpty() }
                ?: listOf("塞壬唱片-MSR")
            val song = Song(
                cid = cid,
                name = name,
                albumCid = albumCid,
                artists = artists,
                isInstrumental = AlbumClassifier.isInstrumental(name),
            )
            songsByCid[cid] = song
            songsByAlbum.getOrPut(albumCid) { mutableListOf() }.add(song)
        }

        val albumsArr = albumsRoot["data"]?.jsonArray ?: emptyList()
        val albums = albumsArr.mapIndexedNotNull { idx, el ->
            val obj = el.jsonObject
            val cid = obj["cid"]?.jsonPrimitive?.contentOrNull ?: return@mapIndexedNotNull null
            val name = obj["name"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
            val coverUrl = obj["coverUrl"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val artistes = obj["artistes"]?.jsonArray
                ?.mapNotNull { it.jsonPrimitive.contentOrNull }
                ?.takeIf { it.isNotEmpty() }
                ?: listOf("塞壬唱片-MSR")
            val albumSongs = songsByAlbum[cid].orEmpty()
            Album(
                cid = cid,
                index = idx,
                name = name,
                displayName = AlbumClassifier.getDisplayName(cid, name),
                coverUrl = coverUrl,
                artistes = artistes,
                songCids = albumSongs.map { it.cid },
                songCount = albumSongs.size,
                instrumentalCount = albumSongs.count { it.isInstrumental },
            )
        }

        val newCount = if (prevCids.isNotEmpty()) albums.count { it.cid !in prevCids } else 0
        val fresh = Catalog(
            albums = albums,
            songsByCid = songsByCid,
            fetchedAt = System.currentTimeMillis(),
            offline = false,
        )
        rawCatalog = fresh
        saveRawCatalogToDisk(fresh)

        SyncResult(
            catalog = applyCategoriesAndMergeJp(fresh, overrides),
            newAlbumsCount = newCount,
        )
    }

    fun getCachedAlbumDetail(albumCid: String): AlbumDetail? {
        if (jpClient.isJpAlbumCid(albumCid)) return jpClient.getAlbumDetail(albumCid)
        return albumDetailCache[albumCid]
    }

    suspend fun getAlbumDetail(albumCid: String, forceRefresh: Boolean = false): AlbumDetail? =
        withContext(Dispatchers.IO) {
            if (jpClient.isJpAlbumCid(albumCid)) return@withContext jpClient.getAlbumDetail(albumCid)
            if (!forceRefresh) albumDetailCache[albumCid]?.let { return@withContext it }

            try {
                val root = fetchDataJson("$API_BASE/album/$albumCid/detail")
                val data = root["data"]?.jsonObject ?: return@withContext albumDetailCache[albumCid]
                val name = data["name"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
                val intro = data["intro"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
                val coverUrl = data["coverUrl"]?.jsonPrimitive?.contentOrNull.orEmpty()
                val coverDeUrl = data["coverDeUrl"]?.jsonPrimitive?.contentOrNull.orEmpty().ifEmpty { coverUrl }
                val songsArr = data["songs"]?.jsonArray ?: emptyList()
                val songs = songsArr.mapIndexedNotNull { idx, el ->
                    val s = el.jsonObject
                    val scid = s["cid"]?.jsonPrimitive?.contentOrNull ?: return@mapIndexedNotNull null
                    val sname = s["name"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
                    val artists = (s["artistes"] ?: s["artists"])?.jsonArray
                        ?.mapNotNull { it.jsonPrimitive.contentOrNull }
                        ?.takeIf { it.isNotEmpty() }
                        ?: listOf("塞壬唱片-MSR")
                    Song(
                        cid = scid,
                        name = sname,
                        albumCid = albumCid,
                        artists = artists,
                        isInstrumental = AlbumClassifier.isInstrumental(sname),
                        trackNumber = idx + 1,
                    )
                }
                val detail = AlbumDetail(
                    cid = albumCid,
                    name = name,
                    intro = intro,
                    coverUrl = coverUrl,
                    coverDeUrl = coverDeUrl,
                    songs = songs,
                )
                albumDetailCache[albumCid] = detail
                saveDetailsToDisk()
                detail
            } catch (_: Exception) {
                albumDetailCache[albumCid]
            }
        }

    suspend fun getSongDetail(songCid: String): SongDetail? = withContext(Dispatchers.IO) {
        if (jpClient.isJpSongCid(songCid)) {
            // Always resolve fresh YouTube stream URL (they expire after ~6 hours)
            return@withContext jpClient.resolveSongDetail(songCid)
        }
        songDetailCache[songCid]?.let { return@withContext it }

        val root = fetchDataJson("$API_BASE/song/$songCid")
        val data = root["data"]?.jsonObject ?: return@withContext null
        val name = data["name"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
        val albumCid = data["albumCid"]?.jsonPrimitive?.contentOrNull.orEmpty()
        val sourceUrl = data["sourceUrl"]?.jsonPrimitive?.contentOrNull.orEmpty()
        val lyricUrl = data["lyricUrl"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
        val artists = data["artists"]?.jsonArray
            ?.mapNotNull { it.jsonPrimitive.contentOrNull }
            ?.takeIf { it.isNotEmpty() }
            ?: listOf("塞壬唱片-MSR")

        val detail = SongDetail(
            cid = songCid,
            name = name,
            albumCid = albumCid,
            sourceUrl = sourceUrl,
            lyricUrl = lyricUrl,
            artists = artists,
            isInstrumental = AlbumClassifier.isInstrumental(name),
            source = "msr",
        )
        songDetailCache[songCid] = detail
        detail
    }

    suspend fun fetchLyricsText(songCid: String, lyricUrl: String?, localLrcPath: String?): String? =
        withContext(Dispatchers.IO) {
            if (!localLrcPath.isNullOrBlank()) {
                val localFile = File(localLrcPath)
                if (localFile.exists()) return@withContext localFile.readText()
            }
            val cachedFile = File(lyricsCacheDir, "$songCid.lrc")
            if (cachedFile.exists()) return@withContext cachedFile.readText()
            if (lyricUrl.isNullOrBlank()) return@withContext null

            try {
                val req = Request.Builder().url(lyricUrl).header("User-Agent", USER_AGENT).build()
                http.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return@withContext null
                    val text = resp.body?.string()?.takeIf { it.isNotBlank() } ?: return@withContext null
                    cachedFile.writeText(text)
                    text
                }
            } catch (_: Exception) {
                null
            }
        }
}
