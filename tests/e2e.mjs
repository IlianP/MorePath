// End-to-End-Rauchtest: baut nichts selbst, sondern fährt den fertigen Build (dist) über "vite preview" ab.
// Aufruf: npm run e2e. Jeder Konsolenfehler, Seitenfehler oder fehlgeschlagene Prüfschritt beendet den Lauf mit Code 1.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(ROOT, 'tests', 'shots');
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;

// Eigene Codetabelle: der Test soll nicht von der App abschreiben.
const CODE = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--',
  N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
};

// Tempo beim Tasten, das der Test in den Einstellungen wählt (und nach dem Neuladen wiederfinden muss).
const KEY_WPM = 14;
const UNIT = 1200 / KEY_WPM;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
let checks = 0;

function check(cond, what) {
  checks++;
  if (!cond) throw new Error(`Prüfung fehlgeschlagen: ${what}`);
}

async function startPreview() {
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('dist fehlt: erst "npm run build" ausführen.');
  const proc = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  proc.stdout.on('data', (d) => (log += d));
  proc.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 80; i++) {
    if (proc.exitCode !== null) throw new Error(`vite preview ist nicht gestartet:\n${log}`);
    try {
      const res = await fetch(URL);
      if (res.ok) return proc;
    } catch {
      // noch nicht bereit
    }
    await sleep(150);
  }
  proc.kill();
  throw new Error(`vite preview antwortet nicht:\n${log}`);
}

/** Leertaste als Morsetaste: Punkt = 1 Einheit, Strich = 3 Einheiten, dazwischen 1 Einheit Pause. */
async function keyCode(page, code) {
  for (const sym of code) {
    await page.keyboard.down('Space');
    await page.waitForTimeout(sym === '.' ? UNIT * 0.9 : UNIT * 3);
    await page.keyboard.up('Space');
    await page.waitForTimeout(UNIT);
  }
}

/** Nach einem Zeichen: warten, bis die Pause das Zeichen abgeschlossen hat. */
const letterPause = (page) => page.waitForTimeout(UNIT * 4.5);

async function noOverflow(page, where) {
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  check(sw <= iw, `kein waagerechter Überlauf (${where}): ${sw} > ${iw}`);
}

