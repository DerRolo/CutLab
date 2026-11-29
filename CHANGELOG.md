# Changelog

## Update 31 (Android, nicht kompiliert getestet)
- **Auswahl aufheben:** Ein Tipp auf eine leere Stelle der Zeitleiste (auch unter den Spuren oder rechts neben dem Ende) hebt die Auswahl auf, nicht mehr nur im grauen Feld einer Spur.
- **Vorschau:** Kreuz (links) und Mülleimer (rechts) sitzen jetzt unten am ausgewählten Element, wie in der Leiste der Zeitleiste. Der Mülleimer überdeckt nicht mehr die Format-Anzeige oben links.
- **Kreuz/Mülleimer-Leiste in der Zeitleiste ist verschiebbar:** lange drücken und ziehen, bleibt innerhalb der Zeitleiste.
- **Scrollbalken** unter den Knöpfen rechts der Transportleiste (Spurhöhe, Magnet, Zoom …): zeigt, dass es seitlich weitergeht und wo du gerade bist.

## Update 30 (Web)
- **Einheitliche Warnhinweise:** „Hohe Auflösung“ (am Handy / schwachen Geräten) und „Beste Qualität“ (Sprachmodell) zeigen einen kurzen Hinweis mit „Trotzdem versuchen“. Mit „Nicht mehr fragen“ kommen die Hinweise nicht mehr. Wieder einschalten: Menü → „Warnhinweise anzeigen“.
- **Export-Auflösung wählbar:** Standard (720p-Klasse) oder Hoch (1,5-fach, z. B. 1080×1920).
- Exportierte Datei heißt jetzt „Projektname_CutLab.mp4“ statt mit Datum und Uhrzeit. Das Datum steht ohnehin im Dateisystem (Änderungsdatum).

## Update 29 (Web)
- „Beste Qualität“ ist am Handy nicht mehr gesperrt, sondern mit (i)-Warnung wählbar: vor dem Start fragt ein Dialog „Trotzdem versuchen?“. Vorausgewählt bleibt auf dem Handy „Schnell“. Gesperrt ist es nur, wenn der Browser gar kein WebGPU hat.

## Update 28 (Web)
- Gesperrtes Modell „Beste Qualität“: (i) daneben erklärt, warum es auf diesem Gerät nicht geht.

## Update 27 (Web)
- **Absturz beim Untertitel-Erzeugen am Handy behoben:** Das große Modell („Beste Qualität“, 1,5 GB) wird am Handy und Tablet nicht mehr angeboten, der Browser ist damit abgestürzt („Fehler beim Anzeigen dieser Webseite“). Auf dem Handy ist „Schnell“ vorgewählt, „Genau“ bleibt wählbar. Das große Modell gibt es nur am Computer mit WebGPU und genug Arbeitsspeicher.
- Der Browser wird gebeten, das geladene Sprachmodell dauerhaft zu behalten, damit es nicht wieder gelöscht wird.

## Update 26 (Web + Android; Android nicht kompiliert getestet)
- **Transportleiste:** Vollbild sitzt jetzt neben Play und Endlos (gehört zum Video). Rechts stehen die Knöpfe für die Zeitleiste und scrollen seitlich, wenn der Platz nicht reicht, nichts wird mehr abgeschnitten.
- **Neu: „Ganze Zeitleiste einpassen“** (Symbol rechts neben Lupe +): zoomt so, dass alle Spuren komplett zu sehen sind (Web auch Umschalt+Z).
- **Web: Schutz vor Versehen:** Die Zurück-Taste am Handy (und Tab schließen) fragt erst „Seite verlassen?“, Projekt ist ohnehin gespeichert.

## Update 25 (Web + Android; Android nicht kompiliert getestet)
- **Ziehpunkte fürs Ein-/Ausblenden ändern Ton und Bild gemeinsam.** Danach kannst du im Reiter „Effekte“ eins von beiden einzeln nachstellen.
- **Android hat die Ziehpunkte jetzt auch:** zwei weiße Kreise oben am ausgewählten Clip, Overlay oder Musikstück, direkt neben den Kürzen-Rändern. Ziehen blendet ein bzw. aus.

