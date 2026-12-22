package com.msrp.player.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import com.msrp.player.util.AudioUtils

object MsrpColors {
    val Void = Color(0xFF06080D)
    val Base = Color(0xFF0B0E14)
    val Elevated = Color(0xFF121722)
    val Card = Color(0xFF151B28)
    val CardHover = Color(0xFF1C2436)
    val GlassSurface = Color(0xE80D121D)
    val BorderSubtle = Color(0x14FFFFFF)
    val BorderMid = Color(0x24FFFFFF)
    val TextPrimary = Color(0xFFF1F5F9)
    val TextSecondary = Color(0xFF94A3B8)
    val TextMuted = Color(0xFF5D6C84)
    val Emerald = Color(0xFF10B981)
    val Danger = Color(0xFFEF4444)
    val DangerSoft = Color(0xFFFCA5A5)
    val JpCrimson = Color(0xFFE11D48)
}

@Composable
fun MsrpTheme(
    accentHex: String,
    content: @Composable () -> Unit,
) {
    val accent = AudioUtils.parseHexColor(accentHex, Color(0xFF0099DB))
    val onAccent = AudioUtils.contrastOnColor(accent)

    val scheme = darkColorScheme(
        primary = accent,
        onPrimary = onAccent,
        secondary = accent,
        onSecondary = onAccent,
        background = MsrpColors.Void,
        onBackground = MsrpColors.TextPrimary,
        surface = MsrpColors.Base,
        onSurface = MsrpColors.TextPrimary,
        surfaceVariant = MsrpColors.Elevated,
        onSurfaceVariant = MsrpColors.TextSecondary,
        outline = MsrpColors.BorderMid,
        error = MsrpColors.Danger,
        onError = Color.White,
    )

    MaterialTheme(
        colorScheme = scheme,
        content = content,
    )
}
