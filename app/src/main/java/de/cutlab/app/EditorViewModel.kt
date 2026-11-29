package de.cutlab.app

import android.app.Application
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.SystemClock
import android.provider.OpenableColumns
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import kotlinx.coroutines.flow.collectLatest
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.abs
import java.util.Collections
import kotlin.math.roundToInt
import java.util.UUID

private const val MIN = 200L

/** Magnetische Hilfslinien (Anteil von Breite/Hoehe): Raender, Goldener Schnitt, Mitte. */
val GUIDES_X = floatArrayOf(0.1f, 0.5f, 0.9f)
val GUIDES_Y = floatArrayOf(0.1f, 0.382f, 0.5f, 0.618f, 0.9f)

class EditorViewModel(app: Application) : AndroidViewModel(app) {
    val engine = PreviewEngine(app)
    val images = ImageCache(app)
    val painter = OverlayPainter({ images.get(it) })
    val thumbs = ThumbCache(app)
    val waves = WaveCache(app)

    var project by mutableStateOf(Project()); private set
    var undoCount by mutableIntStateOf(0); private set      // muss VOR dem init-Block stehen
    var posMs by mutableLongStateOf(0L); private set
    var playing by mutableStateOf(false); private set
    var magnet by mutableStateOf(true)                // Andocken an Anfaenge/Enden
    var hold by mutableStateOf(false)              // Abspielkopf wird gerade gezogen: Wiedergabe wartet
    var selection by mutableStateOf<Selection?>(null); private set
    var zoom by mutableFloatStateOf(70f)            // dp pro Sekunde
    var busy by mutableStateOf<String?>(null); private set
    var busyProgress by mutableFloatStateOf(-1f); private set
    var message by mutableStateOf<String?>(null)
    var showProjects by mutableStateOf(false)
    var showSubList by mutableStateOf(false)
    var trackSel by mutableStateOf<Pair<Kind, Int>?>(null); private set     // ganze Spur ausgewaehlt (z. B. Lautstaerke fuer alle Clips)
    var loop by mutableStateOf(false)                                        // Endlos-Wiedergabe
    var fullscreen by mutableStateOf(false)
    var timelineDp by mutableFloatStateOf(150f)          // Hoehe der Timeline, per Griff verstellbar
    var presets by mutableStateOf<List<SubPreset>>(emptyList()); private set
    var defaultPreset by mutableStateOf<String?>(null); private set
    var snapX by mutableStateOf<Float?>(null); private set
    var selBarX by mutableFloatStateOf(0f)                       // verschobene Position der Kreuz/Muelleimer-Leiste in der Zeitleiste (px)
    var selBarY by mutableFloatStateOf(0f)
    var inspOpen by mutableStateOf(false)                        // Seitenfenster mit Zahlenfeldern in der Vorschau
    var rotSnap by mutableStateOf<Float?>(null); private set     // gerade eingerastete Drehung (fuer das Vibrieren)
    var snapY by mutableStateOf<Float?>(null); private set
    var dragging by mutableStateOf(false); private set
    var pz by mutableFloatStateOf(1f); private set       // Zoom der Vorschau (nur Ansicht, nicht Export)
    var pox by mutableFloatStateOf(0f); private set
    var poy by mutableFloatStateOf(0f); private set
    private var rawX = 0f
    private var rawY = 0f
    var projectList by mutableStateOf<List<ProjectInfo>>(emptyList()); private set
    var currentId: String = ""; private set

    private val undoStack = ArrayDeque<Project>()
    private var nextId = 1L
    private var lastLive = 0L
    var snapGuideMs by mutableStateOf<Long?>(null); private set     // gelbe Einrast-Linie in der Timeline
    var dragInfo by mutableStateOf<String?>(null); private set      // Zeitanzeige beim Ziehen/Kuerzen
    private var lastDragged: Selection? = null
    var dragEdgeMs by mutableStateOf<Long?>(null); private set      // Kante, die gerade gezogen wird (rote Markierung)
    private var posBefore = 0L
    private var anchorMs = 0L                                          // Playhead vor dem Ziehen (zum Einrasten)
    private var dragRaw = Float.NaN
    private var laneAcc = 0f
    private var zoomBefore = 0f
    private var setupRunning = false
    private var job: Job? = null
    private var exporter: Exporter? = null

    private data class Meta(val uri: String, val dur: Long, val w: Int, val h: Int, val hasAudio: Boolean = true)

    init {
        PresetStore.load(app).let { presets = it.first; defaultPreset = it.second }
        val id = ProjectStore.lastId(app) ?: ProjectStore.newId().also { ProjectStore.save(app, it, newProjectData()) }
        currentId = id
        ProjectStore.setLast(app, id)
        applyLoaded(ProjectStore.load(app, id) ?: Project())
        firstRunSetup()
        viewModelScope.launch {
            snapshotFlow { project }.collectLatest { p ->
                delay(600)
                withContext(Dispatchers.IO) { try { ProjectStore.save(getApplication(), currentId, p) } catch (_: Exception) {} }
            }
        }
        viewModelScope.launch {
            var last = SystemClock.uptimeMillis()
            while (true) {
                delay(30)
                val now = SystemClock.uptimeMillis()
                val dt = now - last
                last = now
                if (playing && !hold) {
                    posMs += dt
                    val tot = project.totalMs
                    if (posMs >= tot) { if (loop && tot > 0L) posMs = 0L else { posMs = tot; playing = false } }
                }
                engine.updateGains(project.clips)
                engine.sync(posMs, playing && !hold)
                engine.syncAudio(project.audios, playing && !hold, posMs)
                engine.syncVideos(project.videos, playing && !hold, posMs)
            }
        }
    }

    override fun onCleared() { saveNow(); engine.release(); thumbs.release(); waves.release() }

    private fun nid() = nextId++
    private fun snap() { undoStack.addLast(project); if (undoStack.size > 50) undoStack.removeFirst(); undoCount = undoStack.size }
    fun pause() { playing = false }
    private fun set(p: Project, syncClips: Boolean = false) {
        project = p
        if (syncClips) engine.setClips(p.clips, posMs)
    }
    private fun live(f: (Project) -> Project) {
        val now = SystemClock.uptimeMillis()
        if (now - lastLive > 700) snap()
        lastLive = now
        project = f(project)
    }

    // ---------- Wiedergabe ----------
    fun select(s: Selection?) { selection = s; trackSel = null }
    fun selectTrack(k: Kind, lane: Int) { selection = null; trackSel = k to lane }
    /** Beim Spulen am Lineal: rastet an Anfaengen/Enden aller Elemente ein (wenn der Magnet an ist). */
    fun snapPlayhead(ms: Long): Long {
        if (!magnet) return ms
        val p = project
        val pts = ArrayList<Long>()
        pts.add(0L)
        p.clips.forEach { pts.add(it.startMs); pts.add(it.startMs + it.durMs) }
        p.videos.forEach { pts.add(it.startMs); pts.add(it.startMs + it.durMs) }
        p.images.forEach { pts.add(it.startMs); pts.add(it.startMs + it.durMs) }
        p.texts.forEach { pts.add(it.startMs); pts.add(it.startMs + it.durMs) }
        p.subs.forEach { pts.add(it.startMs); pts.add(it.endMs) }
        p.audios.forEach { pts.add(it.startMs); pts.add(it.startMs + it.durMs) }
        val best = pts.minByOrNull { abs(it - ms) } ?: return ms
        return if (abs(best - ms) <= (10f * 1000f / zoom).toLong()) best else ms
    }
    fun seekTo(ms: Long) { posMs = ms.coerceIn(0L, project.totalMs) }
    fun togglePlay() {
        val total = project.totalMs
        if (total <= 0L) return
        if (playing) playing = false else { if (posMs >= total) posMs = 0L; playing = true }
    }
    fun onPreviewTap() {
        val k = selection?.kind
        if (k == Kind.TEXT || k == Kind.IMAGE || k == Kind.SUB || k == Kind.VIDEO) selection = null else togglePlay()
    }

    fun undo() {
        val p = undoStack.removeLastOrNull() ?: return
        undoCount = undoStack.size
        project = p
        engine.setClips(p.clips, posMs)
        posMs = posMs.coerceAtMost(p.totalMs)
        selection = null
    }

