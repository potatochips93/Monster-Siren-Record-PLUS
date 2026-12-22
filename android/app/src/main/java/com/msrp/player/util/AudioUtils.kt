package com.msrp.player.util

import androidx.compose.ui.graphics.Color
import com.msrp.player.model.LyricLine
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

object AudioUtils {
    private val TIME_REGEX = Regex("""\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?]""")
    private val HEX_REGEX = Regex("""^#[0-9a-fA-F]{6}$""")

    fun parseLrc(text: String?): List<LyricLine> {
        if (text.isNullOrBlank()) return emptyList()
        val result = mutableListOf<LyricLine>()
        for (rawLine in text.split('\n', '\r')) {
            if (rawLine.isBlank()) continue
            val matches = TIME_REGEX.findAll(rawLine).toList()
            if (matches.isEmpty()) continue
            val content = rawLine.replace(TIME_REGEX, "").trim()
            if (content.isEmpty()) continue
            for (m in matches) {
                val min = m.groupValues[1].toIntOrNull() ?: 0
                val sec = m.groupValues[2].toIntOrNull() ?: 0
                val fracStr = m.groupValues[3].ifEmpty { "0" }.padEnd(3, '0').take(3)
                val frac = (fracStr.toIntOrNull() ?: 0) / 1000.0
                result.add(LyricLine(min * 60.0 + sec + frac, content))
            }
        }
        result.sortBy { it.timeSec }
        return result
    }

    fun formatTimeMs(ms: Long): String {
        if (ms <= 0L) return "00:00"
        val totalSec = ms / 1000L
        val m = totalSec / 60L
        val s = totalSec % 60L
        return String.format(Locale.US, "%02d:%02d", m, s)
    }

    fun formatBytes(bytes: Long): String {
        if (bytes <= 0L) return "0 B"
        if (bytes < 1024L) return "$bytes B"
        if (bytes < 1024L * 1024L) return String.format(Locale.US, "%.1f KB", bytes / 1024.0)
        if (bytes < 1024L * 1024L * 1024L) {
            return String.format(Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0))
        }
        return String.format(Locale.US, "%.2f GB", bytes / (1024.0 * 1024.0 * 1024.0))
    }

    fun isValidHex(hex: String): Boolean = HEX_REGEX.matches(hex.trim())

    fun parseHexColor(hex: String, fallback: Color = Color(0xFF0099DB)): Color {
        val clean = hex.trim()
        if (!isValidHex(clean)) return fallback
        return try {
            val rgb = clean.substring(1).toLong(16)
            Color(0xFF000000L or rgb)
        } catch (_: Exception) {
            fallback
        }
    }

    fun contrastOnColor(color: Color): Color {
        val luminance = 0.299f * color.red + 0.587f * color.green + 0.114f * color.blue
        return if (luminance > 0.56f) Color(0xFF051118) else Color(0xFFF8FAFC)
    }

    fun hexToHsv(hex: String): Triple<Float, Float, Float> {
        val c = parseHexColor(hex)
        val r = c.red
        val g = c.green
        val b = c.blue
        val maxVal = max(r, max(g, b))
        val minVal = min(r, min(g, b))
        val d = maxVal - minVal
        var h = 0f
        if (d != 0f) {
            h = when (maxVal) {
                r -> ((g - b) / d) % 6f
                g -> (b - r) / d + 2f
                else -> (r - g) / d + 4f
            } * 60f
            if (h < 0f) h += 360f
        }
        val s = if (maxVal == 0f) 0f else d / maxVal
        return Triple(h, s, maxVal)
    }

    fun hsvToHex(h: Float, s: Float, v: Float): String {
        val hue = ((h % 360f) + 360f) % 360f
        val c = v * s
        val x = c * (1f - abs((hue / 60f) % 2f - 1f))
        val m = v - c
        val (r1, g1, b1) = when {
            hue < 60f -> Triple(c, x, 0f)
            hue < 120f -> Triple(x, c, 0f)
            hue < 180f -> Triple(0f, c, x)
            hue < 240f -> Triple(0f, x, c)
            hue < 300f -> Triple(x, 0f, c)
            else -> Triple(c, 0f, x)
        }
        val r = ((r1 + m) * 255f).roundToInt().coerceIn(0, 255)
        val g = ((g1 + m) * 255f).roundToInt().coerceIn(0, 255)
        val b = ((b1 + m) * 255f).roundToInt().coerceIn(0, 255)
        return String.format(Locale.US, "#%02x%02x%02x", r, g, b)
    }

    fun sanitizeFileName(name: String): String =
        name.replace(Regex("""[<>:"/\\|?*\u0000-\u001F]"""), "_").trim().ifEmpty { "untitled" }

    fun normalizeForMatch(raw: String): String =
        raw.lowercase(Locale.ROOT)
            .replace(Regex("""[（(\[【][^）)\]】]*[）)\]】]"""), " ")
            .replace(Regex("""[^\p{L}\p{N}]+"""), "")
            .trim()
}
