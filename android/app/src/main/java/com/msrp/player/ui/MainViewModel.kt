package com.msrp.player.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.msrp.player.MsrpApplication
import com.msrp.player.i18n.Translations
import com.msrp.player.model.Album
import com.msrp.player.model.AlbumDetail
import com.msrp.player.model.AppConfig
import com.msrp.player.model.Catalog
import com.msrp.player.model.DownloadTaskState
import com.msrp.player.model.DownloadedTrack
import com.msrp.player.model.PlayMode
import com.msrp.player.model.Playlist
import com.msrp.player.model.Song
import com.msrp.player.player.PlaybackUiState
import com.msrp.player.player.PlayerController
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

enum class AppSection {
    WALL,
    PLAYLISTS,
    SETTINGS,
}

data class InstrumentalPrompt(
    val album: Album,
    val songs: List<Song>,
    val instCount: Int,
)

class MainViewModel(application: Application) : AndroidViewModel(application) {
    private val app = application as MsrpApplication
    private val api = app.apiClient
    private val settingsRepo = app.settingsRepo
    private val downloadRepo = app.downloadRepo

    val config: StateFlow<AppConfig> = settingsRepo.configFlow.stateIn(
        viewModelScope,
        SharingStarted.Eagerly,
        AppConfig(language = Translations.detectSystemLanguage()),
    )

    private val _catalog = MutableStateFlow<Catalog?>(null)
    val catalog: StateFlow<Catalog?> = _catalog.asStateFlow()

    private val _loadingCatalog = MutableStateFlow(true)
    val loadingCatalog: StateFlow<Boolean> = _loadingCatalog.asStateFlow()

    private val _catalogError = MutableStateFlow<String?>(null)
    val catalogError: StateFlow<String?> = _catalogError.asStateFlow()

    private val _activeSection = MutableStateFlow(AppSection.WALL)
    val activeSection: StateFlow<AppSection> = _activeSection.asStateFlow()

    private val _activeCategory = MutableStateFlow("all")
    val activeCategory: StateFlow<String> = _activeCategory.asStateFlow()

    private val _openedAlbum = MutableStateFlow<Album?>(null)
    val openedAlbum: StateFlow<Album?> = _openedAlbum.asStateFlow()

    private val _openedAlbumDetail = MutableStateFlow<AlbumDetail?>(null)
    val openedAlbumDetail: StateFlow<AlbumDetail?> = _openedAlbumDetail.asStateFlow()

    private val _showFullPlayer = MutableStateFlow(false)
    val showFullPlayer: StateFlow<Boolean> = _showFullPlayer.asStateFlow()

    private val _toastMessage = MutableStateFlow<String?>(null)
    val toastMessage: StateFlow<String?> = _toastMessage.asStateFlow()

    private val _instrumentalPrompt = MutableStateFlow<InstrumentalPrompt?>(null)
    val instrumentalPrompt: StateFlow<InstrumentalPrompt?> = _instrumentalPrompt.asStateFlow()

    private val _addToPlaylistSongCids = MutableStateFlow<List<String>?>(null)
    val addToPlaylistSongCids: StateFlow<List<String>?> = _addToPlaylistSongCids.asStateFlow()

    private val _streamCacheBytes = MutableStateFlow(0L)
    val streamCacheBytes: StateFlow<Long> = _streamCacheBytes.asStateFlow()

    val downloadedMap: StateFlow<Map<String, DownloadedTrack>> = downloadRepo.downloadedMap
    val downloadStates: StateFlow<Map<String, DownloadTaskState>> = downloadRepo.downloadStates

    val playerController = PlayerController(
        context = app,
        api = api,
        downloadRepo = downloadRepo,
        lookupAlbum = { albumCid -> _catalog.value?.albums?.find { it.cid == albumCid } },
        getPlayMode = { PlayMode.fromId(config.value.playMode) },
        isShuffleEnabled = { config.value.shuffleEnabled },
        onRequestNextRandomAlbum = { autoEnded -> playRandomNextAlbum(autoEnded) },
        onError = { err -> showToast(tr("toastStreamError", mapOf("err" to err))) },
    )

