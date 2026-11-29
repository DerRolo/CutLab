package de.cutlab.app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import kotlinx.coroutines.withTimeoutOrNull
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalViewConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import kotlin.math.roundToInt

data class TItem(
    val id: Long, val kind: Kind, val lane: Int, val startMs: Long, val durMs: Long, val label: String,
    val uri: String? = null, val inMs: Long = 0,
    val waveUri: String? = null, val srcDurMs: Long = 0,
    val fadeIn: Long = 0, val fadeOut: Long = 0
)

private data class RowSpec(val kind: Kind, val lane: Int, val label: String, val color: Color)

private val RULER = 20.dp        // Zeitleiste oben
private val LABEL_W = 58.dp      // Spurnamen links
private const val MAX_LANE = 5

private fun colorFor(kind: Kind, lane: Int): Color = when (kind) {
    Kind.CLIP -> Color(0xFF3D6FD8)
    Kind.VIDEO -> if (lane % 2 == 0) Color(0xFF2E9CCA) else Color(0xFF5C6BC0)
    Kind.SUB -> Color(0xFFE0A526)
    Kind.TEXT -> Color(0xFF8E55D6)
    Kind.IMAGE -> Color(0xFF2FA36B)
    Kind.AUDIO -> Color(0xFFD64F86)
}

/** Nur benutzte Spuren werden gezeigt (Video 1 immer). Hoehere Videospuren oben, Ton ganz unten. */
private fun buildRows(p: Project): List<RowSpec> {
    val rows = ArrayList<RowSpec>()
    p.videos.map { it.track }.distinct().sortedDescending().forEach { rows.add(RowSpec(Kind.VIDEO, it, "Video ${it + 2}", colorFor(Kind.VIDEO, it))) }
    rows.add(RowSpec(Kind.CLIP, 0, "Video 1", colorFor(Kind.CLIP, 0)))
    if (p.subs.isNotEmpty()) rows.add(RowSpec(Kind.SUB, 0, "Untertitel", colorFor(Kind.SUB, 0)))
    p.texts.map { it.lane }.distinct().sortedDescending().forEach { rows.add(RowSpec(Kind.TEXT, it, "Text ${it + 1}", colorFor(Kind.TEXT, it))) }
    p.images.map { it.lane }.distinct().sortedDescending().forEach { rows.add(RowSpec(Kind.IMAGE, it, "Bild ${it + 1}", colorFor(Kind.IMAGE, it))) }
    p.audios.map { it.lane }.distinct().sorted().forEach { rows.add(RowSpec(Kind.AUDIO, it, "Ton ${it + 1}", colorFor(Kind.AUDIO, it))) }
    return rows
}

private fun buildItems(p: Project): List<TItem> {
    val out = ArrayList<TItem>()
    p.clips.sortedBy { it.startMs }.forEachIndexed { i, c -> out.add(TItem(c.id, Kind.CLIP, 0, c.startMs, c.durMs, "Clip ${i + 1}", c.uri, c.inMs, fadeIn = c.fadeInMs, fadeOut = c.fadeOutMs)) }
    p.videos.forEach { out.add(TItem(it.id, Kind.VIDEO, it.track, it.startMs, it.durMs, "Overlay", it.uri, it.inMs, fadeIn = it.fadeMs, fadeOut = it.fadeMs)) }
    p.subs.forEach { out.add(TItem(it.id, Kind.SUB, 0, it.startMs, it.endMs - it.startMs, it.text)) }
    p.texts.forEach { out.add(TItem(it.id, Kind.TEXT, it.lane, it.startMs, it.durMs, it.text)) }
    p.images.forEach { out.add(TItem(it.id, Kind.IMAGE, it.lane, it.startMs, it.durMs, "Bild")) }
    p.audios.forEach { out.add(TItem(it.id, Kind.AUDIO, it.lane, it.startMs, it.durMs, it.name, null, it.inMs, it.uri, it.srcDurMs, it.fadeInMs, it.fadeOutMs)) }
    return out
}

