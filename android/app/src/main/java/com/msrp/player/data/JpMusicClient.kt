package com.msrp.player.data

import android.content.Context
import com.msrp.player.model.AlbumDetail
import com.msrp.player.model.Song
import com.msrp.player.model.SongDetail
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.util.Calendar

@Serializable
data class JpAlbumEntry(
    val cid: String,
    val name: String,
    val releaseDate: String,
    val intro: String,
    val coverUrl: String,
    val songs: List<JpSongEntry>,
)

@Serializable
data class JpSongEntry(
    val cid: String,
    val videoId: String,
    val trackNumber: Int,
    val name: String,
    val artists: List<String>,
)

class JpMusicClient(
    private val context: Context,
    private val http: OkHttpClient,
) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val cacheFile = File(context.filesDir, "cache/jp-discovered.json")

    @Volatile
    private var discovered: List<JpAlbumEntry> = loadDiscovered()

    @Volatile
    private var discovering = false

    @Volatile
    private var cachedVisitorId: String? = null

    companion object {
        const val VISIONOS_USER_AGENT =
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"
        const val IOS_USER_AGENT =
            "com.google.ios.youtube/21.02.3 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"
        private const val IOS_CLIENT_VERSION = "21.02.3"
        private const val VISIONOS_CLIENT_VERSION = "1.02"
        private const val SW_JS_DATA_URL = "https://www.youtube.com/sw.js_data"
        private const val PLAYER_ENDPOINT = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false"
        private const val SEARCH_ENDPOINT = "https://www.youtube.com/youtubei/v1/search?prettyPrint=false"

        val BUILTIN_JP_ALBUMS: List<JpAlbumEntry> = listOf(
            JpAlbumEntry(
                cid = "jp_anniv_6",
                name = "Arknights 6th anniversary songs",
                releaseDate = "2026-01-12",
                intro = "アークナイツ 日本版6周年記念キャラクターソングアルバム（Yostar / NexTone Inc.）",
                coverUrl = "https://i.ytimg.com/vi/9XNknOOL4Iw/maxresdefault.jpg",
                songs = listOf(
                    JpSongEntry("ytm_9XNknOOL4Iw", "9XNknOOL4Iw", 1, "Mutual trust", listOf("Lemuen(CV:Nakamura Eriko)")),
                    JpSongEntry("ytm_LvQ6NM1bpQ0", "LvQ6NM1bpQ0", 2, "孤独な協奏曲", listOf("Yostar / Arknights JP")),
                    JpSongEntry("ytm_aNDukoSlmrM", "aNDukoSlmrM", 3, "ココロ、アンロック", listOf("Yostar / Arknights JP")),
                    JpSongEntry("ytm_stOGd27hIGo", "stOGd27hIGo", 4, "明日をてらして", listOf("Amiya(CV:Kurosawa Tomoyo)", "Kal'tsit(CV:Hikasa Yoko)", "Mon3tr(CV:Izumi Fuka)")),
                ),
            ),
            JpAlbumEntry(
                cid = "jp_amiya_tmtd",
                name = "To Mark the Day",
                releaseDate = "2025-12-24",
                intro = "アークナイツ アーミヤ特別楽曲「今日をしるして」（Yostar / NexTone Inc.）",
                coverUrl = "https://i.ytimg.com/vi/qOFXhqMT8jo/maxresdefault.jpg",
                songs = listOf(
                    JpSongEntry("ytm_qOFXhqMT8jo", "qOFXhqMT8jo", 1, "今日をしるして", listOf("Amiya(CV:Kurosawa Tomoyo)")),
                ),
            ),
            JpAlbumEntry(
                cid = "jp_anniv_5",
                name = "Arknights 5th anniversary songs",
                releaseDate = "2025-01-11",
                intro = "アークナイツ 日本版5周年記念キャラクターソングアルバム（Yostar / NexTone Inc.）",
                coverUrl = "https://i.ytimg.com/vi/vdvRMLCg_Wo/maxresdefault.jpg",
                songs = listOf(
                    JpSongEntry("ytm_vdvRMLCg_Wo", "vdvRMLCg_Wo", 1, "アマイロ", listOf("Tequila(CV:Shimazaki Nobunaga)")),
                    JpSongEntry("ytm_GLcU2cljCT8", "GLcU2cljCT8", 2, "焦がれるひととき", listOf("Eyjafjalla(CV:Taneda Risa)")),
                    JpSongEntry("ytm_JgzbM8Qpsag", "JgzbM8Qpsag", 3, "Peaceful days", listOf("Позёмка(CV:Anzai Chika)")),
                    JpSongEntry("ytm_VMNpaHdJZxk", "VMNpaHdJZxk", 4, "Just got emo!", listOf("W(CV:Taketatsu Ayana)")),
                    JpSongEntry("ytm_sQRTbhkJTvk", "sQRTbhkJTvk", 5, "Faraway Holiday", listOf("Tequila(CV:Shimazaki Nobunaga)")),
                ),
            ),
            JpAlbumEntry(
                cid = "jp_anniv_4",
                name = "Arknights 4th anniversary songs",
                releaseDate = "2024-01-13",
                intro = "アークナイツ 日本版4周年記念キャラクターソングアルバム（Yostar / NexTone Inc.）",
                coverUrl = "https://i.ytimg.com/vi/XJvZYe8WELo/maxresdefault.jpg",
                songs = listOf(
                    JpSongEntry("ytm_XJvZYe8WELo", "XJvZYe8WELo", 1, "金色のマーチ", listOf("Yostar / Arknights JP")),
                    JpSongEntry("ytm_uPe5GIAybhU", "uPe5GIAybhU", 2, "Steam Light", listOf("Yostar / Arknights JP")),
                    JpSongEntry("ytm_bMnKXLwcYz8", "bMnKXLwcYz8", 3, "緑雨の言葉", listOf("Yostar / Arknights JP")),
                    JpSongEntry("ytm_9eCcvJhxeFA", "9eCcvJhxeFA", 4, "明日へのパレード", listOf("Yostar / Arknights JP")),
                ),
            ),
            JpAlbumEntry(
                cid = "jp_anniv_3",
                name = "Arknights 3rd anniversary songs",
                releaseDate = "2023-01-15",
                intro = "アークナイツ 日本版3周年記念キャラクターソングアルバム（Yostar / NexTone Inc.）",
                coverUrl = "https://i.ytimg.com/vi/7NY3W0uUc2Q/maxresdefault.jpg",
                songs = listOf(
                    JpSongEntry("ytm_7NY3W0uUc2Q", "7NY3W0uUc2Q", 1, "長い夜は明ける", listOf("Amiya(CV:Kurosawa Tomoyo)")),
                    JpSongEntry("ytm_I86bxSJBlU0", "I86bxSJBlU0", 2, "えがおの花束", listOf("Yostar / Arknights JP")),
                    JpSongEntry("ytm_oGUGhFrWgXs", "oGUGhFrWgXs", 3, "はにーふぁにーでいず", listOf("Yostar / Arknights JP")),
                    JpSongEntry("ytm_NFM67R2h3uQ", "NFM67R2h3uQ", 4, "ミナモト", listOf("Amiya(CV:Kurosawa Tomoyo)")),
                ),
            ),
        )
    }

    private fun loadDiscovered(): List<JpAlbumEntry> = try {
        if (cacheFile.exists()) json.decodeFromString(cacheFile.readText()) else emptyList()
    } catch (_: Exception) {
        emptyList()
    }

    private fun saveDiscovered(list: List<JpAlbumEntry>) {
        try {
            cacheFile.parentFile?.mkdirs()
            cacheFile.writeText(json.encodeToString(list))
        } catch (_: Exception) {
        }
    }

    fun getAllJpAlbums(): List<JpAlbumEntry> {
        val map = LinkedHashMap<String, JpAlbumEntry>()
        for (a in BUILTIN_JP_ALBUMS) map[a.cid] = a
        for (a in discovered) if (!map.containsKey(a.cid)) map[a.cid] = a
        return map.values.toList()
    }

    fun isJpAlbumCid(cid: String): Boolean = cid.startsWith("jp_")
    fun isJpSongCid(cid: String): Boolean = cid.startsWith("ytm_")

    fun getAlbumDetail(albumCid: String): AlbumDetail? {
        val alb = getAllJpAlbums().find { it.cid == albumCid } ?: return null
        return AlbumDetail(
            cid = alb.cid,
            name = alb.name,
            intro = alb.intro,
            coverUrl = alb.coverUrl,
            coverDeUrl = alb.coverUrl,
            isJpExclusive = true,
            source = "ytm",
            songs = alb.songs.map { s ->
                Song(
                    cid = s.cid,
                    name = s.name,
                    albumCid = alb.cid,
                    artists = s.artists,
                    isInstrumental = false,
                    trackNumber = s.trackNumber,
                    source = "ytm",
                    videoId = s.videoId,
                )
            },
        )
    }

    fun findSongEntry(songCid: String): Pair<JpAlbumEntry, JpSongEntry>? {
        for (alb in getAllJpAlbums()) {
            val s = alb.songs.find { it.cid == songCid }
            if (s != null) return alb to s
        }
        return null
    }

    private fun ensureVisitorId(): String? {
        cachedVisitorId?.let { return it }
        return try {
            val req = Request.Builder()
                .url(SW_JS_DATA_URL)
                .header("User-Agent", VISIONOS_USER_AGENT)
                .header("Accept", "*/*")
                .build()
            http.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return null
                val raw = resp.body?.string().orEmpty()
                val match = Regex("\"(Cg[a-zA-Z0-9_%-]{20,})\"").find(raw)
                val vid = match?.groupValues?.getOrNull(1)
                if (!vid.isNullOrBlank()) {
                    cachedVisitorId = vid
                }
                vid
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun fetchPlayerJson(videoId: String): JsonObject? {
        val visitorId = ensureVisitorId()
        val bodyStr = """
            {
              "videoId": "$videoId",
              "context": {
                "client": {
                  "clientName": "VISIONOS",
                  "clientVersion": "$VISIONOS_CLIENT_VERSION",
                  "deviceMake": "Apple",
                  "deviceModel": "RealityDevice17,1",
                  "osName": "visionOS",
                  "osVersion": "26.5.23O471",
                  "hl": "ja",
                  "gl": "JP"
                }
              },
              "contentCheckOk": true,
              "racyCheckOk": true
            }
        """.trimIndent()
        val reqBuilder = Request.Builder()
            .url(PLAYER_ENDPOINT)
            .header("User-Agent", VISIONOS_USER_AGENT)
            .header("Origin", "https://www.youtube.com")
            .header("X-Youtube-Client-Name", "101")
            .header("X-Youtube-Client-Version", VISIONOS_CLIENT_VERSION)
            .post(bodyStr.toRequestBody("application/json; charset=utf-8".toMediaType()))
        if (!visitorId.isNullOrBlank()) {
            reqBuilder.header("X-Goog-Visitor-Id", visitorId)
        }
        http.newCall(reqBuilder.build()).execute().use { resp ->
            if (!resp.isSuccessful) return null
            val raw = resp.body?.string() ?: return null
            return json.parseToJsonElement(raw).jsonObject
        }
    }

    /**
     * Fetches the HLS master manifest and selects the best audio-only variant playlist (.m3u8)
     * so ExoPlayer & offline downloader fetch pure audio segments without wasting bandwidth on video.
     */
    private fun pickAudioOnlyHlsPlaylist(masterUrl: String): String {
        return try {
            val req = Request.Builder()
                .url(masterUrl)
                .header("User-Agent", VISIONOS_USER_AGENT)
                .build()
            http.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return masterUrl
                val text = resp.body?.string().orEmpty()
                val audioLines = text.lineSequence()
                    .filter { it.startsWith("#EXT-X-MEDIA:") && it.contains("TYPE=AUDIO") && it.contains("URI=") }
                    .toList()
                if (audioLines.isEmpty()) return masterUrl

                // Prefer highest-quality itag (e.g. 234 AAC high > 233 AAC low) or DEFAULT=YES
                val scored = audioLines.mapNotNull { line ->
                    val uri = Regex("URI=\"([^\"]+)\"").find(line)?.groupValues?.getOrNull(1)
                        ?: return@mapNotNull null
                    val score = when {
                        uri.contains("/itag/141/") || uri.contains("/itag/258/") -> 100
                        uri.contains("/itag/234/") || uri.contains("/itag/140/") -> 80
                        line.contains("DEFAULT=YES") -> 60
                        else -> 40
                    }
                    uri to score
                }.sortedByDescending { it.second }

                scored.firstOrNull()?.first ?: masterUrl
            }
        } catch (_: Exception) {
            masterUrl
        }
    }

    /**
     * Resolves an ad-free direct highest-quality audio stream (HLS audio-only .m3u8 via VISIONOS client,
     * avoiding YouTube's 403/1MB PO-token limit on raw adaptiveFormats) for a JP-exclusive YouTube Music track.
     */
    suspend fun resolveSongDetail(songCid: String): SongDetail? = withContext(Dispatchers.IO) {
        val (alb, song) = findSongEntry(songCid) ?: return@withContext null
        val playerObj = fetchPlayerJson(song.videoId) ?: return@withContext null
        val streaming = playerObj["streamingData"]?.jsonObject ?: return@withContext null

        val hlsMaster = streaming["hlsManifestUrl"]?.jsonPrimitive?.contentOrNull
        if (!hlsMaster.isNullOrBlank()) {
            val audioHlsUrl = pickAudioOnlyHlsPlaylist(hlsMaster)
            return@withContext SongDetail(
                cid = song.cid,
                name = song.name,
                albumCid = alb.cid,
                sourceUrl = audioHlsUrl,
                lyricUrl = null,
                artists = song.artists,
                isInstrumental = false,
                source = "ytm",
                videoId = song.videoId,
                userAgent = VISIONOS_USER_AGENT,
                mimeType = "application/x-mpegURL",
            )
        }

        // Fallback to adaptiveFormats if HLS manifest is ever absent
        val formats = streaming["adaptiveFormats"]?.jsonArray ?: return@withContext null
        val audioFormats = formats.mapNotNull { el ->
            val obj = el.jsonObject
            val mime = obj["mimeType"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
            val url = obj["url"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
            if (!mime.startsWith("audio/")) return@mapNotNull null
            val bitrate = obj["bitrate"]?.jsonPrimitive?.intOrNull ?: 0
            Triple(url, mime, bitrate)
        }.sortedByDescending { it.third }

        val best = audioFormats.firstOrNull() ?: return@withContext null
        SongDetail(
            cid = song.cid,
            name = song.name,
            albumCid = alb.cid,
            sourceUrl = best.first,
            lyricUrl = null,
            artists = song.artists,
            isInstrumental = false,
            source = "ytm",
            videoId = song.videoId,
            userAgent = VISIONOS_USER_AGENT,
            mimeType = best.second.substringBefore(';'),
        )
    }

    /**
     * Background auto-discovery for future JP anniversary releases (7th, 8th, ...) distributed by NexTone Inc.
     */
    suspend fun discoverNewJpAlbums(): Int = withContext(Dispatchers.IO) {
        if (discovering) return@withContext 0
        discovering = true
        var added = 0
        try {
            val existingNames = getAllJpAlbums().map { it.name.lowercase() }.toSet()
            val year = Calendar.getInstance().get(Calendar.YEAR)
            val maxAnniv = maxOf(7, year - 2020 + 1)
            val currentList = discovered.toMutableList()

            for (n in 7..maxAnniv) {
                val albumTitle = "Arknights ${n}th anniversary songs"
                if (albumTitle.lowercase() in existingNames) continue

                val query = "$albumTitle NexTone"
                val searchBody = """
                    {
                      "query": "$query",
                      "context": {
                        "client": {
                          "clientName": "IOS",
                          "clientVersion": "$IOS_CLIENT_VERSION",
                          "hl": "ja",
                          "gl": "JP"
                        }
                      }
                    }
                """.trimIndent()
                val req = Request.Builder()
                    .url(SEARCH_ENDPOINT)
                    .header("User-Agent", IOS_USER_AGENT)
                    .header("X-YouTube-Client-Name", "5")
                    .header("X-YouTube-Client-Version", IOS_CLIENT_VERSION)
                    .post(searchBody.toRequestBody("application/json; charset=utf-8".toMediaType()))
                    .build()

                val videoIds = try {
                    http.newCall(req).execute().use { resp ->
                        if (!resp.isSuccessful) emptyList()
                        else {
                            val text = resp.body?.string().orEmpty()
                            Regex(""""videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"""")
                                .findAll(text)
                                .map { it.groupValues[1] }
                                .distinct()
                                .take(8)
                                .toList()
                        }
                    }
                } catch (_: Exception) {
                    emptyList()
                }

                val verified = mutableListOf<JpSongEntry>()
                for (vid in videoIds) {
                    try {
                        val p = fetchPlayerJson(vid) ?: continue
                        val vd = p["videoDetails"]?.jsonObject ?: continue
                        val desc = vd["shortDescription"]?.jsonPrimitive?.contentOrNull.orEmpty()
                        val title = vd["title"]?.jsonPrimitive?.contentOrNull.orEmpty()
                        val author = vd["author"]?.jsonPrimitive?.contentOrNull
                            ?.replace(Regex("""\s*-\s*Topic$""", RegexOption.IGNORE_CASE), "")
                            ?.trim()
                            .orEmpty()
                            .ifEmpty { "Yostar / Arknights JP" }

                        if (
                            desc.contains("Provided to YouTube by NexTone Inc.", ignoreCase = true) &&
                            Regex("""Arknights\s+${n}th\s+anniversary\s+songs""", RegexOption.IGNORE_CASE)
                                .containsMatchIn(desc)
                        ) {
                            verified.add(
                                JpSongEntry(
                                    cid = "ytm_$vid",
                                    videoId = vid,
                                    trackNumber = verified.size + 1,
                                    name = title.ifEmpty { vid },
                                    artists = listOf(author),
                                )
                            )
                        }
                    } catch (_: Exception) {
                    }
                }

                if (verified.isNotEmpty()) {
                    currentList.add(
                        0,
                        JpAlbumEntry(
                            cid = "jp_anniv_$n",
                            name = albumTitle,
                            releaseDate = "$year-01-15",
                            intro = "アークナイツ 日本版${n}周年記念キャラクターソングアルバム（Yostar / NexTone Inc. 自動取得）",
                            coverUrl = "https://i.ytimg.com/vi/${verified.first().videoId}/maxresdefault.jpg",
                            songs = verified,
                        )
                    )
                    added++
                }
            }

            if (added > 0) {
                discovered = currentList
                saveDiscovered(currentList)
            }
        } finally {
            discovering = false
        }
        added
    }
}
