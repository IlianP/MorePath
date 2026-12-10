# MorsePath

Morse lernen auf dem Morse-Baum: Jeder Buchstabe ist ein Weg von der Antenne nach außen. Zweisprachig (Deutsch/Englisch), als installierbare Web-App (PWA), die auch offline läuft.

Live: https://morsepath.ilianos1.workers.dev

Der Name ist ein kleines Rätsel: Im Schriftzug steht statt des S sein Morsezeichen, drei Punkte.

## Was die App kann

- **Karte:** Der Morse-Baum als Ring-Karte. Buchstabe antippen, der Weg leuchtet im Takt des Tons. Text abspielen oder selbst morsen und zusehen, wie die Karte mitliest.
- **Kurs:** Kurze Lektionen vom E und T nach außen bis zu Ziffern und Satzzeichen. Hören, erkennen, selbst tasten, früh echte Wörter.
- **Üben:** Freies Training (Hören oder Senden, Zeichen oder Wörter), gewichtet nach den eigenen Schwächen.
- **Rückmeldung:** Was gespielt wurde und was du gewählt hast, dein Rhythmus neben dem Soll auf dem Papierstreifen, häufige Verwechslungen.

## Aufbau der Karte

Erstes Zeichen: Punkt nach links, Strich nach rechts. Jedes weitere Zeichen: Punkt nach oben, Strich nach unten. Der Ring ist die Anzahl der Zeichen. Kreise sind Punkte, Balken sind Striche.

## Entwicklung

```sh
npm install
npm run dev        # Entwicklungsserver
npm test           # Unit-Tests (vitest)
npm run build      # Typprüfung und Produktions-Build nach dist/
npm run e2e        # End-to-End-Test mit Playwright gegen den Build
```

Technik: Vite, Preact, TypeScript, Web Audio. Keine Server-Logik, alle Daten bleiben im Browser (localStorage).

## Deployment

Cloudflare Workers (nur statische Dateien, siehe `wrangler.jsonc`). Workers Builds baut und veröffentlicht automatisch bei jedem Push auf `main` (`npm test && npm run build`, dann `npx wrangler deploy`).