@Composable
fun Timeline(vm: EditorViewModel, modifier: Modifier = Modifier, onEdit: (Selection) -> Unit = {}) {
    val density = LocalDensity.current
    val dpPerMs = vm.zoom / 1000f
    val pxPerMs = with(density) { dpPerMs.dp.toPx() }
    val p = vm.project
    val scroll = rememberScrollState()       // waagerecht (Zeit)
    val vScroll = rememberScrollState()      // senkrecht (Spuren), gemeinsam mit den Spurnamen
    val sel = vm.selection
    var barArea by remember { mutableStateOf(IntSize.Zero) }                 // Groesse des Zeitleistenfelds (fuer die verschiebbare Leiste)
    var menuKey by remember { mutableStateOf<Pair<Kind, Int>?>(null) }     // Spur, deren Loeschen-Knopf gerade offen ist

    val ctx = LocalContext.current
    // leichtes Ticken, sobald etwas einrastet (andockt)
    LaunchedEffect(vm.snapGuideMs) { if (vm.snapGuideMs != null) Haptics.snap(ctx) }

    val rows = remember(p.videos, p.texts, p.images, p.audios, p.subs) { buildRows(p) }
    val items = remember(p) { buildItems(p) }
    val rowIndex = remember(rows) { rows.withIndex().associate { (it.value.kind to it.value.lane) to it.index } }

    val rowH = vm.rowDp.dp                          // Spurhoehe (klein/mittel/gross)
    val stride = rowH + 2.dp
    val userUntil = remember { LongArray(1) }     // bis wann der Nutzer selbst scrollt (Mitlaufen pausiert)

    BoxWithConstraints(modifier.background(Color(0xFF1C1C26)).drawBehind { drawLine(Color(0xFF5A5A6C), Offset(0f, 1f), Offset(size.width, 1f), 3f) }) {
        val viewW = maxWidth - LABEL_W
        val half = 10.dp                              // 0 Sekunden liegt ganz links
        val viewPx = with(density) { viewW.toPx() }
        val halfPx = with(density) { half.toPx() }
        val contentW = half + (p.totalMs * dpPerMs).dp + viewW * 0.7f
        ScrollSync(vm, scroll, pxPerMs, halfPx, viewPx, userUntil)
        val contentH = RULER + stride * rows.size

        Row(Modifier.fillMaxSize()) {
            // Spurnamen: scrollen nur senkrecht mit
            Column(Modifier.width(LABEL_W).fillMaxHeight().background(Color(0xFF14141A)).verticalScroll(vScroll)) {
                Spacer(Modifier.height(RULER))
                rows.forEach { r ->
                    val key = r.kind to r.lane
                    Box(
                        Modifier.height(stride).fillMaxWidth().padding(horizontal = 3.dp)
                            .background(if (vm.trackSel == key) Color(0x40FFFFFF) else Color.Transparent, RoundedCornerShape(6.dp))
                            .pointerInput(key) { detectTapGestures(onLongPress = { menuKey = key }, onTap = { menuKey = null; vm.selectTrack(r.kind, r.lane) }) },
                        contentAlignment = Alignment.CenterStart
                    ) {
                        if (menuKey == key) {
                            // Spurname lange gedrueckt: ganze Spur auf einmal loeschen
                            Row(
                                Modifier.fillMaxWidth().height(26.dp).background(Color(0xFF8E2424), RoundedCornerShape(6.dp))
                                    .clickable { vm.deleteTrack(r.kind, r.lane); menuKey = null },
                                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center
                            ) {
                                Icon(Icons.Default.Delete, "Spur loeschen", tint = Color.White, modifier = Modifier.size(15.dp))
                                Text(" Alle", color = Color.White, fontSize = 10.sp)
                            }
                        } else {
                            Text(r.label, color = r.color, fontSize = 10.sp, maxLines = 1, modifier = Modifier.padding(horizontal = 2.dp))
                        }
                    }
                }
            }

            Box(
                Modifier.weight(1f).fillMaxHeight().onSizeChanged { barArea = it }.pointerInput(Unit) {
                    // Zwei Finger = Zoom der Timeline (Abspielkopf bleibt an seiner Stelle)
                    awaitEachGesture {
                        awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                        userUntil[0] = Long.MAX_VALUE
                        do {
                            val ev = awaitPointerEvent(PointerEventPass.Initial)
                            if (ev.changes.count { it.pressed } >= 2) {
                                val z = ev.calculateZoom()
                                if (z != 1f) {
                                    vm.zoom = (vm.zoom * z).coerceIn(2f, 400f)
                                    ev.changes.forEach { it.consume() }
                                }
                            }
                        } while (ev.changes.any { it.pressed })
                        userUntil[0] = android.os.SystemClock.uptimeMillis() + 2500L
                    }
                }
            ) {
                Box(Modifier.fillMaxSize().pointerInput(Unit) { detectTapGestures { vm.select(null) } }.verticalScroll(vScroll).horizontalScroll(scroll)) {
                    Box(Modifier.width(contentW).height(contentH)) {
                        rows.forEachIndexed { i, _ ->
                            Box(
                                Modifier.offset(y = RULER + stride * i).fillMaxWidth().height(rowH)
                                    .background(Color(0x26FFFFFF))
                                    .pointerInput(Unit) { detectTapGestures { vm.select(null) } }
                            )
                        }
                        // Alle Elemente liegen in EINER Ebene, damit ein Element beim Spurwechsel nicht neu aufgebaut wird
                        items.forEach { item ->
                            val ri = rowIndex[item.kind to item.lane]
                            if (ri != null) {
                                key(item.id) {
                                    ItemBox(
                                        item, rows[ri].color, half, dpPerMs, pxPerMs, RULER + stride * ri,
                                        sel?.kind == item.kind && sel.id == item.id, vm, scroll, viewPx, rowH, stride
                                    )
                                }
                            }
                        }
                    }
                }

                // gelbe Einrast-Linie, wenn ein Element an etwas andockt
                Canvas(Modifier.fillMaxSize()) {
                    val g = vm.snapGuideMs
                    if (g != null) {
                        val x = half.toPx() + g * pxPerMs - scroll.value
                        drawLine(Color(0xFFFFEB3B), Offset(x, 0f), Offset(x, size.height), 3f)
                    }
                    // rote Markierung mit Zeit an der Kante, die gerade gezogen wird (der Playhead bleibt stehen)
                    val e = vm.dragEdgeMs
                    if (e != null) {
                        val x = half.toPx() + e * pxPerMs - scroll.value
                        drawLine(Color(0xFFFF3B30), Offset(x, 0f), Offset(x, size.height), 3f)
                        val label = fmtTime(e)
                        drawIntoCanvas { c ->
                            val tp = android.graphics.Paint().apply { color = android.graphics.Color.WHITE; textSize = 28f; isAntiAlias = true }
                            val bg = android.graphics.Paint().apply { color = 0xFFFF3B30.toInt(); isAntiAlias = true }
                            val w = tp.measureText(label) + 20f
                            val left = (x - w / 2f).coerceIn(2f, (size.width - w - 2f).coerceAtLeast(2f))
                            c.nativeCanvas.drawRoundRect(left, 4f, left + w, 40f, 12f, 12f, bg)
                            c.nativeCanvas.drawText(label, left + 10f, 31f, tp)
                        }
                    }
                }
                // feste Zeitleiste oben + frei ziehbarer Abspielkopf
                Ruler(p.totalMs, vm.zoom, pxPerMs, halfPx, scroll)
                PlayheadLayer(vm, scroll, pxPerMs, halfPx)
                JumpButtons(vm, scroll, pxPerMs, halfPx, viewPx, userUntil)
                // Bearbeiten / Loeschen fuer das ausgewaehlte Element
                val s = vm.selection
                if (s != null) {
                    Row(
                        Modifier.align(Alignment.TopStart).padding(4.dp)
                            .offset { IntOffset(vm.selBarX.toInt(), vm.selBarY.toInt()) }
                            .background(Color(0xDD000000), RoundedCornerShape(20.dp)).padding(horizontal = 2.dp)
                            .pointerInput(Unit) {
                                // lange druecken und ziehen: Leiste an eine andere Stelle schieben
                                detectDragGesturesAfterLongPress(
                                    onDragStart = { Haptics.snap(ctx) },
                                    onDrag = { ch, d ->
                                        ch.consume()
                                        vm.selBarX = (vm.selBarX + d.x).coerceIn(-8f, (barArea.width - size.width).toFloat().coerceAtLeast(0f))
                                        vm.selBarY = (vm.selBarY + d.y).coerceIn(-8f, (barArea.height - size.height).toFloat().coerceAtLeast(0f))
                                    }
                                )
                            },
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        IconButton(onClick = { vm.select(null) }, modifier = Modifier.size(38.dp)) { Icon(Icons.Default.Close, "Auswahl aufheben", tint = Color.White) }
                        if (s.kind == Kind.TEXT || s.kind == Kind.SUB) {
                            IconButton(onClick = { onEdit(s) }, modifier = Modifier.size(38.dp)) { Icon(Icons.Default.Edit, "Text bearbeiten", tint = Color.White) }
                        }
                        IconButton(onClick = { vm.deleteSelected() }, modifier = Modifier.size(38.dp)) { Icon(Icons.Default.Delete, "Loeschen", tint = Color(0xFFFF8A80)) }
                    }
                }
            }
        }
    }
}

