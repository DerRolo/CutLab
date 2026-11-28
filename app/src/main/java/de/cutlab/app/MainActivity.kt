package de.cutlab.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Updater.init(this)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Accent, onPrimary = androidx.compose.ui.graphics.Color(0xFF00201A))) { EditorScreen() }
        }
    }
}
