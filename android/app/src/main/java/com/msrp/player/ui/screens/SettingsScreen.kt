package com.msrp.player.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CleaningServices
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.msrp.player.data.AlbumClassifier
import com.msrp.player.i18n.Translations
import com.msrp.player.model.Album
import com.msrp.player.model.AppConfig
import com.msrp.player.model.Song
import com.msrp.player.ui.components.DarkColorPickerDialog
import com.msrp.player.ui.theme.MsrpColors
import com.msrp.player.util.AudioUtils

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(
    config: AppConfig,
    albumsByCid: Map<String, Album>,
    songsByCid: Map<String, Song>,
    streamCacheBytes: Long,
    bottomPaddingDp: Int,
    onUpdateConfig: ((AppConfig) -> AppConfig) -> Unit,
    onUnblacklistAlbum: (String) -> Unit,
    onUnblacklistSong: (String) -> Unit,
    onClearBlacklist: () -> Unit,
    onSyncOfficial: () -> Unit,
    onPickExternalFolder: () -> Unit,
    onClearCache: () -> Unit,
) {
    val lang = config.language
    val accent = MaterialTheme.colorScheme.primary
    var colorPickerTarget by remember { mutableStateOf<Pair<String, String>?>(null) } // key to title

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = 14.dp,
            end = 14.dp,
            top = 8.dp,
            bottom = (bottomPaddingDp + 28).dp,
        ),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // 1. Language
        item(key = "lang") {
            SettingsCard(title = Translations.tr(lang, "langLabel")) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    for (opt in Translations.LANGUAGES) {
                        val sel = opt.id == lang
                        ChoiceChipBox(
                            label = opt.label,
                            selected = sel,
                            color = accent,
                            onClick = { onUpdateConfig { it.copy(language = opt.id) } },
                        )
                    }
                }
            }
        }

        // 2. Album Sort Order
        item(key = "sort") {
            SettingsCard(title = Translations.tr(lang, "sortLabel")) {
                val options = listOf(
                    "newest" to Translations.tr(lang, "sortNewest"),
                    "oldest" to Translations.tr(lang, "sortOldest"),
                    "downloaded" to Translations.tr(lang, "sortDownloaded"),
                    "name" to Translations.tr(lang, "sortName"),
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    for ((id, label) in options) {
                        ChoiceChipBox(
                            label = label,
                            selected = config.sortOrder == id,
                            color = accent,
                            onClick = { onUpdateConfig { it.copy(sortOrder = id) } },
                        )
                    }
                }
            }
        }

        // 3. Instrumentals
        item(key = "inst") {
            SettingsCard(title = Translations.tr(lang, "instSection")) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = Translations.tr(lang, "hideInstLabel"),
                        color = MsrpColors.TextPrimary,
                        fontSize = 13.5.sp,
                        modifier = Modifier.weight(1f),
                    )
                    Switch(
                        checked = config.hideInstrumental,
                        onCheckedChange = { checked -> onUpdateConfig { it.copy(hideInstrumental = checked) } },
                        colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = accent),
                    )
                }
                Spacer(Modifier.height(8.dp))
                val policies = listOf(
                    "ask" to Translations.tr(lang, "instPolicyAsk"),
                    "include" to Translations.tr(lang, "instPolicyInclude"),
                    "skip" to Translations.tr(lang, "instPolicySkip"),
                )
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    for ((pid, plabel) in policies) {
                        ChoiceChipBox(
                            label = plabel,
                            selected = config.instrumentalPolicy == pid,
                            color = accent,
                            fillWidth = true,
                            onClick = { onUpdateConfig { it.copy(instrumentalPolicy = pid) } },
                        )
                    }
                }
            }
        }

        // 4. Random Pick Pool
        item(key = "rand_pool") {
            SettingsCard(title = Translations.tr(lang, "randomPoolSection")) {
                CategoryPoolChips(
                    lang = lang,
                    selected = config.randomCategories,
                    categoryColors = config.categoryColors,
                    onToggle = { catId ->
                        onUpdateConfig { cfg ->
                            val cur = cfg.randomCategories
                            val next = if (catId in cur) {
                                if (cur.size <= 1) cur else cur.filterNot { it == catId }
                            } else cur + catId
                            cfg.copy(randomCategories = next)
                        }
                    },
                )
            }
        }

        // 5. Auto-Play Next Random Album
        item(key = "auto_rand") {
            SettingsCard(title = Translations.tr(lang, "autoRandomSection")) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = Translations.tr(lang, "autoRandomEnable"),
                        color = MsrpColors.TextPrimary,
                        fontSize = 13.sp,
                        modifier = Modifier.weight(1f),
                    )
                    Switch(
                        checked = config.autoPlayRandomAlbum,
                        onCheckedChange = { checked -> onUpdateConfig { it.copy(autoPlayRandomAlbum = checked) } },
                        colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = accent),
                    )
                }
                if (config.autoPlayRandomAlbum) {
                    Spacer(Modifier.height(8.dp))
                    CategoryPoolChips(
                        lang = lang,
                        selected = config.autoRandomCategories,
                        categoryColors = config.categoryColors,
                        onToggle = { catId ->
                            onUpdateConfig { cfg ->
                                val cur = cfg.autoRandomCategories
                                val next = if (catId in cur) {
                                    if (cur.size <= 1) cur else cur.filterNot { it == catId }
                                } else cur + catId
                                cfg.copy(autoRandomCategories = next)
                            }
                        },
                    )
                }
            }
        }

        // 6. Theme & Category Colors
        item(key = "colors") {
            SettingsCard(
                title = Translations.tr(lang, "colorSection"),
                trailing = {
                    TextButton(
                        onClick = {
                            onUpdateConfig {
                                it.copy(
                                    accentColor = AlbumClassifier.DEFAULT_ACCENT_COLOR,
                                    categoryColors = AlbumClassifier.DEFAULT_CATEGORY_COLORS,
                                )
                            }
                        }
                    ) {
                        Icon(Icons.Rounded.RestartAlt, null, tint = MsrpColors.TextSecondary, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(3.dp))
                        Text(Translations.tr(lang, "resetColors"), color = MsrpColors.TextSecondary, fontSize = 12.sp)
                    }
                },
            ) {
                ColorRowItem(
                    label = Translations.tr(lang, "accentColorLabel"),
                    hex = config.accentColor,
                    onClick = { colorPickerTarget = "accent" to Translations.tr(lang, "accentColorLabel") },
                )
                Spacer(Modifier.height(6.dp))
                for (catId in AlbumClassifier.EDITABLE_CATEGORY_IDS) {
                    val hex = config.categoryColors[catId]
                        ?: AlbumClassifier.DEFAULT_CATEGORY_COLORS[catId]
                        ?: AlbumClassifier.DEFAULT_ACCENT_COLOR
                    val label = Translations.categoryLabel(lang, catId)
                    ColorRowItem(
                        label = label,
                        hex = hex,
                        onClick = { colorPickerTarget = catId to label },
                    )
                    Spacer(Modifier.height(6.dp))
                }
            }
        }

        // 7. Blacklist Manager
        item(key = "blacklist") {
            val totalBl = config.blacklistedAlbums.size + config.blacklistedSongs.size
            SettingsCard(
                title = Translations.tr(lang, "blacklistSection"),
                trailing = {
                    if (totalBl > 0) {
                        TextButton(onClick = onClearBlacklist) {
                            Text(Translations.tr(lang, "blacklistClearAll"), color = accent, fontSize = 12.sp)
                        }
                    }
                },
            ) {
                if (totalBl == 0) {
                    Text(
                        text = Translations.tr(lang, "blacklistEmpty"),
                        color = MsrpColors.TextMuted,
                        fontSize = 12.sp,
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        for (cid in config.blacklistedAlbums) {
                            val name = albumsByCid[cid]?.displayName ?: cid
                            BlacklistRow(
                                tag = Translations.tr(lang, "albumTag"),
                                name = name,
                                restoreLabel = Translations.tr(lang, "restore"),
                                onRestore = { onUnblacklistAlbum(cid) },
                            )
                        }
                        for (cid in config.blacklistedSongs) {
                            val name = songsByCid[cid]?.name ?: cid
                            BlacklistRow(
                                tag = Translations.tr(lang, "songTag"),
                                name = name,
                                restoreLabel = Translations.tr(lang, "restore"),
                                onRestore = { onUnblacklistSong(cid) },
                            )
                        }
                    }
                }
            }
        }

        // 8. Storage, Sync & Local Folder Import
        item(key = "storage") {
            SettingsCard(title = Translations.tr(lang, "storageSection")) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = onSyncOfficial,
                        colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = MaterialTheme.colorScheme.onPrimary),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Rounded.Refresh, null, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(Translations.tr(lang, "syncOfficial"), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }

                    OutlinedButton(
                        onClick = onPickExternalFolder,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Rounded.FolderOpen, null, tint = accent, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(Translations.tr(lang, "importFolder"), color = MsrpColors.TextPrimary, fontSize = 12.5.sp)
                    }

                    OutlinedButton(
                        onClick = onClearCache,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Rounded.CleaningServices, null, tint = MsrpColors.TextSecondary, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = Translations.tr(lang, "clearCache", mapOf("size" to AudioUtils.formatBytes(streamCacheBytes))),
                            color = MsrpColors.TextPrimary,
                            fontSize = 12.5.sp,
                        )
                    }
                }
            }
        }
    }

    val target = colorPickerTarget
    if (target != null) {
        val initialHex = if (target.first == "accent") {
            config.accentColor
        } else {
            config.categoryColors[target.first]
                ?: AlbumClassifier.DEFAULT_CATEGORY_COLORS[target.first]
                ?: AlbumClassifier.DEFAULT_ACCENT_COLOR
        }
        DarkColorPickerDialog(
            title = target.second,
            initialHex = initialHex,
            cancelLabel = Translations.tr(lang, "cancel"),
            confirmLabel = Translations.tr(lang, "confirm"),
            onDismiss = { colorPickerTarget = null },
            onConfirm = { newHex ->
                if (target.first == "accent") {
                    onUpdateConfig { it.copy(accentColor = newHex) }
                } else {
                    onUpdateConfig { cfg ->
                        cfg.copy(categoryColors = cfg.categoryColors + (target.first to newHex))
                    }
                }
                colorPickerTarget = null
            },
        )
    }
}

