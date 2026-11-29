package de.cutlab.app

import android.content.Context
import android.net.Uri
import android.util.LruCache
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.sqrt

/** Berechnet die Lautstaerke-Spitzen (Peaks) einer Tondatei im Hintergrund: ein Wert pro 50 ms. */
class WaveCache(private val ctx: Context) {
    companion object { const val BUCKET_MS = 50 }

    private val cache = LruCache<String, FloatArray>(40)
    private val pending = HashSet<String>()
    private val failed = HashSet<String>()
    private val exec = Executors.newSingleThreadExecutor()

    var version by mutableIntStateOf(0); private set

    /** Liefert die Peaks (0..1) oder null (dann wird gerechnet und der Aufrufer neu gezeichnet). */
    fun get(uri: String, srcDurMs: Long): FloatArray? {
        if (version < 0) return null           // nur zum Abonnieren des State
        cache.get(uri)?.let { return it }
        synchronized(pending) { if (uri in failed || !pending.add(uri)) return null }
        exec.execute {
            var ok = false
            try {
                val n = (srcDurMs / BUCKET_MS + 2).toInt().coerceAtLeast(2)
                val peaks = FloatArray(n)
                val perBucket = 16 * BUCKET_MS                 // 16 kHz mono
                var sampleIdx = 0L
                AudioDecoder.decode(ctx, Uri.parse(uri), 0, srcDurMs, { buf, len ->
                    var i = 0
                    while (i + 1 < len) {
                        val s = (buf[i].toInt() and 0xFF) or (buf[i + 1].toInt() shl 8)
                        val b = (sampleIdx / perBucket).toInt()
                        if (b < n) { val a = abs(s.toShort().toInt()) / 32768f; if (a > peaks[b]) peaks[b] = a }
                        sampleIdx++; i += 2
                    }
                }, { })
                var mx = 0f
                for (v in peaks) if (v > mx) mx = v
                if (mx > 0f) for (i in peaks.indices) peaks[i] = sqrt(peaks[i] / mx)      // leise Stellen sichtbarer machen
                cache.put(uri, peaks)
                ok = true
            } catch (_: Exception) {
            } finally {
                synchronized(pending) { pending.remove(uri); if (!ok) failed.add(uri) }
                if (ok) version++
            }
        }
        return null
    }

    fun release() { exec.shutdown() }
}
