package com.msrp.player.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.PlaylistAdd
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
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
import com.msrp.player.data.AlbumClassifier
import com.msrp.player.i18n.Translations
import com.msrp.player.model.Album
import com.msrp.player.model.AlbumDetail
import com.msrp.player.model.DownloadStatus
import com.msrp.player.model.DownloadTaskState
import com.msrp.player.model.DownloadedTrack
import com.msrp.player.model.Song
import com.msrp.player.ui.theme.MsrpColors
import com.msrp.player.util.AudioUtils
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.roundToInt

@OptIn(ExperimentalFoundationApi::class, ExperimentalMaterial3Api::class)
@Composable
fun AlbumDetailScreen(
    language: String,
    album: Album,
    albumDetail: AlbumDetail?,
    songsByCid: Map<String, Song>,
    categoryColors: Map<String, String>,
    hideInstrumental: Boolean,
    blacklistedSongs: Set<String>,
    downloadedMap: Map<String, DownloadedTrack>,
    downloadStates: Map<String, DownloadTaskState>,
    currentSongCid: String?,
    isPlaying: Boolean,
    bottomPaddingDp: Int,
    onBack: (fromDrag: Boolean) -> Unit,
    onPlayTrack: (List<Song>, Int) -> Unit,
    onTogglePlay: () -> Unit,
    onDownloadAlbum: (Album) -> Unit,
    onDownloadSingle: (Song, String) -> Unit,
    onRequestDeleteLocal: (Song) -> Unit,
    onAddToPlaylist: (List<String>) -> Unit,
    onBlacklistSong: (Song) -> Unit,
) {
    val accent = MaterialTheme.colorScheme.primary
    val catColor = AudioUtils.parseHexColor(
        categoryColors[album.category]
            ?: AlbumClassifier.DEFAULT_CATEGORY_COLORS[album.category]
            ?: AlbumClassifier.DEFAULT_ACCENT_COLOR,
        accent,
    )

    val allSongs = remember(album, albumDetail, songsByCid) {
        if (albumDetail != null && albumDetail.songs.isNotEmpty()) {
            albumDetail.songs
        } else {
            album.songCids.mapIndexedNotNull { idx, scid ->
                songsByCid[scid]?.copy(trackNumber = idx + 1)
            }
        }
    }
    val nonBlacklisted = remember(allSongs, blacklistedSongs) {
        allSongs.filterNot { it.cid in blacklistedSongs }
    }
    val visibleSongs = remember(nonBlacklisted, hideInstrumental) {
        if (hideInstrumental) nonBlacklisted.filterNot { it.isInstrumental } else nonBlacklisted
    }
    val hiddenInstCount = nonBlacklisted.size - visibleSongs.size
    val downloadedCount = visibleSongs.count { downloadedMap.containsKey(it.cid) }
    val allDownloaded = visibleSongs.isNotEmpty() && downloadedCount >= visibleSongs.size

    var trackMenuSong by remember { mutableStateOf<Song?>(null) }

    val scope = rememberCoroutineScope()
    val density = LocalDensity.current
    val dismissThresholdPx = with(density) { 110.dp.toPx() }
    val dragOffsetY = remember { Animatable(0f) }
    var containerHeightPx by remember { mutableFloatStateOf(0f) }
    var isDismissingByDrag by remember { mutableStateOf(false) }
    val listState = rememberLazyListState()

    Box(
        modifier = Modifier
            .fillMaxSize()
            .onSizeChanged { containerHeightPx = it.height.toFloat() }
            .offset { IntOffset(0, dragOffsetY.value.roundToInt().coerceAtLeast(0)) }
            .background(MsrpColors.Void)
    ) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = (bottomPaddingDp + 24).dp),
        ) {
            // Hero Header with Blurred Backdrop (Swipe downward on intro & above to collapse smoothly)
            item(key = "hero") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .pointerInput(album.cid) {
                            val touchSlop = viewConfiguration.touchSlop
                            awaitEachGesture {
                                val down = awaitFirstDown(requireUnconsumed = false)
                                var draggingDown = false
                                var accumX = 0f
                                var accumY = 0f

                                while (true) {
                                    val event = awaitPointerEvent()
                                    val change = event.changes.firstOrNull { it.id == down.id } ?: break
                                    if (!change.pressed) break
                                    val delta = change.positionChange()
                                    if (!draggingDown) {
                                        accumX += delta.x
                                        accumY += delta.y
                                        // Allow normal upward scroll into track list or horizontal motion
                                        if (accumY < -touchSlop || abs(accumX) > touchSlop) break
                                        val atTop = listState.firstVisibleItemIndex == 0 &&
                                            listState.firstVisibleItemScrollOffset == 0
                                        if (accumY > touchSlop && atTop && !isDismissingByDrag) {
                                            draggingDown = true
                                            change.consume()
                                            scope.launch {
                                                dragOffsetY.snapTo(accumY.coerceAtLeast(0f))
                                            }
                                        }
                                    } else {
                                        change.consume()
                                        scope.launch {
                                            dragOffsetY.snapTo((dragOffsetY.value + delta.y).coerceAtLeast(0f))
                                        }
                                    }
                                }

                                if (draggingDown && !isDismissingByDrag) {
                                    if (dragOffsetY.value >= dismissThresholdPx) {
                                        isDismissingByDrag = true
                                        scope.launch {
                                            val targetY = containerHeightPx.coerceAtLeast(1800f)
                                            dragOffsetY.animateTo(
                                                targetY,
                                                tween(durationMillis = 190, easing = FastOutLinearInEasing),
                                            )
                                            onBack(true)
                                        }
                                    } else {
                                        scope.launch {
                                            dragOffsetY.animateTo(
                                                0f,
                                                spring(stiffness = Spring.StiffnessMediumLow),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                ) {
                    AsyncImage(
                        model = albumDetail?.coverDeUrl?.ifEmpty { album.coverUrl } ?: album.coverUrl,
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .matchParentSize()
                            .blur(26.dp)
                            .alpha(0.32f),
                    )
                    Box(
                        modifier = Modifier
                            .matchParentSize()
                            .background(
                                Brush.verticalGradient(
                                    listOf(Color(0x6606080D), MsrpColors.Void)
                                )
                            )
                    )

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            IconButton(onClick = { onBack(false) }) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                    contentDescription = null,
                                    tint = Color.White,
                                )
                            }
                            IconButton(onClick = { onAddToPlaylist(visibleSongs.map { it.cid }) }) {
                                Icon(
                                    imageVector = Icons.Rounded.PlaylistAdd,
                                    contentDescription = Translations.tr(language, "addToPlaylist"),
                                    tint = MsrpColors.TextPrimary,
                                )
                            }
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 4.dp, bottom = 12.dp),
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            AsyncImage(
                                model = album.coverUrl,
                                contentDescription = album.displayName,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(116.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .border(1.dp, MsrpColors.BorderMid, RoundedCornerShape(12.dp)),
                            )

                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    PillBadge(
                                        text = Translations.categoryLabel(language, album.category),
                                        color = catColor,
                                    )
                                    if (album.isJpExclusive) {
                                        PillBadge(text = "JP", color = MsrpColors.JpCrimson, solid = true)
                                    }
                                    if (hiddenInstCount > 0) {
                                        PillBadge(
                                            text = Translations.tr(language, "hiddenInstPill", mapOf("n" to hiddenInstCount)),
                                            color = MsrpColors.TextSecondary,
                                        )
                                    }
                                }

                                Text(
                                    text = album.displayName,
                                    color = Color.White,
                                    fontSize = 18.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                )

                                Text(
                                    text = "${album.artistes.joinToString(" / ")} · ${Translations.tr(language, "trackCount", mapOf("n" to visibleSongs.size))}",
                                    color = MsrpColors.TextSecondary,
                                    fontSize = 12.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }

                        if (!albumDetail?.intro.isNullOrBlank()) {
                            Text(
                                text = albumDetail!!.intro,
                                color = MsrpColors.TextSecondary,
                                fontSize = 12.sp,
                                lineHeight = 18.sp,
                                maxLines = 4,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(bottom = 12.dp),
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Button(
                                onClick = { if (visibleSongs.isNotEmpty()) onPlayTrack(visibleSongs, 0) },
                                enabled = visibleSongs.isNotEmpty(),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = accent,
                                    contentColor = MaterialTheme.colorScheme.onPrimary,
                                ),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                Icon(Icons.Rounded.PlayArrow, null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(4.dp))
                                Text(
                                    text = Translations.tr(language, "playAll"),
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp,
                                )
                            }

                            OutlinedButton(
                                onClick = { onDownloadAlbum(album) },
                                enabled = !allDownloaded && visibleSongs.isNotEmpty(),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                Icon(
                                    imageVector = if (allDownloaded) Icons.Rounded.Check else Icons.Rounded.Download,
                                    contentDescription = null,
                                    tint = if (allDownloaded) MsrpColors.Emerald else accent,
                                    modifier = Modifier.size(17.dp),
                                )
                                Spacer(Modifier.width(4.dp))
                                Text(
                                    text = if (allDownloaded) {
                                        Translations.tr(language, "albumDownloaded")
                                    } else {
                                        Translations.tr(language, "downloadAlbum")
                                    },
                                    color = if (allDownloaded) MsrpColors.Emerald else MsrpColors.TextPrimary,
                                    fontSize = 12.5.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }
                }
            }

            // Track Rows
            itemsIndexed(visibleSongs, key = { _, s -> s.cid }) { idx, song ->
                val isCurrent = currentSongCid == song.cid
                val local = downloadedMap[song.cid]
                val dl = downloadStates[song.cid]
                val isDownloading = dl?.status == DownloadStatus.QUEUED || dl?.status == DownloadStatus.DOWNLOADING

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 3.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (isCurrent) accent.copy(alpha = 0.14f) else MsrpColors.Card.copy(alpha = 0.65f))
                        .border(
                            0.8.dp,
                            if (isCurrent) accent.copy(alpha = 0.45f) else MsrpColors.BorderSubtle,
                            RoundedCornerShape(10.dp),
                        )
                        .combinedClickable(
                            onClick = {
                                if (isCurrent) onTogglePlay() else onPlayTrack(visibleSongs, idx)
                            },
                            onLongClick = { trackMenuSong = song },
                        )
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(modifier = Modifier.width(26.dp), contentAlignment = Alignment.Center) {
                            if (isCurrent) {
                                Icon(
                                    imageVector = if (isPlaying) Icons.Rounded.GraphicEq else Icons.Rounded.Pause,
                                    contentDescription = null,
                                    tint = accent,
                                    modifier = Modifier.size(18.dp),
                                )
                            } else {
                                Text(
                                    text = (idx + 1).toString().padStart(2, '0'),
                                    color = MsrpColors.TextMuted,
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 12.sp,
                                )
                            }
                        }

                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(
                                    text = song.name,
                                    color = if (isCurrent) accent else MsrpColors.TextPrimary,
                                    fontSize = 14.sp,
                                    fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Medium,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f, fill = false),
                                )
                                if (song.isInstrumental) {
                                    MiniTag("INST", Color(0xFFF59E0B))
                                }
                                if (local != null) {
                                    MiniTag(local.format, MsrpColors.Emerald)
                                }
                            }
                            Text(
                                text = song.artists.joinToString(" / "),
                                color = MsrpColors.TextMuted,
                                fontSize = 11.5.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }

                        if (local != null) {
                            IconButton(
                                onClick = { onRequestDeleteLocal(song) },
                                modifier = Modifier.size(34.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.DeleteOutline,
                                    contentDescription = Translations.tr(language, "deleteLocal"),
                                    tint = MsrpColors.TextMuted,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        } else if (!isDownloading) {
                            IconButton(
                                onClick = { onDownloadSingle(song, album.name) },
                                modifier = Modifier.size(34.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Download,
                                    contentDescription = null,
                                    tint = MsrpColors.TextSecondary,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        }
                    }

                    if (isDownloading) {
                        Spacer(Modifier.height(6.dp))
                        LinearProgressIndicator(
                            progress = { ((dl?.percent ?: 0) / 100f).coerceIn(0.05f, 1f) },
                            color = accent,
                            trackColor = Color.White.copy(alpha = 0.08f),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(3.dp)
                                .clip(RoundedCornerShape(2.dp)),
                        )
                    }
                }
            }
        }
    }

    // Track Long-press Sheet
    val targetSong = trackMenuSong
    if (targetSong != null) {
        val hasLocal = downloadedMap.containsKey(targetSong.cid)
        ModalBottomSheet(
            onDismissRequest = { trackMenuSong = null },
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
                    text = targetSong.name,
                    color = Color.White,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                )
                SheetActionRow(
                    icon = Icons.Rounded.PlaylistAdd,
                    label = Translations.tr(language, "addToPlaylist"),
                    onClick = {
                        trackMenuSong = null
                        onAddToPlaylist(listOf(targetSong.cid))
                    },
                )
                if (!hasLocal) {
                    SheetActionRow(
                        icon = Icons.Rounded.Download,
                        label = Translations.tr(language, "downloadAlbum"),
                        onClick = {
                            trackMenuSong = null
                            onDownloadSingle(targetSong, album.name)
                        },
                    )
                } else {
                    SheetActionRow(
                        icon = Icons.Rounded.DeleteOutline,
                        label = Translations.tr(language, "deleteLocal"),
                        tint = MsrpColors.DangerSoft,
                        onClick = {
                            trackMenuSong = null
                            onRequestDeleteLocal(targetSong)
                        },
                    )
                }
                SheetActionRow(
                    icon = Icons.Rounded.VisibilityOff,
                    label = Translations.tr(language, "blacklistSong"),
                    tint = MsrpColors.DangerSoft,
                    onClick = {
                        trackMenuSong = null
                        onBlacklistSong(targetSong)
                    },
                )
            }
        }
    }
}

@Composable
private fun PillBadge(text: String, color: Color, solid: Boolean = false) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(6.dp))
            .background(if (solid) color else color.copy(alpha = 0.16f))
            .border(0.8.dp, if (solid) color else color.copy(alpha = 0.4f), RoundedCornerShape(6.dp))
            .padding(horizontal = 7.dp, vertical = 2.dp),
    ) {
        Text(
            text = text,
            color = if (solid) Color.White else color,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
        )
    }
}

@Composable
internal fun MiniTag(text: String, color: Color) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(4.dp))
            .background(color.copy(alpha = 0.16f))
            .padding(horizontal = 5.dp, vertical = 1.dp),
    ) {
        Text(
            text = text,
            color = color,
            fontSize = 9.5.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = FontFamily.Monospace,
        )
    }
}
