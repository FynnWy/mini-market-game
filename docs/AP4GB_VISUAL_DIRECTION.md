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

Der Ordner hat einen eigenen Vite-Einstieg. Er simuliert Bewegung, Nachfrage, Waren und Geld für die Demonstration. Das Upgrade-Menü bezieht seine Angebote und Buchungen aus einer separaten AP4-Engine im Speicher. Beim Kauf wird das Quote-Objekt der tatsächlich angezeigten Zeile übergeben. Die Engine lehnt ein überholtes Angebot ab und das Menü zeigt anschließend eine aktualisierte Vorschau.

Die Platzierung ist eine Entwurfsskizze für die visuelle Abnahme. Verbindliche Layoutkoordinaten, Freischaltungen und Navigation gehören in den gemeinsamen Layoutvertrag. Die separat gebaute Demo enthält keine produktiven Spielstände. Der ZIP-Build kann mit einem statischen lokalen HTTP-Server ohne Internetverbindung laufen. Für die Demo ist keine eigene PWA-Installation vorgesehen.

## Mobile Prüfung

- Browserprüfungen im Portrait-Viewport 402 × 874. `AP4GB_URL` verweist auf den lokal ausgelieferten Prototyp. `PLAYWRIGHT_BROWSER=webkit` schaltet die Browserfamilie um.

```sh
AP4GB_URL=http://127.0.0.1:4173 npx playwright test \
  -c playwright.mobile.config.ts e2e/ap4gb-visual.spec.ts --project iphone-pro
```

- Feste Obergrenzen für Kunden, Verkäufer und gleichzeitig sichtbare Animationen. Statische Geometrie und mehrfarbige Objektteile werden gruppiert. Die Grafikeffekte verwenden wiederverwendbare Modelle. `?low` drosselt die Darstellung, `?reduced` erzwingt die bewegungsarme Ansicht.
- Gemessene Szene bei 402 × 874 CSS-Pixeln, DPR 1 und Chromium mit Software-WebGL. Der kompakte Markt zeigte sechs Kunden, 82 Draw Calls und rund 61.000 Dreiecke pro beobachtetem Frame. Der ausgebaute Markt zeigte neun Kunden, 113 Draw Calls und rund 82.000 Dreiecke. Low Power reduziert Auflösung auf höchstens DPR 1, begrenzt die Effekte und drosselt das Rendern auf ungefähr 30 Hz.
- Je sechs Tests in Chromium und WebKit, darunter die drei Mengenmodi mit realen Engine-Quotes, mehrere Käufe mit identischen Dialogpositionen, Ablehnung eines überholten Angebots, Warenflug mit bewegtem Ziel, Rückgabe und Kassenbuchung. Der separate AP4-Produktionsbuild bestand in WebKit den Offline-Neustart nach einem bestätigten AP2-Kopieimport.
- Die Fixture zeigt zwei Stände und eine Kasse. Leistungsaufnahmen sind ein Vergleich der beiden Szenen im Browser. Temperatur, Akkulast, Bildrate auf dem physischen iPhone und das Verhalten eines Vollmarkts bleiben Gegenstand der späteren Geräteabnahme.

Modelle, Geometrie und Icons wurden für diesen Ausschnitt erstellt. Die eingebundene Schrift Outfit steht unter SIL OFL 1.1. Die Lizenztexte liegen im Buildarchiv.
