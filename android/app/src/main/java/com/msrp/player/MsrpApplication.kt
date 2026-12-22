package com.msrp.player

import android.app.Application
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import com.msrp.player.data.DownloadRepository
import com.msrp.player.data.JpMusicClient
import com.msrp.player.data.MsrApiClient
import com.msrp.player.data.SettingsRepository
import okhttp3.OkHttpClient
import java.io.File
import java.util.concurrent.TimeUnit

@OptIn(UnstableApi::class)
class MsrpApplication : Application() {
    lateinit var httpClient: OkHttpClient
        private set
    lateinit var settingsRepo: SettingsRepository
        private set
    lateinit var jpClient: JpMusicClient
        private set
    lateinit var apiClient: MsrApiClient
        private set
    lateinit var downloadRepo: DownloadRepository
        private set
    lateinit var mediaCache: SimpleCache
        private set

    private lateinit var cacheDirMedia: File

    override fun onCreate() {
        super.onCreate()
        instance = this

        httpClient = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .followRedirects(true)
            .addInterceptor { chain ->
                val req = chain.request()
                val host = req.url.host.lowercase()
                val newReq = when {
                    host.contains("googlevideo.com") || host.contains("youtube.com") -> {
                        // Always enforce VisionOS/Safari UA on YouTube/googlevideo requests (overrides Media3 default UA)
                        if (req.header("X-Youtube-Client-Name") != null) req
                        else req.newBuilder().header("User-Agent", JpMusicClient.VISIONOS_USER_AGENT).build()
                    }
                    req.header("User-Agent") == null -> {
                        req.newBuilder().header("User-Agent", "MSRP-Android/1.1.0").build()
                    }
                    else -> req
                }
                chain.proceed(newReq)
            }
            .build()

        cacheDirMedia = File(cacheDir, "media_stream_cache").apply { mkdirs() }
        mediaCache = SimpleCache(
            cacheDirMedia,
            LeastRecentlyUsedCacheEvictor(512L * 1024L * 1024L), // 512 MB LRU stream cache
            StandaloneDatabaseProvider(this),
        )

        settingsRepo = SettingsRepository(this)
        jpClient = JpMusicClient(this, httpClient)
        apiClient = MsrApiClient(this, httpClient, jpClient)
        downloadRepo = DownloadRepository(this, httpClient, apiClient)
    }

    fun getStreamCacheBytes(): Long = try {
        mediaCache.cacheSpace
    } catch (_: Exception) {
        0L
    }

    fun clearStreamCache() {
        try {
            val keys = mediaCache.keys.toList()
            for (k in keys) {
                mediaCache.removeResource(k)
            }
        } catch (_: Exception) {
        }
    }

    companion object {
        lateinit var instance: MsrpApplication
            private set
    }
}