/** Abspielkopf folgt bei Wiedergabe / Springen; Zoom haelt ihn an seiner Bildschirmstelle. Nur diese Funktion setzt bei jedem Tick neu zusammen. */
@Composable
private fun ScrollSync(vm: EditorViewModel, scroll: ScrollState, pxPerMs: Float, halfPx: Float, viewPx: Float, userUntil: LongArray) {
    val prev = remember { floatArrayOf(pxPerMs, vm.posMs.toFloat()) }
    LaunchedEffect(vm.posMs, pxPerMs) {
        val pos = vm.posMs
        val oldPx = prev[0]; val oldPos = prev[1].toLong()
        prev[0] = pxPerMs; prev[1] = pos.toFloat()
        if (oldPx != pxPerMs && oldPos == pos) {
            // Zoom: Kopf bleibt an derselben Bildschirmstelle
            val screen = halfPx + pos * oldPx - scroll.value
            scroll.scrollTo((halfPx + pos * pxPerMs - screen).roundToInt().coerceAtLeast(0))
            return@LaunchedEffect
        }
        if (vm.hold) return@LaunchedEffect
        if (vm.playing && android.os.SystemClock.uptimeMillis() < userUntil[0]) return@LaunchedEffect
        val x = halfPx + pos * pxPerMs
        val v = scroll.value
        val limit = if (vm.playing) viewPx * 0.8f else viewPx * 0.95f
        if (x < v || x - v > limit) scroll.scrollTo((x - viewPx * 0.2f).roundToInt().coerceAtLeast(0))
    }
}

