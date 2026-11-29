package de.cutlab.app

import android.graphics.Color

enum class Kind { CLIP, SUB, TEXT, IMAGE, AUDIO, VIDEO }
data class Selection(val kind: Kind, val id: Long)

/** Drehung (Grad) und Zuschnitt (Anteil der jeweiligen Bildkante, 0..0.9). Gilt fuer Hauptclip, Overlay-Video und Bild. */
data class Xf(val rot: Float = 0f, val cl: Float = 0f, val ct: Float = 0f, val cr: Float = 0f, val cb: Float = 0f) {
    val hasCrop: Boolean get() = cl != 0f || ct != 0f || cr != 0f || cb != 0f
    val isId: Boolean get() = rot == 0f && !hasCrop
}

/** Bild mit Seitenverhaeltnis a in eine Flaeche mit Seitenverhaeltnis ac eingepasst: (Breite, Hoehe) als Anteil der Flaeche. */
fun fitFrac(a: Float, ac: Float): Pair<Float, Float> = if (a > ac) 1f to ac / a else a / ac to 1f

/** Hauptspur: Videoclips hintereinander. */
data class Clip(
    val id: Long, val uri: String, val srcDurMs: Long, val inMs: Long, val outMs: Long,
    val startMs: Long = 0,                 // freie Position auf der Zeitleiste (Luecken sind erlaubt)
    val aspect: Float = 0.5625f,
    val hasAudio: Boolean = true,
    val gainDb: Float = 0f,                // Lautstaerke in Dezibel
    val fadeInMs: Long = 0,                // Einblenden (Bild aus Schwarz + Ton)
    val fadeOutMs: Long = 0,               // Ausblenden (Bild nach Schwarz + Ton)
    val x: Float = 0.5f, val y: Float = 0.5f,   // Mitte des ganzen Bildes (Anteil der Bildflaeche)
    val sc: Float = 1f,                    // 1 = einpassen
    val xf: Xf = Xf(),
    val vFadeIn: Long = -1L,               // Bild-Einblenden getrennt vom Ton; -1 = folgt dem Ton
    val vFadeOut: Long = -1L
) {
    val durMs: Long get() = outMs - inMs
    val picIn: Long get() = if (vFadeIn >= 0) vFadeIn else fadeInMs
    val picOut: Long get() = if (vFadeOut >= 0) vFadeOut else fadeOutMs
}

data class TextItem(
    val id: Long, val text: String, val startMs: Long, val durMs: Long,
    val x: Float = 0.5f, val y: Float = 0.5f,
    val size: Float = 0.06f,          // Anteil der Bildhoehe
    val color: Int = Color.WHITE,
    val outline: Int = Color.BLACK,     // Konturfarbe (Alpha 0 = keine Kontur)
    val lane: Int = 0                   // Spur (Text 1, Text 2, ...)
)

data class ImageItem(
    val id: Long, val uri: String, val startMs: Long, val durMs: Long,
    val x: Float = 0.5f, val y: Float = 0.5f,
    val scale: Float = 0.4f,          // Breite als Anteil der Bildbreite
    val lane: Int = 0,
    val xf: Xf = Xf()
)

/** Zusaetzliches Video auf einer Overlay-Spur (Bild-in-Bild, Ueberblenden). */
data class VideoItem(
    val id: Long, val uri: String, val srcDurMs: Long, val aspect: Float,
    val startMs: Long, val inMs: Long, val durMs: Long,
    val x: Float = 0.5f, val y: Float = 0.5f,
    val scale: Float = 0.5f,          // Breite als Anteil der Bildbreite
    val track: Int = 0,               // 0 = "Video 2", 1 = "Video 3" (hoehere Spur liegt oben)
    val fadeMs: Long = 0,             // Ein-/Ausblenden
    val muted: Boolean = false,
    val hasAudio: Boolean = true,
    val gainDb: Float = 0f,
    val xf: Xf = Xf(),
    val vFade: Long = -1L             // Bild-Ein-/Ausblenden getrennt vom Ton; -1 = folgt dem Ton
) {
    val picFade: Long get() = if (vFade >= 0) vFade else fadeMs
}

