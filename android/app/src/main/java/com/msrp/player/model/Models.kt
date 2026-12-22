package com.msrp.player.model

import kotlinx.serialization.Serializable

@Serializable
data class Album(
    val cid: String,
    val index: Int = 0,
    val name: String,
    val displayName: String = name,
    val coverUrl: String = "",
    val artistes: List<String> = listOf("塞壬唱片-MSR"),
    val songCids: List<String> = emptyList(),
    val songCount: Int = 0,
    val instrumentalCount: Int = 0,
    val category: String = "ep",
    val isManualCategory: Boolean = false,
    val isJpExclusive: Boolean = false,
    val source: String = "msr", // msr | ytm
    val releaseDate: String? = null,
)

@Serializable
data class Song(
    val cid: String,
    val name: String,
    val albumCid: String,
    val artists: List<String> = listOf("塞壬唱片-MSR"),
    val isInstrumental: Boolean = false,
    val trackNumber: Int = 0,
    val source: String = "msr", // msr | ytm
    val videoId: String? = null,
)

@Serializable
data class AlbumDetail(
    val cid: String,
    val name: String,
    val intro: String = "",
    val coverUrl: String = "",
    val coverDeUrl: String = "",
    val isJpExclusive: Boolean = false,
    val source: String = "msr",
    val songs: List<Song> = emptyList(),
)

@Serializable
data class SongDetail(
    val cid: String,
    val name: String,
    val albumCid: String,
    val sourceUrl: String = "",
    val lyricUrl: String? = null,
    val artists: List<String> = listOf("塞壬唱片-MSR"),
    val isInstrumental: Boolean = false,
    val source: String = "msr",
    val videoId: String? = null,
    val userAgent: String? = null,
    val mimeType: String? = null,
)

@Serializable
data class Catalog(
    val albums: List<Album> = emptyList(),
    val songsByCid: Map<String, Song> = emptyMap(),
    val fetchedAt: Long = 0L,
    val offline: Boolean = false,
)

data class LyricLine(
    val timeSec: Double,
    val text: String,
)

@Serializable
data class Playlist(
    val id: String,
    val name: String,
    val createdAt: Long = System.currentTimeMillis(),
    val songCids: List<String> = emptyList(),
)

@Serializable
data class DownloadedTrack(
    val songCid: String,
    val uriString: String, // file:// or content:// URI
    val lrcPath: String? = null,
    val format: String = "WAV",
    val sizeBytes: Long = 0L,
    val isExternal: Boolean = false,
)

enum class DownloadStatus {
    QUEUED,
    DOWNLOADING,
    DONE,
    ERROR,
}

data class DownloadTaskState(
    val songCid: String,
    val albumCid: String,
    val status: DownloadStatus,
    val percent: Int = 0,
    val speedBytesPerSec: Long = 0L,
    val error: String? = null,
)

enum class PlayMode(val id: String) {
    SEQUENCE("sequence"),
    LOOP_ALL("loop-all"),
    LOOP_ONE("loop-one"),
    SHUFFLE("shuffle");

    fun next(): PlayMode = when (this) {
        SEQUENCE -> LOOP_ALL
        LOOP_ALL -> LOOP_ONE
        LOOP_ONE -> SHUFFLE
        SHUFFLE -> SEQUENCE
    }

    companion object {
        fun fromId(id: String): PlayMode = entries.find { it.id == id } ?: SEQUENCE
    }
}

@Serializable
data class AppConfig(
    val language: String = "zh-TW",
    val sortOrder: String = "newest", // newest | oldest | downloaded | name
    val hideInstrumental: Boolean = false,
    val instrumentalPolicy: String = "ask", // ask | include | skip
    val randomCategories: List<String> = listOf("ep", "ost", "cc", "mode", "special"),
    val autoPlayRandomAlbum: Boolean = false,
    val autoRandomCategories: List<String> = listOf("ep", "ost", "cc", "mode", "special"),
    val accentColor: String = "#0099db",
    val categoryColors: Map<String, String> = mapOf(
        "ep" to "#ff5a9e",
        "ost" to "#ffffff",
        "cc" to "#630606",
        "mode" to "#966ec3",
        "special" to "#abff57",
    ),
    val categoryOverrides: Map<String, String> = emptyMap(),
    val blacklistedAlbums: List<String> = emptyList(),
    val blacklistedSongs: List<String> = emptyList(),
    val playlists: List<Playlist> = emptyList(),
    val playMode: String = "sequence", // sequence | loop-all | loop-one
    val shuffleEnabled: Boolean = false,
    val externalFolderUri: String? = null,
)