/** Springen zum Anfang / Ende: erscheint nur, wenn Anfang bzw. Ende gerade nicht im Bild sind. */
@Composable
private fun BoxScope.JumpButtons(vm: EditorViewModel, scroll: ScrollState, pxPerMs: Float, halfPx: Float, viewPx: Float, userUntil: LongArray) {
    val scope = rememberCoroutineScope()
    val endX = halfPx + vm.project.totalMs * pxPerMs
    val showL = scroll.value > 24
    val showR = vm.project.totalMs > 0L && endX > scroll.value + viewPx - 24f
    val look = Modifier.size(32.dp).clip(CircleShape).background(Color(0xCC000000)).border(1.dp, Color(0x66FFFFFF), CircleShape)
    if (showL) Box(look.align(Alignment.BottomStart).padding(2.dp).clickable { userUntil[0] = 0L; scope.launch { scroll.scrollTo(0) }; vm.seekTo(0L) }, contentAlignment = Alignment.Center) {
        Icon(Icons.Default.SkipPrevious, "Zum Anfang springen", tint = Color.White, modifier = Modifier.size(20.dp))
    }
    if (showR) Box(look.align(Alignment.BottomEnd).padding(2.dp).clickable { userUntil[0] = 0L; vm.seekTo(vm.project.totalMs) }, contentAlignment = Alignment.Center) {
        Icon(Icons.Default.SkipNext, "Zum Ende springen", tint = Color.White, modifier = Modifier.size(20.dp))
    }
}

