package de.cutlab.app

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val crashFile = File(filesDir, "crash.txt")
        // Absturz-Bericht: wird gespeichert und beim naechsten Start lesbar angezeigt
        val old = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { t, e ->
            try {
                val sw = StringWriter(); e.printStackTrace(PrintWriter(sw))
                crashFile.writeText("Version ${try { packageManager.getPackageInfo(packageName, 0).versionName } catch (_: Exception) { "?" }}\n${sw}")
            } catch (_: Throwable) {}
            old?.uncaughtException(t, e)
        }
        val report = try { if (crashFile.exists()) crashFile.readText() else null } catch (_: Exception) { null }
        if (report != null) {
            setContent {
                MaterialTheme(colorScheme = darkColorScheme()) {
                    Column(Modifier.fillMaxSize().background(Color(0xFF101014)).systemBarsPadding().padding(16.dp)) {
                        Text("CutLab ist abgestürzt", fontSize = 18.sp, color = Color.White)
                        Text("Bitte den Bericht kopieren und mir schicken.", fontSize = 13.sp, color = Color.Gray)
                        Row(Modifier.padding(vertical = 8.dp)) {
                            Button(onClick = {
                                (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("CutLab", report))
                            }) { Text("Kopieren") }
                            Spacer(Modifier.width(8.dp))
                            OutlinedButton(onClick = { crashFile.delete(); recreate() }) { Text("Trotzdem starten") }
                        }
                        Text(report.take(6000), fontSize = 10.sp, color = Color(0xFFB8C4D0), modifier = Modifier.weight(1f).verticalScroll(rememberScrollState()))
                    }
                }
            }
            return
        }
        Updater.init(this)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Accent, onPrimary = Color(0xFF00201A))) { EditorScreen() }
        }
    }
}
