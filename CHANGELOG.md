# CutLab – Änderungen

Jede Version heißt **1.N**, N zählt bei jedem Upload automatisch hoch. Die Nummer steht in der App unten im Menü und im GitHub-Release.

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