/** Rote Linie mit Fahne. Ziehen im Lineal (oben) oder an der Fahne setzt die Abspielposition. */
@Composable
private fun PlayheadLayer(vm: EditorViewModel, scroll: ScrollState, pxPerMs: Float, halfPx: Float) {
    val pxState by rememberUpdatedState(pxPerMs)
    val scope = rememberCoroutineScope()
    val paint = remember { android.graphics.Paint().apply { color = android.graphics.Color.WHITE; textSize = 22f; isAntiAlias = true; textAlign = android.graphics.Paint.Align.CENTER } }
    Canvas(Modifier.fillMaxSize()) {
        val x = halfPx + vm.posMs * pxPerMs - scroll.value
        if (x < -40f || x > size.width + 40f) return@Canvas
        val red = Color(0xFFFF5252)
        drawLine(red, Offset(x, 0f), Offset(x, size.height), 3f)
        val label = fmtTime(vm.posMs)
        val w = paint.measureText(label) + 18f
        val l = (x - w / 2f).coerceIn(0f, (size.width - w).coerceAtLeast(0f))
        drawRoundRect(red, Offset(l, 0f), Size(w, RULER.toPx() - 2f), CornerRadius(8f, 8f))
        drawIntoCanvas { it.nativeCanvas.drawText(label, l + w / 2f, RULER.toPx() - 7f, paint) }
    }
    // Greifbereich: Lineal-Band ueber die ganze Breite (Antippen = springen, Ziehen = scrubben)
    Box(
        Modifier.fillMaxWidth().height(RULER + 8.dp).pointerInput(Unit) {
            awaitEachGesture {
                val down = awaitFirstDown(requireUnconsumed = false)
                down.consume()
                vm.hold = true
                try {
                    val edge = 36.dp.toPx()
                    fun at(x: Float) = vm.seekTo(vm.snapPlayhead(((x + scroll.value - halfPx) / pxState).toLong()))
                    at(down.position.x)
                    while (true) {
                        val ev = awaitPointerEvent()
                        val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                        if (!ch.pressed) break
                        val x = ch.position.x
                        if (x < edge) scope.launch { scroll.scrollBy(-18f) } else if (x > size.width - edge) scope.launch { scroll.scrollBy(18f) }
                        at(x)
                        ch.consume()
                    }
                } finally { vm.hold = false }
            }
        }
    )
}

@Composable
private fun Ruler(totalMs: Long, dpPerSec: Float, pxPerMs: Float, h0: Float, scroll: ScrollState) {
    val paint = remember { android.graphics.Paint().apply { color = android.graphics.Color.LTGRAY; textSize = 24f; isAntiAlias = true } }
    Canvas(Modifier.fillMaxWidth().height(RULER).background(Color(0xFF2A2A36))) {
        val step = if (dpPerSec < 4f) 60000L else if (dpPerSec < 10f) 30000L else if (dpPerSec < 25f) 10000L else if (dpPerSec < 40f) 5000L else if (dpPerSec > 200f) 250L else 1000L
        val sv = scroll.value
        var t = (((sv - h0) / pxPerMs).toLong().coerceAtLeast(0L) / step) * step
        while (t <= totalMs + 60000L) {
            val x = h0 + t * pxPerMs - sv
            if (x > size.width + 60f) break
            drawLine(Color.LightGray, Offset(x, size.height - 8.dp.toPx()), Offset(x, size.height), 2f)
            if (t % 1000L == 0L) {
                val label = if (t >= 60000L) "%d:%02d".format(t / 60000L, (t / 1000L) % 60L) else "${t / 1000}s"
                drawIntoCanvas { it.nativeCanvas.drawText(label, x + 4f, 20f, paint) }
            }
            t += step
        }
    }
}

