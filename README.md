# CutLab

**Ein einfacher, aber richtiger Video-Editor für Android.** Mehrere Spuren, Untertitel auf Knopfdruck, Export als MP4 – ohne Abo, ohne Wasserzeichen, ohne Konto. Gedacht für Kurzvideos (Reels, Shorts, TikToks), gebaut für den Daumen.

> Der Anspruch: so schnell wie CapCut, so aufgeräumt wie DaVinci Resolve – aber klein, offline und dein eigener.

---

## Was CutLab besonders macht

- **Echte Mehrspur-Timeline** statt bloßer Clip-Reihe: Video, Overlay-Videos, Text, Bilder, Untertitel und Musik liegen auf eigenen, benannten Spuren (Video 1, Video 2 …, Text 1 …, Ton 1 …).
- **Freie Positionierung:** Clips dürfen Lücken haben und überall liegen, nichts wird zwangsweise nach links geschoben.
- **Andocken, das man fühlt:** Beim Ziehen rasten Clips sanft an Kanten, am Playhead und an anderen Clips ein – mit gelber Linie und kurzem Vibrieren, schon *während* man zieht.
- **Neue Spur per Ziehen:** Ein Element nach oben ziehen erzeugt automatisch die nächste Spur. Leere Spuren verschwinden wieder.
- **Überlappen = Überschreiben** wie bei DaVinci: Legst du einen Clip über einen anderen, wird der untere an der Stelle gekürzt oder geteilt.
- **Untertitel automatisch und offline:** Whisper (läuft komplett auf dem Handy) erkennt die Sprache, Wort für Wort mit Zeitstempeln. Dazu drei Stile, Vorlagen und eine Liste zum Korrigieren.
- **Vorschau = Export:** Text, Bilder und Untertitel werden von demselben Code gezeichnet, in der Vorschau wie im fertigen Video.
- **Lautstärke in dB** – pro Clip, pro Musikstück oder für eine ganze Spur, auch über 0 dB hinaus (bis +12 dB).
- **Updates direkt in der App:** CutLab sucht beim Start auf GitHub nach einer neuen Version und installiert sie auf Wunsch selbst.
- **Zu jedem Bereich ein (i):** Kurze Erklärungen genau dort, wo man sie braucht, statt langer Anleitungen.

---

## Funktionen im Überblick

### Schneiden und Anordnen
- Mehrere Videos auf einmal hinzufügen, sie werden hintereinander gelegt.
- **Teilen** an der Position der weißen Linie (Playhead).
- **Kürzen** an den weißen Rändern; nach kurzem Halten schaltet der **Feinmodus** ein und zoomt heran, damit man auf das Bild genau schneiden kann.
- Beim Ziehen zeigt eine rote Markierung mit Zeitangabe, wo man gerade ist (wie bei DaVinci).
- **Rückgängig** für die letzten 50 Schritte.
- Ganze Spur auswählen oder löschen: Spurname antippen bzw. lange drücken.

### Spuren und Overlays
| Spur | Inhalt |
|---|---|
| Video 1 | das Hauptvideo (Lücken zeigen Schwarz) |
| Video 2, 3 … | Overlay-Videos: Bild-in-Bild mit eigener Position, Größe, Ton und Überblendung |
| Untertitel | automatisch erzeugte Untertitel |
| Text 1 … | beliebig viele Texte |
| Bild 1 … | Logos, Sticker, Fotos |
| Ton 1 … | Musik und Tonspuren |

- **+ Media** legt Neues auf die erste Spur mit Platz, **+ Overlay** sofort auf eine neue, höhere Spur.
- Text, Bilder und Overlay-Videos werden direkt in der Vorschau verschoben und mit zwei Fingern skaliert, mit Hilfslinien (Mitte, Ränder, goldener Schnitt).
- Tonspuren zeigen die Wellenform; Clips und Töne lassen sich ein- und ausblenden, zwischen Clips gibt es einen Übergang (Abblende über Schwarz).
- Overlay-Videos: Ton an/aus, Überblendung (Fade 0,3 / 0,6 / 1 s), Größe, Lautstärke.
- Text: Farbe, Kontur (schwarz, weiß, dunkelblau oder keine), Schriftgröße.

