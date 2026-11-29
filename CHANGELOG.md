# CutLab – Änderungen

Jede Version heißt **1.N**, N zählt bei jedem Upload automatisch hoch. Die Nummer steht in der App unten im Menü und im GitHub-Release.

## Update 12 (Web-App, Fehlerbehebung iPhone/iPad)
- **Spulen während der Wiedergabe:** Wer die Zeitleiste anfasst und verschiebt, hält das Video an. Vorher schob der Abspieltakt die Position sofort zurück, das Video lief einfach weiter
- **Untertitel:** Die Sprache steht jetzt standardmäßig auf der Sprache des Geräts (merkt sich deine letzte Wahl) statt auf „Automatisch"
- **Untertitel:** Kann der Browser den Ton nicht lesen, kommt eine klare Fehlermeldung. Vorher wurde stiller Ton an die Spracherkennung gegeben, und die erfand englische Sätze
- Auf iPhone/iPad ist standardmäßig das kleinere, schnellere Sprachmodell gewählt (das große ist dort oft zu speicherhungrig)
- Safari: Videos starten nie im Vollbild; Texte werden beim langen Drücken nicht mehr markiert

## Update 8 (Android + Web)
- **Tonspuren zeigen jetzt die Wellenform** (Lautstärke-Spitzen wie bei DaVinci): Zwei Sounds lassen sich so optisch genau übereinanderlegen. Kein Einrasten nötig
- **Einblenden / Ausblenden** für Hauptclips und Tonelemente (Aus, 0,5, 1, 2 s): Bild kommt aus bzw. geht nach Schwarz, der Ton wird leiser bzw. lauter. In der Zeitleiste als dunkles Dreieck sichtbar, gilt in Vorschau und Export
- **Übergang zum nächsten Clip** (Hart, Kurz, Mittel, Lang): blendet über Schwarz ab und den nächsten Clip wieder auf
- Überlagerte Videos: Ton blendet jetzt mit dem Bild
- Wellenform nur bei Tonspuren (nicht bei Videos); echtes Überblenden beider Bilder ineinander steht in der Roadmap
- Lautsprecher-Symbol neben dem Lautstärkeregler: einmal tippen = dieses Medium stumm, noch mal = alte Lautstärke zurück (Android + Web)
- Update-Suche bietet immer die Version mit dem höchsten Build-Code an, nie eine ältere
- Nach einem Update startet CutLab sich selbst wieder (wo Android das erlaubt); Abbruch der Installation wird verständlicher erklärt
- Android ist neu geschrieben und noch nicht kompiliert; die Web-App ist getestet

## Update 7 (Web-App)
- Dateien werden nach ihrer echten Art eingefügt: Eine MP3 landet immer auf einer Tonspur, ein Bild auf einer Bildspur, egal über welchen Menüpunkt sie kam
- Neuer Menüpunkt „Alle Medien“ in + Media und + Overlay (Video, Bild und Ton in einem Rutsch)
- Gesamtlautstärke (Bus) oben neben Export: regelt nur das Hören in der App, nicht den Export; wird gemerkt

## Update 6
- **Neu: Web-App** im Ordner `web/` – gleiches Aussehen und gleiche Bedienung, installierbar auf iPhone, Desktop und Android, funktioniert offline
- Eigener Workflow `web.yml` veröffentlicht sie über GitHub Pages; Web-Änderungen bauen keine neue APK mehr

## Update 5
- Absturz beim Start behoben (Rückgängig-Zähler wurde zu spät angelegt)

## Update 2 bis 4
- siehe unten
- **Updates in der App:** Versionsanzeige, „Nach Update suchen“, Hinweis beim Start, Installation direkt aus der App
- **(i)-Infos** an den wichtigsten Bereichen und „So funktioniert's“ im Menü
- Menü schmaler, mit Pfeil zum Einklappen
- Versionsnummern: Releases heißen jetzt „CutLab 1.N“
- Wiedergabe pausiert, wenn die App in den Hintergrund geht
- „Rückgängig“ ist ausgegraut, wenn nichts mehr da ist
- Griffe zum Kürzen überlappen bei sehr kurzen Clips nicht mehr
- Bildschirm bleibt an, solange exportiert oder erkannt wird
- Abgebrochene Exporte hinterlassen keine Reste mehr
- Neue README, Roadmap und Änderungsliste

## Davor (ohne feste Nummern)
- Menü mit Projektliste, Projektname mit Stift, Lautstärke in dB (auch über 0 dB), Lautstärke pro Spur
- Untertitel: Whisper mit Wort-Zeitstempeln, Stile, Vorlagen, Liste zum Korrigieren
- Mehrspur-Timeline mit freier Position, Andocken, neuen Spuren per Ziehen, Überschreiben
- Feinmodus, Vibration, Vollbild, Endlos-Wiedergabe
- Export als MP4 in 9:16, 16:9 und 1:1