    val playbackState: StateFlow<PlaybackUiState> = playerController.state

    val categoryCounts: StateFlow<Map<String, Int>> = combine(_catalog, config) { cat, cfg ->
        val counts = mutableMapOf("all" to 0, "ep" to 0, "ost" to 0, "cc" to 0, "mode" to 0, "special" to 0)
        val blAlbums = cfg.blacklistedAlbums.toSet()
        for (alb in cat?.albums.orEmpty()) {
            if (alb.cid in blAlbums) continue
            counts["all"] = (counts["all"] ?: 0) + 1
            counts[alb.category] = (counts[alb.category] ?: 0) + 1
        }
        counts
    }.stateIn(viewModelScope, SharingStarted.Eagerly, emptyMap())

    val visibleAlbums: StateFlow<List<Album>> =
        combine(_catalog, _activeCategory, config, downloadedMap) { cat, activeCat, cfg, dlMap ->
            val blAlbums = cfg.blacklistedAlbums.toSet()
            val list = cat?.albums.orEmpty().filter { alb ->
                alb.cid !in blAlbums && (activeCat == "all" || alb.category == activeCat)
            }
            when (cfg.sortOrder) {
                "oldest" -> list.sortedByDescending { it.index }
                "name" -> list.sortedBy { it.displayName.lowercase() }
                "downloaded" -> list.sortedWith(
                    compareByDescending<Album> { alb -> alb.songCids.count { dlMap.containsKey(it) } > 0 }
                        .thenByDescending { alb -> alb.songCids.count { dlMap.containsKey(it) } }
                        .thenBy { it.index }
                )
                else -> list.sortedBy { it.index }
            }
        }.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    init {
        viewModelScope.launch {
            val initialCfg = settingsRepo.getConfig()
            val cached = api.getCachedCatalog(initialCfg.categoryOverrides)
            if (cached != null) {
                _catalog.value = cached
                _loadingCatalog.value = false
            }
            refreshCacheSize()
            syncCatalog(manual = false)
        }
    }

    fun tr(key: String, params: Map<String, Any> = emptyMap()): String =
        Translations.tr(config.value.language, key, params)

    fun showToast(msg: String) {
        viewModelScope.launch {
            _toastMessage.value = msg
            delay(2400L)
            if (_toastMessage.value == msg) _toastMessage.value = null
        }
    }

    fun refreshCacheSize() {
        _streamCacheBytes.value = app.getStreamCacheBytes()
    }

    fun syncCatalog(manual: Boolean = false) {
        viewModelScope.launch {
            try {
                if (_catalog.value == null) _loadingCatalog.value = true
                val res = api.syncCatalog(config.value.categoryOverrides)
                _catalog.value = res.catalog
                _catalogError.value = null
                _loadingCatalog.value = false
                if (manual) {
                    showToast(
                        if (res.newAlbumsCount > 0) tr("toastSyncNew", mapOf("n" to res.newAlbumsCount))
                        else tr("toastSynced")
                    )
                } else if (res.newAlbumsCount > 0) {
                    showToast(tr("toastSyncNew", mapOf("n" to res.newAlbumsCount)))
                }

                // Background discovery for future JP-exclusive anniversary releases
                launch {
                    val jpAdded = api.jpClient.discoverNewJpAlbums()
                    if (jpAdded > 0) {
                        val refreshed = api.getCachedCatalog(config.value.categoryOverrides)
                        if (refreshed != null) _catalog.value = refreshed
                    }
                }
            } catch (e: Exception) {
                _loadingCatalog.value = false
                if (manual) {
                    showToast(tr("toastSyncFail", mapOf("err" to (e.message ?: "Error"))))
                } else if (_catalog.value == null) {
                    _catalogError.value = e.message ?: "Network error"
                }
            }
        }
    }

