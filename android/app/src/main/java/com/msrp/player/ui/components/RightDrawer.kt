package com.msrp.player.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.QueueMusic
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.msrp.player.R
import com.msrp.player.data.AlbumClassifier
import com.msrp.player.i18n.Translations
import com.msrp.player.ui.AppSection
import com.msrp.player.ui.theme.MsrpColors
import com.msrp.player.util.AudioUtils

@Composable
fun RightSideDrawerContent(
    language: String,
    activeSection: AppSection,
    activeCategory: String,
    categoryCounts: Map<String, Int>,
    categoryColors: Map<String, String>,
    playlistsCount: Int,
    onSelectCategory: (String) -> Unit,
    onOpenPlaylists: () -> Unit,
    onOpenSettings: () -> Unit,
) {
    val accent = MaterialTheme.colorScheme.primary

    ModalDrawerSheet(
        drawerContainerColor = Color(0xF50B0F18),
        drawerContentColor = MsrpColors.TextPrimary,
        modifier = Modifier.width(280.dp),
    ) {
        Column(
            modifier = Modifier
                .fillMaxHeight()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            // Brand header with Emperor avatar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Image(
                    painter = painterResource(id = R.drawable.ic_emperor_launcher),
                    contentDescription = "MSRP",
                    modifier = Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .border(1.dp, MsrpColors.BorderMid, RoundedCornerShape(11.dp)),
                )
                Column {
                    Text(
                        text = "MSRP",
                        color = Color.White,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 1.sp,
                    )
                    Text(
                        text = "Monster Siren Record PLUS",
                        color = MsrpColors.TextMuted,
                        fontSize = 11.sp,
                    )
                }
            }

            HorizontalDivider(color = MsrpColors.BorderSubtle)
            Spacer(Modifier.height(6.dp))

            Text(
                text = Translations.tr(language, "categories"),
                color = MsrpColors.TextMuted,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
            )

            for (catId in AlbumClassifier.ALL_CATEGORY_IDS) {
                val isSelected = activeSection == AppSection.WALL && activeCategory == catId
                val dotColor = if (catId == "all") accent
                else AudioUtils.parseHexColor(
                    categoryColors[catId] ?: AlbumClassifier.DEFAULT_CATEGORY_COLORS[catId] ?: "#0099db",
                    accent,
                )
                val count = categoryCounts[catId] ?: 0
                val bgColor = if (isSelected) dotColor.copy(alpha = 0.22f) else Color.Transparent
                val borderColor = if (isSelected) dotColor.copy(alpha = 0.65f) else Color.Transparent

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(bgColor)
                        .border(1.dp, borderColor, RoundedCornerShape(10.dp))
                        .clickable { onSelectCategory(catId) }
                        .padding(horizontal = 12.dp, vertical = 11.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(9.dp)
                                .clip(CircleShape)
                                .background(dotColor)
                        )
                        // Active category label is always crisp white for maximum contrast (even on dark red CC!)
                        Text(
                            text = Translations.categoryLabel(language, catId),
                            color = if (isSelected) Color.White else MsrpColors.TextPrimary,
                            fontSize = 14.5.sp,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                        )
                    }
                    Text(
                        text = count.toString(),
                        color = if (isSelected) Color.White.copy(alpha = 0.9f) else MsrpColors.TextMuted,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 12.sp,
                    )
                }
            }

            Spacer(Modifier.height(8.dp))
            HorizontalDivider(color = MsrpColors.BorderSubtle)
            Spacer(Modifier.height(8.dp))

            // My Playlists
            val plSelected = activeSection == AppSection.PLAYLISTS
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (plSelected) accent.copy(alpha = 0.20f) else Color.Transparent)
                    .border(
                        1.dp,
                        if (plSelected) accent.copy(alpha = 0.55f) else Color.Transparent,
                        RoundedCornerShape(10.dp),
                    )
                    .clickable { onOpenPlaylists() }
                    .padding(horizontal = 12.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.QueueMusic,
                        contentDescription = null,
                        tint = if (plSelected) Color.White else accent,
                        modifier = Modifier.size(19.dp),
                    )
                    Text(
                        text = Translations.tr(language, "myPlaylists"),
                        color = if (plSelected) Color.White else MsrpColors.TextPrimary,
                        fontSize = 14.5.sp,
                        fontWeight = if (plSelected) FontWeight.Bold else FontWeight.Medium,
                    )
                }
                Text(
                    text = playlistsCount.toString(),
                    color = if (plSelected) Color.White else MsrpColors.TextMuted,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 12.sp,
                )
            }

            // Settings
            val setSelected = activeSection == AppSection.SETTINGS
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (setSelected) accent.copy(alpha = 0.20f) else Color.Transparent)
                    .border(
                        1.dp,
                        if (setSelected) accent.copy(alpha = 0.55f) else Color.Transparent,
                        RoundedCornerShape(10.dp),
                    )
                    .clickable { onOpenSettings() }
                    .padding(horizontal = 12.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.Settings,
                    contentDescription = null,
                    tint = if (setSelected) Color.White else MsrpColors.TextSecondary,
                    modifier = Modifier.size(19.dp),
                )
                Text(
                    text = Translations.tr(language, "settings"),
                    color = if (setSelected) Color.White else MsrpColors.TextPrimary,
                    fontSize = 14.5.sp,
                    fontWeight = if (setSelected) FontWeight.Bold else FontWeight.Medium,
                )
            }
        }
    }
}
