# AI_RULES.md – Verbindliche Arbeitsregeln für CutLab

Diese Datei ist bei jeder KI-gestützten Arbeit an CutLab **zuerst zu lesen** und als verbindliche Leitlinie zu behandeln. Sie soll verhindern, dass Wünsche wiederholt erklärt werden müssen, Änderungen nur an einer Stelle landen oder Dinge eingebaut werden, die nicht zur App passen.

CutLab ist ein einfacher Video-Editor im Stil von CapCut und DaVinci Resolve. Es gibt **zwei Fassungen, die sich wie eine App anfühlen sollen**:

- **Android-App** (`app/`, Kotlin, Jetpack Compose, Media3). GitHub Actions baut die APK und legt sie als Release ab.
- **Web-App** (`web/`, reines JavaScript ohne Build-Schritt, Canvas, WebAudio). Läuft als PWA über GitHub Pages auf PC, iPhone und Android.

Eine eigene Windows-Version ist **bewusst pausiert**, weil die Web-App am PC läuft. Nicht ungefragt anfangen.

## 1. Grundprinzip: Einheitlichkeit ist der Standard

- **Eine Änderung gilt grundsätzlich in beiden Fassungen und an allen vergleichbaren Stellen.** Beschreibt der Nutzer ein Verhalten an einer Stelle, prüfe, wo dasselbe Element sonst vorkommt (andere Spuren, andere Element-Arten, Android **und** Web).
- Gleiche Funktion, gleiche Bedeutung, gleiche Bedienlogik, möglichst gleiche Darstellung. Unterschiede nur, wenn sie technisch nötig oder fachlich sinnvoll sind (zum Beispiel Mausrad und Tastenkürzel nur am PC, Gesamtlautstärke nur in der Web-App).
- Soll etwas bewusst nur in einer Fassung gelten, muss der Nutzer das sagen. Sonst gilt es für beide. Ist es in einer Fassung (noch) nicht umsetzbar, steht das offen im Bericht und in `ROADMAP.md`.
- **Nicht den kleinstmöglichen Umfang wählen.** Der Nutzer beschreibt oft eine Stelle und meint eine Regel.
- Der Nutzer will nicht jede Folgeänderung aufzählen. Erkenne Zusammenhänge selbst und ziehe sie mit.

### Beispiele
- „Zeige die Wellenform bei Tonspuren“ gilt für Android und Web, für Musik und für Ton aus Videos, wo sinnvoll.
- „Ein-/Ausblenden“ gilt für Hauptclip, Overlay-Video und Ton. Vorschau und Export müssen gleich aussehen und klingen.
- Eine Änderung am Untertitel-Bildschirm gilt in beiden Fassungen.

## 2. Bedienung: UI-getrieben, Handy zuerst, Desktop gleichwertig