## Update 24 (Android, nicht kompiliert getestet)
- **Zwei Finger zoomen die Ansicht**, auch wenn ein Element ausgewählt ist: Liegt die Mitte der zwei Finger **auf dem ausgewählten Element**, werden Element (Größe, Drehung) bearbeitet, sonst wird die Vorschau gezoomt und verschoben (wie Mausrad im Web).
- **Andocken beim Größerziehen:** Kanten des Elements rasten beim Zoomen mit zwei Fingern an den Leinwandkanten ein.

## Update 23 (Web + Android; Android nicht kompiliert getestet)
- **Seitenfenster „Eigenschaften“ richtig:** schmales Fenster (150 px) von rechts über die **volle Höhe der Vorschau**, nicht mehr als Leiste quer über das Bild. Der Knopf (Regler-Symbol) sitzt an seiner Kante, das Fenster lässt sich ein- und ausklappen. Inhalt in **Kategorien** zum Zuklappen: Transformieren (Zoom-Faktor, X, Y, Drehung) und Zuschneiden. Darunter Symbole für Zurücksetzen und Ansicht einpassen.
- **Android hat jetzt dasselbe Seitenfenster** mit Zahlenfeldern (Wert antippen = eintippen) für Zoom, X, Y, Drehung und Zuschnitt, plus Einpassen/Füllen/90°/Zurücksetzen/Ansicht einpassen.
- **Zuschneiden in der unteren Leiste (Web):** Zuschnitt-Symbol in der Basis-Leiste klappt vier Regler (links, rechts, oben, unten) auf, wie bei Android.
- **Android:** kurzes Vibrieren, wenn die Drehung bei 0°/45°/90° einrastet.

## Update 22 (Web + Android; Android nicht kompiliert getestet)
- **Eigenschaften-Leiste unter der Zeitleiste neu:** zwei Reiter **Basis** (Zoom-Faktor, Drehung, Position X/Y, Symbolleiste Einpassen / Füllen / 90° drehen / Zuschneiden / Zurücksetzen) und **Effekte** (Lautstärke, Ein-/Ausblenden, Übergang). Mit dem Pfeil rechts lässt sie sich **einklappen**, damit man das Bild frei schieben kann (Zustand bleibt gespeichert, Web).
- **Alle Regler gleich:** Symbol links, Regler gleich lang, Wert rechts. Den Wert antippen und eintippen (jetzt auch Zoom, Drehung, X, Y, Zuschnitt, nicht nur dB). Regler zweimal antippen = Standardwert.
- **Ein (i) pro Bereich** (oben rechts in der Leiste) statt vieler kleiner.
- **Ton und Bild getrennt ein-/ausblenden** (Hauptclip: Ein und Aus einzeln; Overlay-Video: beide Seiten gemeinsam). Alte Projekte laufen weiter: solange nichts getrennt eingestellt ist, folgt das Bild dem Ton. Die weißen Punkte in der Zeitleiste ändern weiterhin Ton (und das Bild, solange es dem Ton folgt).
- **Drehung rastet bei 0°/90°/180° ein** mit Hürde: Zum Lösen muss man erst ein Stück weiterdrehen, kurz davor rastet es wieder ein (Zwei-Finger-Drehung, Griff in der Vorschau, Regler; Web vibriert kurz).
- Web: Eigenschaften-Fenster der Vorschau mit Symbolen und Zoom als Faktor (1 = normal); Overlay-„Ton an/aus“-Knopf ist im Lautsprecher-Symbol aufgegangen.
- Android: Position X/Y und Zoom-Faktor zum Eintippen im Panel, Symbole statt Texten.

## Update 21 (Web + Android; Android nicht kompiliert getestet)
- **Nur noch ein (i):** unten rechts in der Werkzeugleiste, mit allen Erklärungen (Vorschau, Bearbeiten, Zeitleiste, Werkzeuge). Die (i) an Transportleiste, Bearbeiten-Leiste und Zeitleiste sind weg; die Hilfe erklärt nichts Selbstverständliches mehr.
- **Magnet-Knopf** (Web: Taste N): an = Abspielkopf (beim Spulen) und Elemente docken an Anfängen und Enden an, aus = kein Andocken.
- **Ansicht einpassen:** im Eigenschaften-Fenster (Web) und mit der Taste 0.
- Zoom-Hinweis Vorschau, Hilfetexte aktualisiert.

