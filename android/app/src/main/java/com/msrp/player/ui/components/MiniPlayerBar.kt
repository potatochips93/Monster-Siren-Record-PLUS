package com.msrp.player.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.msrp.player.i18n.Translations
import com.msrp.player.player.PlaybackUiState
import com.msrp.player.ui.theme.MsrpColors
import kotlinx.coroutines.launch
import kotlin.math.abs

@Composable
fun MiniPlayerBar(
    language: String,
    state: PlaybackUiState,
    onExpand: () -> Unit,
    onTogglePlay: () -> Unit,
    onSkipPrev: () -> Unit,
    onSkipNext: () -> Unit,
) {
    val track = state.currentTrack ?: return
    val album = state.currentAlbum
    val accent = MaterialTheme.colorScheme.primary
    val progress = if (state.durationMs > 0L) {
        (state.positionMs.toFloat() / state.durationMs.toFloat()).coerceIn(0f, 1f)
    } else 0f

    val scope = rememberCoroutineScope()
    val density = LocalDensity.current
    val swipeThresholdPx = with(density) { 56.dp.toPx() }
    val maxDragPx = with(density) { 120.dp.toPx() }
    val dragX = remember { Animatable(0f) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 10.dp, vertical = 8.dp)
            .clip(RoundedCornerShape(14.dp))
            .background(MsrpColors.GlassSurface)
            .border(1.dp, MsrpColors.BorderMid, RoundedCornerShape(14.dp))
            .pointerInput(track.cid) {
                detectHorizontalDragGestures(
                    onHorizontalDrag = { _, dragAmount ->
                        scope.launch {
                            dragX.snapTo((dragX.value + dragAmount).coerceIn(-maxDragPx, maxDragPx))
                        }
                    },
                    onDragEnd = {
                        val x = dragX.value
                        when {
                            x <= -swipeThresholdPx -> {
                                scope.launch {
                                    dragX.animateTo(-maxDragPx, tween(95))
                                    onSkipNext()
                                    dragX.snapTo(maxDragPx * 0.4f)
                                    dragX.animateTo(0f, spring(stiffness = Spring.StiffnessMediumLow))
                                }
                            }
                            x >= swipeThresholdPx -> {
                                scope.launch {
                                    dragX.animateTo(maxDragPx, tween(95))
                                    onSkipPrev()
                                    dragX.snapTo(-maxDragPx * 0.4f)
                                    dragX.animateTo(0f, spring(stiffness = Spring.StiffnessMediumLow))
                                }
                            }
                            else -> {
                                scope.launch {
                                    dragX.animateTo(0f, spring(stiffness = Spring.StiffnessMediumLow))
                                }
                            }
                        }
                    },
                    onDragCancel = {
                        scope.launch {
                            dragX.animateTo(0f, spring(stiffness = Spring.StiffnessMediumLow))
                        }
                    },
                )
            }
            .clickable { onExpand() }
    ) {
        // Ultra-thin top progress accent line
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(2.dp)
                .background(Color.White.copy(alpha = 0.08f))
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(progress)
                    .height(2.dp)
                    .background(accent)
            )
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .graphicsLayer {
                        translationX = dragX.value
                        alpha = 1f - (abs(dragX.value) / maxDragPx).coerceIn(0f, 0.45f)
                    },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (!album?.coverUrl.isNullOrBlank()) {
                    AsyncImage(
                        model = album!!.coverUrl,
                        contentDescription = track.name,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(MsrpColors.Card),
                    )
                } else {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(MsrpColors.Card),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.Rounded.MusicNote, null, tint = MsrpColors.TextMuted)
                    }
                }

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = track.name,
                        color = MsrpColors.TextPrimary,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    val statusTag = if (state.isLocalPlayback) {
                        "${state.currentFormat} · ${Translations.tr(language, "offlineLocal")}"
                    } else {
                        "${state.currentFormat.ifEmpty { "MSR" }} · ${Translations.tr(language, "streaming")}"
                    }
                    Text(
                        text = "${album?.displayName ?: ""} · $statusTag",
                        color = MsrpColors.TextSecondary,
                        fontSize = 11.5.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(CircleShape)
                    .background(accent.copy(alpha = 0.18f))
                    .clickable { onTogglePlay() },
                contentAlignment = Alignment.Center,
            ) {
                if (state.isLoadingTrack || state.isBuffering) {
                    CircularProgressIndicator(
                        color = accent,
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(18.dp),
                    )
                } else {
                    Icon(
                        imageVector = if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(22.dp),
                    )
                }
            }

            IconButton(
                onClick = onSkipNext,
                modifier = Modifier.size(36.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.SkipNext,
                    contentDescription = null,
                    tint = MsrpColors.TextPrimary,
                    modifier = Modifier.size(22.dp),
                )
            }
        }
    }
}