- **Alles ist über die Oberfläche erreichbar.** Nichts darf nur per Tastatur, Hover oder Rechtsklick gehen. Tastenkürzel sind eine Zugabe am PC (Muster: DaVinci Resolve) und stehen im Menü unter „Steuerung & Tastenkürzel (PC)“.
- **Handy zuerst:** Mit Daumen und Fingern bedienbar, Touch-Flächen groß genug, nichts abgeschnitten, kein seitliches Scrollen der Seite. **Am PC muss dasselbe mit der Maus easy gehen** (Ziehen, Mausrad, Klicken). Jede UI-Änderung auf schmalem Handy (360 px), breitem PC-Fenster und beim Drehen ansehen.
- **Bekannte Muster bevorzugen**, wie man sie aus CapCut und DaVinci kennt: Element antippen, Rahmen mit Griffen sehen, Ränder ziehen zum Kürzen oder Zuschneiden, Ecken ziehen zum Skalieren, zwei Finger zum Zoomen. Die Werkzeugleiste unten und die Bearbeitungsleiste sind der Ort für Hilfsfunktionen.
- **Das (i) (Erklärung):** Im Editor gibt es **ein einziges (i): unten rechts in der Werkzeugleiste** ("So funktioniert's" mit Vorschau, Bearbeiten, Zeitleiste, Werkzeuge). Transportleiste, Bearbeiten-Leiste und Zeitleiste haben **kein** eigenes (i). Bereiche mit vielen eigenen Optionen (Eigenschaften-Leiste unter der Zeitleiste) haben **genau ein (i) oben rechts im Kopf der Leiste**, nie eins pro Regler oder Zeile. Erklärt wird nur, was nicht selbsterklärend ist, nie "die Zeitleiste beginnt bei 0". Nicht mehrere (i) in derselben Zeile. Die Erklärung steht dann gesammelt in diesem einen Dialog. Texte kurz, deutsch, Du-Form. Neue Bedienelemente bekommen ihre Erklärung dort, nicht als langer Text auf der Seite.
- **Bildformat sichtbar machen:** In der Vorschau ist das Bild ein graues Feld auf schwarzem Grund. Was darin liegt, wird exportiert. Leere Stellen sind im Export schwarz.
- **Regler einheitlich:** Jeder Wert (dB, Zoom, Drehung, Position, Zuschnitt) ist eine Zeile **Symbol | Regler | Wert**, alle Regler gleich lang, Wert antippbar zum Eintippen, Regler zweimal antippen = Standardwert. Aktionen mit Symbol statt Text, wenn das Symbol bekannt ist. Die Eigenschaften-Leiste hat Reiter **Basis** (Größe, Drehung, Position) und **Effekte** (Ton, Ein-/Ausblenden, Übergang) und ist einklappbar. Ton und Bild werden getrennt ein-/ausgeblendet. Die Drehung rastet bei 90° mit Hürde ein.
- **Eigenschaften-Seitenfenster:** schmal, von rechts, über die volle Höhe der Vorschau (nie als breite Leiste quer über das Bild), einklappbar, Inhalt in zuklappbaren Kategorien. Gleich in Web und Android.
- Die Dichte nicht unnötig erhöhen. Seltenes lieber in Ausklappbereiche oder in die (i)-Erklärung, Hauptaktionen groß.
- **Bildschirme mit Bearbeitung** (zum Beispiel Untertitel-Liste) haben unten immer **„Übernehmen“** (zurück) und, wo es einen Ursprungszustand gibt, **„Zurücksetzen“** (mit Rückfrage und Rückgängig).
- Menüs, Dialoge, Chips, Regler, Farben und Abstände über gemeinsame Komponenten halten (`UiExtras.kt` in Android, `ui.js` und `style.css` im Web). Keine Duplikate mit leichten Abweichungen.
- Akzentfarbe: `#4DD0B8` (Android `Accent`, Web `--acc`). Farben im Web über die CSS-Variablen.

## 3. Feste Entscheidungen des Nutzers (nicht ohne Rückfrage ändern)

- Die **0 Sekunden liegen ganz links** in der Spur (DaVinci-Stil). Der **Abspielkopf (rote Linie mit Fahne) ist frei** und lässt sich greifen und ziehen; ein Klick/Ziehen im Lineal setzt ihn ebenfalls. Er läuft bei Wiedergabe mit, die Ansicht folgt, solange man nicht selbst scrollt. Im Web: Maus zieht leere Fläche = Zeitleiste verschieben; Touch scrollt nativ, ohne andere Gesten zu stören. Android muss das noch nachziehen (siehe ROADMAP).
- Elemente verschiebt man durch **langes Drücken und Ziehen**, auch auf andere Spuren. Es rastet an Kanten und am Abspielkopf ein (kurzes Vibrieren). Ränder ziehen kürzt.
- **Überschreiben statt Verschieben:** Wird ein Video auf derselben Spur über ein anderes gelegt, wird das darunter gekappt.
- Spuren werden automatisch angelegt und aufgeräumt. Nur benutzte Spuren sind sichtbar, Video 1 immer. Höhere Videospuren oben, Ton unten.
- **Lautstärke in dB** (−60 = aus, bis +12), Wert antippbar zum genauen Eintippen, Regler zweimal antippen = 0 dB, Lautsprecher-Symbol schaltet stumm und wieder zurück.
- **Untertitel:** Stil (Klassisch, Karaoke, Pop-up), Größe, Farben und Position gelten für alle auf einmal. Vorlagen speichern und laden. Geräuschbeschreibungen wie [Musik] gehören **nicht** in Untertitel.
- **Rückgängig** muss bei jeder Änderung an Projektdaten funktionieren.
- Das **Seitenmenü** ist schmal, hat einen Zurück-Pfeil zum Schließen, und ganz unten die Version mit „Nach Update suchen“.
- **Gesamtlautstärke (Bus)** gibt es nur in der Web-App und wirkt nur auf das Hören, nicht auf den Export.
- Der Nutzer arbeitet am Handy **und** am PC. Beides muss gehen.

## 4. Daten, Speicherung und Kompatibilität