@Composable
private fun SettingsCard(
    title: String,
    trailing: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(MsrpColors.Card.copy(alpha = 0.85f))
            .border(0.8.dp, MsrpColors.BorderSubtle, RoundedCornerShape(14.dp))
            .padding(14.dp),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = title,
                color = MsrpColors.TextSecondary,
                fontSize = 12.5.sp,
                fontWeight = FontWeight.Bold,
            )
            trailing?.invoke()
        }
        content()
    }
}

@Composable
private fun ChoiceChipBox(
    label: String,
    selected: Boolean,
    color: Color,
    fillWidth: Boolean = false,
    onClick: () -> Unit,
) {
    Box(
        modifier = Modifier
            .then(if (fillWidth) Modifier.fillMaxWidth() else Modifier)
            .clip(RoundedCornerShape(9.dp))
            .background(if (selected) color.copy(alpha = 0.22f) else MsrpColors.Base)
            .border(1.dp, if (selected) color else MsrpColors.BorderSubtle, RoundedCornerShape(9.dp))
            .clickable { onClick() }
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Text(
            text = label,
            color = if (selected) Color.White else MsrpColors.TextSecondary,
            fontSize = 12.5.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CategoryPoolChips(
    lang: String,
    selected: List<String>,
    categoryColors: Map<String, String>,
    onToggle: (String) -> Unit,
) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        for (catId in AlbumClassifier.EDITABLE_CATEGORY_IDS) {
            val c = AudioUtils.parseHexColor(
                categoryColors[catId] ?: AlbumClassifier.DEFAULT_CATEGORY_COLORS[catId] ?: "#0099db"
            )
            val isOn = catId in selected
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(9.dp))
                    .background(if (isOn) c.copy(alpha = 0.22f) else MsrpColors.Base)
                    .border(1.dp, if (isOn) c else MsrpColors.BorderSubtle, RoundedCornerShape(9.dp))
                    .clickable { onToggle(catId) }
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Box(modifier = Modifier.size(8.dp).clip(CircleShape).background(c))
                Text(
                    text = Translations.categoryLabel(lang, catId),
                    color = if (isOn) Color.White else MsrpColors.TextMuted,
                    fontSize = 12.sp,
                    fontWeight = if (isOn) FontWeight.Bold else FontWeight.Medium,
                )
            }
        }
    }
}

