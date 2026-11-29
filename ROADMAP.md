# CutLab – Roadmap

Stand: Version 1.x. Reihenfolge = grobe Priorität. Nichts hiervon ist versprochen, es ist die Ideenliste.

## Als Nächstes (Android)
- [ ] Alle bisherigen Neuerungen im echten Einsatz testen und Fehler beheben (Export mit Overlays, Lücken, Lautstärke)
- [ ] Höhe der Timeline merken (auch nach App-Neustart)
- [ ] Sprachmodelle vorab laden (Einstellung: „Alle Sprachen jetzt laden“)
- [ ] Untertitel genauer am Ton ausrichten (Stille am Anfang/Ende sauber erkennen)
- [ ] Mehrere Untertitel-Stile gleichzeitig (z. B. pro Sprecher)

## Danach
- [ ] Android: Hauptclip verschieben, drehen, zuschneiden und Füllen wie in der Web-App; Drehen und Zuschneiden für Bilder und Overlay-Videos
- [ ] Echte Überblendung zweier Clips (Bilder ineinander) und Wischen; Ein-/Ausblenden für Text und Bilder
- [ ] Wellenform auch bei Video-Clips
- [ ] Geschwindigkeit pro Clip (Zeitlupe/Zeitraffer)
- [ ] Filter und Farbkorrektur (Helligkeit, Kontrast, Sättigung)
- [ ] Mehr Schriftarten und Textanimationen
- [ ] Export-Einstellungen: Auflösung, Bildrate, Qualität
- [ ] Projekt als Datei sichern und teilen
- [ ] Keyframes für Position/Größe (Kamerafahrten, Ein- und Ausblenden)
- [ ] Rauschen entfernen / Ton verbessern

## Technik
- [ ] Automatische Tests für Schneiden, Andocken und Überschreiben
- [ ] Release-Signatur statt Debug-Schlüssel
- [ ] Englische Oberfläche

## Web-App
- [ ] Web-Version im echten Einsatz testen (iPhone/Safari, Chrome, Firefox), besonders Export und Untertitel
- [ ] Export schneller als Echtzeit (WebCodecs) und in 1080p
- [ ] Feinmodus beim Kürzen und Namensliste für Untertitel (wie in der Android-App)
- [ ] Vorschaubilder für Video-Clips mit Wellenform
- [ ] Projekte als Datei sichern und zwischen Android und Web austauschen

## Geparkt: Windows-Version
Die Web-App läuft auch auf dem PC (Chrome/Edge, installierbar). Eine eigene Windows-Programm-Version ist deshalb vorerst nicht nötig und bleibt **bewusst pausiert**. Stand und Notizen liegen getrennt vom Android-Code und beeinflussen ihn nicht.

## Android-Angleichung
- Erledigt (Updates 17/18, ungetestet auf Gerät): Zeitleiste, Transform/Drehen/Zuschnitt, Vorschaurahmen, Antippen, Spurhöhe.
- Offen: Ziehgriffe an den Ecken des Auswahlrahmens (Android nutzt Gesten + Regler), Hotkeys (nur Web), Untertitel-Engine angleichen.
- Offen Android: Eigenschaften-Fenster mit Zahlenfeldern (Zoom, X, Y, Drehung), Ansicht zoomen/verschieben ohne Element zu verändern, Andocken beim Größerziehen (Web hat beides).
