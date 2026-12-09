# Fitness Tracker (PWA)

Offline-fähige Web-App für Android. Keine Installation von Tools nötig, keine Cloud: Daten liegen lokal im Browser (IndexedDB).

## Funktionen (v0.1)
- **Training**: Einheit mit Datum, Koffein, Hitze, Notiz; Übungen aus einer Liste (sortiert nach „fällig“); je Übung Gewicht (± Gewichtsstufe), Sätze/Wdh., Dropsätze, Bewertung (sauber/Limit/nicht geschafft), Band (▪ 0–5), Beinpresse-Variante, einzeln, 1RM-Test, Schmerz/Beschwerde, Notiz.
- **Vorschlag** je Übung aus den letzten Einheiten (zweimal sauber → steigern, zweimal nicht geschafft → senken, sonst halten) und Anzeige „Letztes Mal“.
- Live-Anzeige des geschätzten 1RM und Hinweis bei neuem Rekord.
- **Verlauf**: Einheiten ansehen/bearbeiten; je Übung Kurve mit Maximum (⭐) und bester Leistung der letzten 6 Monate (◆).
- **Daten**: Sicherung als JSON, Tabelle als CSV, Sicherung einspielen, eigene Übungen.
- **Einstellungen**: Design „Ruhig“ oder „Farbflächen“, Helligkeit (wie Handy/hell/dunkel); gespeichert im `localStorage` des Geräts. Farben je Design stehen oben in `style.css`.
- Schrift: Barlow (SIL Open Font License), lokal in `fonts/`, daher auch offline.
- Startdaten: `data/exercises.json` (Übungen, öffentlich unkritisch) und `data/history.json` (309 importierte Einheiten, **privat**, nur für lokalen Test).

## Starten am PC (zum Testen)
```
python -m http.server 18765 --directory app
```
Dann http://localhost:18765 öffnen.

## Aufs Handy bringen
Ein Service Worker (Offline-Betrieb, „Zur Startseite hinzufügen“) braucht **HTTPS**. Einfachster Weg: den Ordner `app/` auf einen statischen HTTPS-Host legen (z. B. GitHub Pages, Netlify, Cloudflare Pages) und die Adresse in Chrome auf Android öffnen → Menü → „App installieren“. Die Daten bleiben trotzdem nur auf dem Handy; der Host liefert nur die Dateien.

## Startdaten und Historie
```
python -I src\export_app_data.py
```
erzeugt `app/data/exercises.json`, `app/data/history.json` und `reports/app_sicherung.json`.
- Beim lokalen Test lädt die App `history.json` automatisch (nur beim ersten Start).
- Auf dem Handy: **`history.json` nicht mit hochladen**, stattdessen `reports/app_sicherung.json` aufs Handy kopieren und in der App unter „Daten → Sicherung einspielen“ laden.

## Datenrückfluss
Die JSON-/CSV-Sicherung enthält alle Einheiten (`src: "app"` für selbst erfasste). `src/import_app.py` übernimmt die Sicherung in `db/fitness.db`; `Auswertung aktualisieren.cmd` im Projektordner führt Import und Berichte in einem Schritt aus (vorher in GitHub Desktop: `fitness-data` → „Pull origin“). Regeln: siehe `docs/datenmodell.md`.

## Automatische Sicherung (GitHub)
`github.js` legt nach „Fertig“ die Datei `fitness-sicherung.json` in einem **privaten** Repository ab (getrennt vom öffentlichen App-Repository). Zugang: Fine-grained Token nur für dieses Repository, „Contents: Read and write“; wird nur lokal auf dem Gerät gespeichert. Öffentliche Repositorys werden abgelehnt, unbekannte Stände nicht überschrieben (erst „Aus GitHub laden“). Offline: wird nachgeholt.

## Versionen
Die Versionsnummer steht in `app.js` (`VERSION`, dazu die Liste `CHANGES`) und wird unter „Einstellungen“ angezeigt.
Bei jeder veröffentlichten Änderung beide hochzählen, zusammen mit `CACHE` in `sw.js` (0.11 = `fitness-v11`).
Die erste fertige Fassung wird 1.0.