@Composable
private fun ItemBox(
    item: TItem, color: Color, half: Dp, dpPerMs: Float, pxPerMs: Float, rowY: Dp, sel: Boolean,
    vm: EditorViewModel, scroll: ScrollState, viewPx: Float, rowH: Dp, stride: Dp
) {
    val shape = RoundedCornerShape(6.dp)
    val px by rememberUpdatedState(pxPerMs)
    val itemNow by rememberUpdatedState(item)
    val stridePx by rememberUpdatedState(with(LocalDensity.current) { stride.toPx() })
    val ctx = LocalContext.current
    Box(
        Modifier
            .zIndex(if (sel) 1f else 0f)
            .offset(x = half + (item.startMs * dpPerMs).dp, y = rowY)
            .width((item.durMs * dpPerMs).dp.coerceAtLeast(12.dp))
            .height(rowH)
            .clip(shape)
            .background(color)
            .then(if (sel) Modifier.border(2.dp, Color.White, shape) else Modifier)
            .pointerInput(item.id) { detectTapGestures { vm.select(Selection(itemNow.kind, itemNow.id)) } }
            .pointerInput(item.id) {
                detectDragGesturesAfterLongPress(
                    onDragStart = {
                        Haptics.pickup(ctx)     // Angepackt
                        vm.select(Selection(itemNow.kind, itemNow.id))
                        vm.beginDrag()
                    },
                    onDragEnd = { vm.endDrag() },
                    onDragCancel = { vm.endDrag() },
                    onDrag = { ch, d ->
                        ch.consume()
                        vm.moveItem(itemNow.kind, itemNow.id, d.x / px)
                        vm.dragLane(itemNow.kind, itemNow.id, d.y, stridePx)
                    }
                )
            }
    ) {
        if (item.uri != null) ThumbStrip(item, vm, scroll, half, px, viewPx)
        if (item.waveUri != null) WaveStrip(item, vm, scroll, half, px, viewPx)
        if (item.fadeIn > 0 || item.fadeOut > 0) FadeMarks(item, px)
        if (sel && (item.kind == Kind.CLIP || item.kind == Kind.VIDEO || item.kind == Kind.AUDIO)) FadeKnobs(item, vm, px)
        Text(
            item.label, color = Color.White, fontSize = 11.sp, maxLines = 1,
            modifier = Modifier.align(Alignment.CenterStart)
                .padding(start = if (sel) 20.dp else 4.dp, end = 4.dp)
                .then(if (item.uri != null) Modifier.background(Color(0x99000000), RoundedCornerShape(4.dp)).padding(horizontal = 4.dp) else Modifier)
        )
        if (sel) {
            val hw = minOf(24.dp, (item.durMs * dpPerMs).dp / 2.4f).coerceAtLeast(6.dp)     // kurze Clips: Griffe ueberlappen nicht
            Handle(Alignment.CenterStart, hw, px, vm, ctx, { itemNow.startMs }) { vm.trimStart(itemNow.kind, itemNow.id, it) }
            Handle(Alignment.CenterEnd, hw, px, vm, ctx, { itemNow.startMs + itemNow.durMs }) { vm.trimEnd(itemNow.kind, itemNow.id, it) }
        }
    }
}

