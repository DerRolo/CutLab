package de.cutlab.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

data class ProjectInfo(
    val id: String, val name: String, val modifiedMs: Long, val durMs: Long,
    val thumbUri: String?, val thumbSec: Int
)

/** Jedes Projekt liegt in filesDir/projects/<id>/ (project.json + media/). */
object ProjectStore {
    private fun root(ctx: Context) = File(ctx.filesDir, "projects").apply { mkdirs() }
    private fun dir(ctx: Context, id: String) = File(root(ctx), id).apply { mkdirs() }
    fun mediaDir(ctx: Context, id: String) = File(dir(ctx, id), "media").apply { mkdirs() }
    private fun file(ctx: Context, id: String) = File(dir(ctx, id), "project.json")
    private fun currentFile(ctx: Context) = File(ctx.filesDir, "current.txt")

    fun newId(): String = java.util.UUID.randomUUID().toString()

    fun lastId(ctx: Context): String? =
        currentFile(ctx).takeIf { it.exists() }?.readText()?.trim()?.takeIf { it.isNotEmpty() && File(root(ctx), it).exists() }

    fun setLast(ctx: Context, id: String) { currentFile(ctx).writeText(id) }

    fun save(ctx: Context, id: String, p: Project) {
        val tmp = File(dir(ctx, id), "project.json.tmp")
        tmp.writeText(toJson(p).toString())
        tmp.renameTo(file(ctx, id))
    }

    fun load(ctx: Context, id: String): Project? = try {
        val f = file(ctx, id)
        if (f.exists()) fromJson(JSONObject(f.readText())) else null
    } catch (e: Exception) { null }

    fun delete(ctx: Context, id: String) { File(root(ctx), id).deleteRecursively() }

    fun list(ctx: Context): List<ProjectInfo> =
        (root(ctx).listFiles() ?: emptyArray()).filter { it.isDirectory }.mapNotNull { d ->
            val f = File(d, "project.json")
            if (!f.exists()) null else try {
                val p = fromJson(JSONObject(f.readText()))
                val c = p.clips.firstOrNull()
                ProjectInfo(d.name, p.name, f.lastModified(), p.totalMs, c?.uri, ((c?.inMs ?: 0L) / 1000).toInt())
            } catch (e: Exception) { null }
        }.sortedByDescending { it.modifiedMs }

    private fun <T> arr(items: List<T>, f: (T) -> JSONObject) = JSONArray().also { a -> items.forEach { a.put(f(it)) } }

    private fun toJson(p: Project) = JSONObject().apply {
        put("name", p.name)
        put("aspect", p.aspect.name)
        put("subStyle", JSONObject().apply {
            put("kind", p.subStyle.kind.name); put("size", p.subStyle.size.toDouble()); put("y", p.subStyle.y.toDouble())
            put("color", p.subStyle.color); put("highlight", p.subStyle.highlight); put("x", p.subStyle.x.toDouble()); put("outline", p.subStyle.outline); put("hidePunct", p.subStyle.hidePunct)
        })
        put("clips", arr(p.clips) {
            JSONObject().put("id", it.id).put("uri", it.uri).put("src", it.srcDurMs).put("in", it.inMs).put("out", it.outMs)
                .put("start", it.startMs).put("aspect", it.aspect.toDouble()).put("hasAudio", it.hasAudio).put("gain", it.gainDb.toDouble()).put("fin", it.fadeInMs).put("fout", it.fadeOutMs)
                .put("vfin", it.vFadeIn).put("vfout", it.vFadeOut).put("cx", it.x.toDouble()).put("cy", it.y.toDouble()).put("sc", it.sc.toDouble()).also { o -> xfPut(o, it.xf) }
        })
        put("texts", arr(p.texts) {
            JSONObject().put("id", it.id).put("text", it.text).put("s", it.startMs).put("d", it.durMs)
                .put("x", it.x.toDouble()).put("y", it.y.toDouble()).put("size", it.size.toDouble()).put("color", it.color).put("outline", it.outline).put("lane", it.lane)
        })
        put("images", arr(p.images) {
            JSONObject().put("id", it.id).put("uri", it.uri).put("s", it.startMs).put("d", it.durMs)
                .put("x", it.x.toDouble()).put("y", it.y.toDouble()).put("scale", it.scale.toDouble()).put("lane", it.lane).also { o -> xfPut(o, it.xf) }
        })
        put("videos", arr(p.videos) {
            JSONObject().put("id", it.id).put("uri", it.uri).put("src", it.srcDurMs).put("aspect", it.aspect.toDouble())
                .put("s", it.startMs).put("in", it.inMs).put("d", it.durMs).put("x", it.x.toDouble()).put("y", it.y.toDouble())
                .put("scale", it.scale.toDouble()).put("track", it.track).put("fade", it.fadeMs).put("vfade", it.vFade)
                .put("muted", it.muted).put("hasAudio", it.hasAudio).put("gain", it.gainDb.toDouble()).also { o -> xfPut(o, it.xf) }
        })
        put("audios", arr(p.audios) {
            JSONObject().put("id", it.id).put("uri", it.uri).put("name", it.name).put("src", it.srcDurMs)
                .put("s", it.startMs).put("in", it.inMs).put("d", it.durMs).put("lane", it.lane).put("gain", it.gainDb.toDouble()).put("fin", it.fadeInMs).put("fout", it.fadeOutMs)
        })
        put("subs", arr(p.subs) { subToJson(it) })
        put("subsOrig", arr(p.subsOrig) { subToJson(it) })
    }