    fun selectCategory(catId: String) {
        _activeCategory.value = catId
        _activeSection.value = AppSection.WALL
        _openedAlbum.value = null
    }

    fun openSection(section: AppSection) {
        _activeSection.value = section
        _openedAlbum.value = null
        if (section == AppSection.SETTINGS) refreshCacheSize()
    }

    fun openAlbum(album: Album) {
        _openedAlbum.value = album
        _openedAlbumDetail.value = api.getCachedAlbumDetail(album.cid)
        viewModelScope.launch {
            val detail = api.getAlbumDetail(album.cid)
            if (_openedAlbum.value?.cid == album.cid && detail != null) {
                _openedAlbumDetail.value = detail
            }
        }
    }

    fun closeAlbum() {
        _openedAlbum.value = null
    }

    fun setFullPlayerVisible(visible: Boolean) {
        _showFullPlayer.value = visible
    }

    private suspend fun resolvePlayableAlbumSongs(album: Album): List<Song> {
        val detail = api.getCachedAlbumDetail(album.cid) ?: api.getAlbumDetail(album.cid)
        val songsMap = _catalog.value?.songsByCid.orEmpty()
        val blSongs = config.value.blacklistedSongs.toSet()
        val hideInst = config.value.hideInstrumental
        val rawSongs = detail?.songs?.takeIf { it.isNotEmpty() }
            ?: album.songCids.mapIndexedNotNull { idx, scid ->
                songsMap[scid]?.copy(trackNumber = idx + 1)
            }
        return rawSongs.filter { s ->
            s.cid !in blSongs && !(hideInst && s.isInstrumental)
        }
    }

    /**
     * YouTube Music-style instant Quick Play directly from an album cover!
     */
    fun quickPlayAlbum(album: Album) {
        viewModelScope.launch {
            val songs = resolvePlayableAlbumSongs(album)
            if (songs.isEmpty()) {
                showToast(tr("toastNoPlayable"))
                return@launch
            }
            playerController.startQueue(songs, 0)
        }
    }

    fun playAlbumTracks(songs: List<Song>, startIndex: Int) {
        if (songs.isEmpty()) return
        playerController.startQueue(songs, startIndex)
    }

    fun pickRandomAlbum() {
        val cfg = config.value
        val blAlbums = cfg.blacklistedAlbums.toSet()
        val allowed = cfg.randomCategories.toSet().ifEmpty { setOf("ep", "ost", "cc", "mode", "special") }
        var pool = _catalog.value?.albums.orEmpty().filter { it.cid !in blAlbums && it.category in allowed }
        if (pool.isEmpty()) {
            showToast(tr("toastNoPlayable"))
            return
        }
        val currentCid = playbackState.value.currentAlbum?.cid
        if (pool.size > 1 && currentCid != null) {
            pool = pool.filterNot { it.cid == currentCid }
        }
        val picked = pool.random()
        // Play directly without opening the album detail popup!
        quickPlayAlbum(picked)
        showToast(tr("toastAutoNext", mapOf("name" to picked.displayName)))
    }

    private suspend fun playRandomNextAlbum(autoEnded: Boolean): Boolean {
        val cfg = config.value
        // On automatic track end, honor autoPlayRandomAlbum toggle; on manual Next at album end / single, always pick from configured pool!
        if (autoEnded && !cfg.autoPlayRandomAlbum) return false
        val blAlbums = cfg.blacklistedAlbums.toSet()
        val poolCats = if (autoEnded) cfg.autoRandomCategories else {
            if (cfg.autoPlayRandomAlbum) cfg.autoRandomCategories else cfg.randomCategories
        }
        val allowed = poolCats.toSet().ifEmpty { setOf("ep", "ost", "cc", "mode", "special") }
        var pool = _catalog.value?.albums.orEmpty().filter { it.cid !in blAlbums && it.category in allowed }
        val curCid = playbackState.value.currentAlbum?.cid
        if (pool.size > 1 && curCid != null) pool = pool.filterNot { it.cid == curCid }
        if (pool.isEmpty()) return false
        val picked = pool.random()
        val songs = resolvePlayableAlbumSongs(picked)
        if (songs.isEmpty()) return false
        playerController.startQueue(songs, 0)
        showToast(tr("toastAutoNext", mapOf("name" to picked.displayName)))
        return true
    }

