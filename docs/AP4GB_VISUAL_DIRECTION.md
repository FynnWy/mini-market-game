# AP4G-B · Visual Vertical Slice

## Referenz und Spieltest

| Aufnahme                               | Beobachtung                                                                                                                                                  | Umsetzung im Beispielmarkt                                                                                                                                                                                                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Referenz, 00:00–00:20                  | Wandrahmen, Schaufenster, Eingang und markierte Parkbuchten bilden einen zusammenhängenden Ort.                                                              | Ziegelsockel und warme Putzflächen, Petrolrahmen, Eingang mit Markise und ebenerdiger Parkplatz. Ein niedriger vorderer Wandschnitt macht Figuren und Arbeitswege sichtbar.                                                                                            |
| Referenz, ca. 00:20–00:43              | Schräge volle Auslagen, sichtbare Verkäufer und kurze Warteschlangen geben jeder Abteilung eine eigene Silhouette. Der gezeigte Markt ist bereits ausgebaut. | Zwei Abteilungen mit deutlich verschiedenen Möbeln. Produktspezifische Waren und Verkäuferarbeitsplätze tragen die Information direkt im Raum. Der frühe Markt übernimmt die räumliche Dichte, ohne aus der Aufnahme Rückschlüsse auf Nachfrage oder Preise zu ziehen. |
| AP4E/F auf dem iPhone, ca. 00:00–00:45 | Warenannahme, Regale, Kasse und Kaufflächen wirken wie getrennte Inseln. Beim Laufen bleibt viel Boden zwischen den Aktionen.                                | Kurze Sicht- und Laufwege vom Wareneingang zu den Auslagen und von dort zur Kasse. Bodenfugen bleiben sichtbar, der stärkste Kontrast sitzt auf Lebensmitteln, Personen und Geld.                                                                                      |
| AP4E/F auf dem iPhone, ab ca. 00:55    | Das Büro mit Tresor dominiert die Kamera, obwohl es für den frühen Warenkreislauf nicht gebraucht wird.                                                      | Der Beispielmarkt konzentriert sich auf Annahme, Verkauf und Ausgang. Das Büro bleibt außerhalb dieser Entwicklungsansicht.                                                                                                                                            |

Die Aufnahme zeigt auch eine Offline-Meldung im eingebetteten Viewer. Das Dokument bewertet die visuelle Präsentation. Ein Offline-Kaltstart einer installierten PWA lässt sich aus dem Mitschnitt nicht ableiten.

## Art Direction

- **Materialien und Licht.** Creme, Terrakotta und Petrol verbinden Gebäude, Kasse und HUD. Rote Tomaten und goldbraunes Brot heben sich vom ruhigen Boden ab. Breite Kontaktschatten, ein warmes Hauptlicht und eine kühlere Aufhellung geben Tiefe ohne dynamische Schattenkarte.
- **Formen und Maßstab.** Schräge Gemüseauslagen zeigen die einzelnen Tomaten schon in der Übersicht. Holzkörbe, Arbeitsgang und Ofen unterscheiden die Bäckerei. Im Ausbau kommen erhöhte Gemüseauslage, Brotregal und seitliche Auslage hinzu. Die belegten Produktplätze spiegeln den Fixture-Bestand.
- **Bedienung.** Kassierer, Förderband, Scannerfläche, Warteschienen und separate Geldablage machen die Reihenfolge der Transaktion sichtbar. Die Spielerfigur trägt Lebensmittel vorn und das farblich gestufte Bargeld am Rücken.
- **Oberfläche.** Outfit ist die gemeinsame Schrift für Spielhinweise und Beschriftungen. Am Stand führt ein kleiner Pfeil zum Menü. Qualität, Verkäufer und Tempo teilen sich den Mengenwähler. Jede Zeile hat eine Auswirkung, einen Preis und die tatsächlich angebotene Menge. Der Dialog behält seine festen Positionen, während sich Werte und Kaufbestätigung ändern.
- **Warenübergabe.** Nach der Fixture-Buchung fliegen Tomaten zur sich bewegenden Figur. Der sichtbare Stapel wächst bei der Landung. Beim schnellen Nachfüllen oder Zurückgeben werden ausstehende Pickup-Objekte mit dem aktuellen Bestand abgeglichen. Reduced Motion zeigt den gebuchten Bestand sofort.

## Prototyp starten

```sh
npm ci
npx vite --config prototypes/ap4gb/vite.config.ts --host 127.0.0.1
```

In der Szene mit dem Joystick oder der Tastatur laufen. Kurz an der Tomatenpalette halten, die Auslage an der Mittelseite befüllen, an der Kasse das Bargeld abholen und einen Stand antippen. **Kompakt** und **Ausgebaut** laden zwei beschriftete Teststände mit vorbereiteten Waren und Guthaben.

**Übersicht** zeigt Gebäude und Parkplatz. Die **Spielansicht** folgt der Figur mit festem Blickwinkel und sanftem Nachlauf. Bei 402 × 874 verwendet sie 7,7 Welteinheiten Bildbreite. Gegenüber den bisherigen 12,1 Einheiten wachsen Objekte im Bild um rund 57 Prozent. Der Upgrade-Hinweis erscheint am nächsten sichtbaren Stand. Sichtbare Theken bleiben direkt antippbar. Die Übersicht und die Spielansicht benutzen dieselbe Joystick-Ausrichtung.

