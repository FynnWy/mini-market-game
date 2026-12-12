# AP4G-E · Browserintegration und private Abnahme

AP4G-E basiert auf `41ef0caed9b43537cbd80cc51264a075db1d8412`. C1, C2, C3 und D sind bereits Bestandteil dieser Basis. Die Koordinator-Abnahmen stehen in [PR #41](https://github.com/FynnWy/mini-market-game/pull/41#issuecomment-7637870448) und [PR #44](https://github.com/FynnWy/mini-market-game/pull/44#issuecomment-7637869538).

## Prüfbauten

| Build-ID          | Service-Worker-Version | ZIP SHA-256                                                        | Marktmodus                                                                             |
| ----------------- | ---------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `AP4GE-Bridge-1`  | `2de8c88072c8d2034c52` | `f961d910a68bacf5562ec3d081fd451a15da433efa3f84f65b59e9b7e769ab45` | Layout 8 mit C3-Schreibschutz                                                          |
| `AP4GE-Layout9-1` | `6c0964331901aecc06cf` | `684b0200a9f80c41560246c3a9a5d583085ad101447b2ec0a45c0803867e08e4` | Neue Märkte starten in Layout 9. Bestehende Layout-8-Märkte wechseln nach Bestätigung. |

```sh
npm run build:ap4:bridge
npm run build:ap4:layout9
```

Die Ausgaben liegen unter `dist/ap4-bridge` und `dist/ap4-layout9`. Das Wurzelverzeichnis jedes Archivs enthält den kompletten Web-Build einschließlich Manifest, Service Worker und Assets. Beide AP4-Builds verwenden `mini-market-manager.save.v1.ap4`, die AP4-Manifest-ID und denselben AP4-Cachenamensraum. Der Service-Worker-Hash identifiziert den jeweiligen Assetbestand.

## Start und Recovery

- Jede AP4-E-Sitzung lädt genau einen C3-Speichermodus, bevor der Runtime Schreibpfade erhält. Startup-Auswahl und C3-Load sehen denselben gelesenen Hauptstand. Die Engine richtet sich nach dem zurückgegebenen Spielstand. Eine blockierte Migration öffnet dessen Ansicht mit dem ursprünglichen gesperrten C3-Objekt und dem Export.
- Der Upgrade-Dialog bindet die Zustimmung an den aktuellen Hauptstand und an den Tab. Beim Neuladen wird sie verbraucht. Nur ein bestätigter Übergang liest Layout 8 mit dem Layout-9-Migrator. Ungespeicherter Fortschritt wird zuerst im Layout-8-Hauptstand gespeichert und geprüft. C3 sichert beim ersten Upgrade dessen genaue Bytes. Der erste Layout-9-Commit wird rückgelesen. Ein bestehender Layout-9-Hauptstand öffnet direkt im passenden Modus. Ein vorhandener Startparameter gibt keine Upgrade-Zustimmung.
- Einstellungen halten die AP4-E-Simulation für eine stabile Recovery-Aktion an. Während der Bestätigung und bei laufendem oder abgeschlossenem Wechsel stoppen reguläre Autosaves, Pagehide, Visibilitychange, Import, Reset und die Spielstandspeicherung beim Sprachwechsel. C3 sichert beim Ersetzen den aktuellen Runtime-Snapshot ohne transiente Features.
- Die Aktion zeigt die bestätigte Erstattung und meldet verifizierten Fortschritt anhand von `flushed`. Bei einem ungewissen Ergebnis bleibt die Sitzung gesperrt. Export und bewusstes Neuladen bleiben verfügbar. Ein sicher beendeter Fehlversuch kann wiederholt werden, solange die Sitzung schreiben darf.
- Beim Wiederherstellen nennt die Warnung Datum und Guthaben des Originals. C3 prüft Original und Metadaten erneut; die letzte ersetzte Version liegt in der Recovery-Kopie. Das Original bleibt separat erhalten. `storage`-Ereignisse aktualisieren den Schreibschutz in gealterten Sitzungen, und C3 prüft zusätzlich bei jedem Schreibversuch den tatsächlichen Hauptstand.

## Update auf iPhone nach Releasefreigabe

1. Im bestehenden AP4-Markt in den Einstellungen einen JSON-Spielstandexport erstellen und in Dateien ablegen. Gibt es getrennte Stände in Safari und der installierten App, den Export in beiden öffnen und eindeutig benennen.
2. Alle alten AP4-Tabs in Safari schließen. Jede installierte AP4-Home-Screen-Sitzung im App-Umschalter beenden. Safari-Website-Daten und installierte App behalten.
3. Sobald E-Bridge am bisherigen privaten AP4-Ursprung bereitgestellt wurde, AP4 online öffnen. In den Einstellungen `AP4GE-Bridge-1` und Layout 8 kontrollieren. Auf „Offline spielbereit“ warten und den Markt einmal offline neu öffnen. Einen zusätzlichen Export vor dem nächsten Wechsel ablegen.
4. Safari-Tabs und Home-Screen-Sitzungen erneut schließen. Nach Bereitstellung des Kandidaten online am selben Ursprung öffnen und `AP4GE-Layout9-1` kontrollieren. Falls noch die Bridge erscheint, online geöffnet lassen, damit der neue Worker seine Dateien lädt. Anschließend wieder alle Sitzungen schließen und den Kandidaten erneut öffnen.
5. Bei Bestandsmärkten zunächst Layout 8 prüfen. „Auf Layout 9 aktualisieren“ bewusst bestätigen und danach Layout 9, Guthaben und Offline-Bereitschaft kontrollieren. Neue Märkte können unmittelbar auf Layout 9 starten.

Der Service Worker wartet bei Updates auf das Schließen seiner alten Clients. Bereits vor der Bridge geöffnete Builds besitzen ihren damaligen Speichercode. Die neue Version kann diese laufenden Sitzungen nicht absichern. `localStorage` bietet weder atomare Vergleiche mit anschließendem Schreiben über Browserprozesse hinweg noch atomare Transaktionen über mehrere Schlüssel. Für den Umstieg eine aktive AP4-Spielsitzung verwenden.

## Rückfall und Original

1. Den laufenden Layout-9-Markt exportieren. In den Einstellungen „Zu Layout 8 zurückkehren“ bestätigen. Nach erfolgreicher Prüfung den tatsächlichen Erstattungsbetrag kontrollieren und den Markt über „Markt neu öffnen“ starten.
2. Layout 8 in den Einstellungen bestätigen. Dieser Modus bleibt auch beim nächsten Start aktiv. E-Layout9 kann auf Layout 8 weiterlaufen. Für einen späteren Build-Rückfall erst diese Layout-8-Prüfung abschließen und danach alle Sitzungen wie beim Update schließen.
3. Um den ursprünglichen Stand bytegenau zurückzuholen, „Original wiederherstellen“ wählen, Datum und Guthaben prüfen und den Verlust des späteren Spielfortschritts bestätigen. Der zuletzt ersetzte Markt bleibt separat in der Recovery-Kopie erreichbar. Ein späteres Upgrade wieder ausdrücklich bestätigen.
4. Bei einer gesperrten oder ungewissen Sitzung zuerst den angebotenen Export herunterladen. Vor einer erneuten Recovery-Aktion den Markt bewusst neu öffnen und die gespeicherte Layoutversion prüfen. Eine blockierte Sitzung bleibt während ihrer Laufzeit schreibgeschützt.

## Reproduzierbare Browserabnahme

```sh
npm run build:ap4:bridge
npm run build:ap4:layout9
npx vite build --base=./ --outDir dist/flight
npx vite build --mode ap1-test --base=./ --outDir dist/ap1
npx vite build --mode ap2-test --base=./ --outDir dist/ap2
AP4GE_DIST="$PWD/dist" npx playwright test e2e/ap4ge-integration.spec.ts
PLAYWRIGHT_BROWSER=webkit AP4GE_DIST="$PWD/dist" npx playwright test e2e/ap4ge-integration.spec.ts
```

Die Speichertests starten die gebauten App-Dateien in echten Browsern mit `localStorage`. Für Bytevergleiche halten sie Frame-Callbacks an und für Fehlerfälle lösen sie gezielt Fehler an einzelnen Storage-Aufrufen aus. Die Autosave- und Gameplay-Fälle laufen mit aktiven Frames. Der Offline-Test trennt den HTTP-Ursprung und öffnet einen neuen Tab aus dem Service-Worker-Cache. Die Gameplay-Tests starten mit null Guthaben, verwenden bei Bedarf einen vorbereiteten Kunden am Band und laden Testspielstände mit Guthaben für Ausbau, Büro und Vollmarkt. Die Joystick-Route liefert nur Wegpunkte; Chromium-Touch-Ereignisse bewegen die Spielfigur.

Die Browserabnahme erfasst einen mobilen Viewport von 402 × 874 CSS-Pixeln. Ein physisches iPhone mit Safari und installierter Home-Screen-App bleibt der nächste unabhängige Abnahmeschritt.

## Technische Nachprüfung

| Prüfung                                        | Beobachtung                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chromium 158, Integrationslauf                 | 22 bestanden. Der Live-Tresortest erreichte im parallelen Lauf innerhalb von 50 Sekunden nur die erste Einzahlung. Mit längerem Zeitfenster bestand der Einzeltest aus dem finalen E-Layout9-ZIP in 57 Sekunden, einschließlich beider Einzahlungen und physischer Abholung.                                                                                                                                   |
| WebKit 26.6, Integrationslauf                  | 20 bestanden. Drei Gameplay-Fälle verwenden Chromium-Touch-Ereignisse und wurden in WebKit übersprungen.                                                                                                                                                                                                                                                                                                       |
| Aus den finalen ZIPs                           | Je vier Prüfungen in Chromium und WebKit bestanden. Abgedeckt waren der Worker-Wechsel, eine tatsächlich ausgezahlte Büroerstattung über einer Million Dollar mit vollständiger Betragsanzeige, ein beschädigtes Sicherungsdatum und die Recovery-Texte in allen vier Sprachen.                                                                                                                                |
| Weitere Browserbelege aus dem Integrationslauf | Bytegenaues Original, Autosaves und Offline-Neustarts, kostenlose Bürofreigabe, individuelle Geldhalter, Bestände, XP und Personal, Quota und ungewisse Schreibvorgänge, Rollback und Restore, erneutes Upgrade, zwei Tabs, AP2-Kopie, getrennte Altbereiche. Touch-Warenkreislauf, Kasse, Ausbau, kompaktes Upgrade-Panel, 50 Kunden, 15 Produkte und vier Wagen an den Kassen, Low Power und Reduced Motion. |

Die gezielten Vitest-Läufe für Saves, Migration, Layout, S7 und i18n ergaben 106 bestandene Prüfungen, einen Skip und einen Fehlschlag. Der bekannte Sorani-Audit meldet dieselben sieben älteren Texte. Die neue Recovery-Ansicht ist in diesem Audit enthalten und fügt keinen Fund hinzu. Typecheck, ESLint und beide AP4-Builds liefen erfolgreich.

Für die unabhängige Abnahme zuerst den Wechsel vom bisherigen Build zur Bridge auf einem iPhone bestätigen. Danach denselben privaten Ursprung für E-Layout9 verwenden, einmal bewusst migrieren, offline neu starten und danach einen Rollback auf Layout 8 reproduzieren. Vor Freigabe den jeweils geprüften ZIP-Hash mit der Tabelle abgleichen.
