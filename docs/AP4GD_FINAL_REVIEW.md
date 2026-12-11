# AP4G-D · Finalisierung

AP4G-D in PR #41 baut auf `main` `180199295fa2b672ae749c0a1ddb423c06d6b133` mit C1 `059c988b1c3a10ec94d2f8176dc0528cafa2f620` und C2 `a3804c491e65a9b02b1962b9196210bd99358d2a` auf. Der bisherige D-Stand `26bef9309ca063057c931c3d329ecf9087070c5d` bleibt Teil der Branch-Historie. Layout 9 läuft im expliziten Prüfeinstieg. Der normale AP4-Build startet auf Layout 8.

## D-Änderungen

- Der Markt zeigt die geöffneten Module aus der aktualisierten Layout-9-Sicht. Waren und Kisten nutzen die schmaleren Regalflächen. Das Rendern eines Moduls verändert seine Geometrie und Kaufbedingungen nicht.
- Der Zielpfeil bleibt an seinem Ziel. Das Textfeld verschiebt sich innerhalb des sichtbaren Bereichs und bricht bei Bedarf um. Tresorhinweise und Einzahlungsfeedback sind auf Deutsch. Der Abholhinweis hat in Reichweite mit vorhandenem Bargeld Vorrang.
- Wartende Kunden behalten ihre Modelle, Posen, Farben und autoritativen Positionen. Der Renderer bündelt die sichtbaren Meshes gleicher Geometrie und gleichen Materials. Das ursprüngliche Modell dient weiter zur Erkennung verdeckter Theken bei Touch-Eingaben. In der Nähe erscheint eine Einkaufsblase. Low Power blendet diese Blase und den Bodenaufbau-Effekt aus, während Kauf- und Warnhinweise sichtbar bleiben.
- Regalbeschriftungen zeigen reservierte Mengen am aktiven Palettenplatz. Geometrie der Ladenhülle und Markierungen der Hauptschlange werden aus der bestehenden Layoutsicht aktualisiert, sobald sie wechselt. Wagenmodelle und Waren im Wagen werden wiederverwendet.

## Reproduzierbare Browser-Messung

Beide Varianten verwenden das finale C1/C2-Layout, denselben Markt je Paar, dieselbe Produktionseinbindung und denselben Blickausschnitt. Der Vergleich beginnt beim zusammengeführten D-Ausgangsstand `fdf898373dc2c916f5acc2fe51044b26659cd477`. Die älteren Layout-8/9-Zahlen im PR stammen aus anderen Blickausschnitten.

WebKit 26.6 (WPE headless unter Linux), 402 × 874 CSS-Pixel, DPR 1. Orthografische Folgekamera mit 20° Drehung und rund 55° Blickneigung. Effektives Sichtfeld 3,81 × 8,29 Welteinheiten. Die Figur steht am Tomatenstand im Start- und Vollmarkt sowie am Kaffeestand im mittleren Markt. Pro Variante und Markt drei Durchläufe. Je Durchlauf zehn Browserframes zum Aufwärmen und 60 gemessene Frameabstände. Die Tabelle zeigt den Median der drei Messwerte pro Kennzahl. Vorher und nachher starteten in wechselnder Reihenfolge. Die vorbereitete Szene hält den Simulationszustand für den Renderingvergleich konstant.

| Markt                   | Kunden / Produkte | Draw Calls vorher → nachher | Dreiecke vorher → nachher | Frameabstand Median vorher → nachher | P95 vorher → nachher |
| ----------------------- | ----------------: | --------------------------: | ------------------------: | -----------------------------------: | -------------------: |
| Startmarkt              |             6 / 1 |                    151 → 93 |           42.312 → 42.312 |                           21 → 19 ms |           31 → 25 ms |
| Mittlerer Markt         |            24 / 7 |                    236 → 68 |           90.678 → 90.676 |                           28 → 29 ms |           42 → 35 ms |
| Vollmarkt               |           50 / 15 |                   772 → 305 |         173.118 → 173.110 |                           44 → 40 ms |           57 → 50 ms |
| Vollmarkt mit Low Power |           50 / 15 |                   770 → 302 |         168.714 → 168.578 |                           42 → 42 ms |           60 → 52 ms |

