// Automodus mit simulierter Spracherkennung und Sprachausgabe: Ton, Antwort, Rückmeldung, Befehle, Zusammenfassung.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');

const PORT = 4197;
const SPELL = { A: 'Anton', B: 'Berta', C: 'Cäsar', D: 'Dora', E: 'Emil', F: 'Friedrich', G: 'Gustav', H: 'Heinrich', I: 'Ida', J: 'Julius', K: 'Kaufmann', L: 'Ludwig', M: 'Martha', N: 'Nordpol', O: 'Otto', P: 'Paula', Q: 'Quelle', R: 'Richard', S: 'Samuel', T: 'Theodor', U: 'Ulrich', V: 'Viktor', W: 'Wilhelm', X: 'Xanthippe', Y: 'Ypsilon', Z: 'Zacharias' };
const MORE = { Ä: 'Ärger', Ö: 'Ökonom', Ü: 'Übermut', CH: 'Charlotte', 0: 'null', 1: 'eins', 2: 'zwei', 3: 'drei', 4: 'vier', 5: 'fünf', 6: 'sechs', 7: 'sieben', 8: 'acht', 9: 'neun', '.': 'Punkt', ',': 'Komma', '?': 'Fragezeichen' };
Object.assign(SPELL, MORE);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? '  ok ' : 'FAIL '} ${msg}`);
  if (!ok) failed++;
};

try {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* Server startet noch */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    localStorage.setItem('morsepath.e2e', '1');
    localStorage.setItem('morsepath.v1', JSON.stringify({ v: 1, settings: { lang: 'de', voice: true, charWpm: 25, effWpm: 25 } }));
    window.__heard = [];
    window.__spoken = [];
    window.__listens = 0;
    window.SpeechRecognition = class {
      start() {
        window.__listens++;
        setTimeout(() => {
          const alts = window.__heard.shift();
          if (alts) {
            const r = alts.map((transcript) => ({ transcript }));
            r.isFinal = true;
            this.onresult?.({ results: [r] });
          } else this.onerror?.({ error: 'no-speech' });
          this.onend?.();
        }, 40);
      }
      stop() {}
      abort() { this.onend?.(); }
    };
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    Object.defineProperty(window, 'speechSynthesis', {
      value: { speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend?.(), 20); }, cancel() {} },
    });
    navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [] });
  });
  await page.goto(`http://localhost:${PORT}/`);
  await page.getByRole('link', { name: /Üben/ }).or(page.getByRole('button', { name: /Üben/ })).first().click();
  await page.getByRole('button', { name: 'Mit allen üben' }).click();
  await page.getByRole('button', { name: /Im Automodus üben/ }).click();
  check(await page.locator('.car').isVisible(), 'Automodus öffnet mit Einführung');
  check((await page.locator('.car').getAttribute('data-phase')) === 'intro', 'Phase: Einführung');
  check(await page.getByText('Buchstabierwörter').isVisible(), 'Buchstabierwörter als Hilfe sichtbar');
  await page.screenshot({ path: 'tests/shots/car-intro.png' });
  await page.locator('.car').getByRole('button', { name: 'Starten', exact: true }).click();

  const waitItem = async (i) => {
    await page.waitForFunction((n) => {
      const el = document.querySelector('.car');
      return el && el.getAttribute('data-i') === String(n) && el.getAttribute('data-phase') === 'playing' && el.getAttribute('data-target');
    }, i, { timeout: 30000 });
    return page.locator('.car').getAttribute('data-target');
  };
  const say = (alts) => page.evaluate((a) => window.__heard.push(a), alts);

  // 1: richtig (Buchstabierwort), 2: falsch, 3: erst „nochmal“, dann richtig (als irgendein Wort), dann Stopp
  const t0 = await waitItem(0);
  await say([SPELL[t0]]);
  await page.waitForFunction(() => document.querySelector('.car')?.getAttribute('data-phase') === 'feedback', null, { timeout: 15000 });
  check((await page.locator('.car-status').innerText()) === 'Richtig', `richtige Antwort erkannt (${t0})`);

  const t1 = await waitItem(1);
  const wrong = Object.keys(SPELL).find((c) => c !== t1 && /^[A-Z]$/.test(c));
  await page.screenshot({ path: 'tests/shots/car-playing.png' });
  await say([SPELL[wrong]]);
  await page.waitForFunction(() => document.querySelector('.car-status')?.textContent === 'Das war es nicht', null, { timeout: 15000 });
  check(true, `falsche Antwort erkannt (${t1} statt ${wrong})`);
  await page.screenshot({ path: 'tests/shots/car-wrong.png' });
  check(await page.locator('.car-big').innerText() === t1, 'Lösung groß angezeigt');

  const t2 = await waitItem(2);
  const before = await page.evaluate(() => window.__listens);
  await say(['nochmal']);
  await say([`${SPELL[t2]}`]);
  await page.waitForFunction(() => document.querySelector('.car')?.getAttribute('data-phase') === 'feedback', null, { timeout: 15000 });
  const after = await page.evaluate(() => window.__listens);
  check(after - before >= 2, 'Sprachbefehl „nochmal“ spielt den Ton noch einmal');
  check((await page.locator('.car-status').innerText()) === 'Richtig', 'danach richtig gewertet');

  await waitItem(3);
  await say(['Stopp']);
  await page.waitForFunction(() => document.querySelector('.car')?.getAttribute('data-phase') === 'summary', null, { timeout: 15000 });
  const sum = await page.locator('.car-lead').innerText();
  check(/2 von 3 beim ersten Versuch richtig/.test(sum), `Zusammenfassung stimmt („${sum}“)`);

  const spoken = await page.evaluate(() => window.__spoken);
  check(spoken.some((t) => /Richtig|Genau|Stimmt/.test(t)), 'Rückmeldung wurde vorgelesen');
  check(spoken.some((t) => /^Nein, das war/.test(t)), 'Lösung wurde vorgelesen');
  check(spoken.some((t) => /^Fertig\. 2 von 3 richtig/.test(t)), 'Ergebnis wurde vorgelesen');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('morsepath.v1')).progress.chars);
  check(Object.keys(stored).length >= 2, 'Ergebnisse stehen im Lernstand');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('.car').getByRole('button', { name: 'Erkennungsprotokoll kopieren' }).click();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  check(/Ziel .* gehört: „.+“ → . ✗/.test(clip) && /Befehl repeat/.test(clip), 'Erkennungsprotokoll lässt sich kopieren');
  await page.screenshot({ path: 'tests/shots/car-summary.png' });
  await page.locator('.car').getByRole('button', { name: 'Fertig' }).click();
  check((await page.locator('.car').count()) === 0, 'Fertig schließt den Automodus');

  // Kurs: Lektion im Automodus, nur Hören
  await page.getByRole('link', { name: /Kurs/ }).or(page.getByRole('button', { name: /Kurs/ })).first().click();
  check((await page.getByRole('button', { name: /im Automodus/ }).count()) > 0, 'Kurs bietet Automodus an');
  await page.getByRole('button', { name: /Lektion .*E.*T.* im Automodus|im Automodus/ }).nth(0).click();
  await page.locator('.car').getByRole('button', { name: 'Starten', exact: true }).click();
  const first = await page.waitForFunction(() => document.querySelector('.car')?.getAttribute('data-target'), null, { timeout: 30000 });
  check(!!first, 'Lektion beginnt mit der Einführung des ersten Zeichens');
  check((await page.locator('.ky, .ky-knob').count()) === 0, 'keine Morsetaste im Automodus');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('.car')?.getAttribute('data-phase') === 'summary', null, { timeout: 15000 });
  check(true, 'Esc beendet den Durchgang');

  check(errors.length === 0, `keine Konsolenfehler ${errors.join(' | ')}`);
  await browser.close();
} finally {
  server.kill();
}
console.log(failed ? `carmode: ${failed} FEHLER` : 'carmode: bestanden');
process.exit(failed ? 1 : 0);
