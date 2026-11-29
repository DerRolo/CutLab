package de.cutlab.app

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer

/** Blendet den Ton eines Elements ein und/oder aus (linear). Zaehlt die Zeit ab dem Start des Elements. */
@UnstableApi
class FadeAudioProcessor(private val durMs: Long, private val fadeInMs: Long, private val fadeOutMs: Long) : BaseAudioProcessor() {
    private var frames = 0L

    override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
        if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT) throw AudioProcessor.UnhandledAudioFormatException(inputAudioFormat)
        return inputAudioFormat
    }

    override fun queueInput(inputBuffer: ByteBuffer) {
        if (!inputBuffer.hasRemaining()) return
        val ch = inputAudioFormat.channelCount
        val rate = inputAudioFormat.sampleRate
        val out = replaceOutputBuffer(inputBuffer.remaining())
        while (inputBuffer.remaining() >= 2 * ch) {
            val ms = frames * 1000L / rate
            val g = fadeFactor(ms, durMs, fadeInMs, fadeOutMs)
            for (i in 0 until ch) out.putShort((inputBuffer.getShort() * g).toInt().toShort())
            frames++
        }
        out.flip()
    }
}
