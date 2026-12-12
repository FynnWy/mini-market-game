# AP4G-E · Browserintegration und private Abnahme

Beide RC2-Archive wurden aus Quellcommit `8cf64ce529074383a09e7ceb54c1d976731715a3` gebaut. Er enthält [den freigegebenen Main-Stand](https://github.com/FynnWy/mini-market-game/commit/c9a05ea918b2222996d418eb569a869791805c45) und damit [die Speicherkorrektur aus PR #45](https://github.com/FynnWy/mini-market-game/commit/504cffb5368d7d812e2105f8190f564135831963). Die Prüfvorgaben stehen im [Koordinator-Kommentar zu PR #46](https://github.com/FynnWy/mini-market-game/pull/46#issuecomment-7650636571).

## Prüfbauten

| ZIP und Build-ID      | Service-Worker-Version | ZIP SHA-256                                                        | Marktmodus                                                                             |
| --------------------- | ---------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `AP4GE-Bridge-2.zip`  | `3bef6593c9e96a6ea237` | `14f9a9f52b67a713935578f028417371079984b4e0d2fae7127d7fc39346f6ff` | Layout 8                                                                               |
| `AP4GE-Layout9-2.zip` | `9cfe51aa12a6f2906304` | `430cdbd66f8029ac06462f426132ed2ba7b56b7f1e9d23f1a139120f4d5f813c` | Neue Märkte starten in Layout 9. Bestehende Layout-8-Märkte wechseln nach Bestätigung. |

Die Build-ID erscheint in den Einstellungen. Diese beiden Archive lösen die Archive mit Suffix `-1` ab.

```sh
git switch --detach 8cf64ce529074383a09e7ceb54c1d976731715a3
npm ci
npm run build:ap4:bridge
npm run build:ap4:layout9
```

Die Ausgaben liegen unter `dist/ap4-bridge` und `dist/ap4-layout9`. Für die gelieferten ZIPs wurde jedes Ausgabeverzeichnis an der Archivwurzel gepackt, mit lexikografisch sortierten relativen Dateipfaden, Zeitstempel 1980-01-01 00:00:00, Dateirechten 0644 und DEFLATE-Stufe 9. Verwendet wurden Node 24.24.0, Vite 7.3.6 und Python 3.12.16 mit zlib 1.3.2. Jedes ZIP enthält 23 Dateien. Die Browserläufe verwenden die bytegenau mit den Ausgabeverzeichnissen verglichenen, entpackten Archive.

Beide Builds verwenden den bisherigen AP4-Schlüssel `mini-market-manager.save.v1.ap4`, die Manifest-ID `./?edition=ap4` und den Cache-Namensraum `mini-market-ap4` mit dem registrierten Scope und der jeweiligen Worker-Version. Flight, AP1 und AP2 behalten ihre Speicher-, Manifest- und Cache-Identitäten; AP2-Wechsel erfolgen über die bestätigte Kopie.

## Speichern und Wiederherstellung

- Jede AP4-E-Sitzung lädt genau einen C3-Speichermodus, bevor reguläres Speichern beginnt. Die Zustimmung zur Layout-9-Migration gilt im selben Tab einmalig für den dabei gelesenen Hauptstand. Ein alter Startparameter löst keinen Layoutwechsel aus.
- Die Sitzung prüft reguläre Schreibvorgänge am Hauptstand. Wird C3 beim Autosave, beim Verlassen oder beim Speichern einer Einstellung gesperrt, pausiert der Browser den Markt und zeigt die Speicherhilfe. Bereits geöffnete Einstellungen aktualisieren sich. Die Sperre gilt auch nach wieder erreichbarem Speicher bis zum bewussten Neustart.
- C3 prüft vor dem ersten Schreiben von Layout 9 die Sicherung erneut. Ein Fehler dabei sperrt die Sitzung nach der bereits erfolgreichen Migration im Arbeitsspeicher. Der Layout-8-Hauptstand bleibt geschützt und als gespeicherte Datei exportierbar.
- Export aus der laufenden Sitzung, tatsächlicher Hauptstand und lokale Recovery-Datei sind getrennt beschriftet. Findet die Bridge einen Layout-9-Hauptstand oder einen unlesbaren Stand, hält sie den Hauptstand geschützt und bietet nur tatsächlich vorhandene Dateien an. Der Layout-9-Hinweis führt zum passenden Build. Bei beschädigtem Hauptstand dient der Dateiexport der Sicherung und Diagnose vor weiteren Wiederherstellungsschritten.
- Bestätigte Dateiimporte und die Wiederherstellung einer lokalen Recovery-Kopie sichern zuerst den aktuellen Markt ohne transiente Features. C3 behält den ersetzten Stand in der Recovery-Kopie. Reset setzt einen schreibbereiten Markt und eine Bestätigung voraus. Nach einem ungewissen Schreibergebnis bleiben Autosave, Pagehide, Visibilitychange, Import, Reset und Speicherung beim Sprachwechsel gesperrt.
- C3 verifiziert den Fortschritt vor Layout-Rollback und Originalwiederherstellung. Die Oberfläche zeigt den exakten erstatteten Bürokaufpreis. Die Originalwiederherstellung nennt Datum und Guthaben des Originals und warnt vor Fortschrittsverlust. C3 behält das bytegenaue Original separat.

## Update auf iPhone nach Releasefreigabe

1. Im bestehenden AP4-Markt in den Einstellungen einen JSON-Spielstandexport erstellen und in Dateien ablegen. Gibt es getrennte Stände in Safari und der installierten App, beide exportieren und eindeutig benennen.
2. Alle alten AP4-Tabs in Safari schließen. Jede installierte AP4-Home-Screen-Sitzung im App-Umschalter beenden. Safari-Website-Daten und installierte App behalten.
3. Sobald die Bridge am bisherigen privaten AP4-Ursprung und Pfad bereitsteht, AP4 online öffnen. In den Einstellungen `AP4GE-Bridge-2` und Layout 8 kontrollieren. Auf „Offline spielbereit“ warten, einmal offline neu öffnen und vor dem nächsten Wechsel einen zusätzlichen Export ablegen.
4. Safari-Tabs und Home-Screen-Sitzungen erneut schließen. Nach Bereitstellung des Kandidaten online am selben Ursprung und Pfad öffnen und `AP4GE-Layout9-2` kontrollieren. Falls noch die Bridge erscheint, online geöffnet lassen, damit der neue Worker seine Dateien lädt. Anschließend wieder alle Sitzungen schließen und den Kandidaten erneut öffnen.
5. Bei Bestandsmärkten zunächst Layout 8 prüfen. „Auf Layout 9 aktualisieren“ bewusst bestätigen und danach Layout 9, Guthaben und Offline-Bereitschaft kontrollieren. Neue Märkte starten in Layout 9.

Der Service Worker wartet bei Updates auf das Schließen seiner alten Clients. Bereits vor der Bridge geöffnete Builds behalten ihren damaligen Speichercode. Browserprozesse können zwischen getrennten `localStorage`-Operationen schreiben. Für den Umstieg eine aktive AP4-Spielsitzung verwenden.

## Rückfall und Original

1. Den laufenden Layout-9-Markt im Layout-9-Build exportieren. In den Einstellungen „Zu Layout 8 zurückkehren“ bestätigen. Nach erfolgreicher Prüfung den tatsächlichen Erstattungsbetrag kontrollieren und den Markt über „Markt neu öffnen“ starten.
2. Layout 8 in den Einstellungen bestätigen. Der gewählte Modus bleibt beim nächsten Start aktiv. E-Layout9 kann auf Layout 8 weiterlaufen. Für einen Build-Rückfall erst diese Layout-8-Prüfung abschließen und danach alle Sitzungen wie beim Update schließen.
3. Um den ursprünglichen Stand bytegenau zurückzuholen, „Original wiederherstellen“ wählen, Datum und Guthaben prüfen und den Verlust des späteren Spielfortschritts bestätigen. Der zuletzt ersetzte Markt bleibt separat in der Recovery-Kopie erreichbar. Ein späteres Upgrade wieder ausdrücklich bestätigen.
4. Zeigt die Bridge einen Layout-9-Hauptstand an, die gespeicherte Marktdatei herunterladen und zum passenden Layout-9-Build zurückkehren. Dort stehen Rollback und Originalwiederherstellung zur Verfügung, sobald der Markt geöffnet ist. Bei einer anderen gesperrten oder ungewissen Sitzung die angebotenen Dateien zuerst exportieren und vor einer erneuten Recovery-Aktion den gespeicherten Zustand bewusst neu prüfen.

## Browserprüfung

Die Tests verwenden echtes `localStorage` und separate Browsertabs. Sie simulieren ausgewählte Speicherfehler, trennen für Offline-Prüfungen den HTTP-Ursprung und steuern den Gameplay-Smoke per Touch in Chromium sowie über Manage in WebKit. Viewport 402 × 874 CSS-Pixel, DPR 2. Die physische Abnahme in Safari und als Home-Screen-App auf Fynns iPhone steht aus.

```sh
npm run build:ap4:bridge
npm run build:ap4:layout9
npx vite build --base=./ --outDir dist/flight
npx vite build --mode ap1-test --base=./ --outDir dist/ap1
npx vite build --mode ap2-test --base=./ --outDir dist/ap2
AP4GE_DIST="$PWD/dist" npx playwright test e2e/ap4ge-integration.spec.ts --grep-invert 'live developed market'
PLAYWRIGHT_BROWSER=webkit AP4GE_DIST="$PWD/dist" npx playwright test e2e/ap4ge-integration.spec.ts
```

## Ergebnisse zu RC2

| Prüfung                            | Ergebnis                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chromium 158, ausgepackte RC2-ZIPs | 32 bestanden, 0 fehlgeschlagen. Der längere Live-Büroablauf war zugunsten des kurzen Gameplay-Umfangs aus dem Lauf gefiltert.                                                                                                                                                                                                |
| WebKit 26.6, ausgepackte RC2-ZIPs  | 30 bestanden, 0 fehlgeschlagen, 3 Chromium-Touch-Fälle übersprungen. Der Gebäudekauf über Manage bestand auch in WebKit.                                                                                                                                                                                                     |
| Speichern und Schutz               | Migration, Sperre beim ersten Layout-9-Schreiben nach erfolgreicher Sicherungsprüfung beim Laden, unveränderte gespeicherte Originaldatei, Auto-, Pagehide-, Visibilitychange- und Sprachwechsel-Speicherung, bestätigter Datei- und Recovery-Import, Reset und ungewisser Import-Schreibvorgang in beiden Browsern geprüft. |
| Wiederherstellung und Wechsel      | Zwei echte Tabs, Rollback mit einmaliger Erstattung, bytegenaue Originalwiederherstellung, bewusstes erneutes Upgrade, gleicher Ursprung beim Worker-Wechsel und Offline-Neustart mit Upgrade und Rollback. Die Bridge exportierte im Fehlerfall den Hauptstand und die verfügbare lokale Recovery-Datei getrennt.           |
| Kompatibilität                     | Bestätigter AP2-Kopieimport und getrennte Speicher-, Manifest- und Cache-Identitäten für Flight, AP1, AP2 und AP4.                                                                                                                                                                                                           |
| Gameplay                           | Warenannahme, Regale, Kasse und Warenrückgabe per Touch sowie Low Power, Reduced Motion, Bewegung im vollen Markt, Wagen und Upgrade-Panel in Chromium.                                                                                                                                                                      |
| Lokale Prüfungen                   | Beide Builds, Typecheck und ESLint bestanden. Vitest ergab 50 bestandene Fälle und den bekannten Sorani-Auditfehler mit denselben sieben älteren Texten.                                                                                                                                                                     |

```sh
npm run lint
npx vitest run tests/ap4gc-migration.test.ts tests/ap4b-saves.test.ts tests/i18n.test.ts
```

Der nächste Schritt ist die unabhängige Koordinatorabnahme der Prüfbauten und danach Fynns iPhone-Spieltest in Safari und als installierte Home-Screen-App. Die private Testwebsite steht weiterhin auf dem bisherigen Stand.
