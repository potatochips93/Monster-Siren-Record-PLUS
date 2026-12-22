package com.msrp.player.ui.screens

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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.RemoveCircleOutline
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.msrp.player.i18n.Translations
import com.msrp.player.model.Album
import com.msrp.player.model.DownloadedTrack
import com.msrp.player.model.Playlist
import com.msrp.player.model.Song
import com.msrp.player.ui.theme.MsrpColors

@OptIn(ExperimentalFoundationApi::class, ExperimentalMaterial3Api::class)
@Composable
fun PlaylistsScreen(
    language: String,
    playlists: List<Playlist>,
    songsByCid: Map<String, Song>,
    albumsByCid: Map<String, Album>,
    blacklistedAlbums: Set<String>,
    blacklistedSongs: Set<String>,
    downloadedMap: Map<String, DownloadedTrack>,
    currentSongCid: String?,
    bottomPaddingDp: Int,
    onCreatePlaylist: (String) -> Unit,
    onRenamePlaylist: (String, String) -> Unit,
    onRequestDeletePlaylist: (Playlist) -> Unit,
    onRemoveSong: (String, String) -> Unit,
    onBlacklistSong: (Song) -> Unit,
    onPlayTracks: (List<Song>, Int) -> Unit,
    onTogglePlay: () -> Unit,
) {
    val accent = MaterialTheme.colorScheme.primary
    var selectedId by remember(playlists) { mutableStateOf(playlists.firstOrNull()?.id) }
    val activePl = playlists.find { it.id == selectedId } ?: playlists.firstOrNull()

    var showCreateDialog by remember { mutableStateOf(false) }
    var renameTarget by remember { mutableStateOf<Playlist?>(null) }
    var trackMenuSong by remember { mutableStateOf<Song?>(null) }

    Column(modifier = Modifier.fillMaxSize()) {
        // Horizontal playlist chips + Create button
        LazyRow(
            modifier = Modifier.fillMaxWidth(),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            item(key = "create_btn") {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(accent.copy(alpha = 0.2f))
                        .border(1.dp, accent.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
                        .clickable { showCreateDialog = true }
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Icon(Icons.Rounded.Add, null, tint = Color.White, modifier = Modifier.size(16.dp))
                        Text(Translations.tr(language, "create"), color = Color.White, fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }

            items(playlists, key = { it.id }) { pl ->
                val sel = pl.id == activePl?.id
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (sel) accent else MsrpColors.Card)
                        .border(1.dp, if (sel) accent else MsrpColors.BorderSubtle, RoundedCornerShape(10.dp))
                        .clickable { selectedId = pl.id }
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                ) {
                    Text(
                        text = "${pl.name} (${pl.songCids.size})",
                        color = if (sel) MaterialTheme.colorScheme.onPrimary else MsrpColors.TextPrimary,
                        fontSize = 12.5.sp,
                        fontWeight = if (sel) FontWeight.Bold else FontWeight.Medium,
                    )
                }
            }
        }

        if (activePl == null) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text(
                    text = Translations.tr(language, "plEmpty"),
                    color = MsrpColors.TextMuted,
                    fontSize = 14.sp,
                )
            }
        } else {
            val tracks = remember(activePl, songsByCid, blacklistedAlbums, blacklistedSongs) {
                activePl.songCids.mapNotNull { cid ->
                    val s = songsByCid[cid] ?: return@mapNotNull null
                    if (s.cid in blacklistedSongs || s.albumCid in blacklistedAlbums) null else s
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Button(
                    onClick = { if (tracks.isNotEmpty()) onPlayTracks(tracks, 0) },
                    enabled = tracks.isNotEmpty(),
                    colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = MaterialTheme.colorScheme.onPrimary),
                    shape = RoundedCornerShape(10.dp),
                ) {
                    Icon(Icons.Rounded.PlayArrow, null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(Translations.tr(language, "playAll"), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }

                Row {
                    IconButton(onClick = { renameTarget = activePl }) {
                        Icon(Icons.Rounded.Edit, null, tint = MsrpColors.TextSecondary, modifier = Modifier.size(19.dp))
                    }
                    IconButton(onClick = { onRequestDeletePlaylist(activePl) }) {
                        Icon(Icons.Rounded.DeleteOutline, null, tint = MsrpColors.DangerSoft, modifier = Modifier.size(20.dp))
                    }
                }
            }

            if (tracks.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                    Text(Translations.tr(language, "plEmptyTracks"), color = MsrpColors.TextMuted, fontSize = 13.5.sp)
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 12.dp, end = 12.dp, bottom = (bottomPaddingDp + 24).dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    itemsIndexed(tracks, key = { _, s -> s.cid }) { idx, song ->
                        val album = albumsByCid[song.albumCid]
                        val isCurrent = currentSongCid == song.cid
                        val local = downloadedMap[song.cid]

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (isCurrent) accent.copy(alpha = 0.14f) else MsrpColors.Card.copy(alpha = 0.7f))
                                .border(
                                    0.8.dp,
                                    if (isCurrent) accent.copy(alpha = 0.45f) else MsrpColors.BorderSubtle,
                                    RoundedCornerShape(10.dp),
                                )
                                .combinedClickable(
                                    onClick = { if (isCurrent) onTogglePlay() else onPlayTracks(tracks, idx) },
                                    onLongClick = { trackMenuSong = song },
                                )
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            AsyncImage(
                                model = album?.coverUrl,
                                contentDescription = null,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(42.dp)
                                    .clip(RoundedCornerShape(7.dp))
                                    .background(MsrpColors.Elevated),
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(
                                        text = song.name,
                                        color = if (isCurrent) accent else MsrpColors.TextPrimary,
                                        fontSize = 13.5.sp,
                                        fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Medium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f, fill = false),
                                    )
                                    if (local != null) MiniTag(local.format, MsrpColors.Emerald)
                                }
                                Text(
                                    text = album?.displayName ?: "",
                                    color = MsrpColors.TextMuted,
                                    fontSize = 11.5.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            if (isCurrent) {
                                Icon(Icons.Rounded.GraphicEq, null, tint = accent, modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        var nameInput by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showCreateDialog = false },
            containerColor = MsrpColors.Elevated,
            title = { Text(Translations.tr(language, "plCreateTitle"), color = Color.White) },
            text = {
                OutlinedTextField(
                    value = nameInput,
                    onValueChange = { nameInput = it },
                    placeholder = { Text(Translations.tr(language, "plNameHint")) },
                    singleLine = true,
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        if (nameInput.isNotBlank()) {
                            onCreatePlaylist(nameInput.trim())
                            showCreateDialog = false
                        }
                    }
                ) { Text(Translations.tr(language, "create"), color = accent, fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { showCreateDialog = false }) {
                    Text(Translations.tr(language, "cancel"), color = MsrpColors.TextSecondary)
                }
            },
        )
    }

    val rTarget = renameTarget
    if (rTarget != null) {
        var nameInput by remember(rTarget) { mutableStateOf(rTarget.name) }
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            containerColor = MsrpColors.Elevated,
            title = { Text(Translations.tr(language, "plRenameTitle"), color = Color.White) },
            text = {
                OutlinedTextField(
                    value = nameInput,
                    onValueChange = { nameInput = it },
                    singleLine = true,
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        if (nameInput.isNotBlank()) {
                            onRenamePlaylist(rTarget.id, nameInput.trim())
                            renameTarget = null
                        }
                    }
                ) { Text(Translations.tr(language, "confirm"), color = accent, fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { renameTarget = null }) {
                    Text(Translations.tr(language, "cancel"), color = MsrpColors.TextSecondary)
                }
            },
        )
    }

    val tSong = trackMenuSong
    if (tSong != null && activePl != null) {
        ModalBottomSheet(
            onDismissRequest = { trackMenuSong = null },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = MsrpColors.Elevated,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 6.dp)
                    .padding(bottom = 24.dp),
            ) {
                Text(tSong.name, color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.padding(8.dp))
                SheetActionRow(
                    icon = Icons.Rounded.RemoveCircleOutline,
                    label = Translations.tr(language, "plRemoveSong"),
                    tint = MsrpColors.TextPrimary,
                    onClick = {
                        onRemoveSong(activePl.id, tSong.cid)
                        trackMenuSong = null
                    },
                )
                SheetActionRow(
                    icon = Icons.Rounded.VisibilityOff,
                    label = Translations.tr(language, "blacklistSong"),
                    tint = MsrpColors.DangerSoft,
                    onClick = {
                        onBlacklistSong(tSong)
                        trackMenuSong = null
                    },
                )
            }
        }
    }
}
