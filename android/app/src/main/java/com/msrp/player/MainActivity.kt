package com.msrp.player

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color as AndroidColor
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Casino
import androidx.compose.material.icons.rounded.Menu
import androidx.compose.material.icons.rounded.PlaylistAdd
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.msrp.player.i18n.Translations
import com.msrp.player.model.PlayMode
import com.msrp.player.model.Playlist
import com.msrp.player.model.Song
import com.msrp.player.ui.AppSection
import com.msrp.player.ui.MainViewModel
import com.msrp.player.ui.components.MiniPlayerBar
import com.msrp.player.ui.components.RightSideDrawerContent
import com.msrp.player.ui.screens.AlbumDetailScreen
import com.msrp.player.ui.screens.AlbumWallScreen
import com.msrp.player.ui.screens.FullPlayerScreen
import com.msrp.player.ui.screens.PlaylistsScreen
import com.msrp.player.ui.screens.SettingsScreen
import com.msrp.player.ui.theme.MsrpColors
import com.msrp.player.ui.theme.MsrpTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val viewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
        )

        setContent {
            val config by viewModel.config.collectAsState()
            MsrpTheme(accentHex = config.accentColor) {
                MsrpAppRoot(viewModel = viewModel)
            }
        }
    }
}

@Composable
fun MsrpAppRoot(viewModel: MainViewModel) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val config by viewModel.config.collectAsState()
    val catalog by viewModel.catalog.collectAsState()
    val loadingCatalog by viewModel.loadingCatalog.collectAsState()
    val catalogError by viewModel.catalogError.collectAsState()
    val activeSection by viewModel.activeSection.collectAsState()
    val activeCategory by viewModel.activeCategory.collectAsState()
    val visibleAlbums by viewModel.visibleAlbums.collectAsState()
    val categoryCounts by viewModel.categoryCounts.collectAsState()
    val openedAlbum by viewModel.openedAlbum.collectAsState()
    val openedAlbumDetail by viewModel.openedAlbumDetail.collectAsState()
    val showFullPlayer by viewModel.showFullPlayer.collectAsState()
    val playbackState by viewModel.playbackState.collectAsState()
    val downloadedMap by viewModel.downloadedMap.collectAsState()
    val downloadStates by viewModel.downloadStates.collectAsState()
    val toastMsg by viewModel.toastMessage.collectAsState()
    val instPrompt by viewModel.instrumentalPrompt.collectAsState()
    val addToPlCids by viewModel.addToPlaylistSongCids.collectAsState()
    val streamCacheBytes by viewModel.streamCacheBytes.collectAsState()

    var confirmDeleteSong by remember { mutableStateOf<Song?>(null) }
    var confirmDeletePlaylist by remember { mutableStateOf<Playlist?>(null) }
    var playerDismissedByDrag by remember { mutableStateOf(false) }
    var albumDismissedByDrag by remember { mutableStateOf(false) }

    LaunchedEffect(showFullPlayer) {
        if (showFullPlayer) playerDismissedByDrag = false
    }
    LaunchedEffect(openedAlbum) {
        if (openedAlbum != null) albumDismissedByDrag = false
    }

    val lang = config.language
    val accent = MaterialTheme.colorScheme.primary
    val drawerState = rememberDrawerState(DrawerValue.Closed)

    val albumsByCid = remember(catalog) { catalog?.albums?.associateBy { it.cid }.orEmpty() }
    val songsByCid = catalog?.songsByCid.orEmpty()
    val blacklistedAlbumSet = remember(config.blacklistedAlbums) { config.blacklistedAlbums.toSet() }
    val blacklistedSongSet = remember(config.blacklistedSongs) { config.blacklistedSongs.toSet() }

    // Android 13+ notification permission for media notification card
    val notifPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }
    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= 33) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    // Storage Access Framework folder picker (for scanning PC-synced FLAC folders on phone)
    val folderPickerLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        if (uri != null) {
            try {
                context.contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION,
                )
            } catch (_: Exception) {
            }
            viewModel.scanExternalMusicFolder(uri.toString())
        }
    }

    // System back button hierarchy
    BackHandler(enabled = showFullPlayer || openedAlbum != null || drawerState.isOpen || activeSection != AppSection.WALL) {
        when {
            showFullPlayer -> {
                playerDismissedByDrag = false
                viewModel.setFullPlayerVisible(false)
            }
            drawerState.isOpen -> scope.launch { drawerState.close() }
            openedAlbum != null -> {
                albumDismissedByDrag = false
                viewModel.closeAlbum()
            }
            activeSection != AppSection.WALL -> viewModel.openSection(AppSection.WALL)
        }
    }

    val miniPlayerSpace = if (playbackState.currentTrack != null) 78 else 0

    // Flip layout direction to RTL ONLY on ModalNavigationDrawer so it slides naturally from the RIGHT edge!
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        ModalNavigationDrawer(
            drawerState = drawerState,
            gesturesEnabled = !showFullPlayer && openedAlbum == null,
            drawerContent = {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    RightSideDrawerContent(
                        language = lang,
                        activeSection = activeSection,
                        activeCategory = activeCategory,
                        categoryCounts = categoryCounts,
                        categoryColors = config.categoryColors,
                        playlistsCount = config.playlists.size,
                        onSelectCategory = { catId ->
                            viewModel.selectCategory(catId)
                            scope.launch { drawerState.close() }
                        },
                        onOpenPlaylists = {
                            viewModel.openSection(AppSection.PLAYLISTS)
                            scope.launch { drawerState.close() }
                        },
                        onOpenSettings = {
                            viewModel.openSection(AppSection.SETTINGS)
                            scope.launch { drawerState.close() }
                        },
                    )
                }
            },
        ) {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                listOf(Color(0xFF0A101B), MsrpColors.Void, MsrpColors.Void)
                            )
                        )
                ) {
                    Column(modifier = Modifier.fillMaxSize()) {
                        // Top Safe Bar: Left = Random Pick (or Back in Settings/Playlists) | Truly Centered Title | Right = End Drawer Toggle ☰
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(Color(0xD8080C14))
                                .statusBarsPadding()
                                .displayCutoutPadding()
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                        ) {
                            // Top-Left: Back arrow in Settings/Playlists; Random Play on Album Wall
                            if (activeSection == AppSection.SETTINGS || activeSection == AppSection.PLAYLISTS) {
                                IconButton(
                                    onClick = { viewModel.openSection(AppSection.WALL) },
                                    modifier = Modifier
                                        .align(Alignment.CenterStart)
                                        .size(38.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(MsrpColors.Card)
                                        .border(0.8.dp, MsrpColors.BorderSubtle, RoundedCornerShape(10.dp)),
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                        contentDescription = Translations.tr(lang, "close"),
                                        tint = Color.White,
                                        modifier = Modifier.size(21.dp),
                                    )
                                }
                            } else {
                                Row(
                                    modifier = Modifier
                                        .align(Alignment.CenterStart)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(accent.copy(alpha = 0.16f))
                                        .border(1.dp, accent.copy(alpha = 0.48f), RoundedCornerShape(10.dp))
                                        .clickable { viewModel.pickRandomAlbum() }
                                        .padding(horizontal = 10.dp, vertical = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Casino,
                                        contentDescription = Translations.tr(lang, "randomPick"),
                                        tint = Color.White,
                                        modifier = Modifier.size(17.dp),
                                    )
                                    Text(
                                        text = Translations.tr(lang, "randomPick"),
                                        color = Color.White,
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                            }

                            // Center: Mathematically Centered Active Category / Section Label
                            val headerTitle = when (activeSection) {
                                AppSection.WALL -> Translations.categoryLabel(lang, activeCategory)
                                AppSection.PLAYLISTS -> Translations.tr(lang, "myPlaylists")
                                AppSection.SETTINGS -> Translations.tr(lang, "settings")
                            }
                            Text(
                                text = headerTitle,
                                color = MsrpColors.TextPrimary,
                                fontSize = 15.5.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier
                                    .align(Alignment.Center)
                                    .padding(horizontal = 108.dp),
                            )

                            // Top-Right: Right Drawer Toggle
                            IconButton(
                                onClick = { scope.launch { drawerState.open() } },
                                modifier = Modifier
                                    .align(Alignment.CenterEnd)
                                    .size(38.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(MsrpColors.Card)
                                    .border(0.8.dp, MsrpColors.BorderSubtle, RoundedCornerShape(10.dp)),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Menu,
                                    contentDescription = Translations.tr(lang, "categories"),
                                    tint = Color.White,
                                    modifier = Modifier.size(21.dp),
                                )
                            }
                        }

                        // Main Content Area
                        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                            when {
                                loadingCatalog && catalog == null -> {
                                    Column(
                                        modifier = Modifier.fillMaxSize(),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.Center,
                                    ) {
                                        CircularProgressIndicator(color = accent)
                                        Spacer(Modifier.height(14.dp))
                                        Text(
                                            text = Translations.tr(lang, "loadingCatalog"),
                                            color = MsrpColors.TextSecondary,
                                            fontSize = 13.5.sp,
                                        )
                                    }
                                }

                                catalogError != null && catalog == null -> {
                                    Column(
                                        modifier = Modifier.fillMaxSize().padding(24.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.Center,
                                    ) {
                                        Text(catalogError ?: "", color = MsrpColors.DangerSoft, fontSize = 13.sp)
                                        Spacer(Modifier.height(12.dp))
                                        Button(
                                            onClick = { viewModel.syncCatalog(manual = true) },
                                            colors = ButtonDefaults.buttonColors(containerColor = accent),
                                        ) {
                                            Text(Translations.tr(lang, "retry"), fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }

                                activeSection == AppSection.PLAYLISTS -> {
                                    PlaylistsScreen(
                                        language = lang,
                                        playlists = config.playlists,
                                        songsByCid = songsByCid,
                                        albumsByCid = albumsByCid,
                                        blacklistedAlbums = blacklistedAlbumSet,
                                        blacklistedSongs = blacklistedSongSet,
                                        downloadedMap = downloadedMap,
                                        currentSongCid = playbackState.currentTrack?.cid,
                                        bottomPaddingDp = miniPlayerSpace,
                                        onCreatePlaylist = { name -> viewModel.createPlaylist(name) },
                                        onRenamePlaylist = { id, name -> viewModel.renamePlaylist(id, name) },
                                        onRequestDeletePlaylist = { pl -> confirmDeletePlaylist = pl },
                                        onRemoveSong = { plId, scid -> viewModel.removeSongFromPlaylist(plId, scid) },
                                        onBlacklistSong = { s -> viewModel.blacklistSong(s) },
                                        onPlayTracks = { songs, idx -> viewModel.playAlbumTracks(songs, idx) },
                                        onTogglePlay = { viewModel.playerController.togglePlay() },
                                    )
                                }

                                activeSection == AppSection.SETTINGS -> {
                                    SettingsScreen(
                                        config = config,
                                        albumsByCid = albumsByCid,
                                        songsByCid = songsByCid,
                                        streamCacheBytes = streamCacheBytes,
                                        bottomPaddingDp = miniPlayerSpace,
                                        onUpdateConfig = { viewModel.updateConfig(it) },
                                        onUnblacklistAlbum = { viewModel.unblacklistAlbum(it) },
                                        onUnblacklistSong = { viewModel.unblacklistSong(it) },
                                        onClearBlacklist = { viewModel.clearBlacklist() },
                                        onSyncOfficial = { viewModel.syncCatalog(manual = true) },
                                        onPickExternalFolder = { folderPickerLauncher.launch(null) },
                                        onClearCache = { viewModel.clearStreamCache() },
                                    )
                                }

                                else -> {
                                    AlbumWallScreen(
                                        language = lang,
                                        albums = visibleAlbums,
                                        songsByCid = songsByCid,
                                        showCategoryTag = activeCategory == "all",
                                        categoryColors = config.categoryColors,
                                        hideInstrumental = config.hideInstrumental,
                                        blacklistedSongs = blacklistedSongSet,
                                        downloadedMap = downloadedMap,
                                        bottomPaddingDp = miniPlayerSpace,
                                        onOpenAlbum = { viewModel.openAlbum(it) },
                                        onQuickPlayAlbum = { viewModel.quickPlayAlbum(it) },
                                        onDownloadAlbum = { viewModel.requestDownloadAlbum(it) },
                                        onAddAlbumToPlaylist = { viewModel.openAddAlbumToPlaylist(it) },
                                        onReclassifyAlbum = { cid, cat -> viewModel.reclassifyAlbum(cid, cat) },
                                        onBlacklistAlbum = { viewModel.blacklistAlbum(it) },
                                    )
                                }
                            }
                        }
                    }

                    // Album Detail Overlay Screen
                    AnimatedVisibility(
                        visible = openedAlbum != null,
                        enter = slideInVertically(initialOffsetY = { it / 4 }) + fadeIn(),
                        exit = if (albumDismissedByDrag) {
                            ExitTransition.None
                        } else {
                            slideOutVertically(targetOffsetY = { it / 4 }) + fadeOut()
                        },
                    ) {
                        openedAlbum?.let { alb ->
                            AlbumDetailScreen(
                                language = lang,
                                album = alb,
                                albumDetail = openedAlbumDetail,
                                songsByCid = songsByCid,
                                categoryColors = config.categoryColors,
                                hideInstrumental = config.hideInstrumental,
                                blacklistedSongs = blacklistedSongSet,
                                downloadedMap = downloadedMap,
                                downloadStates = downloadStates,
                                currentSongCid = playbackState.currentTrack?.cid,
                                isPlaying = playbackState.isPlaying,
                                bottomPaddingDp = miniPlayerSpace,
                                onBack = { fromDrag ->
                                    albumDismissedByDrag = fromDrag
                                    viewModel.closeAlbum()
                                },
                                onPlayTrack = { songs, idx -> viewModel.playAlbumTracks(songs, idx) },
                                onTogglePlay = { viewModel.playerController.togglePlay() },
                                onDownloadAlbum = { viewModel.requestDownloadAlbum(it) },
                                onDownloadSingle = { s, aname -> viewModel.downloadSingleSong(s, aname) },
                                onRequestDeleteLocal = { s -> confirmDeleteSong = s },
                                onAddToPlaylist = { cids -> viewModel.openAddToPlaylist(cids) },
                                onBlacklistSong = { s -> viewModel.blacklistSong(s) },
                            )
                        }
                    }

                    // Bottom Mini Player Bar
                    if (playbackState.currentTrack != null && !showFullPlayer) {
                        Box(modifier = Modifier.align(Alignment.BottomCenter)) {
                            MiniPlayerBar(
                                language = lang,
                                state = playbackState,
                                onExpand = {
                                    playerDismissedByDrag = false
                                    viewModel.setFullPlayerVisible(true)
                                },
                                onTogglePlay = { viewModel.playerController.togglePlay() },
                                onSkipPrev = { viewModel.playerController.skipPrev(forcePrevious = true) },
                                onSkipNext = { scope.launch { viewModel.playerController.skipNext(false) } },
                            )
                        }
                    }

                    // Full-Screen Player Overlay (YouTube Music Style)
                    AnimatedVisibility(
                        visible = showFullPlayer && playbackState.currentTrack != null,
                        enter = slideInVertically(initialOffsetY = { it }) + fadeIn(),
                        exit = if (playerDismissedByDrag) {
                            ExitTransition.None
                        } else {
                            slideOutVertically(targetOffsetY = { it }) + fadeOut()
                        },
                    ) {
                        val curCid = playbackState.currentTrack?.cid
                        FullPlayerScreen(
                            language = lang,
                            state = playbackState,
                            repeatMode = PlayMode.fromId(config.playMode),
                            shuffleEnabled = config.shuffleEnabled,
                            isDownloaded = curCid != null && downloadedMap.containsKey(curCid),
                            downloadState = curCid?.let { downloadStates[it] },
                            onCollapse = { fromDrag ->
                                playerDismissedByDrag = fromDrag
                                viewModel.setFullPlayerVisible(false)
                            },
                            onOpenAlbum = { viewModel.openAlbum(it) },
                            onTogglePlay = { viewModel.playerController.togglePlay() },
                            onPrev = { viewModel.playerController.skipPrev(forcePrevious = false) },
                            onPrevSwipe = { viewModel.playerController.skipPrev(forcePrevious = true) },
                            onNext = { scope.launch { viewModel.playerController.skipNext(false) } },
                            onSeek = { ms -> viewModel.playerController.seekTo(ms) },
                            onToggleShuffle = { viewModel.toggleShuffle() },
                            onCycleRepeat = { viewModel.cycleRepeatMode() },
                            onDownloadCurrent = { s, aname -> viewModel.downloadSingleSong(s, aname) },
                            onRequestDeleteLocal = { s -> confirmDeleteSong = s },
                            onAddCurrentToPlaylist = { scid -> viewModel.openAddToPlaylist(listOf(scid)) },
                            onBlacklistSong = { s -> viewModel.blacklistSong(s) },
                        )
                    }

                    // Toast Pill
                    AnimatedVisibility(
                        visible = toastMsg != null,
                        enter = fadeIn(),
                        exit = fadeOut(),
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .navigationBarsPadding()
                            .padding(bottom = (miniPlayerSpace + 18).dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(99.dp))
                                .background(Color(0xEE111827))
                                .border(1.dp, accent.copy(alpha = 0.55f), RoundedCornerShape(99.dp))
                                .padding(horizontal = 16.dp, vertical = 9.dp),
                        ) {
                            Text(
                                text = toastMsg.orEmpty(),
                                color = Color.White,
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.Medium,
                            )
                        }
                    }
                }
            }
        }
    }

    // Instrumental Download Confirmation Dialog
    val prompt = instPrompt
    if (prompt != null) {
        var dontAsk by remember { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { viewModel.dismissInstrumentalPrompt() },
            containerColor = MsrpColors.Elevated,
            title = { Text(Translations.tr(lang, "instModalTitle"), color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = Translations.tr(
                            lang,
                            "instModalBody",
                            mapOf("total" to prompt.songs.size, "inst" to prompt.instCount),
                        ),
                        color = MsrpColors.TextPrimary,
                        fontSize = 13.5.sp,
                    )
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.clickable { dontAsk = !dontAsk },
                    ) {
                        Checkbox(
                            checked = dontAsk,
                            onCheckedChange = { dontAsk = it },
                            colors = CheckboxDefaults.colors(checkedColor = accent),
                        )
                        Text(Translations.tr(lang, "instDontAsk"), color = MsrpColors.TextSecondary, fontSize = 13.sp)
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = { viewModel.confirmInstrumentalDownload(includeInst = true, dontAskAgain = dontAsk) },
                    colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = MaterialTheme.colorScheme.onPrimary),
                ) {
                    Text(Translations.tr(lang, "instIncludeBtn"), fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { viewModel.confirmInstrumentalDownload(includeInst = false, dontAskAgain = dontAsk) }) {
                    Text(Translations.tr(lang, "instSkipBtn"), color = MsrpColors.TextPrimary)
                }
            },
        )
    }

    // Add to Playlist Dialog
    val plCids = addToPlCids
    if (plCids != null) {
        var newPlName by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { viewModel.dismissAddToPlaylist() },
            containerColor = MsrpColors.Elevated,
            title = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.PlaylistAdd, null, tint = accent)
                    Text(Translations.tr(lang, "addToPlaylist"), color = Color.White, fontSize = 16.sp)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = newPlName,
                            onValueChange = { newPlName = it },
                            placeholder = { Text(Translations.tr(lang, "plNameHint"), fontSize = 13.sp) },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        Button(
                            onClick = {
                                if (newPlName.isNotBlank()) {
                                    viewModel.createPlaylist(newPlName.trim(), plCids)
                                    viewModel.dismissAddToPlaylist()
                                }
                            },
                            enabled = newPlName.isNotBlank(),
                            colors = ButtonDefaults.buttonColors(containerColor = accent),
                        ) {
                            Text(Translations.tr(lang, "create"), fontSize = 12.sp)
                        }
                    }

                    for (pl in config.playlists) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(MsrpColors.Card)
                                .clickable {
                                    viewModel.addSongsToPlaylist(pl.id, plCids)
                                    viewModel.dismissAddToPlaylist()
                                }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(pl.name, color = MsrpColors.TextPrimary, fontSize = 13.5.sp)
                            Text("${pl.songCids.size}", color = MsrpColors.TextMuted, fontSize = 12.sp)
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { viewModel.dismissAddToPlaylist() }) {
                    Text(Translations.tr(lang, "close"), color = MsrpColors.TextSecondary)
                }
            },
        )
    }

    // Confirm Delete Local Audio File
    val delSong = confirmDeleteSong
    if (delSong != null) {
        AlertDialog(
            onDismissRequest = { confirmDeleteSong = null },
            containerColor = MsrpColors.Elevated,
            title = { Text(Translations.tr(lang, "deleteConfirmTitle"), color = MsrpColors.DangerSoft) },
            text = {
                Text(
                    text = Translations.tr(lang, "deleteConfirmMsg", mapOf("name" to delSong.name)),
                    color = MsrpColors.TextPrimary,
                    fontSize = 13.5.sp,
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        viewModel.deleteLocalSong(delSong.cid)
                        confirmDeleteSong = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MsrpColors.Danger),
                ) {
                    Text(Translations.tr(lang, "delete"), color = Color.White, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDeleteSong = null }) {
                    Text(Translations.tr(lang, "cancel"), color = MsrpColors.TextSecondary)
                }
            },
        )
    }

    // Confirm Delete Playlist
    val delPl = confirmDeletePlaylist
    if (delPl != null) {
        AlertDialog(
            onDismissRequest = { confirmDeletePlaylist = null },
            containerColor = MsrpColors.Elevated,
            title = { Text(Translations.tr(lang, "deleteConfirmTitle"), color = MsrpColors.DangerSoft) },
            text = {
                Text(
                    text = Translations.tr(lang, "deletePlMsg", mapOf("name" to delPl.name)),
                    color = MsrpColors.TextPrimary,
                    fontSize = 13.5.sp,
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        viewModel.deletePlaylist(delPl.id)
                        confirmDeletePlaylist = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MsrpColors.Danger),
                ) {
                    Text(Translations.tr(lang, "delete"), color = Color.White, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDeletePlaylist = null }) {
                    Text(Translations.tr(lang, "cancel"), color = MsrpColors.TextSecondary)
                }
            },
        )
    }
}