async function runApp(browser, view) {
  const { name, width, height } = view;
  const mobile = width < 900;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'de-DE', hasTouch: mobile });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('morsepath.e2e', '1');
    } catch {
      // ohne Speicher läuft der Test trotzdem an
    }
  });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`[${name}] Konsole: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`[${name}] Seitenfehler: ${e.message}`));
  page.on('requestfailed', (r) => {
    if (!offline) problems.push(`[${name}] Anfrage fehlgeschlagen: ${r.url()}`);
  });
  page.on('request', (r) => {
    if (!r.url().startsWith(URL) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) problems.push(`[${name}] Fremde Anfrage: ${r.url()}`);
  });
  let offline = false;
  let shotNo = 0;
  const shot = async (label) => {
    shotNo++;
    await page.screenshot({ path: join(SHOTS, `e2e-${name}-${String(shotNo).padStart(2, '0')}-${label}.png`) });
  };
  const step = (text) => console.log(`  [${name}] ${text}`);

  /** Tab wechseln: unten (Telefon) oder im Kopf (Desktop). */
  const goTab = async (label) => {
    await page.locator(`.sh-nav-${mobile ? 'bottom' : 'top'} .sh-tab`, { hasText: label }).click();
  };

  /* ---------- Erster Start ---------- */
  step('erster Start');
  await page.goto(URL);
  await page.waitForSelector('.bd');
  await page.waitForTimeout(1600);
  const box = await page.locator('.ex-board .bd').boundingBox();
  check(box && box.width >= 240 && box.x >= 0 && box.x + box.width <= width + 0.5, 'Karte ist sichtbar und passt in die Breite');
  check(box.y + box.height <= height, 'Karte liegt ganz im ersten Bildschirm');
  check((await page.locator('.ex-board [tabindex="0"]').count()) === 1, 'Karte ist ein einziger Tab-Halt');
  await noOverflow(page, 'Start');
  check((await page.getAttribute('html', 'lang')) === 'de', 'Sprache des Dokuments ist Deutsch');
  await shot('karte-start');

  /* ---------- Buchstabe antippen ---------- */
  step('Buchstabe antippen');
  await page.click('.ex-board [aria-label^="P:"]');
  await page.waitForSelector('.ex-board .bd-node.bd-lit');
  await page.waitForFunction(() => document.querySelector('.ex-big')?.textContent === 'P');
  await page.waitForTimeout(350);
  await shot('karte-buchstabe');
  await page.waitForFunction(() => document.querySelectorAll('.ex-board .bd-node.bd-lit').length >= 4, null, { timeout: 8000 });
  check((await page.locator('.ex-detail .cm, .ex-detail [class*="cm-"]').count()) > 0, 'Detail zeigt die Zeichenmarken');

  /* ---------- Text abspielen ---------- */
  step('Text abspielen');
  await page.fill('.ex-input', 'SOS');
  await page.click('.ex-go');
  await page.waitForSelector('.ex-cell-on');
  check((await page.locator('.ex-cell').count()) === 3, 'drei Zellen für SOS');
  await page.waitForFunction(() => document.querySelectorAll('.ex-cell')[1]?.classList.contains('ex-cell-on'), null, { timeout: 15000 });
  await shot('karte-text');
  await page.click('.ex-go');
  await page.waitForFunction(() => !document.querySelector('.ex-cell-on'));

  /* ---------- Einstellungen: schnelleres Tempo, damit der Test zügig läuft ---------- */
  step('Einstellungen');
  await page.click('.sh-tools [aria-label="Einstellungen"]');
  await page.waitForSelector('.kt-sheet[open]');
  await page.waitForTimeout(350);
  await shot('einstellungen');
  const slider = (label) => page.locator('.kt-fieldrow', { hasText: label }).locator('.kt-range');
  await slider('Tonhöhe').fill('700');
  await slider('Tempo der Zeichen').fill('25');
  await slider('Gesamttempo').fill('25');
  await slider('Bedenkzeit beim Tasten').fill(String(KEY_WPM));
  await page.locator('.kt-sheet-body').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.waitForTimeout(150);
  await shot('einstellungen-unten');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.kt-sheet[open]'));
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('morsepath.v1')));
  check(stored.settings.freq === 700 && stored.settings.keyWpm === KEY_WPM, 'Einstellungen stehen im Speicher');

  /* ---------- Selbst morsen ---------- */
  step('selbst morsen');
  await page.getByRole('radio', { name: 'Selbst morsen' }).click();
  await page.waitForSelector('.ky-knob');
  await page.locator('.ky-knob').focus();
  await page.locator('.ky-knob').blur();
  await keyCode(page, '.-');
  await page.waitForFunction(() => document.querySelector('.ex-keyed-text')?.textContent?.includes('A'), null, { timeout: 5000 });
  await page.keyboard.down('Space');
  await page.waitForTimeout(UNIT * 1.5);
  await shot('karte-morsen');
  await page.keyboard.up('Space');
  await letterPause(page);
  await noOverflow(page, 'Selbst morsen');

  /* ---------- Sprache ---------- */
  step('Sprache wechseln');
  check((await page.locator('.sh-tools [role="radio"]').count()) === 0, 'Sprachwahl nur in den Einstellungen');
  const setLang = async (open, name, code) => {
    await page.click(`.sh-tools [aria-label="${open}"]`);
    await page.waitForSelector('.kt-sheet[open]');
    await page.locator('.kt-sheet').getByRole('radio', { name }).click();
    await page.waitForFunction((c) => document.documentElement.lang === c, code);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.kt-sheet[open]'));
  };
  await setLang('Einstellungen', 'English', 'en');
  const navEn = await page.locator(`.sh-nav-${mobile ? 'bottom' : 'top'}`).innerText();
  check(/Map/.test(navEn) && /Course/.test(navEn) && /Practice/.test(navEn), 'Navigation ist englisch');
  check(await page.getByRole('radio', { name: 'Key it yourself' }).isVisible(), 'Werkzeuge sind englisch');
  await shot('karte-englisch');
  await setLang('Settings', 'Deutsch', 'de');

  /* ---------- Kurs ---------- */
  step('Kurs');
  await goTab('Kurs');
  await page.waitForSelector('.co-route');
  await noOverflow(page, 'Kurs');
  await shot('kurs');
  check((await page.locator('.co-st').count()) === 18, '18 Stationen im deutschen Kurs');

  /** Arbeitet den Ablauf Schritt für Schritt ab, bis die Auswertung erscheint. */
  const solveRunner = async (label) => {
    const seen = new Set();
    for (let guard = 0; guard < 80; guard++) {
      await page.waitForSelector('.ls-main[data-step], .ls-sum', { timeout: 10000 });
      if (await page.locator('.ls-sum').count()) return;
      const main = page.locator('.ls-main');
      const key = await main.getAttribute('data-step-key');
      const s = JSON.parse(await main.getAttribute('data-step'));
      const tag = s.kind === 'info' ? `info-${s.id}` : s.kind === 'intro' ? 'intro' : `${s.kind}-${s.unit}`;
      const snap = async () => {
        if (seen.has(tag)) return;
        seen.add(tag);
        await shot(`${label}-${tag}`);
      };
      const next = () => page.locator('.ls-controls .btn-block.btn-primary').click();
      const moved = () =>
        page.waitForFunction(
          (k) => document.querySelector('.ls-sum') || document.querySelector('.ls-main')?.getAttribute('data-step-key') !== k,
          key,
          { timeout: 12000 },
        );
      await noOverflow(page, `${label} ${tag}`);

      if (s.kind === 'info') {
        if (s.id === 'sos') {
          await page.waitForSelector('.ls-cell-on', { timeout: 6000 });
          await snap();
          await page.waitForSelector('.ls-controls .btn-block.btn-primary', { timeout: 20000 });
        } else if (s.id === 'ditdah') {
          await page.waitForTimeout(200);
          await keyCode(page, '.');
          await page.keyboard.down('Space');
          await page.waitForTimeout(UNIT * 2.6);
          await snap();
          await page.keyboard.up('Space');
          await page.waitForSelector('.ls-controls .btn-block.btn-primary');
          check((await page.locator('.ls-task-done').count()) === 2, 'Punkt und Strich erkannt');
        } else if (s.id === 'route') {
          await page.click('.ls [aria-label^="E:"]');
          await page.waitForSelector('.ls-task-done');
          await snap();
          await page.click('.ls [aria-label^="T:"]');
          await page.waitForSelector('.ls-controls .btn-block.btn-primary');
        } else {
          await page.waitForTimeout(200);
          await keyCode(page, '.');
          await page.waitForSelector('.ls-task-done', { timeout: 5000 });
          await snap();
          await keyCode(page, '-');
          await page.waitForSelector('.ls-controls .btn-block.btn-primary', { timeout: 5000 });
        }
        await next();
      } else if (s.kind === 'intro') {
        await page.waitForSelector('.ls .bd-node.bd-lit', { timeout: 6000 });
        await snap();
        await page.click('.ls-controls .btn-primary');
        await page.waitForSelector('.ls .ky-knob');
        await page.waitForTimeout(150);
        await keyCode(page, CODE[s.ch]);
      } else if (s.kind === 'rx') {
        await page.waitForTimeout(250);
        await snap();
        for (const ch of s.text) {
          const node = page.locator(`.ls .bd-tap[aria-label^="${ch}:"]`);
          if (await node.count()) await node.click();
          else await page.keyboard.press(ch);
          await page.waitForTimeout(60);
        }
      } else {
        await page.waitForSelector('.ls .ky-knob:not([disabled])');
        await page.waitForTimeout(200);
        await snap();
        for (const ch of s.text) {
          await keyCode(page, CODE[ch]);
          await letterPause(page);
        }
        // Stimmt nur der Rhythmus nicht ganz, hält die App mit einem Tipp an: weiter.
        const fb = page.locator('.ls-fb .btn-primary');
        if (await fb.count()) await fb.click();
      }
      await moved();
    }
    throw new Error(`${label}: Ablauf endet nicht`);
  };

  /* ---------- Grundlagen ---------- */
  step('Lektion Grundlagen');
  await page.locator('.co-st').nth(0).locator('.co-start').click();
  await page.waitForSelector('.ls');
  await solveRunner('grundlagen');
  await page.waitForTimeout(300);
  await shot('grundlagen-auswertung');
  await page.locator('.ls-sum-actions .btn').last().click();
  await page.waitForFunction(() => !document.querySelector('.ls'));
  check((await page.locator('.co-st-done').count()) === 1, 'Grundlagen sind als erledigt markiert');

  /* ---------- Lektion E T ---------- */
  step('Lektion E T');
  await page.locator('.co-st').nth(1).locator('.co-start').click();
  await page.waitForSelector('.ls');
  await solveRunner('et');
  await page.waitForTimeout(400);
  await noOverflow(page, 'Auswertung');
  await shot('et-auswertung');
  const pct = parseInt(await page.locator('.ls-sum-pct').innerText(), 10);
  check(pct >= 70, `Lektion E T mit mindestens 70 % beim ersten Versuch (war ${pct} %)`);
  check((await page.locator('.ls-sum .ls-stars').count()) === 1, 'Auswertung zeigt Sterne');
  await page.locator('.ls-sum-actions .btn').last().click();
  await page.waitForFunction(() => !document.querySelector('.ls'));
  check((await page.locator('.co-st-done').count()) === 2, 'zwei Lektionen erledigt');
  await shot('kurs-fortschritt');

  /* ---------- Ablauf verlassen: Esc und Zurück führen zur Rückfrage, nicht aus der App ---------- */
  step('Ablauf verlassen');
  await page.locator('.co-st').nth(1).locator('.co-start').click();
  await page.waitForSelector('.ls');
  await page.click('.ls-controls .btn-primary');
  await page.waitForSelector('.ls .ky-knob');
  await page.waitForTimeout(150);
  await keyCode(page, CODE.E);
  await page.waitForFunction(() => document.querySelector('.ls-main')?.getAttribute('data-step-key') === '1', null, { timeout: 8000 });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.kt-sheet[open]');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.kt-sheet[open]'));
  check((await page.locator('.ls').count()) === 1, 'Esc in der Rückfrage bleibt in der Lektion');
  await page.goBack();
  await page.waitForSelector('.kt-sheet[open]');
  check(page.url() === URL, 'Zurück bleibt in der App und fragt nach');
  await shot('lektion-rueckfrage');
  await page.locator('.kt-sheet[open] .btn', { hasText: 'Aufhören' }).click();
  await page.waitForFunction(() => !document.querySelector('.ls'));
  await page.waitForTimeout(200);
  check(page.url() === URL && (await page.locator('.co-route').count()) === 1, 'nach dem Aufhören steht wieder die Kursliste da');

  /* ---------- Üben ---------- */
  step('Üben');
  await goTab('Üben');
  await page.waitForSelector('.pr');
  await noOverflow(page, 'Üben');
  await shot('ueben');
  await page.locator('.pr-go .btn-primary').click();
  await page.waitForSelector('.ls');
  await solveRunner('ueben');
  await page.waitForTimeout(400);
  await shot('ueben-auswertung');
  await page.locator('.ls-sum-actions .btn').last().click();
  await page.waitForFunction(() => !document.querySelector('.ls'));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(200);
  await shot('ueben-stand');
  check((await page.locator('.pr-chars .ls-charbtn').count()) >= 2, 'Stand zeigt die geübten Zeichen');

  /* ---------- Senden: Die Rückmeldung erscheint unter dem Finger und nimmt deshalb kurz nichts an ---------- */
  step('Schutz der Rückmeldung');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('radio', { name: 'Senden' }).click();
  await page.locator('.pr-go .btn-primary').click();
  await page.waitForSelector('.ls .ky-knob:not([disabled])');
  await page.waitForTimeout(200);
  await keyCode(page, '......');
  await page.waitForSelector('.ls-fb');
  await page.locator('.ls-fb-actions .btn').first().evaluate((el) => el.click());
  await page.waitForTimeout(100);
  check((await page.locator('.ls-fb').count()) === 1 && (await page.locator('.ls-main').getAttribute('data-step-key')) === '0', 'Weiter direkt nach dem Erscheinen bleibt wirkungslos');
  await page.waitForTimeout(800);
  await noOverflow(page, 'Rückmeldung Senden');
  await shot('senden-falsch');
  const fbBoard = await page.locator('.ls-board-in').boundingBox();
  check(fbBoard.width >= (mobile ? 250 : 400), `Karte bleibt neben der Rückmeldung groß (${Math.round(fbBoard.width)} px)`);
  await page.locator('.ls-fb-actions .btn').first().click();
  await page.waitForFunction(() => document.querySelector('.ls-main')?.getAttribute('data-step-key') !== '0');
  await page.locator('.ls-head .kt-iconbtn').click();
  await page.locator('.kt-sheet[open] .btn', { hasText: 'Aufhören' }).click();
  await page.waitForFunction(() => !document.querySelector('.ls'));
  // Der Ablauf räumt seinen Verlaufseintrag auf; erst danach neu laden.
  await page.waitForTimeout(300);

  /* ---------- Neuladen: Einstellungen und Fortschritt bleiben ---------- */
  step('Neuladen');
  await page.reload();
  await page.waitForSelector('.bd');
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('morsepath.v1')));
  check(after.settings.freq === 700 && after.settings.charWpm === 25 && after.settings.keyWpm === KEY_WPM, 'Einstellungen überstehen das Neuladen');
  check(Object.keys(after.progress.lessons).length === 2, 'Fortschritt übersteht das Neuladen');
  await page.click('.sh-tools [aria-label="Einstellungen"]');
  await page.waitForSelector('.kt-sheet[open]');
  check((await page.locator('.kt-fieldrow', { hasText: 'Tonhöhe' }).locator('.kt-range').inputValue()) === '700', 'Regler zeigt den gespeicherten Wert');
  await page.keyboard.press('Escape');

  /* ---------- Offline ---------- */
  if (view.offline) {
    step('Service Worker und Offline-Start');
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    check(scope === URL, 'Service Worker ist registriert');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 });
    const cached = await page.evaluate(async () => {
      const names = await caches.keys();
      const keys = await (await caches.open(names[0])).keys();
      return keys.length;
    });
    check(cached >= 8, `Cache enthält die Dateien der App (${cached})`);
    // Ein Abstecher zu einer anderen Datei darf die gespeicherte App-Hülle nicht überschreiben.
    await page.goto(URL + 'icon.svg');
    offline = true;
    await ctx.setOffline(true);
    await page.goto(URL);
    await page.waitForSelector('.ex-board .bd', { timeout: 10000 });
    await page.click('.ex-board [aria-label^="K:"]');
    await page.waitForFunction(() => document.querySelector('.ex-big')?.textContent === 'K');
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === 'loaded').length;
    });
    check(fonts >= 2, 'Schriften kommen offline aus dem Cache');
    await shot('offline');
    await ctx.setOffline(false);
  }

  await ctx.close();
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const preview = await startPreview();
  let browser;
  let failed = null;
  try {
    browser = await chromium.launch();
    await runApp(browser, { name: 'telefon', width: 360, height: 740, offline: true });
    await runApp(browser, { name: 'desktop', width: 1280, height: 800, offline: false });
  } catch (e) {
    failed = e;
  } finally {
    await browser?.close();
    preview.kill();
  }
  if (failed) console.error(`\n${failed.stack ?? failed}`);
  if (problems.length) console.error(`\nFehler im Browser:\n${problems.map((p) => '  ' + p).join('\n')}`);
  if (failed || problems.length) {
    console.error('\ne2e: FEHLGESCHLAGEN');
    process.exit(1);
  }
  console.log(`\ne2e: bestanden (${checks} Prüfungen, Bildschirmfotos in tests/shots/)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
