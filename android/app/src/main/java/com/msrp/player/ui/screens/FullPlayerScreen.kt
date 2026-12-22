package com.msrp.player.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.PlaylistAdd
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.RepeatOne
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.msrp.player.i18n.Translations
import com.msrp.player.model.Album
import com.msrp.player.model.DownloadStatus
import com.msrp.player.model.DownloadTaskState
import com.msrp.player.model.PlayMode
import com.msrp.player.model.Song
import com.msrp.player.player.PlaybackUiState
import com.msrp.player.ui.theme.MsrpColors
import com.msrp.player.util.AudioUtils
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FullPlayerScreen(
    language: String,
    state: PlaybackUiState,
    repeatMode: PlayMode,
    shuffleEnabled: Boolean,
    isDownloaded: Boolean,
    downloadState: DownloadTaskState?,
    onCollapse: (fromDrag: Boolean) -> Unit,
    onOpenAlbum: (Album) -> Unit,
    onTogglePlay: () -> Unit,
    onPrev: () -> Unit,
    onPrevSwipe: () -> Unit,
    onNext: () -> Unit,
    onSeek: (Long) -> Unit,
    onToggleShuffle: () -> Unit,
    onCycleRepeat: () -> Unit,
    onDownloadCurrent: (Song, String) -> Unit,
    onRequestDeleteLocal: (Song) -> Unit,
    onAddCurrentToPlaylist: (String) -> Unit,
    onBlacklistSong: (Song) -> Unit,
) {
    val track = state.currentTrack ?: return
    val album = state.currentAlbum
    val accent = MaterialTheme.colorScheme.primary

    var showLyricsSheet by remember { mutableStateOf(false) }
    var showMoreMenu by remember { mutableStateOf(false) }
    var isDismissingByDrag by remember { mutableStateOf(false) }
    var containerHeightPx by remember { mutableFloatStateOf(0f) }

    val scope = rememberCoroutineScope()
    val density = LocalDensity.current
    val dismissThresholdPx = with(density) { 120.dp.toPx() }
    val coverSwipeThresholdPx = with(density) { 72.dp.toPx() }
    val coverMaxDragPx = with(density) { 180.dp.toPx() }
    val dragOffsetY = remember { Animatable(0f) }
    val coverOffsetX = remember { Animatable(0f) }

    var isSeeking by remember { mutableStateOf(false) }
    var seekFraction by remember { mutableFloatStateOf(0f) }

    val durationMs = state.durationMs.coerceAtLeast(1L)
    val liveFraction = (state.positionMs.toFloat() / durationMs.toFloat()).coerceIn(0f, 1f)
    val displayFraction = if (isSeeking) seekFraction else liveFraction
    val displayPosMs = if (isSeeking) (seekFraction * durationMs).toLong() else state.positionMs

    val isDownloading =
        downloadState?.status == DownloadStatus.QUEUED || downloadState?.status == DownloadStatus.DOWNLOADING

    BackHandler(enabled = showLyricsSheet) {
        showLyricsSheet = false
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .onSizeChanged { size -> containerHeightPx = size.height.toFloat() }
            .offset { IntOffset(0, dragOffsetY.value.roundToInt().coerceAtLeast(0)) }
            .background(Color(0xFF0A0E17))
            .pointerInput(showLyricsSheet) {
                if (showLyricsSheet) return@pointerInput
                var upDragSum = 0f
                detectVerticalDragGestures(
                    onDragStart = { upDragSum = 0f },
                    onVerticalDrag = { _, dragAmount ->
                        if (isDismissingByDrag) return@detectVerticalDragGestures
                        if (dragAmount < 0f && dragOffsetY.value <= 0f) {
                            upDragSum += dragAmount
                        } else {
                            upDragSum = 0f
                            scope.launch {
                                dragOffsetY.snapTo((dragOffsetY.value + dragAmount).coerceAtLeast(0f))
                            }
                        }
                    },
                    onDragEnd = {
                        if (isDismissingByDrag) return@detectVerticalDragGestures
                        when {
                            dragOffsetY.value >= dismissThresholdPx -> {
                                isDismissingByDrag = true
                                scope.launch {
                                    val targetY = containerHeightPx.coerceAtLeast(1800f)
                                    dragOffsetY.animateTo(
                                        targetY,
                                        tween(durationMillis = 190, easing = FastOutLinearInEasing),
                                    )
                                    onCollapse(true)
                                }
                            }
                            upDragSum < -90f && dragOffsetY.value <= 10f -> {
                                showLyricsSheet = true
                            }
                            else -> {
                                scope.launch {
                                    dragOffsetY.animateTo(
                                        0f,
                                        spring(stiffness = Spring.StiffnessMediumLow),
                                    )
                                }
                            }
                        }
                    },
                    onDragCancel = {
                        if (isDismissingByDrag) return@detectVerticalDragGestures
                        scope.launch {
                            dragOffsetY.animateTo(0f, spring(stiffness = Spring.StiffnessMediumLow))
                        }
                    },
                )
            }
    ) {
        // Atmospheric blurred album art backdrop (YouTube Music dark tinted style)
        if (!album?.coverUrl.isNullOrBlank()) {
            AsyncImage(
                model = album.coverUrl,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxSize()
                    .blur(54.dp)
                    .alpha(0.34f),
            )
        }
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        listOf(
                            Color(0x9E0D131F),
                            Color(0xCC0A0F1A),
                            Color(0xF5070A12),
                        )
                    )
                )
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding(),
        ) {
            // 1. Clean Top Bar: Left collapse chevron + Right overflow menu (no Song/Video toggle)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                IconButton(onClick = { onCollapse(false) }) {
                    Icon(
                        imageVector = Icons.Rounded.KeyboardArrowDown,
                        contentDescription = Translations.tr(language, "close"),
                        tint = Color.White,
                        modifier = Modifier.size(30.dp),
                    )
                }

                IconButton(onClick = { showMoreMenu = true }) {
                    Icon(
                        imageVector = Icons.Rounded.MoreVert,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(24.dp),
                    )
                }
            }

            // Main Content Column
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp),
                verticalArrangement = Arrangement.SpaceEvenly,
            ) {
                // 2. Prominent 1:1 Rounded Square Cover Art (Swipe Left = Next, Swipe Right = Prev)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(1f)
                        .pointerInput(track.cid) {
                            detectHorizontalDragGestures(
                                onHorizontalDrag = { _, dragAmount ->
                                    scope.launch {
                                        coverOffsetX.snapTo(
                                            (coverOffsetX.value + dragAmount).coerceIn(-coverMaxDragPx, coverMaxDragPx)
                                        )
                                    }
                                },
                                onDragEnd = {
                                    val x = coverOffsetX.value
                                    when {
                                        x <= -coverSwipeThresholdPx -> {
                                            scope.launch {
                                                coverOffsetX.animateTo(-coverMaxDragPx, tween(110))
                                                onNext()
                                                coverOffsetX.snapTo(coverMaxDragPx * 0.45f)
                                                coverOffsetX.animateTo(0f, spring(stiffness = Spring.StiffnessMediumLow))
                                            }
                                        }
                                        x >= coverSwipeThresholdPx -> {
                                            scope.launch {
                                                coverOffsetX.animateTo(coverMaxDragPx, tween(110))
                                                onPrevSwipe()
                                                coverOffsetX.snapTo(-coverMaxDragPx * 0.45f)
                                                coverOffsetX.animateTo(0f, spring(stiffness = Spring.StiffnessMediumLow))
                                            }
                                        }
                                        else -> {
                                            scope.launch {
                                                coverOffsetX.animateTo(0f, spring(stiffness = Spring.StiffnessMediumLow))
                                            }
                                        }
                                    }
                                },
                                onDragCancel = {
                                    scope.launch {
                                        coverOffsetX.animateTo(0f, spring(stiffness = Spring.StiffnessMediumLow))
                                    }
                                },
                            )
                        }
                        .graphicsLayer {
                            translationX = coverOffsetX.value
                            val frac = (abs(coverOffsetX.value) / coverMaxDragPx).coerceIn(0f, 1f)
                            alpha = 1f - frac * 0.35f
                            val sc = 1f - frac * 0.04f
                            scaleX = sc
                            scaleY = sc
                        }
                        .clip(RoundedCornerShape(12.dp))
                        .background(MsrpColors.Card),
                ) {
                    AsyncImage(
                        model = album?.coverUrl,
                        contentDescription = track.name,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                }

                // 3. Left-Aligned Title, Artist & Action Pills (Only Save + Download kept)
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(
                            text = track.name,
                            color = Color.White,
                            fontSize = 24.sp,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = track.artists.joinToString("、"),
                            color = Color.White.copy(alpha = 0.68f),
                            fontSize = 14.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.clickable(enabled = album != null) {
                                album?.let {
                                    onCollapse(false)
                                    onOpenAlbum(it)
                                }
                            },
                        )
                    }

                    // Frosted Pill Actions Row: Save (Playlist) + Download + subtle quality tag
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        // Save to Playlist Pill
                        Row(
                            modifier = Modifier
                                .height(38.dp)
                                .clip(RoundedCornerShape(99.dp))
                                .background(Color.White.copy(alpha = 0.11f))
                                .clickable { onAddCurrentToPlaylist(track.cid) }
                                .padding(horizontal = 16.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.PlaylistAdd,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(19.dp),
                            )
                            Text(
                                text = Translations.tr(language, "saveBtn"),
                                color = Color.White,
                                fontSize = 13.5.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }

                        // Download / Offline Pill
                        Row(
                            modifier = Modifier
                                .height(38.dp)
                                .clip(RoundedCornerShape(99.dp))
                                .background(
                                    if (isDownloaded) MsrpColors.Emerald.copy(alpha = 0.20f)
                                    else Color.White.copy(alpha = 0.11f)
                                )
                                .clickable(enabled = !isDownloaded && !isDownloading) {
                                    onDownloadCurrent(track, album?.name ?: track.albumCid)
                                }
                                .padding(horizontal = 16.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            when {
                                isDownloading -> {
                                    CircularProgressIndicator(
                                        color = Color.White,
                                        strokeWidth = 2.dp,
                                        modifier = Modifier.size(15.dp),
                                    )
                                    Text(
                                        text = "${downloadState?.percent ?: 0}%",
                                        color = Color.White,
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                                isDownloaded -> {
                                    Icon(
                                        imageVector = Icons.Rounded.Check,
                                        contentDescription = null,
                                        tint = MsrpColors.Emerald,
                                        modifier = Modifier.size(18.dp),
                                    )
                                    Text(
                                        text = Translations.tr(language, "offlineLocal"),
                                        color = MsrpColors.Emerald,
                                        fontSize = 13.5.sp,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                                else -> {
                                    Icon(
                                        imageVector = Icons.Rounded.Download,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(18.dp),
                                    )
                                    Text(
                                        text = Translations.tr(language, "downloadBtn"),
                                        color = Color.White,
                                        fontSize = 13.5.sp,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                            }
                        }

                        Spacer(Modifier.weight(1f))

                        // Subtle lossless format indicator
                        if (state.currentFormat.isNotBlank()) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(Color.White.copy(alpha = 0.08f))
                                    .padding(horizontal = 7.dp, vertical = 3.dp),
                            ) {
                                Text(
                                    text = state.currentFormat,
                                    color = Color.White.copy(alpha = 0.72f),
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 10.5.sp,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    }
                }

                // 4. Sleek Thin White Seek Bar & Timestamps
                Column(modifier = Modifier.fillMaxWidth()) {
                    YtMusicScrubber(
                        fraction = displayFraction,
                        onScrubStartOrChange = { frac ->
                            isSeeking = true
                            seekFraction = frac
                        },
                        onScrubEnd = { frac ->
                            onSeek((frac * durationMs).toLong())
                            isSeeking = false
                        },
                    )
                    Spacer(Modifier.height(4.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = formatYtTime(displayPosMs),
                            color = Color.White.copy(alpha = 0.66f),
                            fontFamily = FontFamily.Monospace,
                            fontSize = 12.sp,
                        )
                        Text(
                            text = formatYtTime(state.durationMs),
                            color = Color.White.copy(alpha = 0.66f),
                            fontFamily = FontFamily.Monospace,
                            fontSize = 12.sp,
                        )
                    }
                }

                // 5. Classic 5-Button Playback Row: Shuffle | Prev | Big White Play Circle | Next | Repeat
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    // Left: Shuffle
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .clip(CircleShape)
                            .clickable { onToggleShuffle() }
                            .padding(10.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Shuffle,
                            contentDescription = null,
                            tint = if (shuffleEnabled) Color.White else Color.White.copy(alpha = 0.45f),
                            modifier = Modifier.size(24.dp),
                        )
                        Spacer(Modifier.height(3.dp))
                        Box(
                            modifier = Modifier
                                .size(4.dp)
                                .clip(CircleShape)
                                .background(if (shuffleEnabled) Color.White else Color.Transparent)
                        )
                    }

                    // Prev
                    IconButton(onClick = onPrev, modifier = Modifier.size(50.dp)) {
                        Icon(
                            imageVector = Icons.Rounded.SkipPrevious,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(36.dp),
                        )
                    }

                    // Big Solid White Circle Play/Pause FAB (iconic YouTube Music button)
                    Box(
                        modifier = Modifier
                            .size(72.dp)
                            .clip(CircleShape)
                            .background(Color.White)
                            .clickable { onTogglePlay() },
                        contentAlignment = Alignment.Center,
                    ) {
                        if (state.isLoadingTrack || state.isBuffering) {
                            CircularProgressIndicator(
                                color = Color(0xFF0A0E17),
                                strokeWidth = 2.6.dp,
                                modifier = Modifier.size(28.dp),
                            )
                        } else {
                            Icon(
                                imageVector = if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                contentDescription = null,
                                tint = Color(0xFF0A0E17),
                                modifier = Modifier.size(38.dp),
                            )
                        }
                    }

                    // Next
                    IconButton(onClick = onNext, modifier = Modifier.size(50.dp)) {
                        Icon(
                            imageVector = Icons.Rounded.SkipNext,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(36.dp),
                        )
                    }

                    // Right: Repeat (Off -> Loop All -> Loop One)
                    val repeatActive = repeatMode == PlayMode.LOOP_ALL || repeatMode == PlayMode.LOOP_ONE
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .clip(CircleShape)
                            .clickable { onCycleRepeat() }
                            .padding(10.dp),
                    ) {
                        Icon(
                            imageVector = if (repeatMode == PlayMode.LOOP_ONE) Icons.Rounded.RepeatOne else Icons.Rounded.Repeat,
                            contentDescription = null,
                            tint = if (repeatActive) Color.White else Color.White.copy(alpha = 0.45f),
                            modifier = Modifier.size(24.dp),
                        )
                        Spacer(Modifier.height(3.dp))
                        Box(
                            modifier = Modifier
                                .size(4.dp)
                                .clip(CircleShape)
                                .background(if (repeatActive) Color.White else Color.Transparent)
                        )
                    }
                }
            }

            // 6. Bottom Centered "歌詞" Trigger ONLY (Up Next & Related removed per user's markup)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .pointerInput(Unit) {
                        var dragSum = 0f
                        detectVerticalDragGestures(
                            onDragStart = { dragSum = 0f },
                            onVerticalDrag = { _, dragAmount -> dragSum += dragAmount },
                            onDragEnd = { if (dragSum < -40f) showLyricsSheet = true },
                        )
                    }
                    .clickable { showLyricsSheet = true }
                    .padding(top = 8.dp, bottom = 14.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = Translations.tr(language, "lyricsTab"),
                    color = Color.White.copy(alpha = 0.80f),
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 1.sp,
                )
            }
        }

        // Slide-Up YouTube Music Style Synchronized Lyrics Overlay
        AnimatedVisibility(
            visible = showLyricsSheet,
            enter = slideInVertically(initialOffsetY = { it }) + fadeIn(),
            exit = slideOutVertically(targetOffsetY = { it }) + fadeOut(),
        ) {
            YtMusicLyricsSheet(
                language = language,
                state = state,
                accent = accent,
                onTogglePlay = onTogglePlay,
                onSeek = onSeek,
                onDismiss = { showLyricsSheet = false },
            )
        }
    }

    // Top-right ⋮ Overflow Menu Sheet
    if (showMoreMenu) {
        ModalBottomSheet(
            onDismissRequest = { showMoreMenu = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MsrpColors.Elevated,
            contentColor = MsrpColors.TextPrimary,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 6.dp)
                    .padding(bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    text = track.name,
                    color = Color.White,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                )
                if (album != null) {
                    SheetActionRow(
                        icon = Icons.Rounded.Album,
                        label = Translations.tr(language, "goToAlbum"),
                        onClick = {
                            showMoreMenu = false
                            onCollapse(false)
                            onOpenAlbum(album)
                        },
                    )
                }
                SheetActionRow(
                    icon = Icons.AutoMirrored.Rounded.PlaylistAdd,
                    label = Translations.tr(language, "addToPlaylist"),
                    onClick = {
                        showMoreMenu = false
                        onAddCurrentToPlaylist(track.cid)
                    },
                )
                if (!isDownloaded && !isDownloading) {
                    SheetActionRow(
                        icon = Icons.Rounded.Download,
                        label = Translations.tr(language, "downloadBtn"),
                        onClick = {
                            showMoreMenu = false
                            onDownloadCurrent(track, album?.name ?: track.albumCid)
                        },
                    )
                } else if (isDownloaded) {
                    SheetActionRow(
                        icon = Icons.Rounded.DeleteOutline,
                        label = Translations.tr(language, "deleteLocal"),
                        tint = MsrpColors.DangerSoft,
                        onClick = {
                            showMoreMenu = false
                            onRequestDeleteLocal(track)
                        },
                    )
                }
                HorizontalDivider(color = MsrpColors.BorderSubtle, modifier = Modifier.padding(vertical = 4.dp))
                SheetActionRow(
                    icon = Icons.Rounded.VisibilityOff,
                    label = Translations.tr(language, "blacklistSong"),
                    tint = MsrpColors.DangerSoft,
                    onClick = {
                        showMoreMenu = false
                        onBlacklistSong(track)
                    },
                )
            }
        }
    }
}