    fun requestDownloadAlbum(album: Album) {
        viewModelScope.launch {
            val detail = api.getCachedAlbumDetail(album.cid) ?: api.getAlbumDetail(album.cid)
            val songsMap = _catalog.value?.songsByCid.orEmpty()
            val blSongs = config.value.blacklistedSongs.toSet()
            val rawSongs = (detail?.songs?.takeIf { it.isNotEmpty() }
                ?: album.songCids.mapIndexedNotNull { idx, scid -> songsMap[scid]?.copy(trackNumber = idx + 1) })
                .filter { it.cid !in blSongs && !downloadedMap.value.containsKey(it.cid) }

            if (rawSongs.isEmpty()) return@launch
            val instCount = rawSongs.count { it.isInstrumental }
            val policy = config.value.instrumentalPolicy

            if (instCount > 0 && policy == "ask" && !config.value.hideInstrumental) {
                _instrumentalPrompt.value = InstrumentalPrompt(album, rawSongs, instCount)
            } else {
                val includeInst = policy == "include" && !config.value.hideInstrumental
                val targets = if (includeInst) rawSongs else rawSongs.filterNot { it.isInstrumental }
                if (targets.isNotEmpty()) {
                    downloadRepo.enqueueDownload(targets, album.name) { doneSong ->
                        showToast(tr("toastDlDone", mapOf("name" to doneSong.name)))
                    }
                    showToast(tr("toastDlStarted", mapOf("n" to targets.size)))
                }
            }
        }
    }

    fun confirmInstrumentalDownload(includeInst: Boolean, dontAskAgain: Boolean) {
        val prompt = _instrumentalPrompt.value ?: return
        _instrumentalPrompt.value = null
        viewModelScope.launch {
            if (dontAskAgain) {
                updateConfig { it.copy(instrumentalPolicy = if (includeInst) "include" else "skip") }
            }
            val targets = if (includeInst) prompt.songs else prompt.songs.filterNot { it.isInstrumental }
            if (targets.isNotEmpty()) {
                downloadRepo.enqueueDownload(targets, prompt.album.name) { doneSong ->
                    showToast(tr("toastDlDone", mapOf("name" to doneSong.name)))
                }
                showToast(tr("toastDlStarted", mapOf("n" to targets.size)))
            }
        }
    }

    fun dismissInstrumentalPrompt() {
        _instrumentalPrompt.value = null
    }

    fun downloadSingleSong(song: Song, albumName: String) {
        downloadRepo.enqueueDownload(listOf(song), albumName) { doneSong ->
            showToast(tr("toastDlDone", mapOf("name" to doneSong.name)))
        }
        showToast(tr("toastDlStarted", mapOf("n" to 1)))
    }

    fun deleteLocalSong(songCid: String) {
        viewModelScope.launch {
            downloadRepo.deleteLocalTrack(songCid)
        }
    }

    fun updateConfig(transform: (AppConfig) -> AppConfig) {
        viewModelScope.launch {
            val updated = settingsRepo.update(transform)
            // Re-apply category overrides immediately if catalog is loaded
            val cached = api.getCachedCatalog(updated.categoryOverrides)
            if (cached != null) _catalog.value = cached
        }
    }

    fun reclassifyAlbum(albumCid: String, newCategory: String?) {
        updateConfig { cfg ->
            val next = cfg.categoryOverrides.toMutableMap()
            if (newCategory == null || newCategory == "auto") next.remove(albumCid)
            else next[albumCid] = newCategory
            cfg.copy(categoryOverrides = next)
        }
    }