    // ---------- Importieren ----------
    private fun probe(u: Uri): Meta? {
        val r = MediaMetadataRetriever()
        return try {
            r.setDataSource(getApplication<Application>(), u)
            val d = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: return null
            var w = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
            var h = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
            val rot = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
            if (rot == 90 || rot == 270) { val t = w; w = h; h = t }
            Meta(u.toString(), d, w, h, r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) == "yes")
        } catch (e: Exception) { null } finally { r.release() }
    }

    private fun nameOf(u: Uri): String = try {
        getApplication<Application>().contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
    } catch (e: Exception) { null } ?: "Musik"

    /** Kopiert eine ausgewaehlte Datei in den App-Speicher, damit sie nach einem Neustart noch da ist. */
    private fun importFile(u: Uri, ext: String): String? = try {
        val f = File(ProjectStore.mediaDir(getApplication(), currentId), "${UUID.randomUUID()}.$ext")
        getApplication<Application>().contentResolver.openInputStream(u)!!.use { i -> f.outputStream().use { i.copyTo(it) } }
        Uri.fromFile(f).toString()
    } catch (e: Exception) { null }

    // ---------- Projekte ----------
    private fun applyLoaded(loaded: Project) {
        fun ok(u: String) = Uri.parse(u).path?.let { File(it).exists() } ?: false
        val p = loaded.copy(
            clips = loaded.clips.filter { ok(it.uri) },
            images = loaded.images.filter { ok(it.uri) },
            audios = loaded.audios.filter { ok(it.uri) },
            videos = loaded.videos.filter { ok(it.uri) }
        )
        undoStack.clear(); undoCount = 0; selection = null; posMs = 0; resetPreviewZoom()
        project = p
        nextId = (p.clips.map { it.id } + p.texts.map { it.id } + p.images.map { it.id } +
            p.audios.map { it.id } + p.videos.map { it.id } + p.subs.map { it.id }).maxOrNull()?.plus(1) ?: 1L
        engine.setClips(p.clips, 0)
    }

    /** Neues Projekt startet mit der Standard-Untertitelvorlage (falls gesetzt). */
    private fun newProjectData() = Project(
        name = "Projekt " + java.text.SimpleDateFormat("dd.MM. HH:mm", java.util.Locale.GERMANY).format(java.util.Date()),
        subStyle = presets.find { it.name == defaultPreset }?.style ?: SubStyle()
    )

    // ---------- Untertitel-Vorlagen ----------
    private fun persistPresets() { try { PresetStore.save(getApplication(), presets, defaultPreset) } catch (_: Exception) {} }

    fun savePreset(name: String) {
        presets = presets.filter { it.name != name } + SubPreset(name, project.subStyle)
        persistPresets()
    }

    fun applyPreset(p: SubPreset) { snap(); project = project.copy(subStyle = p.style) }

    fun deletePreset(name: String) {
        presets = presets.filter { it.name != name }
        if (defaultPreset == name) defaultPreset = null
        persistPresets()
    }

    fun toggleDefaultPreset(name: String) {
        defaultPreset = if (defaultPreset == name) null else name
        persistPresets()
    }

    private fun saveNow() { try { ProjectStore.save(getApplication(), currentId, project) } catch (_: Exception) {} }

    private fun switchTo(id: String) {
        playing = false
        currentId = id
        ProjectStore.setLast(getApplication(), id)
        applyLoaded(ProjectStore.load(getApplication(), id) ?: Project())
        showProjects = false
    }

    private fun refreshList() {
        viewModelScope.launch { projectList = withContext(Dispatchers.IO) { ProjectStore.list(getApplication()) } }
    }

    fun openList() { saveNow(); showProjects = true; refreshList() }

    fun openProject(id: String) {
        if (id == currentId) { showProjects = false; return }
        saveNow(); switchTo(id)
    }

    fun createProject() {
        saveNow()
        val id = ProjectStore.newId()
        ProjectStore.save(getApplication(), id, newProjectData())
        switchTo(id)
    }

    fun deleteProject(id: String) {
        ProjectStore.delete(getApplication(), id)
        if (id == currentId) {
            val other = ProjectStore.list(getApplication()).firstOrNull()?.id
            if (other != null) switchTo(other).also { showProjects = true }
            else { val nid = ProjectStore.newId(); ProjectStore.save(getApplication(), nid, newProjectData()); switchTo(nid); showProjects = true }
        }
        refreshList()
    }

    fun renameProject(id: String, name: String) {
        val n = name.trim().ifEmpty { "Projekt" }
        if (id == currentId) { project = project.copy(name = n); saveNow() }
        else ProjectStore.load(getApplication(), id)?.let { ProjectStore.save(getApplication(), id, it.copy(name = n)) }
        refreshList()
    }

    fun addVideos(uris: List<Uri>) {
        if (uris.isEmpty()) return
        viewModelScope.launch {
            busy = "Video wird importiert ..."; busyProgress = -1f
            val metas = try {
                withContext(Dispatchers.IO) { uris.mapNotNull { u -> importFile(u, "mp4")?.let { probe(Uri.parse(it)) } } }
            } finally { busy = null }
            if (metas.isEmpty()) { message = "Video konnte nicht gelesen werden."; return@launch }
            snap()
            var p = project
            if (p.clips.isEmpty()) {
                val m = metas.first()
                p = p.copy(aspect = if (m.h > m.w) AspectPreset.PORTRAIT else if (m.w > m.h) AspectPreset.LANDSCAPE else AspectPreset.SQUARE)
            }
            var cursor = p.clips.maxOfOrNull { it.startMs + it.durMs } ?: 0L
            for (m in metas) {
                p = p.copy(clips = p.clips + Clip(nid(), m.uri, m.dur, 0, m.dur, cursor, m.w.coerceAtLeast(1).toFloat() / m.h.coerceAtLeast(1), m.hasAudio))
                cursor += m.dur
            }
            set(p, true)
        }
    }

    private fun slot(): Pair<Long, Long> = posMs to 3000L

    fun addText(newLane: Boolean = false): Long? {
        snap()
        val (s, d) = slot()
        val id = nid()
        set(project.copy(texts = project.texts + TextItem(id, "Text", s, d, lane = laneFor(newLane, project.texts.map { Triple(it.lane, it.startMs, it.startMs + it.durMs) }, s, s + d))))
        selection = Selection(Kind.TEXT, id)
        return id
    }

    fun addImage(uri: Uri, newLane: Boolean = false) {
        viewModelScope.launch {
            val local = withContext(Dispatchers.IO) { importFile(uri, "jpg")?.also { images.get(it) } }
            if (local == null) { message = "Bild konnte nicht gelesen werden."; return@launch }
            snap()
            val (s, d) = slot()
            val id = nid()
            set(project.copy(images = project.images + ImageItem(id, local, s, d, lane = laneFor(newLane, project.images.map { Triple(it.lane, it.startMs, it.startMs + it.durMs) }, s, s + d))))
            selection = Selection(Kind.IMAGE, id)
        }
    }

    fun addAudio(uri: Uri, newLane: Boolean = false) {
        viewModelScope.launch {
            val name = withContext(Dispatchers.IO) { nameOf(uri) }
            val meta = withContext(Dispatchers.IO) {
                importFile(uri, name.substringAfterLast('.', "mp3").take(5))?.let { probe(Uri.parse(it)) }
            }
            if (meta == null) { message = "Audio konnte nicht gelesen werden."; return@launch }
            val total = project.totalMs
            val start = posMs
            val dur = if (total > start + MIN) minOf(meta.dur, total - start) else meta.dur
            snap()
            val id = nid()
            set(project.copy(audios = project.audios + AudioItem(id, meta.uri, name, meta.dur, start, 0, dur, lane = laneFor(newLane, project.audios.map { Triple(it.lane, it.startMs, it.startMs + it.durMs) }, start, start + dur))))
            selection = Selection(Kind.AUDIO, id)
        }
    }

    /** Zusaetzliches Video auf einer Overlay-Spur (Bild-in-Bild / Ueberblenden). */
    fun addOverlayVideo(uri: Uri, newLane: Boolean = true) {
        viewModelScope.launch {
            busy = "Video wird importiert ..."; busyProgress = -1f
            val meta = try {
                withContext(Dispatchers.IO) { importFile(uri, "mp4")?.let { probe(Uri.parse(it)) } }
            } finally { busy = null }
            if (meta == null || meta.w <= 0 || meta.h <= 0) { message = "Video konnte nicht gelesen werden."; return@launch }
            val start = posMs
            val dur = meta.dur
            val lane = laneFor(newLane, project.videos.map { Triple(it.track, it.startMs, it.startMs + it.durMs) }, start, start + dur)
            snap()
            val id = nid()
            set(project.copy(videos = project.videos + VideoItem(
                id, meta.uri, meta.dur, meta.w.toFloat() / meta.h, start, 0, dur,
                track = lane, hasAudio = meta.hasAudio
            )))
            selection = Selection(Kind.VIDEO, id)
        }
    }

    fun setAspect(a: AspectPreset) { snap(); project = project.copy(aspect = a) }

    // ---------- Schneiden / Loeschen / Text ----------
    fun split() {
        val cs = project.clips
        val c = cs.firstOrNull { posMs > it.startMs + 250 && posMs < it.startMs + it.durMs - 250 }
        if (c == null) { message = "Playhead an die Stelle setzen, an der geschnitten werden soll."; return }
        snap()
        val cut = c.inMs + (posMs - c.startMs)
        val l = c.copy(outMs = cut, fadeOutMs = 0)
        val r = c.copy(id = nid(), inMs = cut, startMs = posMs, fadeInMs = 0)
        set(project.copy(clips = cs.map { if (it.id == c.id) l else it } + r), true)
        selection = Selection(Kind.CLIP, r.id)
    }

    fun deleteSelected() {
        val ts = trackSel
        if (selection == null && ts != null) { deleteTrack(ts.first, ts.second); return }      // ganze Spur ausgewaehlt
        val s = selection ?: return
        snap()
        val p = project
        val np = when (s.kind) {
            Kind.CLIP -> p.copy(clips = p.clips.filter { it.id != s.id })
            Kind.TEXT -> p.copy(texts = p.texts.filter { it.id != s.id })
            Kind.IMAGE -> p.copy(images = p.images.filter { it.id != s.id })
            Kind.AUDIO -> p.copy(audios = p.audios.filter { it.id != s.id })
            Kind.VIDEO -> p.copy(videos = p.videos.filter { it.id != s.id })
            Kind.SUB -> p.copy(subs = p.subs.filter { it.id != s.id })
        }
        selection = null
        set(np, s.kind == Kind.CLIP)
        posMs = posMs.coerceAtMost(np.totalMs)
    }

    /** Loescht alle Elemente einer Spur (z. B. alle Untertitel auf einmal). */
    fun deleteTrack(k: Kind, lane: Int) {
        snap()
        val p = project
        project = when (k) {
            Kind.CLIP -> p.copy(clips = emptyList())
            Kind.VIDEO -> p.copy(videos = p.videos.filter { it.track != lane })
            Kind.SUB -> p.copy(subs = emptyList())
            Kind.TEXT -> p.copy(texts = p.texts.filter { it.lane != lane })
            Kind.IMAGE -> p.copy(images = p.images.filter { it.lane != lane })
            Kind.AUDIO -> p.copy(audios = p.audios.filter { it.lane != lane })
        }
        selection = null; trackSel = null
        compactLanes()
        engine.setClips(project.clips, posMs)
        posMs = posMs.coerceAtMost(project.totalMs)
    }

    fun setText(sel: Selection, text: String) {
        snap()
        val p = project
        project = when (sel.kind) {
            Kind.TEXT -> p.copy(texts = p.texts.map { if (it.id == sel.id) it.copy(text = text) else it })
            Kind.SUB -> p.copy(subs = p.subs.map { if (it.id == sel.id) it.copy(text = text, words = evenWords(text, it.startMs, it.endMs)) else it })
            else -> p
        }
    }

    // ---------- Live-Aenderungen (Gesten, Slider) ----------
    fun beginTransform() {
        val s = selection ?: return
        val p = project
        when (s.kind) {
            Kind.TEXT -> p.texts.find { it.id == s.id }?.let { rawX = it.x; rawY = it.y }
            Kind.IMAGE -> p.images.find { it.id == s.id }?.let { rawX = it.x; rawY = it.y }
            Kind.VIDEO -> p.videos.find { it.id == s.id }?.let { rawX = it.x; rawY = it.y }
            Kind.SUB -> { rawX = p.subStyle.x; rawY = p.subStyle.y }
            Kind.CLIP -> p.clips.find { it.id == s.id }?.let { rawX = it.x; rawY = it.y }
            else -> {}
        }
        rawRot = when (s.kind) {
            Kind.CLIP -> p.clips.find { it.id == s.id }?.xf?.rot
            Kind.VIDEO -> p.videos.find { it.id == s.id }?.xf?.rot
            Kind.IMAGE -> p.images.find { it.id == s.id }?.xf?.rot
            else -> null
        } ?: 0f
        dragging = true
    }

    fun endTransform() { dragging = false; snapX = null; snapY = null }

    private fun snapTo(v: Float, g: FloatArray): Pair<Float, Float?> {
        val n = g.minByOrNull { abs(it - v) } ?: return v to null
        return if (abs(n - v) < 0.02f) n to n else v to null
    }

    /** Verschieben/Skalieren eines Overlays; rastet sanft an den Hilfslinien ein, laesst sich aber weiterziehen. */
    private var rawRot = 0f

    /** Aktuelle Mitte des ausgewaehlten Elements (Anteil der Flaeche). */
    private fun currentXY(s: Selection): Pair<Float, Float> = when (s.kind) {
        Kind.TEXT -> project.texts.find { it.id == s.id }?.let { it.x to it.y }
        Kind.IMAGE -> project.images.find { it.id == s.id }?.let { it.x to it.y }
        Kind.VIDEO -> project.videos.find { it.id == s.id }?.let { it.x to it.y }
        Kind.CLIP -> project.clips.find { it.id == s.id }?.let { it.x to it.y }
        Kind.SUB -> project.subStyle.x to project.subStyle.y
        else -> null
    } ?: (0.5f to 0.5f)

    /** Verschiebung d (in Bildpunkten) und Linie (Anteil), wenn Rand/Mitte des Elements nahe an Rand/Mitte der Leinwand liegt. */
    private fun edgeSnap(lo: Float, hi: Float, size: Float, thr: Float): Pair<Float, Float>? {
        var best: Pair<Float, Float>? = null
        for ((pos, tg) in listOf(lo to 0f, hi to size, (lo + hi) / 2f to size / 2f, lo to size / 2f, hi to size / 2f)) {
            val d = tg - pos
            val bb = best
            if (abs(d) < thr && (bb == null || abs(d) < abs(bb.first))) best = d to tg / size
        }
        return best
    }

    /** Drehung mit sanftem Einrasten bei 0/45/90 ... Grad; liefert -180..180. */
    private fun rotStep(dr: Float): Float {
        rawRot += dr
        var r = rawRot % 360f
        if (r > 180f) r -= 360f
        if (r < -180f) r += 360f
        val n = Math.round(r / 45f) * 45f
        val zone = if (Math.round(n / 45f) % 2 == 0) 7f else 4f      // 0/90/180 haften staerker (Huerde zum Loesen), 45 etwas weniger
        val hit = abs(n - r) < zone
        rotSnap = if (hit) n else null
        return if (hit) n else r
    }

    fun transform(dx: Float, dy: Float, z: Float, dr: Float = 0f) {
        val s = selection ?: return
        val rot = rotStep(dr)
        val lo = if (s.kind == Kind.CLIP || s.kind == Kind.VIDEO) -0.5f else 0f
        val hi = if (s.kind == Kind.CLIP || s.kind == Kind.VIDEO) 1.5f else 1f
        val (curX, curY) = currentXY(s)
        rawX = (rawX + dx).coerceIn(lo, hi)
        rawY = (rawY + dy).coerceIn(lo, hi)
        // Andocken: Rand, Mitte und Ecken des Elements an Rand und Mitte der Leinwand; sonst an die Hilfslinien
        val b = painter.bounds[s.id]
        val W = painter.cw.toFloat(); val H = painter.ch.toFloat()
        var ex: Pair<Float, Float>? = null; var ey: Pair<Float, Float>? = null
        if (b != null && W > 1f && H > 1f) {
            val dxp = (rawX - curX) * W; val dyp = (rawY - curY) * H; val thr = 0.02f * W
            ex = edgeSnap(b.left + dxp, b.right + dxp, W, thr)
            ey = edgeSnap(b.top + dyp, b.bottom + dyp, H, thr)
        }
        // Andocken beim Groesserziehen: Kanten des Elements rasten an den Kanten der Leinwand ein
        var zz = z
        if (b != null && z != 1f && W > 1f && H > 1f) {
            val thr = 0.02f * W
            val ecx = (b.left + b.right) / 2f + (rawX - curX) * W; val ecy = (b.top + b.bottom) / 2f + (rawY - curY) * H
            val hw = (b.right - b.left) / 2f * z; val hh = (b.bottom - b.top) / 2f * z
            var bestF = 1f; var bestD = thr
            fun tryEdge(edge: Float, target: Float, c: Float, half: Float) {
                val d = abs(edge - target)
                if (d < bestD && half > 1f) { bestD = d; bestF = abs(target - c) / half }
            }
            tryEdge(ecx - hw, 0f, ecx, hw); tryEdge(ecx + hw, W, ecx, hw)
            tryEdge(ecy - hh, 0f, ecy, hh); tryEdge(ecy + hh, H, ecy, hh)
            if (bestF in 0.8f..1.25f) zz = z * bestF
        }
        val (gsx, ggx) = snapTo(rawX, GUIDES_X)
        val (gsy, ggy) = snapTo(rawY, GUIDES_Y)
        val sx = if (ex != null) rawX + ex.first / W else gsx
        val sy = if (ey != null) rawY + ey.first / H else gsy
        val gx = if (ex != null) ex.second else ggx
        val gy = if (ey != null) ey.second else ggy
        snapX = gx
        snapY = gy
        live { p ->
            when (s.kind) {
                Kind.TEXT -> p.copy(texts = p.texts.map {
                    if (it.id == s.id) it.copy(x = sx, y = sy, size = (it.size * zz).coerceIn(0.02f, 0.25f)) else it
                })
                Kind.IMAGE -> p.copy(images = p.images.map {
                    if (it.id == s.id) it.copy(x = sx, y = sy, scale = (it.scale * zz).coerceIn(0.05f, 1.5f), xf = it.xf.copy(rot = rot)) else it
                })
                Kind.VIDEO -> p.copy(videos = p.videos.map {
                    if (it.id == s.id) it.copy(x = sx, y = sy, scale = (it.scale * zz).coerceIn(0.1f, 1.5f), xf = it.xf.copy(rot = rot)) else it
                })
                Kind.CLIP -> p.copy(clips = p.clips.map {
                    if (it.id == s.id) it.copy(x = sx, y = sy, sc = (it.sc * zz).coerceIn(0.1f, 5f), xf = it.xf.copy(rot = rot)) else it
                })
                Kind.SUB -> p.copy(subStyle = p.subStyle.copy(x = sx, y = sy, size = (p.subStyle.size * zz).coerceIn(0.025f, 0.15f)))
                else -> p
            }
        }
    }

    fun zoomPreview(z: Float, panX: Float, panY: Float, w: Float, h: Float) {
        pz = (pz * z).coerceIn(1f, 5f)
        val mx = (pz - 1f) * w / 2f
        val my = (pz - 1f) * h / 2f
        pox = (pox + panX).coerceIn(-mx, mx)
        poy = (poy + panY).coerceIn(-my, my)
    }

    fun resetPreviewZoom() { pz = 1f; pox = 0f; poy = 0f }

    fun setTextSize(id: Long, v: Float) = live { p -> p.copy(texts = p.texts.map { if (it.id == id) it.copy(size = v) else it }) }
    fun setTextColor(id: Long, c: Int) = live { p -> p.copy(texts = p.texts.map { if (it.id == id) it.copy(color = c) else it }) }
    fun trackGain(k: Kind, lane: Int): Float = when (k) {
        Kind.CLIP -> project.clips.firstOrNull { it.hasAudio }?.gainDb
        Kind.VIDEO -> project.videos.firstOrNull { it.track == lane && it.hasAudio }?.gainDb
        Kind.AUDIO -> project.audios.firstOrNull { it.lane == lane }?.gainDb
        else -> null
    } ?: 0f

    fun trackHasAudio(k: Kind, lane: Int): Boolean = when (k) {
        Kind.CLIP -> project.clips.any { it.hasAudio }
        Kind.VIDEO -> project.videos.any { it.track == lane && it.hasAudio }
        Kind.AUDIO -> project.audios.any { it.lane == lane }
        else -> false
    }

    /** Lautstaerke fuer ALLE Elemente einer Spur auf einmal. */
    fun setTrackGain(k: Kind, lane: Int, db: Float) = live { p ->
        when (k) {
            Kind.CLIP -> p.copy(clips = p.clips.map { it.copy(gainDb = db) })
            Kind.VIDEO -> p.copy(videos = p.videos.map { if (it.track == lane) it.copy(gainDb = db) else it })
            Kind.AUDIO -> p.copy(audios = p.audios.map { if (it.lane == lane) it.copy(gainDb = db) else it })
            else -> p
        }
    }

    fun setClipGain(id: Long, db: Float) = live { p -> p.copy(clips = p.clips.map { if (it.id == id) it.copy(gainDb = db) else it }) }
    fun setAudioGain(id: Long, db: Float) = live { p -> p.copy(audios = p.audios.map { if (it.id == id) it.copy(gainDb = db) else it }) }
    fun setVideoGain(id: Long, db: Float) = live { p -> p.copy(videos = p.videos.map { if (it.id == id) it.copy(gainDb = db, muted = false) else it }) }
    // ---------- Drehen / Zuschneiden / Einpassen (Hauptclip, Overlay-Video, Bild) ----------
    fun clipAt(t: Long): Clip? = project.clips.firstOrNull { t >= it.startMs && t < it.startMs + it.durMs }

    fun xfOf(k: Kind, id: Long): Xf? = when (k) {
        Kind.CLIP -> project.clips.find { it.id == id }?.xf
        Kind.VIDEO -> project.videos.find { it.id == id }?.xf
        Kind.IMAGE -> project.images.find { it.id == id }?.xf
        else -> null
    }

    fun setXf(k: Kind, id: Long, f: (Xf) -> Xf) = live { p ->
        when (k) {
            Kind.CLIP -> p.copy(clips = p.clips.map { if (it.id == id) it.copy(xf = f(it.xf)) else it })
            Kind.VIDEO -> p.copy(videos = p.videos.map { if (it.id == id) it.copy(xf = f(it.xf)) else it })
            Kind.IMAGE -> p.copy(images = p.images.map { if (it.id == id) it.copy(xf = f(it.xf)) else it })
            else -> p
        }
    }

    fun setClipSc(id: Long, v: Float) = live { p -> p.copy(clips = p.clips.map { if (it.id == id) it.copy(sc = v) else it }) }

    /** mode: 0 = einpassen (Bild ganz sichtbar), 1 = fuellen (Flaeche ganz bedeckt), 2 = alles zuruecksetzen */
    fun fitClip(id: Long, mode: Int) = live { p ->
        p.copy(clips = p.clips.map {
            if (it.id != id) it else {
                val (fw, fh) = fitFrac(it.aspect, p.aspect.ratio)
                val sc = if (mode == 1) maxOf(1f / fw, 1f / fh) else 1f
                it.copy(x = 0.5f, y = 0.5f, sc = sc, xf = if (mode == 2) Xf() else it.xf)
            }
        })
    }

    fun resetXf(k: Kind, id: Long) {
        if (k == Kind.CLIP) { fitClip(id, 2); return }
        live { p ->
            p.copy(
                videos = p.videos.map { if (it.id == id && k == Kind.VIDEO) it.copy(xf = Xf(), x = 0.5f, y = 0.5f, scale = 0.5f) else it },
                images = p.images.map { if (it.id == id && k == Kind.IMAGE) it.copy(xf = Xf(), x = 0.5f, y = 0.5f, scale = 0.4f) else it }
            )
        }
    }

    /** Oberstes Element (ausser Hauptclip) an dieser Stelle der Vorschau, damit Antippen es auswaehlt. */
    fun hitAt(x: Float, y: Float): Selection? {
        val t = posMs
        val b = painter.bounds
        fun inside(id: Long) = b[id]?.let { x >= it.left && x <= it.right && y >= it.top && y <= it.bottom } == true
        val p = project
        p.subs.firstOrNull { t >= it.startMs && t < it.endMs && inside(it.id) }?.let { return Selection(Kind.SUB, it.id) }
        p.texts.filter { t >= it.startMs && t < it.startMs + it.durMs }.sortedByDescending { it.lane }.firstOrNull { inside(it.id) }?.let { return Selection(Kind.TEXT, it.id) }
        p.images.filter { t >= it.startMs && t < it.startMs + it.durMs }.sortedByDescending { it.lane }.firstOrNull { inside(it.id) }?.let { return Selection(Kind.IMAGE, it.id) }
        p.videos.filter { t >= it.startMs && t < it.startMs + it.durMs }.sortedByDescending { it.track }.firstOrNull { inside(it.id) }?.let { return Selection(Kind.VIDEO, it.id) }
        return null
    }

    var rowLevel by mutableIntStateOf(0)                       // Spurhoehe: 0 klein, 1 mittel, 2 gross
    val rowDp: Int get() = intArrayOf(30, 46, 70)[rowLevel.coerceIn(0, 2)]
    fun cycleRows() { rowLevel = (rowLevel + 1) % 3 }

    fun setVideoScale(id: Long, v: Float) = live { p -> p.copy(videos = p.videos.map { if (it.id == id) it.copy(scale = v) else it }) }
    fun setVideoMuted(id: Long, m: Boolean) { snap(); project = project.copy(videos = project.videos.map { if (it.id == id) it.copy(muted = m) else it }) }
    fun setFade(k: Kind, id: Long, fin: Long, fout: Long) {
        snap()
        project = when (k) {
            Kind.CLIP -> project.copy(clips = project.clips.map { if (it.id == id) it.copy(fadeInMs = fin.coerceIn(0, it.durMs), fadeOutMs = fout.coerceIn(0, it.durMs)) else it })
            Kind.AUDIO -> project.copy(audios = project.audios.map { if (it.id == id) it.copy(fadeInMs = fin.coerceIn(0, it.durMs), fadeOutMs = fout.coerceIn(0, it.durMs)) else it })
            else -> project
        }
    }

    /** Uebergang zwischen dem Clip und seinem Nachbarn: Aus-/Einblenden ueber Schwarz mit gleicher Laenge (0 = hart). */
    fun setTransition(id: Long, ms: Long) {
        val cs = project.clips.sortedBy { it.startMs }
        val i = cs.indexOfFirst { it.id == id }
        if (i < 0) return
        snap()
        val a = cs[i]
        val b = cs.getOrNull(i + 1)
        project = project.copy(clips = project.clips.map {
            when {
                it.id == a.id -> it.copy(fadeOutMs = minOf(ms, it.durMs), vFadeOut = -1L)
                b != null && it.id == b.id -> it.copy(fadeInMs = minOf(ms, it.durMs), vFadeIn = -1L)
                else -> it
            }
        })
    }

    /** Ziehpunkt an der Zeitleiste: Ein-/Ausblenden fuer Ton und Bild gemeinsam (links = Einblenden, rechts = Ausblenden). */
    fun dragFade(k: Kind, id: Long, left: Boolean, dxMs: Float) {
        live { p ->
            fun nv(cur: Long, other: Long, dur: Long): Long = (cur + dxMs).toLong().coerceIn(0L, (dur - other).coerceAtLeast(0L))
            when (k) {
                Kind.CLIP -> p.copy(clips = p.clips.map { c -> if (c.id != id) c else if (left) c.copy(fadeInMs = nv(c.fadeInMs, c.fadeOutMs, c.durMs), vFadeIn = -1L) else c.copy(fadeOutMs = nv(c.fadeOutMs, c.fadeInMs, c.durMs), vFadeOut = -1L) })
                Kind.AUDIO -> p.copy(audios = p.audios.map { a -> if (a.id != id) a else if (left) a.copy(fadeInMs = nv(a.fadeInMs, a.fadeOutMs, a.durMs)) else a.copy(fadeOutMs = nv(a.fadeOutMs, a.fadeInMs, a.durMs)) })
                Kind.VIDEO -> p.copy(videos = p.videos.map { v -> if (v.id != id) v else v.copy(fadeMs = nv(v.fadeMs, 0L, v.durMs / 2), vFade = -1L) })
                else -> p
            }
        }
    }

    /** Ton-Ein-/Ausblenden aus dem Panel: friert das Bild vorher ein, damit es nicht mitlaeuft. */
    fun setSoundFade(k: Kind, id: Long, fin: Long, fout: Long) {
        snap()
        project = when (k) {
            Kind.CLIP -> project.copy(clips = project.clips.map { if (it.id == id) it.copy(vFadeIn = it.picIn, vFadeOut = it.picOut, fadeInMs = fin.coerceIn(0, it.durMs), fadeOutMs = fout.coerceIn(0, it.durMs)) else it })
            Kind.VIDEO -> project.copy(videos = project.videos.map { if (it.id == id) it.copy(vFade = it.picFade, fadeMs = fin.coerceIn(0, it.durMs / 2)) else it })
            else -> project
        }
    }

    /** Bild-Ein-/Ausblenden getrennt vom Ton (Hauptclip: Ein und Aus einzeln, Overlay-Video: beide Seiten gleich). */
    fun setPicFade(k: Kind, id: Long, fin: Long, fout: Long) {
        snap()
        project = when (k) {
            Kind.CLIP -> project.copy(clips = project.clips.map { if (it.id == id) it.copy(vFadeIn = fin.coerceIn(0, it.durMs), vFadeOut = fout.coerceIn(0, it.durMs)) else it })
            Kind.VIDEO -> project.copy(videos = project.videos.map { if (it.id == id) it.copy(vFade = fin.coerceIn(0, it.durMs / 2)) else it })
            else -> project
        }
    }

    /** Position (x = nach rechts, y = nach oben) in Bildpunkten der Leinwand, Mitte = 0. */
    fun posPx(k: Kind, id: Long): Pair<Float, Float> {
        val (x, y) = currentXY(Selection(k, id))
        return (x - 0.5f) * project.aspect.w to -(y - 0.5f) * project.aspect.h
    }
    fun setPosPx(k: Kind, id: Long, px: Float?, py: Float?) = live { p ->
        val w = p.aspect.w.toFloat(); val h = p.aspect.h.toFloat()
        fun nx(old: Float) = if (px != null) px / w + 0.5f else old
        fun ny(old: Float) = if (py != null) 0.5f - py / h else old
        when (k) {
            Kind.CLIP -> p.copy(clips = p.clips.map { if (it.id == id) it.copy(x = nx(it.x), y = ny(it.y)) else it })
            Kind.VIDEO -> p.copy(videos = p.videos.map { if (it.id == id) it.copy(x = nx(it.x), y = ny(it.y)) else it })
            Kind.IMAGE -> p.copy(images = p.images.map { if (it.id == id) it.copy(x = nx(it.x), y = ny(it.y)) else it })
            else -> p
        }
    }

    fun setVideoFade(id: Long, ms: Long) { snap(); project = project.copy(videos = project.videos.map { if (it.id == id) it.copy(fadeMs = ms) else it }) }
    fun setVideoTrack(id: Long, t: Int) { snap(); project = project.copy(videos = project.videos.map { if (it.id == id) it.copy(track = t) else it }) }
    /** Deckkraft eines Overlay-Videos zum aktuellen Zeitpunkt (Ein-/Ausblenden). */
    fun videoAlpha(id: Long): Float {
        val v = project.videos.find { it.id == id } ?: return 1f
        return painter.videoAlpha(v, posMs)
    }
    fun setImageScale(id: Long, v: Float) = live { p -> p.copy(images = p.images.map { if (it.id == id) it.copy(scale = v) else it }) }
    fun setSubHidePunct(b: Boolean) { snap(); project = project.copy(subStyle = project.subStyle.copy(hidePunct = b)) }

    /** Text eines Untertitels in der Liste bearbeiten (Wortzeiten werden gleichmaessig neu verteilt). */
    fun setSubTextLive(id: Long, text: String) = live { p ->
        p.copy(subs = p.subs.map { if (it.id == id) it.copy(text = text, words = evenWords(text, it.startMs, it.endMs)) else it })
    }

    /** Untertitel auf den Stand der automatischen Erzeugung zuruecksetzen (Text, Zeiten, geloeschte kommen wieder). */
    fun resetSubs() {
        if (project.subsOrig.isEmpty()) return
        snap()
        set(project.copy(subs = project.subsOrig.map { it.copy() }))
    }

    fun deleteSubById(id: Long) {
        snap()
        project = project.copy(subs = project.subs.filter { it.id != id })
        if (selection?.id == id) selection = null
    }

    fun setSubKind(k: SubKind) { snap(); project = project.copy(subStyle = project.subStyle.copy(kind = k)) }
    fun setSubSize(v: Float) = live { p -> p.copy(subStyle = p.subStyle.copy(size = v)) }
    fun setTextOutline(id: Long, c: Int) = live { p -> p.copy(texts = p.texts.map { if (it.id == id) it.copy(outline = c) else it }) }
    fun setSubOutline(c: Int) = live { p -> p.copy(subStyle = p.subStyle.copy(outline = c)) }
    fun setSubColor(c: Int) = live { p -> p.copy(subStyle = p.subStyle.copy(color = c)) }
    fun setSubHighlight(c: Int) = live { p -> p.copy(subStyle = p.subStyle.copy(highlight = c)) }

    // ---------- Timeline-Drags ----------
    fun beginDrag() { snap(); dragRaw = Float.NaN; laneAcc = 0f; snapGuideMs = null; lastDragged = null; dragInfo = ""; anchorMs = posMs }

    /** Feinmodus: beim Verschieben/Kuerzen zoomt die Timeline heran und springt an die Kante (Anzeige im Vorschaubild). */
    fun beginFine(edgeMs: Long) {
        if (zoomBefore == 0f) { zoomBefore = zoom; posBefore = posMs }
        zoom = maxOf(zoom, 280f)
        seekTo(edgeMs)
    }

    private fun endFine() {
        if (zoomBefore != 0f) { zoom = zoomBefore; zoomBefore = 0f; posMs = posBefore.coerceAtMost(project.totalMs) }   // Playhead zurueck wie vorher
    }

    // ---------- Spuren (Lanes) ----------
    // Video: 0 = Video 1 (Hauptspur), 1.. = Overlay-Spuren (Video 2, 3, ...). Text/Bild/Ton: 0.. = Text 1, Text 2, ...
    private fun laneOf(k: Kind, id: Long): Int? = when (k) {
        Kind.CLIP -> if (project.clips.any { it.id == id }) 0 else null
        Kind.VIDEO -> project.videos.find { it.id == id }?.track?.plus(1)
        Kind.TEXT -> project.texts.find { it.id == id }?.lane
        Kind.IMAGE -> project.images.find { it.id == id }?.lane
        Kind.AUDIO -> project.audios.find { it.id == id }?.lane
        Kind.SUB -> null
    }

    /** Hoechste Spur, auf der andere Elemente liegen (so entsteht pro Zug hoechstens EINE neue Spur). */
    private fun maxLaneOthers(k: Kind, id: Long): Int {
        val p = project
        val lanes: List<Int> = when (k) {
            Kind.CLIP, Kind.VIDEO -> p.videos.filter { it.id != id }.map { it.track + 1 }
            Kind.TEXT -> p.texts.filter { it.id != id }.map { it.lane }
            Kind.IMAGE -> p.images.filter { it.id != id }.map { it.lane }
            Kind.AUDIO -> p.audios.filter { it.id != id }.map { it.lane }
            Kind.SUB -> emptyList()
        }
        val base = if (k == Kind.CLIP || k == Kind.VIDEO) 0 else -1      // Video 1 gibt es immer
        return maxOf(base, lanes.maxOrNull() ?: base)
    }

    private fun setLane(k: Kind, id: Long, l: Int) {
        val p = project
        when (k) {
            Kind.CLIP -> if (l >= 1) {
                // Hauptspur-Clip nach oben gezogen -> wird zu einem Overlay-Video (passend eingepasst)
                val c = p.clips.find { it.id == id } ?: return
                val fit = if (c.aspect >= p.aspect.ratio) 1f else c.aspect / p.aspect.ratio
                project = p.copy(
                    clips = p.clips.filter { it.id != id },
                    videos = p.videos + VideoItem(id, c.uri, c.srcDurMs, c.aspect, c.startMs, c.inMs, c.durMs, scale = fit, track = l - 1, hasAudio = c.hasAudio, gainDb = c.gainDb)
                )
                selection = Selection(Kind.VIDEO, id)
                engine.setClips(project.clips, posMs)
            }
            Kind.VIDEO -> if (l == 0) {
                // Overlay-Video nach unten auf Video 1 gezogen -> wird wieder ein Hauptspur-Clip
                val v = p.videos.find { it.id == id } ?: return
                project = p.copy(
                    videos = p.videos.filter { it.id != id },
                    clips = p.clips + Clip(id, v.uri, v.srcDurMs, v.inMs, v.inMs + v.durMs, v.startMs, v.aspect, v.hasAudio, v.gainDb)
                )
                selection = Selection(Kind.CLIP, id)
                engine.setClips(project.clips, posMs)
            } else {
                project = p.copy(videos = p.videos.map { if (it.id == id) it.copy(track = l - 1) else it })
            }
            Kind.TEXT -> project = p.copy(texts = p.texts.map { if (it.id == id) it.copy(lane = l) else it })
            Kind.IMAGE -> project = p.copy(images = p.images.map { if (it.id == id) it.copy(lane = l) else it })
            Kind.AUDIO -> project = p.copy(audios = p.audios.map { if (it.id == id) it.copy(lane = l) else it })
            Kind.SUB -> {}
        }
    }

    /** Senkrechtes Ziehen wechselt die Spur (Video/Text/Bild: nach oben = hoehere Spur, Ton: nach unten). */
    fun dragLane(k: Kind, id: Long, dyPx: Float, stridePx: Float) {
        if (k == Kind.SUB || stridePx <= 0f) return
        laneAcc += dyPx
        val steps = (laneAcc / stridePx).roundToInt()
        if (steps == 0) return
        laneAcc -= steps * stridePx
        val cur = laneOf(k, id) ?: return
        lastDragged = Selection(k, id)
        val delta = if (k == Kind.AUDIO) steps else -steps
        val nl = (cur + delta).coerceIn(0, minOf(maxLaneOthers(k, id) + 1, 6))
        if (nl != cur) setLane(k, id, nl)
    }

    /** Overlay: immer eine neue, hoehere Spur; sonst die niedrigste freie. */
    private fun laneFor(newLane: Boolean, occupied: List<Triple<Int, Long, Long>>, start: Long, end: Long): Int =
        if (newLane) minOf((occupied.maxOfOrNull { it.first } ?: -1) + 1, 5) else freeLane(occupied, start, end)

    /** Niedrigste Spur, auf der im Zeitraum noch nichts liegt. */
    private fun freeLane(occupied: List<Triple<Int, Long, Long>>, start: Long, end: Long): Int {
        for (l in 0 until 5) if (occupied.none { it.first == l && it.second < end && it.third > start }) return l
        return 5
    }

    /** Leere Spuren zwischendurch entfernen (Overlay-Spuren zaehlen ab 0, Video 1 bleibt immer). */
    private fun compactLanes() {
        val p = project
        fun map(lanes: List<Int>): Map<Int, Int> = lanes.distinct().sorted().withIndex().associate { it.value to it.index }
        val tm = map(p.texts.map { it.lane })
        val im = map(p.images.map { it.lane })
        val am = map(p.audios.map { it.lane })
        val vmap = map(p.videos.map { it.track })
        project = p.copy(
            texts = p.texts.map { it.copy(lane = tm[it.lane] ?: 0) },
            images = p.images.map { it.copy(lane = im[it.lane] ?: 0) },
            audios = p.audios.map { it.copy(lane = am[it.lane] ?: 0) },
            videos = p.videos.map { it.copy(track = vmap[it.track] ?: 0) }
        )
    }

    // ---------- Ueberschreiben (Videos auf derselben Spur) ----------
    private fun pieces(s: Long, e: Long, a: Long, b: Long): List<Pair<Long, Long>> {
        if (b <= s || a >= e) return listOf(s to e)
        val out = ArrayList<Pair<Long, Long>>()
        if (a > s) out.add(s to a)
        if (b < e) out.add(b to e)
        return out
    }

    /** Wird ein Video ueber ein anderes gelegt, wird das darunter an dieser Stelle gekappt (oder geteilt/entfernt). */
    private fun overwrite(k: Kind, id: Long) {
        val p = project
        if (k == Kind.CLIP) {
            val me = p.clips.find { it.id == id } ?: return
            val a = me.startMs
            val b = me.startMs + me.durMs
            val out = ArrayList<Clip>()
            for (c in p.clips) {
                if (c.id == id) { out.add(c); continue }
                val s0 = c.startMs
                var first = true
                for ((ps, pe) in pieces(s0, s0 + c.durMs, a, b)) {
                    if (pe - ps < 100) continue
                    val nc = c.copy(startMs = ps, inMs = c.inMs + (ps - s0), outMs = c.inMs + (pe - s0))
                    out.add(if (first) nc else nc.copy(id = nid()))
                    first = false
                }
            }
            project = p.copy(clips = out)
        } else if (k == Kind.VIDEO) {
            val me = p.videos.find { it.id == id } ?: return
            val a = me.startMs
            val b = me.startMs + me.durMs
            val out = ArrayList<VideoItem>()
            for (v in p.videos) {
                if (v.id == id || v.track != me.track) { out.add(v); continue }
                val s0 = v.startMs
                var first = true
                for ((ps, pe) in pieces(s0, s0 + v.durMs, a, b)) {
                    if (pe - ps < 100) continue
                    val nv = v.copy(startMs = ps, inMs = v.inMs + (ps - s0), durMs = pe - ps)
                    out.add(if (first) nv else nv.copy(id = nid()))
                    first = false
                }
            }
            project = p.copy(videos = out)
        }
    }

    fun endDrag() {
        endFine()
        snapGuideMs = null; dragRaw = Float.NaN; dragInfo = null; dragEdgeMs = null
        lastDragged?.let { ld ->
            val kindNow = when {
                project.clips.any { it.id == ld.id } -> Kind.CLIP
                project.videos.any { it.id == ld.id } -> Kind.VIDEO
                else -> ld.kind
            }
            overwrite(kindNow, ld.id)
        }
        lastDragged = null
        compactLanes()
        engine.setClips(project.clips, posMs)
        posMs = posMs.coerceAtMost(project.totalMs)
    }

    // ---------- Einrasten (Docking) ----------
    private fun startOf(k: Kind, id: Long): Long? = when (k) {
        Kind.CLIP -> project.clips.find { it.id == id }?.startMs
        Kind.TEXT -> project.texts.find { it.id == id }?.startMs
        Kind.IMAGE -> project.images.find { it.id == id }?.startMs
        Kind.AUDIO -> project.audios.find { it.id == id }?.startMs
        Kind.VIDEO -> project.videos.find { it.id == id }?.startMs
        Kind.SUB -> project.subs.find { it.id == id }?.startMs
    }

    private fun durOf(k: Kind, id: Long): Long? = when (k) {
        Kind.CLIP -> project.clips.find { it.id == id }?.durMs
        Kind.TEXT -> project.texts.find { it.id == id }?.durMs
        Kind.IMAGE -> project.images.find { it.id == id }?.durMs
        Kind.AUDIO -> project.audios.find { it.id == id }?.durMs
        Kind.VIDEO -> project.videos.find { it.id == id }?.durMs
        Kind.SUB -> project.subs.find { it.id == id }?.let { it.endMs - it.startMs }
    }

    /** Punkte, an denen Elemente einrasten: Anfang, Playhead, Clip-Grenzen und Kanten der Nachbarn auf derselben Spur. */
    private fun snapPoints(k: Kind, id: Long): List<Long> {
        if (!magnet) return emptyList()
        val p = project
        val lane = laneOf(k, id) ?: 0
        val pts = ArrayList<Long>()
        pts.add(0L); pts.add(anchorMs)
        p.clips.filter { it.id != id }.forEach { pts.add(it.startMs); pts.add(it.startMs + it.durMs) }
        when (k) {
            Kind.TEXT -> p.texts.filter { it.id != id && it.lane == lane }.forEach { pts.add(it.startMs); pts.add(it.startMs + it.durMs) }
            Kind.IMAGE -> p.images.filter { it.id != id && it.lane == lane }.forEach { pts.add(it.startMs); pts.add(it.startMs + it.durMs) }
            Kind.AUDIO -> p.audios.filter { it.id != id && it.lane == lane }.forEach { pts.add(it.startMs); pts.add(it.startMs + it.durMs) }
            Kind.VIDEO -> p.videos.filter { it.id != id && it.track + 1 == lane }.forEach { pts.add(it.startMs); pts.add(it.startMs + it.durMs) }
            Kind.SUB -> p.subs.filter { it.id != id }.forEach { pts.add(it.startMs); pts.add(it.endMs) }
            Kind.CLIP -> {}
        }
        return pts
    }

    private fun snapThreshold(): Long = (14f * 1000f / zoom).toLong()      // ca. 14 dp auf dem Bildschirm

    private fun snapSpan(start: Long, dur: Long, pts: List<Long>): Long {
        var best = start; var bd = Long.MAX_VALUE; var guide: Long? = null
        for (pt in pts) {
            val d1 = abs(start - pt); if (d1 < bd) { bd = d1; best = pt; guide = pt }
            val d2 = abs(start + dur - pt); if (d2 < bd) { bd = d2; best = pt - dur; guide = pt }
        }
        return if (bd <= snapThreshold()) { snapGuideMs = guide; best } else { snapGuideMs = null; start }
    }

    private fun snapEdge(edge: Long, pts: List<Long>): Long {
        var best = edge; var bd = Long.MAX_VALUE
        for (pt in pts) { val d = abs(edge - pt); if (d < bd) { bd = d; best = pt } }
        return if (bd <= snapThreshold()) { snapGuideMs = best; best } else { snapGuideMs = null; edge }
    }

    /** Verschieben: rastet schon waehrend des Ziehens ein (gelbe Linie) und zeigt Start/Ende an. */
    fun moveItem(k: Kind, id: Long, d: Float) {
        val cur = startOf(k, id) ?: return
        val dur = durOf(k, id) ?: return
        lastDragged = Selection(k, id)
        if (dragRaw.isNaN()) dragRaw = cur.toFloat()
        dragRaw += d
        if (dragRaw < 0f) dragRaw = 0f
        val ns = snapSpan(dragRaw.toLong(), dur, snapPoints(k, id)).coerceAtLeast(0L)
        moveByDelta(k, id, (ns - cur).toFloat())
        dragEdgeMs = ns
        if (zoomBefore != 0f) seekTo(ns)                 // nur im Feinmodus folgt der Playhead
    }

    fun trimStart(k: Kind, id: Long, d: Float) {
        val cur = startOf(k, id) ?: return
        lastDragged = Selection(k, id)
        if (dragRaw.isNaN()) dragRaw = cur.toFloat()
        dragRaw += d
        if (dragRaw < 0f) dragRaw = 0f
        val edge = snapEdge(dragRaw.toLong(), snapPoints(k, id))
        trimStartRaw(k, id, (edge - cur).toFloat())
        val now = startOf(k, id) ?: return
        if (now != edge) dragRaw = now.toFloat()           // an Grenze gestoppt: Rohwert folgt der Realitaet
        dragEdgeMs = now
        if (zoomBefore != 0f) seekTo(now)
    }

    fun trimEnd(k: Kind, id: Long, d: Float) {
        val cur = startOf(k, id) ?: return
        val dur = durOf(k, id) ?: return
        lastDragged = Selection(k, id)
        if (dragRaw.isNaN()) dragRaw = (cur + dur).toFloat()
        dragRaw += d
        val edge = snapEdge(dragRaw.toLong().coerceAtLeast(0L), snapPoints(k, id))
        trimEndRaw(k, id, (edge - (cur + dur)).toFloat())
        val end = (startOf(k, id) ?: return) + (durOf(k, id) ?: return)
        if (end != edge) dragRaw = end.toFloat()
        dragEdgeMs = end
        if (zoomBefore != 0f) seekTo(end)
    }

    private fun moveByDelta(k: Kind, id: Long, d: Float) {
        val p = project
        fun cs(s: Long, @Suppress("UNUSED_PARAMETER") dur: Long) = (s + d.toLong()).coerceAtLeast(0L)
        project = when (k) {
            Kind.CLIP -> p.copy(clips = p.clips.map { if (it.id == id) it.copy(startMs = cs(it.startMs, it.durMs)) else it })
            Kind.TEXT -> p.copy(texts = p.texts.map { if (it.id == id) it.copy(startMs = cs(it.startMs, it.durMs)) else it })
            Kind.IMAGE -> p.copy(images = p.images.map { if (it.id == id) it.copy(startMs = cs(it.startMs, it.durMs)) else it })
            Kind.AUDIO -> p.copy(audios = p.audios.map { if (it.id == id) it.copy(startMs = cs(it.startMs, it.durMs)) else it })
            Kind.VIDEO -> p.copy(videos = p.videos.map { if (it.id == id) it.copy(startMs = cs(it.startMs, it.durMs)) else it })
            Kind.SUB -> p.copy(subs = p.subs.map {
                if (it.id == id) {
                    val dur = it.endMs - it.startMs
                    val ns = cs(it.startMs, dur)
                    val dd = ns - it.startMs
                    it.copy(startMs = ns, endMs = ns + dur, words = it.words.map { w -> w.copy(startMs = w.startMs + dd, endMs = w.endMs + dd) })
                } else it
            })
        }
    }

    private fun trimStartRaw(k: Kind, id: Long, d: Float) {
        val p = project
        val dl = d.toLong()
        project = when (k) {
            Kind.CLIP -> p.copy(clips = p.clips.map {
                if (it.id == id) {
                    val lo = maxOf(0L, it.inMs - it.startMs)
                    val ni = (it.inMs + dl).coerceIn(lo, maxOf(lo, it.outMs - MIN))
                    it.copy(startMs = it.startMs + (ni - it.inMs), inMs = ni)     // Anfang wandert, der Rest bleibt wo er ist
                } else it
            })
            Kind.TEXT -> p.copy(texts = p.texts.map {
                if (it.id == id) { val end = it.startMs + it.durMs; val ns = (it.startMs + dl).coerceIn(0L, end - MIN); it.copy(startMs = ns, durMs = end - ns) } else it
            })
            Kind.IMAGE -> p.copy(images = p.images.map {
                if (it.id == id) { val end = it.startMs + it.durMs; val ns = (it.startMs + dl).coerceIn(0L, end - MIN); it.copy(startMs = ns, durMs = end - ns) } else it
            })
            Kind.VIDEO -> p.copy(videos = p.videos.map {
                if (it.id == id) {
                    val end = it.startMs + it.durMs
                    val ns = maxOf((it.startMs + dl).coerceIn(0L, end - MIN), it.startMs - it.inMs)
                    it.copy(startMs = ns, inMs = it.inMs + (ns - it.startMs), durMs = end - ns)
                } else it
            })
            Kind.AUDIO -> p.copy(audios = p.audios.map {
                if (it.id == id) {
                    val end = it.startMs + it.durMs
                    val ns = maxOf((it.startMs + dl).coerceIn(0L, end - MIN), it.startMs - it.inMs)
                    it.copy(startMs = ns, inMs = it.inMs + (ns - it.startMs), durMs = end - ns)
                } else it
            })
            Kind.SUB -> p.copy(subs = p.subs.map {
                if (it.id == id) {
                    val ns = (it.startMs + dl).coerceIn(0L, it.endMs - MIN)
                    it.copy(startMs = ns, words = it.words.map { w -> w.copy(startMs = maxOf(w.startMs, ns), endMs = maxOf(w.endMs, ns)) })
                } else it
            })
        }
    }

    private fun trimEndRaw(k: Kind, id: Long, d: Float) {
        val p = project
        val dl = d.toLong()
        project = when (k) {
            Kind.CLIP -> p.copy(clips = p.clips.map {
                if (it.id == id) it.copy(outMs = (it.outMs + dl).coerceIn(it.inMs + MIN, it.srcDurMs)) else it
            })
            Kind.TEXT -> p.copy(texts = p.texts.map {
                if (it.id == id) { val ne = (it.startMs + it.durMs + dl).coerceAtLeast(it.startMs + MIN); it.copy(durMs = ne - it.startMs) } else it
            })
            Kind.IMAGE -> p.copy(images = p.images.map {
                if (it.id == id) { val ne = (it.startMs + it.durMs + dl).coerceAtLeast(it.startMs + MIN); it.copy(durMs = ne - it.startMs) } else it
            })
            Kind.VIDEO -> p.copy(videos = p.videos.map {
                if (it.id == id) {
                    val hi = it.startMs + (it.srcDurMs - it.inMs)
                    val ne = (it.startMs + it.durMs + dl).coerceIn(it.startMs + MIN, maxOf(it.startMs + MIN, hi))
                    it.copy(durMs = ne - it.startMs)
                } else it
            })
            Kind.AUDIO -> p.copy(audios = p.audios.map {
                if (it.id == id) {
                    val hi = it.startMs + (it.srcDurMs - it.inMs)
                    val ne = (it.startMs + it.durMs + dl).coerceIn(it.startMs + MIN, maxOf(it.startMs + MIN, hi))
                    it.copy(durMs = ne - it.startMs)
                } else it
            })
            Kind.SUB -> p.copy(subs = p.subs.map {
                if (it.id == id) {
                    val ne = (it.endMs + dl).coerceAtLeast(it.startMs + MIN)
                    it.copy(endMs = ne, words = it.words.map { w -> w.copy(startMs = minOf(w.startMs, ne), endMs = minOf(w.endMs, ne)) })
                } else it
            })
        }
    }

    // ---------- Untertitel ----------
    fun generateSubtitles(engine: AsrEngine, lang: String, hint: String) {
        val clips = project.clips
        if (clips.isEmpty()) { message = "Zuerst ein Video hinzufuegen."; return }
        playing = false
        busy = "Untertitel werden erzeugt ..."; busyProgress = -1f
        job = viewModelScope.launch {
            try {
                val subs = withContext(Dispatchers.Default) {
                    SubtitleGenerator.generate(getApplication(), clips, engine, lang, hint) { stage, pr -> busy = stage; busyProgress = pr }
                }
                if (subs.isEmpty()) message = "Keine Sprache erkannt."
                else {
                    snap()
                    val withIds = subs.map { it.copy(id = nid()) }
                    set(project.copy(subs = withIds, subsOrig = withIds))
                    selection = Selection(Kind.SUB, withIds.first().id)
                }
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Throwable) {
                message = "Untertitel fehlgeschlagen: ${e.message}"
            } finally { busy = null }
        }
    }

    // ---------- Export ----------
    fun export() {
        val p = project
        if (p.isEmpty) { message = "Das Projekt ist leer."; return }
        playing = false
        busy = "Exportiere Video ..."; busyProgress = 0f
        val ex = Exporter(getApplication(), images)
        exporter = ex
        try {
            ex.start(p, { busyProgress = it }) { err ->
                busy = null; exporter = null
                message = if (err == null) "Fertig! Gespeichert unter Filme/CutLab." else "Export fehlgeschlagen: $err"
            }
        } catch (e: Exception) {
            busy = null; exporter = null
            message = "Export fehlgeschlagen: ${e.message}"
        }
    }

    /** Beim allerersten Start: Sprachmodell (Deutsch, Englisch und viele weitere Sprachen) einmalig laden. */
    private fun firstRunSetup() {
        val ctx = getApplication<Application>()
        val skip = File(ctx.filesDir, "setup_skipped")
        val model = File(File(ctx.filesDir, "whisper"), "ggml-small-q5_1.bin")
        if (skip.exists() || (model.exists() && model.length() > 10_000_000)) return
        job = viewModelScope.launch {
            setupRunning = true
            busy = "Einmalige Einrichtung: Sprachmodell (Deutsch, Englisch u. a.) wird geladen ..."
            busyProgress = 0f
            try {
                withContext(Dispatchers.IO) {
                    if (WhisperLib.available) WhisperModels.ensure(ctx, AsrEngine.WHISPER_SMALL) { busyProgress = it }
                }
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Throwable) {
                message = "Das Sprachmodell konnte nicht geladen werden (kein Internet?). Es wird beim ersten Erzeugen von Untertiteln nachgeholt."
            } finally { busy = null; setupRunning = false }
        }
    }

    fun cancelBusy() {
        if (setupRunning) { try { File(getApplication<Application>().filesDir, "setup_skipped").writeText("1") } catch (_: Exception) {} }
        try { WhisperLib.abort() } catch (_: Throwable) {}
        exporter?.cancel(); exporter = null
        job?.cancel()
        busy = null
    }
}