@Composable
private fun YtMusicScrubber(
    fraction: Float,
    onScrubStartOrChange: (Float) -> Unit,
    onScrubEnd: (Float) -> Unit,
) {
    var localFrac by remember { mutableFloatStateOf(fraction) }
    var dragging by remember { mutableStateOf(false) }
    val drawnFrac = if (dragging) localFrac else fraction

    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(26.dp)
            .pointerInput(Unit) {
                detectTapGestures { offset ->
                    val f = (offset.x / size.width).coerceIn(0f, 1f)
                    onScrubStartOrChange(f)
                    onScrubEnd(f)
                }
            }
            .pointerInput(Unit) {
                detectHorizontalDragGestures(
                    onDragStart = { offset ->
                        dragging = true
                        localFrac = (offset.x / size.width).coerceIn(0f, 1f)
                        onScrubStartOrChange(localFrac)
                    },
                    onHorizontalDrag = { change, _ ->
                        change.consume()
                        localFrac = (change.position.x / size.width).coerceIn(0f, 1f)
                        onScrubStartOrChange(localFrac)
                    },
                    onDragEnd = {
                        dragging = false
                        onScrubEnd(localFrac)
                    },
                    onDragCancel = {
                        dragging = false
                        onScrubEnd(localFrac)
                    },
                )
            }
    ) {
        val cy = size.height / 2f
        val strokePx = 2.5.dp.toPx()
        val thumbRadius = if (dragging) 7.5.dp.toPx() else 6.dp.toPx()
        val activeX = (drawnFrac * size.width).coerceIn(0f, size.width)

        // Inactive rail
        drawLine(
            color = Color.White.copy(alpha = 0.24f),
            start = Offset(0f, cy),
            end = Offset(size.width, cy),
            strokeWidth = strokePx,
            cap = StrokeCap.Round,
        )
        // Active crisp white progress
        if (activeX > 0f) {
            drawLine(
                color = Color.White,
                start = Offset(0f, cy),
                end = Offset(activeX, cy),
                strokeWidth = strokePx,
                cap = StrokeCap.Round,
            )
        }
        // Crisp white thumb dot
        drawCircle(
            color = Color.White,
            radius = thumbRadius,
            center = Offset(activeX, cy),
        )
    }
}