@Composable
private fun BoxScope.Handle(align: Alignment, width: Dp, pxPerMs: Float, vm: EditorViewModel, ctx: android.content.Context, edgeMs: () -> Long, onDeltaMs: (Float) -> Unit) {
    val px by rememberUpdatedState(pxPerMs)
    val cb by rememberUpdatedState(onDeltaMs)
    val edge by rememberUpdatedState(edgeMs)
    val slop = LocalViewConfiguration.current.touchSlop
    val fineHoldMs = 1500L          // erst nach etwa anderthalb Sekunden Halten kommt der Feinmodus (Zoom)
    Box(
        Modifier.align(align).width(width).fillMaxHeight().background(Color.White.copy(alpha = 0.9f)),
        contentAlignment = Alignment.Center
    ) {
        Text(if (align == Alignment.CenterStart) "\u2039" else "\u203A", color = Color(0xFF202020), fontSize = 20.sp)
        Box(
            Modifier.matchParentSize().pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    down.consume()                       // sofort beanspruchen, damit Scrollen nicht dazwischenfunkt
                    // Phase 1: sofort ziehen (normaler Zoom) oder lange halten (Feinmodus) oder nur antippen
                    val phase = withTimeoutOrNull(fineHoldMs) {
                        var res = -1
                        while (res < 0) {
                            val ev = awaitPointerEvent()
                            val ch = ev.changes.firstOrNull { it.id == down.id }
                            if (ch == null || !ch.pressed) res = 0
                            else {
                                ch.consume()
                                if (kotlin.math.abs(ch.position.x - down.position.x) > slop) res = 1
                            }
                        }
                        res
                    }
                    if (phase == 0) return@awaitEachGesture              // nur angetippt
                    vm.beginDrag()
                    if (phase == null) { Haptics.fine(ctx); vm.beginFine(edge()) }   // lange gehalten: Feinmodus (zoomt heran)
                    else Haptics.pickup(ctx)                                         // sofort gezogen: normaler Zoom
                    // Phase 2: ziehen
                    while (true) {
                        val ev = awaitPointerEvent()
                        val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                        if (!ch.pressed) break
                        val dx = ch.positionChange().x
                        if (dx != 0f) cb(dx / px)
                        ch.consume()
                    }
                    vm.endDrag()
                }
            }
        )
    }
}

/** Tonwellenform (Peaks) eines Tonelements - nur der sichtbare Teil wird gezeichnet. */
@Composable
private fun WaveStrip(item: TItem, vm: EditorViewModel, scroll: ScrollState, half: Dp, pxPerMs: Float, viewPx: Float) {
    val peaks = vm.waves.get(item.waveUri!!, item.srcDurMs)
    Canvas(Modifier.fillMaxSize()) {
        if (peaks == null || size.height <= 0f) return@Canvas
        val itemLeft = half.toPx() + item.startMs * pxPerMs
        val lo = (scroll.value - itemLeft).coerceAtLeast(0f)
        val hi = minOf(size.width, scroll.value + viewPx - itemLeft)
        val mid = size.height / 2f
        var x = lo.toInt().toFloat()
        while (x < hi) {
            val b = ((item.inMs + x / pxPerMs) / WaveCache.BUCKET_MS).toInt()
            val v = if (b in peaks.indices) peaks[b] else 0f
            val h = (v * size.height * 0.9f).coerceAtLeast(1f)
            drawLine(Color(0xCCFFFFFF), Offset(x, mid - h / 2), Offset(x, mid + h / 2), strokeWidth = 1f)
            x += 1f
        }
    }
}

/** Ziehpunkte fuer Ein-/Ausblenden am ausgewaehlten Element (innerhalb der Kuerzen-Raender): ziehen = Ton und Bild gemeinsam. */
@Composable
private fun BoxScope.FadeKnobs(item: TItem, vm: EditorViewModel, pxPerMs: Float) {
    val itemNow by rememberUpdatedState(item)
    val px by rememberUpdatedState(pxPerMs)
    val d = LocalDensity.current
    val inset = 24.dp
    val r = 14.dp
    for (left in listOf(true, false)) {
        val fade = if (left) item.fadeIn else item.fadeOut
        val off = inset + with(d) { (fade * pxPerMs).toDp() }
        Box(
            Modifier.align(if (left) Alignment.TopStart else Alignment.TopEnd).offset(x = if (left) off else -off, y = 2.dp).size(r)
                .clip(CircleShape).background(Color.White).border(3.dp, Color(0xFF4DD0B8), CircleShape)
                .pointerInput(left) {
                    detectDragGestures { ch, dr ->
                        ch.consume()
                        vm.dragFade(itemNow.kind, itemNow.id, left, (if (left) dr.x else -dr.x) / px)
                    }
                }
        )
    }
}