### Untertitel
- **Sprachen:** Deutsch, Englisch, Französisch, Spanisch, Italienisch, Türkisch, Russisch, Portugiesisch, Niederländisch, Polnisch, Ukrainisch, Arabisch, Japanisch, Chinesisch – oder automatisch erkennen.
- **Genauigkeit wählbar:** *Genau* (Whisper small, empfohlen), *Schnell* (Whisper base) oder *Einfach* (Vosk).
- **Eigene Namen und Wörter** (z. B. „Mainz, Wiesbaden“) lassen sich vorgeben, damit sie richtig geschrieben werden.
- **Drei Stile:** *Klassisch*, *Karaoke* (aktuelles Wort farbig) und *Pop-up* (aktuelles Wort poppt auf).
- Größe, Farbe, Aktiv-Farbe, Kontur und Position gelten für alle Untertitel auf einmal; Wörter werden getrennt, der Text bleibt immer im Bild; Satzzeichen lassen sich ausblenden.
- **Vorlagen:** Stil mit Namen speichern und eine als Standard für neue Projekte festlegen.
- **Untertitelliste:** jeden Untertitel einzeln lesen, korrigieren oder löschen.
- Beim ersten Start wird das Sprachmodell einmalig geladen (mit Fortschrittsanzeige). Danach läuft alles ohne Internet.

### Ton
- Lautstärke von −60 dB (aus) bis +12 dB, per Regler, per Zahleneingabe (Wert antippen) oder Doppeltipp auf den Regler = 0 dB.
- Gilt pro Clip, pro Musikstück oder für eine ganze Spur.
- In der Vorschau hörbar, auch über 0 dB.

### Vorschau und Export
- Vorschau mit Play/Pause, **Endlos-Wiedergabe** und **Vollbild**.
- Formate: **9:16** hochkant (1080×1920), **16:9** quer (1920×1080), **1:1** quadratisch (1080×1080).
- Export als **MP4 (H.264/AAC)**, gespeichert in der Galerie unter *Filme/CutLab*, mit Fortschrittsanzeige. Der Bildschirm bleibt dabei an.

### Projekte
- Alles wird **automatisch gespeichert**.
- Projektliste mit Vorschaubildern: neu, öffnen, umbenennen, löschen.

### Bedienhilfen
- **(i)-Symbole** an Timeline, Wiedergabe, Bearbeiten-Leiste, + Media, + Overlay, Lautstärke und Untertiteln.
- **Vibration** beim Anpacken, Einrasten und im Feinmodus.
- Menü oben links mit **„So funktioniert's“**, Versionsanzeige und Update-Suche.

---

## Kurz bedienen

| Geste | Wirkung |
|---|---|
| Auf der Timeline wischen | Playhead (weiße Linie) bewegen |
| Element antippen | auswählen, unten erscheinen die Einstellungen |
| Lange drücken und ziehen | verschieben, auch auf andere Spuren |
| Weiße Ränder ziehen | kürzen (nach kurzem Halten: Feinmodus) |
| Zwei Finger auf der Timeline | Zeitachse zoomen |
| Zwei Finger in der Vorschau | Text/Bild/Overlay skalieren bzw. Vorschau zoomen |
| Spurname lange drücken | ganze Spur löschen |
| Griff über der Timeline ziehen | Timeline größer/kleiner |

---

## Web-App

Tastenkürzel am PC (wie bei DaVinci Resolve): Leertaste = Abspielen, J/K/L, Pfeile = Bild/Sekunde, ↑↓ = Schnittpunkte, S = schneiden, Strg+Z = rückgängig, +/− = Zoom, [ ] = Spurhöhe. Die ganze Liste steht in der App im Menü unter „Steuerung & Tastenkürzel (PC)“. Zeitleiste: mit der Maus ziehen oder Mausrad.
 (iPhone, Desktop, jedes Gerät)