@Composable
private fun YtMusicLyricsSheet(
    language: String,
    state: PlaybackUiState,
    accent: Color,
    onTogglePlay: () -> Unit,
    onSeek: (Long) -> Unit,
    onDismiss: () -> Unit,
) {
    val track = state.currentTrack ?: return
    val album = state.currentAlbum
    val listState = rememberLazyListState()
    var didInitialSnap by remember(track.cid) { mutableStateOf(false) }

    LaunchedEffect(state.activeLyricIndex, state.lyrics.size) {
        val idx = state.activeLyricIndex
        if (idx >= 0 && idx < state.lyrics.size) {
            val target = (idx - 2).coerceAtLeast(0)
            if (!didInitialSnap) {
                listState.scrollToItem(target)
                didInitialSnap = true
            } else {
                listState.animateScrollToItem(target)
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xF60A0E17))
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        // Mini header inside Lyrics Sheet (matching YouTube Music's top bar when lyrics are open)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .pointerInput(Unit) {
                    var dragSum = 0f
                    detectVerticalDragGestures(
                        onDragStart = { dragSum = 0f },
                        onVerticalDrag = { _, dragAmount -> dragSum += dragAmount },
                        onDragEnd = { if (dragSum > 70f) onDismiss() },
                    )
                }
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            AsyncImage(
                model = album?.coverUrl,
                contentDescription = track.name,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(MsrpColors.Card),
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = track.name,
                    color = Color.White,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = track.artists.joinToString("、"),
                    color = Color.White.copy(alpha = 0.65f),
                    fontSize = 12.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            IconButton(onClick = onTogglePlay) {
                Icon(
                    imageVector = if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                    contentDescription = null,
                    tint = Color.White,
                    modifier = Modifier.size(26.dp),
                )
            }
            IconButton(onClick = onDismiss) {
                Icon(
                    imageVector = Icons.Rounded.KeyboardArrowDown,
                    contentDescription = Translations.tr(language, "close"),
                    tint = Color.White,
                    modifier = Modifier.size(28.dp),
                )
            }
        }

        // Centered "歌詞" indicator bar
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 6.dp),
            contentAlignment = Alignment.Center,
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    text = Translations.tr(language, "lyricsTab"),
                    color = Color.White,
                    fontSize = 13.5.sp,
                    fontWeight = FontWeight.Bold,
                )
                Spacer(Modifier.height(6.dp))
                Box(
                    modifier = Modifier
                        .width(44.dp)
                        .height(2.dp)
                        .background(accent)
                )
            }
        }
        HorizontalDivider(color = Color.White.copy(alpha = 0.08f))

        if (state.lyrics.isEmpty()) {
            Box(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = Translations.tr(language, "noLyrics"),
                    color = MsrpColors.TextMuted,
                    fontSize = 15.sp,
                )
            }
        } else {
            LazyColumn(
                state = listState,
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = 24.dp, vertical = 64.dp),
                verticalArrangement = Arrangement.spacedBy(20.dp),
            ) {
                itemsIndexed(state.lyrics) { i, line ->
                    val active = i == state.activeLyricIndex
                    Text(
                        text = line.text,
                        color = if (active) Color.White else Color.White.copy(alpha = 0.42f),
                        fontSize = if (active) 22.sp else 17.sp,
                        fontWeight = if (active) FontWeight.ExtraBold else FontWeight.SemiBold,
                        lineHeight = if (active) 30.sp else 24.sp,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .clickable { onSeek((line.timeSec * 1000.0).toLong()) }
                            .padding(vertical = 3.dp),
                    )
                }
            }
        }
    }
}

private fun formatYtTime(ms: Long): String {
    if (ms <= 0L) return "0:00"
    val totalSec = ms / 1000L
    val m = totalSec / 60L
    val s = totalSec % 60L
    return "$m:${s.toString().padStart(2, '0')}"
}