    private fun xfPut(o: JSONObject, f: Xf) { o.put("rot", f.rot.toDouble()).put("cl", f.cl.toDouble()).put("ct", f.ct.toDouble()).put("cr", f.cr.toDouble()).put("cb", f.cb.toDouble()) }
    private fun xfGet(o: JSONObject) = Xf(o.optDouble("rot", 0.0).toFloat(), o.optDouble("cl", 0.0).toFloat(), o.optDouble("ct", 0.0).toFloat(), o.optDouble("cr", 0.0).toFloat(), o.optDouble("cb", 0.0).toFloat())

    private fun subToJson(s: Subtitle): JSONObject = JSONObject().put("id", s.id).put("s", s.startMs).put("e", s.endMs).put("text", s.text)
        .put("words", arr(s.words) { JSONObject().put("t", it.text).put("s", it.startMs).put("e", it.endMs) })

    private fun subFromJson(s: JSONObject): Subtitle = Subtitle(s.getLong("id"), s.getLong("s"), s.getLong("e"), s.getString("text"),
        list(s.optJSONArray("words")) { Word(it.getString("t"), it.getLong("s"), it.getLong("e")) })

    private fun <T> list(a: JSONArray?, f: (JSONObject) -> T): List<T> =
        if (a == null) emptyList() else (0 until a.length()).map { f(a.getJSONObject(it)) }

    private fun fromJson(j: JSONObject): Project {
        val st = j.optJSONObject("subStyle")
        return Project(
            clips = run {
                var acc = 0L      // alte Projekte ohne Startzeit: Clips hintereinander legen
                list(j.optJSONArray("clips")) {
                    val dur = it.getLong("out") - it.getLong("in")
                    val s = if (it.has("start")) it.getLong("start") else acc
                    acc = s + dur
                    Clip(it.getLong("id"), it.getString("uri"), it.getLong("src"), it.getLong("in"), it.getLong("out"),
                        s, it.optDouble("aspect", 0.5625).toFloat(), it.optBoolean("hasAudio", true), it.optDouble("gain", 0.0).toFloat(), it.optLong("fin", 0), it.optLong("fout", 0),
                        it.optDouble("cx", 0.5).toFloat(), it.optDouble("cy", 0.5).toFloat(), it.optDouble("sc", 1.0).toFloat(), xfGet(it), it.optLong("vfin", -1L), it.optLong("vfout", -1L))
                }
            },
            texts = list(j.optJSONArray("texts")) {
                TextItem(it.getLong("id"), it.getString("text"), it.getLong("s"), it.getLong("d"),
                    it.getDouble("x").toFloat(), it.getDouble("y").toFloat(), it.getDouble("size").toFloat(), it.getInt("color"), it.optInt("outline", 0xFF000000.toInt()), it.optInt("lane", 0))
            },
            images = list(j.optJSONArray("images")) {
                ImageItem(it.getLong("id"), it.getString("uri"), it.getLong("s"), it.getLong("d"),
                    it.getDouble("x").toFloat(), it.getDouble("y").toFloat(), it.getDouble("scale").toFloat(), it.optInt("lane", 0), xfGet(it))
            },
            videos = list(j.optJSONArray("videos")) {
                VideoItem(it.getLong("id"), it.getString("uri"), it.getLong("src"), it.getDouble("aspect").toFloat(),
                    it.getLong("s"), it.getLong("in"), it.getLong("d"), it.getDouble("x").toFloat(), it.getDouble("y").toFloat(),
                    it.getDouble("scale").toFloat(), it.getInt("track"), it.getLong("fade"), it.getBoolean("muted"), it.optBoolean("hasAudio", true), it.optDouble("gain", 0.0).toFloat(), xfGet(it), it.optLong("vfade", -1L))
            },
            audios = list(j.optJSONArray("audios")) {
                AudioItem(it.getLong("id"), it.getString("uri"), it.getString("name"), it.getLong("src"), it.getLong("s"), it.getLong("in"), it.getLong("d"), it.optInt("lane", 0), it.optDouble("gain", 0.0).toFloat(), it.optLong("fin", 0), it.optLong("fout", 0))
            },
            subs = list(j.optJSONArray("subs")) { subFromJson(it) },
            subsOrig = list(j.optJSONArray("subsOrig")) { subFromJson(it) },
            subStyle = if (st == null) SubStyle() else SubStyle(
                SubKind.valueOf(st.getString("kind")), st.getDouble("size").toFloat(), st.getDouble("y").toFloat(),
                st.getInt("color"), st.getInt("highlight"), st.optDouble("x", 0.5).toFloat(), st.optInt("outline", 0xFF000000.toInt()), st.optBoolean("hidePunct", false)
            ),
            aspect = AspectPreset.valueOf(j.optString("aspect", AspectPreset.PORTRAIT.name)),
            name = j.optString("name", "Projekt")
        )
    }
}