Der kompakte Markt beginnt mit sieben Kunden, der ausgebaute mit zwölf. Beide Szenen verwenden die bereits vorhandene Fixture-Grundfläche. Im Ausbau zeigen erhöhte, stärker gefüllte Gemüsefächer und Brotregale, ein zusätzlicher Arbeitsbereich und mehr Mitarbeiter die Entwicklung. Waage, unterschiedliche Backwaren, Schürzen und Kassenterminal machen die Arbeitsplätze erkennbar. Jede Schlange hat eigene Plätze und die Testkunden durchlaufen Bestellung, Warenausgabe, Kassenscan, Bezahlung und Ausgang. Ein Test verfolgt alle zwölf Kunden bis zu einem abgeschlossenen Kauf.

Der Ordner hat einen eigenen Vite-Einstieg. Er simuliert Bewegung, Nachfrage, Waren und Geld für die Demonstration. Das Upgrade-Menü bezieht seine Angebote und Buchungen aus einer separaten AP4-Engine im Speicher. Beim Kauf wird das Quote-Objekt der tatsächlich angezeigten Zeile übergeben. Die Engine lehnt ein überholtes Angebot ab und das Menü zeigt anschließend eine aktualisierte Vorschau.

Im Einzelschritt genügt die Mengenwahl ×1. Die Kaufzeile zeigt die tatsächliche Stückzahl bei ×10 und MAX. Zeilentasten und Schließen-Ziel behalten ihre Position auch nach einem Wechsel der Menge oder einem Kauf.

Die Platzierung ist eine Entwurfsskizze für die visuelle Abnahme. Verbindliche Layoutkoordinaten, Freischaltungen und Navigation gehören in den gemeinsamen Layoutvertrag. Die separat gebaute Demo enthält keine produktiven Spielstände. Der ZIP-Build kann mit einem statischen lokalen HTTP-Server ohne Internetverbindung laufen. Für die Demo ist keine eigene PWA-Installation vorgesehen.

## Mobile Prüfung

- Browserprüfungen im Portrait-Viewport 402 × 874. `AP4GB_URL` verweist auf den lokal ausgelieferten Prototyp. `PLAYWRIGHT_BROWSER=webkit` schaltet die Browserfamilie um.

```sh
AP4GB_URL=http://127.0.0.1:4173 npx playwright test \
  -c playwright.mobile.config.ts e2e/ap4gb-visual.spec.ts --project iphone-pro
```

- Für statische Möbel und Umgebung gibt es getrennte zusammengefasste Meshes, die der Renderer am Bildschirmrand aussortieren kann. Produktdetails verwenden einfachere Geometrien. Die Grafikeffekte bleiben begrenzt und verwenden wiederverwendbare Modelle. `?low` begrenzt die Darstellungsauflösung auf DPR 1 und die Renderfrequenz auf ungefähr 30 Hz. `?reduced` schaltet auf die bewegungsarme Darstellung.
- Je sieben Tests in Chromium und WebKit, darunter Nahkamera mit Joystick, Komponentenpositionen bei Käufen, echte Engine-Quotes, Ablehnung eines überholten Angebots, Warenflug mit bewegtem Ziel, Rückgabe und Kassenbuchung. Der unveränderte AP4-Produktionsbuild bestand in der ersten Iteration den Offline-Neustart nach einem bestätigten AP2-Kopieimport in WebKit.
- Die Fixture zeigt zwei Stände und eine Kasse. Leistungsaufnahmen sind ein Vergleich der beiden Szenen im Browser. Temperatur, Akkulast, Bildrate auf dem physischen iPhone und das Verhalten eines Vollmarkts bleiben Gegenstand der späteren Geräteabnahme.

### AP4G-B2 im Vergleich

Lokale Headless-Messung mit 402 × 874 CSS-Pixeln und DPR 1 nach kurzem Warm-up. Je Szene wurden 100 Abstände zwischen Browser-Frames gemessen. Die Draw Calls sind der Median der Szene. Chromium lief mit SwiftShader und WebKit über den lokalen WPE-Browser.

| Ausgebauter Testmarkt | Kunden | Draw Calls | Chromium Browser-Frameabstand, Median / P95 | WebKit Browser-Frameabstand, Median / P95 |
| --------------------- | -----: | ---------: | ------------------------------------------: | ----------------------------------------: |
| AP4G-B Übersicht      |      9 |        114 |                             50,1 / 100,1 ms |                                26 / 46 ms |
| AP4G-B2 Spielansicht  |     12 |        104 |                             66,6 / 183,3 ms |                                27 / 39 ms |
| AP4G-B2 Übersicht     |     12 |        138 |                              50,0 / 83,3 ms |                                25 / 30 ms |

Die Nahansicht reduziert die eingereichte Geometrie in Chromium von rund 82.000 auf 68.000 Dreiecke pro Frame. Die Renderer-Aufrufzeit auf der CPU lag im Mittel bei 1,18 statt 2,00 ms in Chromium und 8,03 statt 9,25 ms in WebKit. Der sichtbare Bildinhalt, die Software-Rasterung und die Browser-Taktung wirken zusätzlich auf den Frameabstand. In Chromium lagen die gemessenen Abstände der Nahansicht höher. Eine schnellere Nahansicht auf dem Gerät ist damit nicht belegt.

Modelle, Geometrie und Icons wurden für diesen Ausschnitt erstellt. Die eingebundene Schrift Outfit steht unter SIL OFL 1.1. Die Lizenztexte liegen im Buildarchiv.