## Update 20 (Android, nicht kompiliert getestet)
- Andocken beim Verschieben: Rand, Mitte und Ecken des Elements rasten an Rand und Mitte der Leinwand ein (grüne Linie), sonst wie bisher an die Hilfslinien. Hauptclip und Overlay dürfen jetzt auch ein Stück über den Rand hinaus.
- Sprung-Pfeile unten in der Zeitleiste (Anfang / Ende), nur sichtbar wenn nötig.

## Update 19 (Web)
- **Ansicht zoomen:** Mausrad auf der Vorschau zoomt die Ansicht (Leinwand kleiner/größer, Punkt unter dem Zeiger bleibt), zwei Finger tun dasselbe, wenn sie nicht auf dem ausgewählten Element liegen. Umschalt + Mausrad = Element größer/kleiner. Abziehen neben der Leinwand verschiebt die Ansicht.
- **Griffe außerhalb der Leinwand:** Auswahlrahmen und Griffe sind auch außerhalb des Bildes sichtbar und greifbar.
- **Andocken:** beim Verschieben rasten Rand, Mitte und Ecken des Elements an Rand und Mitte der Leinwand ein; beim Größerziehen an einer Ecke docken die Kanten an die Leinwandkanten an (grüne Linie).
- **Eigenschaften-Fenster** (Knopf oben rechts in der Vorschau): Zoom, Position X/Y (0 = Mitte, wie DaVinci), Drehung, Zuschnitt zum Ablesen und Eintippen. Auf dem Handy eine kompakte Leiste am unteren Rand der Vorschau.
- **Sprung-Pfeile** an der Zeitleiste: erscheinen nur, wenn Anfang bzw. Ende nicht im Bild sind.
- Handy: Transportleiste passt wieder auf schmale Bildschirme.

## Update 18 (Android, nicht kompiliert getestet)
- Hauptclip, Overlay-Video und Bild: verschieben, zoomen, **drehen** (zwei Finger, rastet bei 0/45/90 Grad), **zuschneiden** (Regler), Einpassen, Füllen, Zurücksetzen. Vorschau und Export sehen gleich aus (Export per Media3 Crop + Matrix).
- Vorschau: grauer Rahmen mit Umrandung, Formatanzeige (z. B. 9:16 · 1080x1920), leere Flächen grau (Export schwarz).
- Antippen von Text, Bild, Overlay oder Untertitel in der Vorschau wählt es aus; Antippen des Videos startet/stoppt wie bisher.
- Spurhöhe klein/mittel/groß (Knopf neben der Lupe).
- Projektdatei speichert Position, Größe, Drehung, Zuschnitt (alte Projekte laden unverändert).

## Update 17 (Android, nicht kompiliert getestet)
- Zeitleiste wie im Web: 0 s ganz links, freier roter Abspielkopf mit Zeitfahne, Ziehen/Antippen im Lineal setzt die Position (Wiedergabe wartet solange), Ansicht folgt beim Abspielen, Zoom haelt den Kopf an seiner Stelle.
- Lineal bleibt oben fest; Zeitleiste mit Kontrast und Trennlinie.

## Update 16 (Web)
- **Weiße/graue Seite abgesichert:** Service Worker prüft jede Datei neu (`no-cache`), Start-Fehler zeigen ein Overlay mit Knopf „Neu laden und Speicher leeren“.
- **Zeitleiste:** 0 s ganz links, mehr Platz nach rechts. Abspielkopf frei, per Maus/Finger an der Fahne oder im Lineal ziehbar, folgt bei Wiedergabe. Maus-Ziehen auf leerer Fläche verschiebt die Zeitleiste.
- Zeitleiste hebt sich per Kontrast/Schatten vom Hintergrund ab.
- Android-Angleichung steht noch aus (ROADMAP).

# CutLab – Änderungen

Jede Version heißt **1.N**, N zählt bei jedem Upload automatisch hoch. Die Nummer steht in der App unten im Menü und im GitHub-Release.

