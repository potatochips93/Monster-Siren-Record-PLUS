package com.msrp.player.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.msrp.player.ui.theme.MsrpColors
import com.msrp.player.util.AudioUtils

@Composable
fun DarkColorPickerDialog(
    title: String,
    initialHex: String,
    cancelLabel: String,
    confirmLabel: String,
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit,
) {
    val initHsv = remember(initialHex) { AudioUtils.hexToHsv(initialHex) }
    var hue by remember { mutableFloatStateOf(initHsv.first) }
    var sat by remember { mutableFloatStateOf(initHsv.second) }
    var value by remember { mutableFloatStateOf(initHsv.third) }
    var hexInput by remember { mutableStateOf(initialHex.uppercase()) }

    val currentHex = AudioUtils.hsvToHex(hue, sat, value)
    val currentColor = AudioUtils.parseHexColor(currentHex)

    Dialog(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(MsrpColors.Elevated)
                .border(1.dp, MsrpColors.BorderMid, RoundedCornerShape(16.dp))
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = title,
                    color = MsrpColors.TextPrimary,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                )
                Box(
                    modifier = Modifier
                        .size(26.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(currentColor)
                        .border(1.dp, Color.White.copy(alpha = 0.3f), RoundedCornerShape(6.dp))
                )
            }

            // SV Plane
            val huePureColor = AudioUtils.parseHexColor(AudioUtils.hsvToHex(hue, 1f, 1f))
            Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(160.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .border(1.dp, MsrpColors.BorderMid, RoundedCornerShape(10.dp))
                    .pointerInput(Unit) {
                        detectTapGestures { offset ->
                            sat = (offset.x / size.width).coerceIn(0f, 1f)
                            value = (1f - offset.y / size.height).coerceIn(0f, 1f)
                            hexInput = AudioUtils.hsvToHex(hue, sat, value).uppercase()
                        }
                    }
                    .pointerInput(Unit) {
                        detectDragGestures { change, _ ->
                            change.consume()
                            sat = (change.position.x / size.width).coerceIn(0f, 1f)
                            value = (1f - change.position.y / size.height).coerceIn(0f, 1f)
                            hexInput = AudioUtils.hsvToHex(hue, sat, value).uppercase()
                        }
                    }
            ) {
                drawRect(color = huePureColor)
                drawRect(brush = Brush.horizontalGradient(listOf(Color.White, Color.Transparent)))
                drawRect(brush = Brush.verticalGradient(listOf(Color.Transparent, Color.Black)))
                val cx = sat * size.width
                val cy = (1f - value) * size.height
                drawCircle(
                    color = Color.White,
                    radius = 8.dp.toPx(),
                    center = Offset(cx, cy),
                    style = Stroke(width = 2.dp.toPx()),
                )
            }

            // Hue slider bar
            val rainbow = listOf(
                Color.Red, Color.Yellow, Color.Green, Color.Cyan, Color.Blue, Color.Magenta, Color.Red
            )
            Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(22.dp)
                    .clip(CircleShape)
                    .border(1.dp, MsrpColors.BorderMid, CircleShape)
                    .pointerInput(Unit) {
                        detectTapGestures { offset ->
                            hue = ((offset.x / size.width).coerceIn(0f, 1f)) * 360f
                            hexInput = AudioUtils.hsvToHex(hue, sat, value).uppercase()
                        }
                    }
                    .pointerInput(Unit) {
                        detectDragGestures { change, _ ->
                            change.consume()
                            hue = ((change.position.x / size.width).coerceIn(0f, 1f)) * 360f
                            hexInput = AudioUtils.hsvToHex(hue, sat, value).uppercase()
                        }
                    }
            ) {
                drawRect(brush = Brush.horizontalGradient(rainbow))
                val hx = (hue / 360f) * size.width
                drawCircle(
                    color = Color.White,
                    radius = 9.dp.toPx(),
                    center = Offset(hx, size.height / 2f),
                    style = Stroke(width = 2.5.dp.toPx()),
                )
            }

            OutlinedTextField(
                value = hexInput,
                onValueChange = { raw ->
                    val clean = raw.uppercase().take(7)
                    hexInput = clean
                    if (AudioUtils.isValidHex(clean)) {
                        val (h, s, v) = AudioUtils.hexToHsv(clean)
                        hue = h
                        sat = s
                        value = v
                    }
                },
                singleLine = true,
                textStyle = MaterialTheme.typography.bodyMedium.copy(
                    fontFamily = FontFamily.Monospace,
                    color = MsrpColors.TextPrimary,
                ),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = MaterialTheme.colorScheme.primary,
                    unfocusedBorderColor = MsrpColors.BorderMid,
                    focusedContainerColor = MsrpColors.Base,
                    unfocusedContainerColor = MsrpColors.Base,
                ),
                modifier = Modifier.fillMaxWidth(),
            )

            Spacer(Modifier.height(2.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End,
            ) {
                TextButton(onClick = onDismiss) {
                    Text(cancelLabel, color = MsrpColors.TextSecondary)
                }
                Button(
                    onClick = { onConfirm(currentHex) },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                ) {
                    Text(confirmLabel, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