data class AudioItem(
    val id: Long, val uri: String, val name: String, val srcDurMs: Long,
    val startMs: Long, val inMs: Long, val durMs: Long,
    val lane: Int = 0,
    val gainDb: Float = 0f,                // Lautstaerke in Dezibel (-60 = aus)
    val fadeInMs: Long = 0,
    val fadeOutMs: Long = 0
)

/** Faktor 0..1 fuer Ein-/Ausblenden; rel = Zeit seit Beginn des Elements. */
fun fadeFactor(rel: Long, dur: Long, fin: Long, fout: Long): Float {
    var f = 1f
    if (fin > 0 && rel < fin) f = minOf(f, rel.toFloat() / fin)
    if (fout > 0 && rel > dur - fout) f = minOf(f, (dur - rel).toFloat() / fout)
    return f.coerceIn(0f, 1f)
}

/** Dezibel in einen Faktor umrechnen (-60 dB und weniger = stumm). */
fun dbToLinear(db: Float): Float = if (db <= -60f) 0f else Math.pow(10.0, db / 20.0).toFloat()

data class Word(val text: String, val startMs: Long, val endMs: Long)
data class Subtitle(val id: Long, val startMs: Long, val endMs: Long, val text: String, val words: List<Word>)

enum class SubKind(val label: String) { CLASSIC("Klassisch"), KARAOKE("Karaoke"), POP("Pop-up") }

/** Gilt fuer ALLE Untertitel gleichzeitig. */
data class SubStyle(
    val kind: SubKind = SubKind.CLASSIC,
    val size: Float = 0.05f,
    val y: Float = 0.78f,
    val color: Int = Color.WHITE,
    val highlight: Int = 0xFFFFD400.toInt(),
    val x: Float = 0.5f,
    val outline: Int = Color.BLACK,
    val hidePunct: Boolean = false     // Satzzeichen (Punkt, Komma, ...) ausblenden
)

enum class AspectPreset(val label: String, val w: Int, val h: Int) {
    PORTRAIT("9:16", 1080, 1920), LANDSCAPE("16:9", 1920, 1080), SQUARE("1:1", 1080, 1080);
    val ratio: Float get() = w.toFloat() / h
}

data class Project(
    val clips: List<Clip> = emptyList(),
    val texts: List<TextItem> = emptyList(),
    val images: List<ImageItem> = emptyList(),
    val audios: List<AudioItem> = emptyList(),
    val videos: List<VideoItem> = emptyList(),
    val subs: List<Subtitle> = emptyList(),
    val subStyle: SubStyle = SubStyle(),
    val aspect: AspectPreset = AspectPreset.PORTRAIT,
    val name: String = "Neues Projekt",
    val subsOrig: List<Subtitle> = emptyList()      // Untertitel so, wie sie automatisch erzeugt wurden (zum Zuruecksetzen)
) {
    /** Ende des letzten Elements (Video, Overlay, Bild, Text, Untertitel oder Ton). */
    val totalMs: Long get() {
        var t = 0L
        clips.forEach { t = maxOf(t, it.startMs + it.durMs) }
        videos.forEach { t = maxOf(t, it.startMs + it.durMs) }
        images.forEach { t = maxOf(t, it.startMs + it.durMs) }
        texts.forEach { t = maxOf(t, it.startMs + it.durMs) }
        subs.forEach { t = maxOf(t, it.endMs) }
        audios.forEach { t = maxOf(t, it.startMs + it.durMs) }          // auch Musik zaehlt: das Laengste bestimmt das Projektende
        return t
    }

    val isEmpty: Boolean get() = clips.isEmpty() && videos.isEmpty() && texts.isEmpty() && images.isEmpty() && subs.isEmpty() && audios.isEmpty()
}

fun evenWords(text: String, s: Long, e: Long): List<Word> {
    val parts = text.split(Regex("\\s+")).filter { it.isNotEmpty() }
    if (parts.isEmpty()) return emptyList()
    val step = (e - s).toDouble() / parts.size
    return parts.mapIndexed { i, p -> Word(p, s + (step * i).toLong(), s + (step * (i + 1)).toLong()) }
}

fun fmtTime(ms: Long): String = "%d:%02d.%d".format(ms / 60000, ms / 1000 % 60, ms % 1000 / 100)