@Composable
private fun ColorRowItem(label: String, hex: String, onClick: () -> Unit) {
    val swatch = AudioUtils.parseHexColor(hex)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(9.dp))
            .background(MsrpColors.Base)
            .border(0.8.dp, MsrpColors.BorderSubtle, RoundedCornerShape(9.dp))
            .clickable { onClick() }
            .padding(horizontal = 12.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(text = label, color = MsrpColors.TextPrimary, fontSize = 13.sp)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = hex.uppercase(),
                color = MsrpColors.TextSecondary,
                fontFamily = FontFamily.Monospace,
                fontSize = 12.sp,
            )
            Box(
                modifier = Modifier
                    .size(22.dp)
                    .clip(RoundedCornerShape(5.dp))
                    .background(swatch)
                    .border(1.dp, Color.White.copy(alpha = 0.3f), RoundedCornerShape(5.dp))
            )
        }
    }
}

@Composable
private fun BlacklistRow(tag: String, name: String, restoreLabel: String, onRestore: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(MsrpColors.Base)
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            MiniTag(tag, MsrpColors.DangerSoft)
            Text(
                text = name,
                color = MsrpColors.TextPrimary,
                fontSize = 12.5.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        TextButton(onClick = onRestore, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)) {
            Text(restoreLabel, color = MaterialTheme.colorScheme.primary, fontSize = 12.sp)
        }
    }
}