- **Keine Projekte kaputt machen.** Neue Felder brauchen Standardwerte und müssen mit alten Projektdateien funktionieren (Android `ProjectStore.kt` mit `optXxx`, Web beim Lesen mit `??` oder `||`). Das Dateiformat nur erweitern, nie umbauen.
- Eingestellte Werte, die einen Neustart überleben sollen (Zoom, Spurhöhe, Lautstärke, zuletzt gewählte Sprache), werden gespeichert.
- Projekte, Medien und Voreinstellungen niemals unbeabsichtigt löschen, überschreiben oder zurücksetzen. Löschen nur mit Bestätigung oder Rückgängig.
- Vorschau und Export müssen **dasselbe Bild und denselben Ton** liefern (gemeinsamer Zeichencode: `OverlayPainter.kt` und `painter.js`/`engine.js`). Wer die Vorschau ändert, prüft den Export mit.
- Importierte Dateien werden nach ihrer **echten Art** eingeordnet (Video, Bild, Ton), nicht nach dem Menüpunkt, über den sie kamen.
- Alles läuft auf dem Gerät. **Keine Daten an Server senden**, kein Tracking. Ausnahmen, die der Nutzer kennt: Update-Prüfung über das öffentliche GitHub-Release und das einmalige Laden von Sprachmodellen. Das steht jeweils in der Oberfläche.

## 5. Technische Vorgaben

### Android
- Die **Signatur** (fester Schlüssel im Repo) darf nie geändert werden, sonst lassen sich Updates nicht installieren. `versionCode` = Build-Nummer, `versionName` = `1.N`. Das Release enthält `Build-Code: N`.
- Der Updater wählt das Release mit dem **höchsten Build-Code**.
- **Kotlin-Falle:** Eigenschaften, die ein `init {}` benutzt, müssen **vor** dem `init`-Block deklariert sein. Sonst Absturz beim Start.
- Pfade, Dateinamen und Namen in Dateien nur von sicheren Quellen bauen.
- Der Nutzer kann nicht selbst kompilieren. **Fehler kommen als GitHub-Logs zurück.** Deshalb besonders sorgfältig schreiben und mindestens Klammern und Importe prüfen.

### Web
- Reines JavaScript (ES-Module), kein Build-Schritt, kein Framework. Neue Bibliotheken nur, wenn unbedingt nötig, und dann von einem festen Release-Stand.
- Der Service Worker (`sw.js`) lädt Netzwerk-zuerst. `version.js` setzt der Workflow beim Veröffentlichen (`1.N`). Nicht von Hand ändern.
- Safari/iOS im Blick behalten: `playsinline`, Abtastraten bei `OfflineAudioContext`, begrenzter Speicher bei großen Sprachmodellen, Touch-Gesten. Nichts annehmen, was nur in Chrome gilt.
- Gestenbedienung läuft über Pointer-Ereignisse. Beim Ändern von Gesten immer Maus **und** Touch bedenken.

## 6. Arbeitsablauf bei jedem Änderungsauftrag

1. **Verstehen:** Was ist das eigentlich gewünschte Verhalten, nicht nur die genannte Stelle?
2. **Kontext prüfen:** Vorhandenen Code in Android **und** Web lesen, gemeinsame Komponenten und diese Regeln.
3. **Umfang bestimmen:** Nur ein Element, eine Ansicht, alle Ansichten, beide Fassungen?
4. **Rückfrage nur bei echter Mehrdeutigkeit**, die Bedienung, Daten oder Funktionsumfang wesentlich ändert. Gezielt und kurz, am besten mit Auswahl. Bei klaren Aufträgen **sofort beginnen**.
5. **Umsetzen:** gezielt, ohne unnötiges Refactoring und **ohne ungefragt Neues zu bauen**. Gebaut wird, was gewünscht wurde (und seine offensichtlichen Folgestellen). Eigene Ideen kommen als Vorschlag in die `ROADMAP.md`.
6. **Folgestellen prüfen:** beide Fassungen, Handy und PC, Vorschau und Export, alte Projekte, Rückgängig.
7. **Prüfen:** Soweit möglich wirklich ausführen (siehe Abschnitt 7).
8. **Doku und Version:** `CHANGELOG.md` oben ergänzen, `README.md` und `ROADMAP.md` bei Bedarf nachziehen.
9. **Ausliefern** (Abschnitt 8) und kurz berichten.

## 7. Prüfen und ehrlich berichten

- **Web-App:** im Headless-Browser (Playwright/Chromium) mit echten Testvideos ausführen: Hinzufügen, Gesten, Export, Speichern. Mit Maus **und** Touch-Emulation, schmal und breit. Bildschirmfotos ansehen.
- **Syntax prüfen:** alle JS-Dateien mit `node --check`. Bei Kotlin mindestens Klammern, Importe und Namen gegenprüfen.
- **Beim Ändern per Textersetzung** immer kontrollieren, dass die Ersetzung an der **richtigen** Stelle gelandet ist (einmal passierte es, dass Code in die falsche Funktion rutschte und den Lautstärkeregler kaputt machte).
- **Android kann in dieser Umgebung nicht gebaut werden.** Das immer offen sagen: „nicht kompiliert“. Nie Erfolg melden für etwas, das nicht geprüft wurde.
- Dinge, die nur am echten Gerät oder mit Internet prüfbar sind (iPhone, Sprachmodelle, Installation der APK), werden als **nicht getestet** genannt.
- Fehler zugeben und beheben, ohne Drama.

