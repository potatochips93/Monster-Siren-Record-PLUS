package com.msrp.player.player

import android.content.ComponentName
import android.content.Context
import android.net.Uri
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.msrp.player.data.DownloadRepository
import com.msrp.player.data.MsrApiClient
import com.msrp.player.model.Album
import com.msrp.player.model.LyricLine
import com.msrp.player.model.PlayMode
import com.msrp.player.model.Song
import com.msrp.player.util.AudioUtils
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class PlaybackUiState(
    val queue: List<Song> = emptyList(),
    val queueIndex: Int = -1,
    val currentTrack: Song? = null,
    val currentAlbum: Album? = null,
    val isPlaying: Boolean = false,
    val isBuffering: Boolean = false,
    val isLoadingTrack: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val lyrics: List<LyricLine> = emptyList(),
    val activeLyricIndex: Int = -1,
    val isLocalPlayback: Boolean = false,
    val currentFormat: String = "",
)

class PlayerController(
    private val context: Context,
    private val api: MsrApiClient,
    private val downloadRepo: DownloadRepository,
    private val lookupAlbum: (String) -> Album?,
    private val getPlayMode: () -> PlayMode,
    private val isShuffleEnabled: () -> Boolean,
    private val onRequestNextRandomAlbum: suspend (autoEnded: Boolean) -> Boolean,
    private val onError: (String) -> Unit,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private val _state = MutableStateFlow(PlaybackUiState())
    val state: StateFlow<PlaybackUiState> = _state.asStateFlow()

    // Playback history stack so Previous works seamlessly across singles & random albums!
    private val historyStack = ArrayDeque<Pair<List<Song>, Int>>()

    private var controller: MediaController? = null
    private var loadJob: Job? = null
    private var fadeJob: Job? = null
    private var progressJob: Job? = null
    private var pendingTrack: Triple<Song, Album?, Boolean>? = null

    init {
        connectService()
        startProgressTicker()
    }

    private fun connectService() {
        val token = SessionToken(context, ComponentName(context, MsrpPlaybackService::class.java))
        val future = MediaController.Builder(context, token).buildAsync()
        future.addListener(
            {
                try {
                    val mc = future.get()
                    controller = mc
                    mc.addListener(playerListener)
                    pendingTrack?.let { (song, album, _) ->
                        pendingTrack = null
                        loadAndPlayTrack(song, album)
                    }
                } catch (e: Exception) {
                    onError(e.message ?: "Media service connection failed")
                }
            },
            ContextCompat.getMainExecutor(context),
        )
    }

    private val playerListener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            _state.update { it.copy(isPlaying = isPlaying) }
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            when (playbackState) {
                Player.STATE_BUFFERING -> _state.update { it.copy(isBuffering = true) }
                Player.STATE_READY -> {
                    val dur = controller?.duration?.coerceAtLeast(0L) ?: 0L
                    _state.update { it.copy(isBuffering = false, isLoadingTrack = false, durationMs = dur) }
                }
                Player.STATE_ENDED -> {
                    _state.update { it.copy(isBuffering = false, isPlaying = false) }
                    scope.launch { skipNext(autoEnded = true) }
                }
                Player.STATE_IDLE -> _state.update { it.copy(isBuffering = false) }
            }
        }

        override fun onPlayerError(error: PlaybackException) {
            _state.update { it.copy(isBuffering = false, isLoadingTrack = false, isPlaying = false) }
            onError(error.message ?: "Playback error")
        }
    }

    private fun startProgressTicker() {
        progressJob?.cancel()
        progressJob = scope.launch {
            while (isActive) {
                val mc = controller
                if (mc != null && _state.value.currentTrack != null) {
                    val pos = mc.currentPosition.coerceAtLeast(0L)
                    val dur = mc.duration.coerceAtLeast(0L)
                    val lines = _state.value.lyrics
                    val lyricIdx = findActiveLyricIndex(lines, pos / 1000.0)
                    _state.update { cur ->
                        if (cur.positionMs == pos && cur.durationMs == dur && cur.activeLyricIndex == lyricIdx) {
                            cur
                        } else {
                            cur.copy(positionMs = pos, durationMs = if (dur > 0) dur else cur.durationMs, activeLyricIndex = lyricIdx)
                        }
                    }
                }
                delay(180L)
            }
        }
    }

    private fun findActiveLyricIndex(lines: List<LyricLine>, sec: Double): Int {
        if (lines.isEmpty()) return -1
        var idx = -1
        for (i in lines.indices) {
            if (sec + 0.15 >= lines[i].timeSec) idx = i else break
        }
        return idx
    }

    fun startQueue(songs: List<Song>, startIndex: Int = 0, pushHistory: Boolean = true) {
        if (songs.isEmpty()) return
        val prev = _state.value
        if (pushHistory && prev.currentTrack != null && prev.queue.isNotEmpty() && prev.queueIndex in prev.queue.indices) {
            if (prev.currentTrack.cid != songs[startIndex.coerceIn(0, songs.lastIndex)].cid) {
                if (historyStack.size >= 40) historyStack.removeFirst()
                historyStack.addLast(prev.queue to prev.queueIndex)
            }
        }
        val safeIdx = startIndex.coerceIn(0, songs.lastIndex)
        val track = songs[safeIdx]
        val album = lookupAlbum(track.albumCid)
        _state.update {
            it.copy(
                queue = songs,
                queueIndex = safeIdx,
                currentTrack = track,
                currentAlbum = album,
                positionMs = 0L,
                durationMs = 0L,
                lyrics = emptyList(),
                activeLyricIndex = -1,
                isLoadingTrack = true,
            )
        }
        loadAndPlayTrack(track, album)
    }

    private fun loadAndPlayTrack(song: Song, album: Album?) {
        val mc = controller
        if (mc == null) {
            pendingTrack = Triple(song, album, true)
            return
        }

        loadJob?.cancel()
        fadeJob?.cancel()

        loadJob = scope.launch {
            try {
                val localRec = downloadRepo.downloadedMap.value[song.cid]
                val mediaUri: Uri
                val isLocal: Boolean
                val formatLabel: String
                var lyricUrl: String? = null
                var mimeType: String? = null

                if (localRec != null) {
                    mediaUri = Uri.parse(localRec.uriString)
                    isLocal = true
                    formatLabel = localRec.format
                } else {
                    val detail = api.getSongDetail(song.cid)
                        ?: throw IllegalStateException("Audio URL unavailable")
                    if (detail.sourceUrl.isBlank()) throw IllegalStateException("Empty audio URL")
                    mediaUri = Uri.parse(detail.sourceUrl)
                    isLocal = false
                    lyricUrl = detail.lyricUrl
                    mimeType = detail.mimeType
                    formatLabel = when {
                        detail.source == "ytm" -> "YTM"
                        detail.sourceUrl.substringBefore("?").endsWith(".mp3", true) -> "MP3"
                        detail.sourceUrl.substringBefore("?").endsWith(".flac", true) -> "FLAC"
                        else -> "WAV"
                    }
                }

                val isHls = mimeType == "application/x-mpegURL" || mediaUri.toString().contains(".m3u8", true)
                val metadata = MediaMetadata.Builder()
                    .setTitle(song.name)
                    .setArtist(song.artists.joinToString(" / "))
                    .setAlbumTitle(album?.displayName ?: album?.name ?: "")
                    .apply {
                        if (!album?.coverUrl.isNullOrBlank()) {
                            setArtworkUri(Uri.parse(album.coverUrl))
                        }
                    }
                    .build()

                val mediaItem = MediaItem.Builder()
                    .setMediaId(song.cid)
                    .setUri(mediaUri)
                    .apply {
                        if (!mimeType.isNullOrBlank()) setMimeType(mimeType)
                        // Do not force single-file custom cache key on HLS .m3u8 playlists
                        if (!isLocal && !isHls) setCustomCacheKey("msrp_${song.cid}")
                    }
                    .setMediaMetadata(metadata)
                    .build()

                _state.update {
                    it.copy(
                        currentTrack = song,
                        currentAlbum = album,
                        isLocalPlayback = isLocal,
                        currentFormat = formatLabel,
                        isLoadingTrack = false,
                        isBuffering = !isLocal,
                    )
                }

                mc.volume = 0f
                mc.setMediaItem(mediaItem)
                mc.prepare()
                mc.play()
                fadeVolume(mc, 0f, 1f, 150L)

                // Fetch LRC lyrics in parallel without blocking audio start
                launch {
                    val lrcUrlResolved = if (lyricUrl == null && song.source == "msr" && localRec?.lrcPath == null) {
                        try {
                            api.getSongDetail(song.cid)?.lyricUrl
                        } catch (_: Exception) {
                            null
                        }
                    } else {
                        lyricUrl
                    }
                    val rawLrc = api.fetchLyricsText(song.cid, lrcUrlResolved, localRec?.lrcPath)
                    if (_state.value.currentTrack?.cid == song.cid) {
                        val parsed = AudioUtils.parseLrc(rawLrc)
                        _state.update { it.copy(lyrics = parsed) }
                    }
                }
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                _state.update { it.copy(isLoadingTrack = false, isBuffering = false, isPlaying = false) }
                onError(e.message ?: "Failed to load audio")
            }
        }
    }

    private fun fadeVolume(mc: MediaController, from: Float, to: Float, durationMs: Long, onEnd: (() -> Unit)? = null) {
        fadeJob?.cancel()
        fadeJob = scope.launch {
            val steps = 10
            val stepDelay = (durationMs / steps).coerceAtLeast(10L)
            for (i in 1..steps) {
                val frac = i.toFloat() / steps
                mc.volume = (from + (to - from) * frac).coerceIn(0f, 1f)
                delay(stepDelay)
            }
            mc.volume = to.coerceIn(0f, 1f)
            onEnd?.invoke()
        }
    }

    fun togglePlay() {
        val mc = controller ?: return
        if (_state.value.currentTrack == null) return
        if (mc.isPlaying) {
            fadeVolume(mc, mc.volume, 0f, 150L) {
                mc.pause()
            }
        } else {
            mc.volume = 0f
            mc.play()
            fadeVolume(mc, 0f, 1f, 150L)
        }
    }

    fun seekTo(ms: Long) {
        val mc = controller ?: return
        val clamped = ms.coerceAtLeast(0L)
        mc.seekTo(clamped)
        _state.update {
            it.copy(
                positionMs = clamped,
                activeLyricIndex = findActiveLyricIndex(it.lyrics, clamped / 1000.0),
            )
        }
    }

    suspend fun skipNext(autoEnded: Boolean = false) {
        val cur = _state.value
        val q = cur.queue
        if (q.isEmpty()) return

        val mode = getPlayMode()
        val shuffle = isShuffleEnabled() || mode == PlayMode.SHUFFLE
        if (autoEnded && mode == PlayMode.LOOP_ONE) {
            seekTo(0L)
            controller?.play()
            return
        }

        // Multi-track shuffle within queue, or jump to random album if single
        if (shuffle) {
            if (q.size > 1) {
                var nextIdx = cur.queueIndex
                while (nextIdx == cur.queueIndex) {
                    nextIdx = q.indices.random()
                }
                startQueue(q, nextIdx)
                return
            } else if (onRequestNextRandomAlbum(autoEnded)) {
                return
            }
        }

        if (cur.queueIndex + 1 < q.size) {
            startQueue(q, cur.queueIndex + 1)
        } else if (mode == PlayMode.LOOP_ALL) {
            startQueue(q, 0)
        } else if (onRequestNextRandomAlbum(autoEnded)) {
            // Seamlessly switched to a random next album from user's configured category pool!
        } else if (!autoEnded) {
            startQueue(q, 0)
        }
    }

    fun skipPrev(forcePrevious: Boolean = false) {
        val cur = _state.value
        val q = cur.queue
        if (q.isEmpty()) return
        if (!forcePrevious && cur.positionMs > 3000L) {
            seekTo(0L)
            return
        }
        if (cur.queueIndex > 0) {
            startQueue(q, cur.queueIndex - 1)
            return
        }
        // At track 0 (or single): pop previous track/album from playback history!
        if (historyStack.isNotEmpty()) {
            val (prevQueue, prevIdx) = historyStack.removeLast()
            startQueue(prevQueue, prevIdx, pushHistory = false)
            return
        }
        // Fallback: wrap to last track in multi-track album or restart
        if (q.size > 1) {
            startQueue(q, q.lastIndex)
        } else {
            seekTo(0L)
        }
    }

    fun release() {
        progressJob?.cancel()
        loadJob?.cancel()
        fadeJob?.cancel()
        controller?.removeListener(playerListener)
        controller?.release()
        controller = null
    }
}