## Update 15 (Android + Web)
- **Neu: `AI_RULES.md`** mit den verbindlichen Arbeitsregeln für CutLab (Einheitlichkeit in Android und Web, Handy zuerst, ein (i) je Leiste, Prüfen und ehrlich berichten, nummerierte ZIP-Dateien). Gehört ins Repository, damit sie immer zur Hand ist
- **Werkzeugleiste unten:** Nur noch ein (i) ganz rechts statt je eines bei + Media und + Overlay. Die Erklärung steht gesammelt darin (Android + Web)
- **Untertitel-Liste:** Unten gibt es jetzt „Übernehmen“ und „Zurücksetzen“. Zurücksetzen holt Text, Zeiten und gelöschte Untertitel auf den Stand der automatischen Erzeugung zurück (mit Rückfrage, per Rückgängig umkehrbar). Bei alten Projekten ohne gemerkten Stand ist der Knopf ausgegraut (Android + Web)
- Android ist nicht kompiliert, die Web-App ist getestet

## Update 14 (Web-App)
- **Bildformat sichtbar:** Das Bild (9:16, 16:9, 1:1) ist in der Vorschau jetzt ein graues Feld mit Rand auf schwarzem Grund, dazu ein Etikett mit Format und Größe (z. B. 16:9 · 1280×720). Was im grauen Feld liegt, wird exportiert; leere Stellen sind im Export schwarz
- **Video 1 und Overlay frei bearbeiten:** In der Vorschau auf das Bild tippen oder klicken, dann erscheint der weiße Rahmen. Bild ziehen = verschieben, Eckpunkte = größer/kleiner, Kantenpunkte = zuschneiden, grüner Kreis oben = drehen (rastet bei 0°/90°). Mit zwei Fingern größer/kleiner und drehen, am PC Mausrad = Größe
- Im Bereich unten: Einpassen, Füllen (Bildfläche komplett ausfüllen), 90° drehen, Zurücksetzen, Zuschnitt entfernen, Regler für Größe und Drehung
- Antippen wählt jetzt das Element unter dem Finger aus. Noch mal auf das ausgewählte Element tippen oder auf leere Fläche = abwählen, leere Fläche ohne Auswahl = Abspielen/Anhalten
- **Fehler behoben:** Der Lautstärkeregler und der Stumm-Knopf (Update 11) funktionierten in der Web-App nicht; behoben und getestet
- Bereich unten ist am PC zweispaltig und auf dem Handy niedriger, damit die Vorschau groß bleibt
- Noch nicht in der Android-App (dort: Overlay-Video wie bisher; Hauptclip drehen/zuschneiden kommt später)

## Update 13 (Web-App)
- **Zeitleiste mit der Maus schieben:** In die Zeitleiste klicken, gedrückt halten und ziehen. Auch das Mausrad schiebt die Zeit. Ein schon ausgewähltes Element lässt sich mit der Maus sofort ziehen
- **Auch während des Abspielens:** Solange du die Zeitleiste bewegst, wartet die Wiedergabe und läuft danach von der neuen Stelle weiter (Handy und PC)
- **Spurhöhe:** Neuer Knopf (Ebenen-Symbol) neben dem Zoom schaltet die Spuren klein, mittel, groß. Taste [ und ]
- **Tastenkürzel wie bei DaVinci Resolve:** Leertaste, J/K/L, Pfeile (Bild/Sekunde), ↑↓ Schnittpunkte, Pos1/Ende, S oder Strg+B schneiden, Strg+Z, Strg+S, Strg+E, +/−, Umschalt+Z (alles einpassen), F, Esc. Liste im Menü unter „Steuerung & Tastenkürzel (PC)“
- **Untertitel:** Neues Modell „Beste Qualität“ (Whisper large-v3-turbo, braucht WebGPU, also Chrome/Edge am Computer, einmalig ca. 1,5 GB). Geräuschbeschreibungen wie [Musik] oder (Applaus) und bekannte Whisper-Erfindungen („Untertitel der Amara.org-Community“) werden entfernt. Leise Aufnahmen werden vor der Erkennung angehoben
- Untertitel-Modell konnte hier nicht live getestet werden (kein Internet für den Modell-Download)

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