    fun blacklistAlbum(album: Album) {
        updateConfig { cfg ->
            cfg.copy(blacklistedAlbums = (cfg.blacklistedAlbums + album.cid).distinct())
        }
        if (_openedAlbum.value?.cid == album.cid) _openedAlbum.value = null
        showToast(tr("toastBlacklisted", mapOf("name" to album.displayName)))
    }

    fun blacklistSong(song: Song) {
        updateConfig { cfg ->
            cfg.copy(blacklistedSongs = (cfg.blacklistedSongs + song.cid).distinct())
        }
        showToast(tr("toastBlacklisted", mapOf("name" to song.name)))
    }

    fun unblacklistAlbum(albumCid: String) {
        updateConfig { cfg -> cfg.copy(blacklistedAlbums = cfg.blacklistedAlbums.filterNot { it == albumCid }) }
        showToast(tr("toastRestored"))
    }

    fun unblacklistSong(songCid: String) {
        updateConfig { cfg -> cfg.copy(blacklistedSongs = cfg.blacklistedSongs.filterNot { it == songCid }) }
        showToast(tr("toastRestored"))
    }

    fun clearBlacklist() {
        updateConfig { cfg -> cfg.copy(blacklistedAlbums = emptyList(), blacklistedSongs = emptyList()) }
        showToast(tr("toastRestored"))
    }

    fun openAddToPlaylist(songCids: List<String>) {
        if (songCids.isNotEmpty()) _addToPlaylistSongCids.value = songCids
    }

    fun openAddAlbumToPlaylist(album: Album) {
        viewModelScope.launch {
            val songs = resolvePlayableAlbumSongs(album)
            if (songs.isNotEmpty()) _addToPlaylistSongCids.value = songs.map { it.cid }
        }
    }

    fun dismissAddToPlaylist() {
        _addToPlaylistSongCids.value = null
    }

    fun createPlaylist(name: String, songCids: List<String> = emptyList()) {
        viewModelScope.launch {
            settingsRepo.createPlaylist(name, songCids)
            if (songCids.isNotEmpty()) showToast(tr("toastAddedPl", mapOf("n" to songCids.size)))
        }
    }

    fun addSongsToPlaylist(playlistId: String, songCids: List<String>) {
        viewModelScope.launch {
            settingsRepo.addSongsToPlaylist(playlistId, songCids)
            showToast(tr("toastAddedPl", mapOf("n" to songCids.size)))
        }
    }

    fun renamePlaylist(playlistId: String, name: String) {
        viewModelScope.launch { settingsRepo.renamePlaylist(playlistId, name) }
    }

    fun deletePlaylist(playlistId: String) {
        viewModelScope.launch { settingsRepo.deletePlaylist(playlistId) }
    }

    fun removeSongFromPlaylist(playlistId: String, songCid: String) {
        viewModelScope.launch { settingsRepo.removeSongFromPlaylist(playlistId, songCid) }
    }

    fun cycleRepeatMode() {
        val next = when (PlayMode.fromId(config.value.playMode)) {
            PlayMode.SEQUENCE, PlayMode.SHUFFLE -> PlayMode.LOOP_ALL
            PlayMode.LOOP_ALL -> PlayMode.LOOP_ONE
            PlayMode.LOOP_ONE -> PlayMode.SEQUENCE
        }
        updateConfig { it.copy(playMode = next.id) }
    }

    fun toggleShuffle() {
        updateConfig { it.copy(shuffleEnabled = !it.shuffleEnabled) }
    }

    fun clearStreamCache() {
        viewModelScope.launch {
            app.clearStreamCache()
            refreshCacheSize()
            showToast(tr("toastCacheCleared"))
        }
    }

    fun scanExternalMusicFolder(treeUriString: String) {
        viewModelScope.launch {
            updateConfig { it.copy(externalFolderUri = treeUriString) }
            val cat = _catalog.value ?: return@launch
            val matched = downloadRepo.scanExternalFolder(treeUriString, cat)
            showToast(tr("toastFolderScanned", mapOf("n" to matched)))
        }
    }

    override fun onCleared() {
        playerController.release()
        super.onCleared()
    }
}
