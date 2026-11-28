package de.cutlab.app

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Info
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

val Accent = Color(0xFF4DD0B8)

/** Kleines (i): zeigt beim Antippen eine kurze Erklaerung. */
@Composable
fun InfoButton(title: String, text: String, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    Box(modifier.size(32.dp).clickable { open = true }, contentAlignment = Alignment.Center) {
        Icon(Icons.Default.Info, "Info: $title", tint = Color(0xFF8FA3B8), modifier = Modifier.size(18.dp))
    }
    if (open) AlertDialog(
        onDismissRequest = { open = false },
        icon = { Icon(Icons.Default.Info, null, tint = Accent) },
        title = { Text(title) },
        text = { Column(Modifier.verticalScroll(rememberScrollState())) { Text(text, fontSize = 14.sp, lineHeight = 20.sp) } },
        confirmButton = { TextButton(onClick = { open = false }) { Text("Verstanden") } }
    )
}

/** Hinweis oben im Editor, sobald ein Update bereit ist (oder gerade installiert wird). */
@Composable
fun UpdateBanner() {
    if (!(Updater.available && !Updater.snoozed) && !Updater.installing) return
    Row(
        Modifier.fillMaxWidth().background(Color(0xFF0F5C4E)).padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Text(
                if (Updater.installing) Updater.status else "Update ${Updater.latestTag ?: ""} verfügbar",
                color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Medium
            )
            if (Updater.installing && Updater.progress in 0f..0.999f)
                LinearProgressIndicator(progress = { Updater.progress }, modifier = Modifier.fillMaxWidth().padding(top = 4.dp))
        }
        if (!Updater.installing) {
            Button(onClick = { Updater.install() }, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp)) { Text("Installieren", fontSize = 12.sp) }
            TextButton(onClick = { Updater.snoozed = true }) { Text("Später", color = Color.White, fontSize = 12.sp) }
        }
    }
}

/** Unten im Menue: Version, Update-Suche, Installieren. */
@Composable
fun VersionCard() {
    Column(
        Modifier.fillMaxWidth().padding(12.dp).background(Color(0xFF23232E), RoundedCornerShape(12.dp)).padding(12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Version ${Updater.versionName}", fontWeight = FontWeight.Bold, fontSize = 15.sp, modifier = Modifier.weight(1f))
            InfoButton(
                "Updates",
                "CutLab schaut beim Start nach, ob auf GitHub eine neuere Version liegt. Mit „Installieren“ lädt die App das Update selbst und installiert es über die alte Version. " +
                    "Deine Projekte bleiben erhalten.\n\nBeim allerersten Mal fragt Android einmal nach „Apps installieren“. Danach läuft es auf neueren Handys ohne weitere Rückfrage."
            )
        }
        Text("Build ${Updater.versionCode}", fontSize = 11.sp, color = Color.Gray)
        Spacer(Modifier.height(8.dp))
        if (Updater.status.isNotEmpty()) Text(Updater.status, fontSize = 12.sp, color = Color(0xFFB8C4D0), modifier = Modifier.padding(bottom = 6.dp))
        if (Updater.installing && Updater.progress in 0f..0.999f)
            LinearProgressIndicator(progress = { Updater.progress }, modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp))
        if (Updater.available && !Updater.installing) {
            Button(onClick = { Updater.install() }, modifier = Modifier.fillMaxWidth()) { Text("${Updater.latestTag ?: "Update"} installieren") }
            Spacer(Modifier.height(4.dp))
        }
        OutlinedButton(onClick = { Updater.check(true) }, enabled = !Updater.checking && !Updater.installing, modifier = Modifier.fillMaxWidth()) {
            Text(if (Updater.checking) "Suche …" else "Nach Update suchen")
        }
        Row(Modifier.fillMaxWidth().clickable { Updater.setAuto(!Updater.autoCheck) }, verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked = Updater.autoCheck, onCheckedChange = { Updater.setAuto(it) })
            Text("Beim Start automatisch suchen", fontSize = 12.sp)
        }
    }
}

const val HELP_ALL = "Vorschau: Tippen startet/stoppt das Video. Mit zwei Fingern zoomen, Text und Bilder lassen sich direkt verschieben.\n\n" +
    "Timeline: Wischen bewegt die weiße Linie (Abspielposition). Ein Element antippen wählt es aus. Lange drücken und ziehen verschiebt es, auch auf andere Spuren. " +
    "An den weißen Rändern ziehen kürzt.\n\n" +
    "+ Media: legt Neues auf die erste freie Spur. + Overlay: legt es sofort auf eine neue, höhere Spur darüber.\n\n" +
    "Untertitel: erzeugt sie automatisch aus der Sprache. Danach kannst du Stil, Größe und Texte ändern.\n\n" +
    "Mit dem (i) neben den Bereichen bekommst du zu jedem Teil eine kurze Erklärung."