Im Vollmarkt sank die Zahl der Draw Calls um rund 60 %. Der sichtbare Modellumfang blieb in der Dreieckszahl fast gleich. Die Browserwerte schwanken. Die Messung des laufenden Spiels auf dem iPhone steht aus.

```sh
git worktree add --detach /tmp/mini-market-ap4gd-before fdf898373dc2c916f5acc2fe51044b26659cd477
npm --prefix /tmp/mini-market-ap4gd-before ci
npm ci
npx playwright install webkit
AP4GD_BASELINE=/tmp/mini-market-ap4gd-before node scripts/ap4gd-frames.mjs
```

Der Messlauf startet zwei lokale Vite-Server und protokolliert je Durchlauf einen JSON-Datensatz. Ohne `AP4GD_BASELINE` misst er den aktuellen Stand. `AP4GD_REPEATS` und `AP4GD_FRAMES` steuern die Stichprobe. `PLAYWRIGHT_BROWSER=chromium` wählt Chromium. Für einen separat installierten Browser kann `PLAYWRIGHT_EXECUTABLE_PATH` gesetzt werden. Der Prüfstart sitzt im Messskript. Er wird beim normalen Build nicht verwendet.

## Abnahme auf diesem Branch

- TypeScript, ESLint, `git diff --check` und lokale Builds für Flight, AP1, AP2 und AP4 bestanden.
- 81 Geometrie-, Modell- und Wirtschaftstests bestanden, ein bedingter Bericht übersprungen. Geprüft wurden die aktualisierten Stufen-Fixtures, die legalen Kaufreihenfolgen, die Möbel- und Figurenhüllen und die Wagenpositionen an allen Kassen.
- Gezielter Rendering- und Sprachlauf mit 37 bestandenen Prüfungen. Der bekannte Sorani-Fehlschlag meldet dieselben sieben früheren Texte. Der neue Test für die deutschen Tresortexte und der Test für gebündelte Kundendarstellung bestehen.
- Layout-9-Chromium-Prüfstand mit vollständigen Zielhinweisen bei 375 und 402 CSS-Pixeln, getrennten Front- und Rückmodulen bei echten Engine-Käufen, deutschem Tresorhinweis, $450 für den ersten Lagerarbeiter, 50 Hauptschlangenplätzen und geparkten Wagen an vier Kassen. Im laufenden vorbereiteten Markt wurden zwei benachbarte Abteilungen mit je fünf wartenden Kunden geprüft. Die Figur erreichte den Auffüllbereich per Touch und füllte Waren nach, während Kassen Bestellungen abschlossen.
- Im Layout-9-Browserlauf wurden der Büropreis von $2.878.179 und dessen exakte Abbuchung im vorbereiteten Level-25-Markt, die Buchhaltung am Kaufpad und der Bargeldweg aus zwei Kassen geprüft. Die Abholung von $1.372 ließ den Tresor auf $0 fallen und hielt die Ledger-Gesamtsumme konstant. ×1, ×10, MAX, feste Dialogmaße, ein veraltetes Angebot, fehlendes Geld, die Verkäufergrenze und der Roadmap-Eintrag für Kasse 2 wurden erneut geprüft. Bei Reduced Motion erschien die gebuchte Palettenware ohne Flug. Low Power verwendete DPR 1.
- Drei bestehende WebKit-Prüfungen mit tatsächlichem `localStorage` bestanden. Darunter der Offline-Neustart nach explizitem AP2-Kopieimport, Flight offline und die getrennten Speicher-, Manifest- und Cachebereiche aller vier Editionen. Sieben bestehende Chromium-Prüfungen bestanden, darunter Touch, Warenflug, exaktes Bulk- und veraltetes Angebot und die Flight-Einkaufsblase.

## AP4G-E

PR #44 stand bei der Prüfung auf `f8148bab78997577710782e096fb0c1df9b3c709` und wartete auf die Korrekturen zur Schreibgrenze, zu veralteten Sitzungen und zu unklarem Rücklesen. Auf einem separaten Arbeitszweig liegen die vorbereitete Wiederherstellungsansicht und die Abfolge für den Browseradapter. Die Migrationstests mit tatsächlichem Browser-Speicher folgen nach Freigabe und Anpassung an die korrigierten C3-Schnittstellen. Die Legacy-Offline-Tests bleiben als eigener Nachweis erhalten.
