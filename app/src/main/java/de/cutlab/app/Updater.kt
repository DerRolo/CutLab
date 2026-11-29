package de.cutlab.app

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * Update-Suche ueber GitHub Releases und Installation direkt aus der App.
 * Voraussetzung: gleiche Signatur (fester Schluessel im Repo), oeffentliches Repository,
 * im Release-Text steht "Build-Code: <Nummer>" (= versionCode der APK).
 */
object Updater {
    const val REPO = "DerRolo/CutLab"

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var app: Context

    var versionName by mutableStateOf("")
    var versionCode by mutableIntStateOf(0)
    var latestTag by mutableStateOf<String?>(null)
    var available by mutableStateOf(false)
    var snoozed by mutableStateOf(false)
    var checking by mutableStateOf(false)
    var installing by mutableStateOf(false)
    var progress by mutableFloatStateOf(-1f)
    var status by mutableStateOf("")
    var autoCheck by mutableStateOf(true)
    private var apkUrl: String? = null
    private var startupDone = false

    fun init(ctx: Context) {
        if (::app.isInitialized) return
        app = ctx.applicationContext
        try {
            val pi = app.packageManager.getPackageInfo(app.packageName, 0)
            versionName = pi.versionName ?: "?"
            @Suppress("DEPRECATION")
            versionCode = if (Build.VERSION.SDK_INT >= 28) pi.longVersionCode.toInt() else pi.versionCode
        } catch (_: Exception) { versionName = "?" }
        autoCheck = app.getSharedPreferences("updater", Context.MODE_PRIVATE).getBoolean("auto", true)
    }

    fun setAuto(b: Boolean) {
        autoCheck = b
        app.getSharedPreferences("updater", Context.MODE_PRIVATE).edit().putBoolean("auto", b).apply()
    }

    /** Beim App-Start einmal leise nachsehen. */
    fun startupCheck() {
        if (startupDone) return
        startupDone = true
        if (autoCheck) check(false)
    }

    fun check(manual: Boolean) {
        if (checking || installing) return
        checking = true
        if (manual) { status = "Suche nach Updates ..."; snoozed = false }
        scope.launch {
            try {
                val c = URL("https://api.github.com/repos/$REPO/releases?per_page=20").openConnection() as HttpURLConnection
                c.connectTimeout = 15000; c.readTimeout = 15000
                c.setRequestProperty("Accept", "application/vnd.github+json")
                c.setRequestProperty("User-Agent", "CutLab")
                if (c.responseCode == 404) throw Exception("Kein Release gefunden (Repository öffentlich?)")
                if (c.responseCode >= 300) throw Exception("GitHub antwortet mit ${c.responseCode}")
                val list = org.json.JSONArray(c.inputStream.bufferedReader().use { it.readText() })
                // Das Release mit dem hoechsten Build-Code gewinnt (nicht das zuletzt erstellte): so wird nie eine aeltere Version angeboten
                var tag = ""; var code = 0; var url: String? = null
                for (n in 0 until list.length()) {
                    val j = list.getJSONObject(n)
                    if (j.optBoolean("draft")) continue
                    val t = j.optString("tag_name")
                    val cd = Regex("Build-Code:\\s*(\\d+)").find(j.optString("body"))?.groupValues?.get(1)?.toIntOrNull()
                        ?: Regex("(\\d+)$").find(t)?.groupValues?.get(1)?.toIntOrNull() ?: 0
                    var u: String? = null
                    val assets = j.optJSONArray("assets")
                    if (assets != null) for (i in 0 until assets.length()) {
                        val a = assets.getJSONObject(i)
                        if (a.optString("name").endsWith(".apk", true)) { u = a.optString("browser_download_url"); break }
                    }
                    if (u != null && cd > code) { code = cd; tag = t; url = u }
                }
                if (url == null) throw Exception("Im neuesten Release ist keine APK")
                apkUrl = url
                latestTag = tag
                available = code > versionCode
                if (manual) status = if (available) "Update verfügbar: $tag" else "Du hast die neueste Version."
            } catch (e: Exception) {
                if (manual) status = "Suche fehlgeschlagen: ${e.message}"
            } finally { checking = false }
        }
    }

    /** Laedt die APK und uebergibt sie dem System-Installer (ohne Rueckfrage, wo Android das erlaubt). */
    fun install() {
        val url = apkUrl ?: return
        if (installing) return
        if (Build.VERSION.SDK_INT >= 26 && !app.packageManager.canRequestPackageInstalls()) {
            status = "Bitte erlaube CutLab einmalig „Apps installieren“ und tippe danach noch mal auf Installieren."
            try {
                app.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${app.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (_: Exception) {}
            return
        }
        installing = true; progress = 0f; status = "Lade Update ..."
        scope.launch {
            try {
                val f = File(app.cacheDir, "update.apk")
                if (f.exists()) f.delete()
                val c = URL(url).openConnection() as HttpURLConnection
                c.instanceFollowRedirects = true
                c.connectTimeout = 20000; c.readTimeout = 30000
                c.setRequestProperty("User-Agent", "CutLab")
                if (c.responseCode >= 300) throw Exception("Download-Fehler ${c.responseCode}")
                val total = c.contentLengthLong
                c.inputStream.use { ins ->
                    f.outputStream().use { out ->
                        val buf = ByteArray(65536)
                        var done = 0L
                        while (true) {
                            val n = ins.read(buf)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            done += n
                            if (total > 0) progress = (done.toFloat() / total).coerceIn(0f, 1f)
                        }
                    }
                }
                progress = 1f; status = "Installiere ..."
                commit(f)
            } catch (e: Exception) {
                status = "Update fehlgeschlagen: ${e.message}"
                installing = false; progress = -1f
            }
        }
    }

    private fun commit(f: File) {
        val pi = app.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(app.packageName)
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        val id = pi.createSession(params)
        pi.openSession(id).use { s ->
            FileInputStream(f).use { ins ->
                s.openWrite("cutlab", 0, f.length()).use { out -> ins.copyTo(out); s.fsync(out) }
            }
            val intent = Intent(app, UpdateReceiver::class.java).setPackage(app.packageName)
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            s.commit(PendingIntent.getBroadcast(app, id, intent, flags).intentSender)
        }
    }

    internal fun onInstallResult(ctx: Context, i: Intent) {
        when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, -1)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                // Android will einmal bestaetigt haben (beim ersten Mal, oder wenn das Geraet es verlangt)
                val conf: Intent? = if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_INTENT)
                status = "Bitte bestätige die Installation."
                try { conf?.let { ctx.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } } catch (_: Exception) {}
            }
            PackageInstaller.STATUS_SUCCESS -> { status = "Update installiert."; installing = false }
            PackageInstaller.STATUS_FAILURE_ABORTED -> {
                status = "Installation abgebrochen. Tippe erneut auf Installieren und bestätige im Android-Fenster mit „Aktualisieren“/„Installieren“. " +
                    "Fragt dein Handy zusätzlich nach einer Sicherheitsprüfung (z. B. Xiaomi/Samsung), dort ebenfalls zustimmen."
                installing = false; progress = -1f
            }
            else -> {
                status = "Installation fehlgeschlagen: " + (i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "unbekannt")
                installing = false; progress = -1f
            }
        }
    }
}

class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) { Updater.onInstallResult(context, intent) }
}

/** Startet CutLab nach einem Update automatisch wieder (Android beendet die App beim Aktualisieren). */
class AppUpdatedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        try {
            context.startActivity(Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {}
    }
}
