package com.msrp.player.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.PlaylistAdd
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.msrp.player.data.AlbumClassifier
import com.msrp.player.i18n.Translations
import com.msrp.player.model.Album
import com.msrp.player.model.DownloadedTrack
import com.msrp.player.model.Song
import com.msrp.player.ui.theme.MsrpColors
import com.msrp.player.util.AudioUtils
import kotlinx.coroutines.delay

/** Plays once per cold app start so scrolling & switching categories afterwards stay instant. */
private var hasPlayedColdStartAnimation = false
private val ColdStartRowEasing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

@OptIn(ExperimentalFoundationApi::class, ExperimentalMaterial3Api::class)
@Composable
fun AlbumWallScreen(
    language: String,
    albums: List<Album>,
    songsByCid: Map<String, Song>,
    showCategoryTag: Boolean,
    categoryColors: Map<String, String>,
    hideInstrumental: Boolean,
    blacklistedSongs: Set<String>,
    downloadedMap: Map<String, DownloadedTrack>,
    bottomPaddingDp: Int,
    onOpenAlbum: (Album) -> Unit,
    onQuickPlayAlbum: (Album) -> Unit,
    onDownloadAlbum: (Album) -> Unit,
    onAddAlbumToPlaylist: (Album) -> Unit,
    onReclassifyAlbum: (String, String?) -> Unit,
    onBlacklistAlbum: (Album) -> Unit,
) {
    var menuAlbum by remember { mutableStateOf<Album?>(null) }

    if (albums.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(
                text = Translations.tr(language, "emptyCategory"),
                color = MsrpColors.TextMuted,
                fontSize = 14.sp,
            )
        }
        return
    }

    // Cold-start 3-by-3 staggered row rising animation (plays once per process launch)
    val shouldAnimateColdStart = remember { !hasPlayedColdStartAnimation }
    val riseDistancePx = with(LocalDensity.current) { 58.dp.toPx() }
    LaunchedEffect(shouldAnimateColdStart) {
        if (shouldAnimateColdStart) {
            delay(750L)
            hasPlayedColdStartAnimation = true
        }
    }

    // Fixed 3 albums per row as requested (clean, uniform one-handed browsing)
    LazyVerticalGrid(
        columns = GridCells.Fixed(3),
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = 10.dp,
            end = 10.dp,
            top = 6.dp,
            bottom = (bottomPaddingDp + 20).dp,
        ),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        itemsIndexed(albums, key = { _, it -> it.cid }) { index, album ->
            val rowIndex = index / 3
            val animateThisTile = shouldAnimateColdStart && rowIndex < 7
            val entryProgress = remember(album.cid) { Animatable(if (animateThisTile) 0f else 1f) }
            if (animateThisTile) {
                LaunchedEffect(album.cid) {
                    delay(rowIndex * 75L)
                    entryProgress.animateTo(
                        targetValue = 1f,
                        animationSpec = tween(durationMillis = 360, easing = ColdStartRowEasing),
                    )
                }
            }

            val visibleSongCids = album.songCids.filter { scid ->
                scid !in blacklistedSongs && !(hideInstrumental && (songsByCid[scid]?.isInstrumental == true))
            }
            val total = visibleSongCids.size
            val dlCount = visibleSongCids.count { downloadedMap.containsKey(it) }
            val catHex = categoryColors[album.category]
                ?: AlbumClassifier.DEFAULT_CATEGORY_COLORS[album.category]
                ?: AlbumClassifier.DEFAULT_ACCENT_COLOR
            val catColor = AudioUtils.parseHexColor(catHex)

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .graphicsLayer {
                        val p = entryProgress.value
                        if (p < 0.999f) {
                            alpha = p
                            translationY = (1f - p) * riseDistancePx
                            val sc = 0.93f + 0.07f * p
                            scaleX = sc
                            scaleY = sc
                        }
                    }
                    .clip(RoundedCornerShape(10.dp))
                    .combinedClickable(
                        onClick = { onOpenAlbum(album) },
                        onLongClick = { menuAlbum = album },
                    ),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(MsrpColors.Card)
                        .border(0.8.dp, MsrpColors.BorderSubtle, RoundedCornerShape(10.dp)),
                ) {
                    AsyncImage(
                        model = album.coverUrl,
                        contentDescription = album.displayName,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )

                    // JP Exclusive badge (top-left)
                    if (album.isJpExclusive) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopStart)
                                .padding(5.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .background(MsrpColors.JpCrimson.copy(alpha = 0.92f))
                                .padding(horizontal = 5.dp, vertical = 1.dp),
                        ) {
                            Text(
                                text = "JP",
                                color = Color.White,
                                fontSize = 9.sp,
                                fontWeight = FontWeight.ExtraBold,
                            )
                        }
                    }

                    // Offline badge (top-right)
                    if (dlCount > 0) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(5.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .background(
                                    if (total > 0 && dlCount >= total) MsrpColors.Emerald.copy(alpha = 0.9f)
                                    else Color(0xCC0D121D)
                                )
                                .padding(horizontal = 4.dp, vertical = 1.5.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(2.dp),
                            ) {
                                if (total > 0 && dlCount >= total) {
                                    Icon(
                                        imageVector = Icons.Rounded.Check,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(10.dp),
                                    )
                                }
                                Text(
                                    text = if (total > 0 && dlCount >= total) "$dlCount" else "$dlCount/$total",
                                    color = Color.White,
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    }

                    // YouTube Music-style Quick Play button (bottom-right of cover)
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .padding(5.dp)
                            .size(30.dp)
                            .clip(CircleShape)
                            .background(Color(0xB8080B12))
                            .border(0.8.dp, Color.White.copy(alpha = 0.25f), CircleShape)
                            .clickable { onQuickPlayAlbum(album) },
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.PlayArrow,
                            contentDescription = Translations.tr(language, "quickPlay"),
                            tint = Color.White,
                            modifier = Modifier.size(19.dp),
                        )
                    }
                }

                Spacer(Modifier.height(5.dp))

                Text(
                    text = album.displayName,
                    color = MsrpColors.TextPrimary,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 2.dp),
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 2.dp, vertical = 1.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    if (showCategoryTag) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(6.dp)
                                    .clip(CircleShape)
                                    .background(catColor)
                            )
                            Text(
                                text = Translations.categoryLabel(language, album.category),
                                color = MsrpColors.TextSecondary,
                                fontSize = 10.sp,
                                maxLines = 1,
                            )
                        }
                    } else {
                        Text(
                            text = Translations.tr(language, "trackCount", mapOf("n" to total)),
                            color = MsrpColors.TextMuted,
                            fontSize = 10.sp,
                        )
                    }
                }
            }
        }
    }

    // Long-press Album Action Sheet
    val target = menuAlbum
    if (target != null) {
        ModalBottomSheet(
            onDismissRequest = { menuAlbum = null },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MsrpColors.Elevated,
            contentColor = MsrpColors.TextPrimary,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 6.dp)
                    .padding(bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.padding(bottom = 8.dp),
                ) {
                    AsyncImage(
                        model = target.coverUrl,
                        contentDescription = target.displayName,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .size(48.dp)
                            .clip(RoundedCornerShape(8.dp)),
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = target.displayName,
                            color = Color.White,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = "${Translations.categoryLabel(language, target.category)} · ${Translations.tr(language, "trackCount", mapOf("n" to target.songCount))}",
                            color = MsrpColors.TextSecondary,
                            fontSize = 12.sp,
                        )
                    }
                }

                SheetActionRow(
                    icon = Icons.Rounded.PlayArrow,
                    label = Translations.tr(language, "quickPlay"),
                    tint = MaterialTheme.colorScheme.primary,
                    onClick = {
                        menuAlbum = null
                        onQuickPlayAlbum(target)
                    },
                )
                SheetActionRow(
                    icon = Icons.Rounded.Download,
                    label = Translations.tr(language, "downloadAlbum"),
                    onClick = {
                        menuAlbum = null
                        onDownloadAlbum(target)
                    },
                )
                SheetActionRow(
                    icon = Icons.Rounded.PlaylistAdd,
                    label = Translations.tr(language, "addToPlaylist"),
                    onClick = {
                        menuAlbum = null
                        onAddAlbumToPlaylist(target)
                    },
                )

                HorizontalDivider(color = MsrpColors.BorderSubtle, modifier = Modifier.padding(vertical = 4.dp))

                Text(
                    text = Translations.tr(language, "reclassify"),
                    color = MsrpColors.TextMuted,
                    fontSize = 11.5.sp,
                    modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp),
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    for (catId in AlbumClassifier.EDITABLE_CATEGORY_IDS) {
                        val c = AudioUtils.parseHexColor(
                            categoryColors[catId] ?: AlbumClassifier.DEFAULT_CATEGORY_COLORS[catId] ?: "#0099db"
                        )
                        val selected = target.category == catId
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (selected) c.copy(alpha = 0.28f) else MsrpColors.Card)
                                .border(
                                    1.dp,
                                    if (selected) c else MsrpColors.BorderSubtle,
                                    RoundedCornerShape(8.dp),
                                )
                                .clickable {
                                    onReclassifyAlbum(target.cid, catId)
                                    menuAlbum = null
                                }
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = Translations.categoryLabel(language, catId),
                                color = if (selected) Color.White else MsrpColors.TextSecondary,
                                fontSize = 10.5.sp,
                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }

                if (target.isManualCategory) {
                    SheetActionRow(
                        icon = Icons.Rounded.Refresh,
                        label = Translations.tr(language, "resetAutoCat"),
                        tint = MsrpColors.TextSecondary,
                        onClick = {
                            onReclassifyAlbum(target.cid, "auto")
                            menuAlbum = null
                        },
                    )
                }

                HorizontalDivider(color = MsrpColors.BorderSubtle, modifier = Modifier.padding(vertical = 4.dp))

                SheetActionRow(
                    icon = Icons.Rounded.VisibilityOff,
                    label = Translations.tr(language, "blacklistAlbum"),
                    tint = MsrpColors.DangerSoft,
                    onClick = {
                        menuAlbum = null
                        onBlacklistAlbum(target)
                    },
                )
            }
        }
    }
}

@Composable
internal fun SheetActionRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    tint: Color = MsrpColors.TextPrimary,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .clickable { onClick() }
            .padding(horizontal = 10.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(imageVector = icon, contentDescription = null, tint = tint, modifier = Modifier.size(20.dp))
        Text(text = label, color = tint, fontSize = 14.sp, fontWeight = FontWeight.Medium)
    }
}