/** Zeigt Ein-/Ausblenden als dunkle Dreiecke an den Enden des Elements. */
@Composable
private fun FadeMarks(item: TItem, pxPerMs: Float) {
    Canvas(Modifier.fillMaxSize()) {
        val h = size.height
        val fi = (item.fadeIn * pxPerMs).coerceAtMost(size.width)
        val fo = (item.fadeOut * pxPerMs).coerceAtMost(size.width)
        val shade = Color(0x99000000)
        if (fi > 0f) {
            val p = androidx.compose.ui.graphics.Path().apply { moveTo(0f, 0f); lineTo(fi, 0f); lineTo(0f, h); close() }
            drawPath(p, shade)
            drawLine(Color.White, Offset(0f, h), Offset(fi, 0f), strokeWidth = 2f)
        }
        if (fo > 0f) {
            val w = size.width
            val p = androidx.compose.ui.graphics.Path().apply { moveTo(w, 0f); lineTo(w - fo, 0f); lineTo(w, h); close() }
            drawPath(p, shade)
            drawLine(Color.White, Offset(w - fo, 0f), Offset(w, h), strokeWidth = 2f)
        }
    }
}

/** Zeichnet nur die gerade sichtbaren Vorschaubilder eines Clips. */
@Composable
private fun ThumbStrip(item: TItem, vm: EditorViewModel, scroll: ScrollState, half: Dp, pxPerMs: Float, viewPx: Float) {
    Canvas(Modifier.fillMaxSize()) {
        val tileW = 48.dp.toPx()
        val itemLeft = half.toPx() + item.startMs * pxPerMs
        val lo = (scroll.value - itemLeft).coerceAtLeast(0f)
        val hi = minOf(size.width, scroll.value + viewPx - itemLeft)
        if (hi <= lo || size.height <= 0f) return@Canvas
        val tileAspect = tileW / size.height
        var i = (lo / tileW).toInt()
        while (i * tileW < hi) {
            val srcMs = item.inMs + ((i * tileW + tileW / 2) / pxPerMs).toLong()
            val bmp = vm.thumbs.get(item.uri!!, (srcMs / 1000).toInt())
            val dx = i * tileW
            val dw = minOf(tileW, size.width - dx)
            if (bmp != null && dw >= 1f) {
                val bAspect = bmp.width.toFloat() / bmp.height
                var sw: Int; var sh: Int
                if (bAspect > tileAspect) { sh = bmp.height; sw = (bmp.height * tileAspect).toInt() }
                else { sw = bmp.width; sh = (bmp.width / tileAspect).toInt() }
                sw = (sw * dw / tileW).toInt().coerceAtLeast(1)
                sh = sh.coerceAtLeast(1)
                drawImage(
                    bmp,
                    srcOffset = IntOffset((bmp.width - sw) / 2, (bmp.height - sh) / 2),
                    srcSize = IntSize(sw, sh),
                    dstOffset = IntOffset(dx.roundToInt(), 0),
                    dstSize = IntSize(dw.roundToInt(), size.height.roundToInt())
                )
            }
            i++
        }
    }
}

@Composable
private fun PlayheadTime(vm: EditorViewModel, modifier: Modifier) {
    Text(
        fmtTime(vm.posMs), color = Color.White, fontSize = 12.sp,
        modifier = modifier.background(Color(0xFFFF3B30), RoundedCornerShape(8.dp)).padding(horizontal = 8.dp, vertical = 2.dp)
    )
}