CutLab gibt es zusätzlich als **Web-App**, die genauso aussieht und sich genauso bedient wie die Android-App. Sie läuft im Browser, lässt sich über „Zum Startbildschirm hinzufügen“ (iPhone/iPad) bzw. „App installieren“ (Chrome, Edge, Android) wie eine App installieren und funktioniert danach auch offline.

- Adresse: `https://<dein-github-name>.github.io/CutLab/` (einmalig in GitHub unter *Settings → Pages → Source* auf **GitHub Actions** stellen)
- Gleicher Aufbau: Mehrspur-Timeline, Andocken, Überschreiben, Overlays, Lautstärke in dB, Untertitel-Stile und Vorlagen, Projektliste, (i)-Infos
- Untertitel laufen lokal im Browser (Whisper), das Modell wird einmalig geladen
- Projekte und Medien bleiben im Browser des Geräts gespeichert (nichts wird hochgeladen)
- Updates: Beim Start prüft die Web-App auf eine neue Version und lädt sie per „Neu laden“
- Export: Das Video wird in Echtzeit aufgenommen (Bild + Ton) und als MP4 bzw. WebM gespeichert, aktuell in 720p
- Der Quellcode liegt im Ordner `web/`, die Android-App bleibt davon unberührt

Unterschiede zur Android-App: Export in Echtzeit und 720p statt 1080p, Untertitel ohne Namensliste und ohne Vosk, kein Feinmodus beim Kürzen. Details stehen in der [ROADMAP.md](ROADMAP.md).

---

## Installation und Updates (Android)


1. Auf GitHub unter **Releases** die neueste `CutLab-build-….apk` laden und auf dem Handy antippen.
2. Android fragt einmalig nach „Apps aus dieser Quelle installieren“ – erlauben.
3. **Ab da aktualisiert sich CutLab selbst:** Beim Start wird nach einer neuen Version gesucht. Ist eine da, erscheint oben ein Hinweis mit **Installieren**. Im Menü (oben links) steht unten die Version mit **Nach Update suchen**.

Updates behalten deine Projekte, weil jede Version mit demselben Schlüssel signiert ist. Auf Android 12 und neuer läuft die Installation meist ohne weitere Rückfrage.

Bei jedem Upload auf GitHub baut sich die App automatisch (GitHub Actions) und erscheint als neues Release. Die Versionsnummer zählt dabei automatisch hoch (1.1, 1.2, 1.3 …).

---

## Für Entwickler

- **Kotlin, Jetpack Compose (Material 3)**
- Vorschau: Media3 ExoPlayer; Export: Media3 Transformer (Composition, Overlay-Effekte)
- Spracherkennung: whisper.cpp (JNI, Wort-Zeitstempel) und Vosk
- Text, Bilder und Untertitel zeichnet `OverlayPainter` – derselbe Code für Vorschau und Export
- Updates: `Updater.kt` (GitHub-Release-Abfrage, Download, `PackageInstaller`)
- Web-App: reines JavaScript (ES-Module) ohne Build-Schritt, Canvas für die Vorschau, MediaRecorder für den Export, Whisper über transformers.js, Speicher in IndexedDB, Service Worker für Offline und Installation
- Mindestens Android 10 (API 29), 64-Bit-Geräte (arm64)
- Mit Android Studio lässt sich der Ordner direkt öffnen

Weitere Dokumente: [ROADMAP.md](ROADMAP.md) · [CHANGELOG.md](CHANGELOG.md)

## Regeln für die Entwicklung
Die verbindlichen Arbeitsregeln (auch für KI-gestützte Arbeit) stehen in [AI_RULES.md](AI_RULES.md).