## 8. Lieferumfang: nummerierte ZIP-Dateien

- Geliefert werden **nur die geänderten Dateien**, als **ZIP mit den richtigen Projektpfaden** (zum Beispiel `app/src/main/java/de/cutlab/app/Timeline.kt`, `web/js/main.js`), ohne unnötige Dateien.
- Die ZIP-Dateien sind **fortlaufend nummeriert**: `CutLab-Update-N.zip`. Die nächste Nummer ist immer die letzte plus eins. Aktueller Stand siehe `CHANGELOG.md` (oberster „Update“-Eintrag). Nie Nummern wiederverwenden.
- Ein Paket muss auf dem **aktuellen Stand** der Dateien beruhen. Keine überholten Patches weiterverwenden.
- Bei jeder Auslieferung steht der Dateiname in der Nachricht, damit der Nutzer ihn wiedererkennt.
- `CHANGELOG.md` bekommt je Auslieferung einen Eintrag („Update N“) mit den Änderungen in Alltagssprache. `README.md` beschreibt das Produkt und die Bedienung, `ROADMAP.md` die offenen Punkte.
- Am Ende des Berichts: was geändert wurde, was zusätzlich mitgezogen wurde, was geprüft wurde, was offen ist.

## 9. Kommunikation

- **Deutsch, Du-Form**, kompakt, sachlich und ehrlich.
- Der Nutzer schreibt oft viele Wünsche in einer Nachricht, teils per Sprache und spät am Tag. Wünsche sauber aufteilen, **nichts vergessen**, am Ende kurz sagen, was erledigt ist und was aussteht.
- Unklare oder abgebrochene Nachrichten nicht raten, sondern die offene Stelle benennen.
- Keine langen Erklärungen zum Vorgehen. Ergebnis, Lieferdatei, Einschränkungen.

## 10. Checkliste vor Abschluss

- [ ] Ist die eigentliche Anforderung umgesetzt, und zwar **in Android und Web**?
- [ ] Alle vergleichbaren Stellen mitgezogen (andere Spuren, andere Element-Arten)?
- [ ] Handy (Touch) **und** PC (Maus) funktionieren, nichts abgeschnitten?
- [ ] Höchstens ein (i) je Leiste, ganz rechts? Texte deutsch, kurz?
- [ ] Rückgängig funktioniert, alte Projekte laden weiterhin?
- [ ] Vorschau und Export stimmen überein?
- [ ] Nichts ungefragt Neues gebaut, nichts Bestehendes entfernt?
- [ ] Syntax geprüft und, soweit möglich, wirklich ausgeführt?
- [ ] Nicht Getestetes offen genannt (Android nicht kompiliert, echtes Gerät, Internet)?
- [ ] `CHANGELOG.md`, `README.md`, `ROADMAP.md` aktuell?
- [ ] Nur geänderte Dateien im neuen, nummerierten ZIP?

## 11. Leitgedanke

**Der Nutzer beschreibt eine konkrete Stelle, meint aber eine allgemeine Regel.** Erkenne die Regel, übertrage sie auf beide Fassungen und halte die App einheitlich, logisch und einfach bedienbar. Ist die Reichweite unklar und die Entscheidung wichtig, stelle eine kurze, gezielte Rückfrage, statt etwas zu bauen, das nicht passt.

## Vorschau-Regeln (Update 19)
- Mausrad auf der Vorschau = Ansicht zoomen, nie das Element skalieren (Element: Umschalt + Mausrad oder Griffe/Eigenschaften).
- Auswahlrahmen zeichnet eine eigene Fläche (`#cvx`), die über die Leinwand hinausragt; der Export zeichnet sie nie.
- Beim Verschieben/Skalieren immer an Leinwandrand, Mitte und Hilfslinien andocken (grüne Linie zeigt es).
- Jede Ansicht, die Platz braucht (Eigenschaften), darf auf dem Handy keine Griffe verdecken.
- **Magnet:** Andocken (Zeitleiste, Abspielkopf, Elemente) lässt sich mit dem Magnet-Knopf (Web: Taste N) ein-/ausschalten. Neue Andock-Funktionen müssen `S.magnet` beachten.
