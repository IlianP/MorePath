/** Freies Üben: Richtung, Einheit und Zeichenvorrat wählen; darunter der eigene Stand. */

import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import '../styles/practice.css';
import { audio } from '../core/audio';
import { allChars, buildPractice, practiceWords, type Step } from '../core/course';
import { CODE } from '../core/morse';
import { learnedChars, mastery, progress, settings, topConfusions } from '../core/store';
import { strings } from '../i18n';
import { CodeMarks } from './CodeMarks';
import { usePlayer } from './hooks';
import { CharButton, ConfusionList, LessonRunner } from './Lesson';
import { tab } from './shell';
import { CarMode } from './CarMode';
import { Icon, Segmented } from './kit';

const tr = strings({
  title: ['Üben', 'Practice'],
  lead: ['Freies Training ohne Lektionsplan. Unsichere Zeichen kommen öfter dran.', 'Free training without a lesson plan. Shaky characters come up more often.'],
  dir: ['Richtung', 'Direction'],
  rx: ['Hören', 'Listen'],
  tx: ['Senden', 'Send'],
  unit: ['Einheit', 'Unit'],
  char: ['Zeichen', 'Characters'],
  word: ['Wörter', 'Words'],
  pool: ['Zeichenvorrat', 'Character set'],
  learned: ['Gelernte Zeichen', 'Learned characters'],
  all: ['Alle Zeichen', 'All characters'],
  count: ['Länge', 'Length'],
  items: ['{n} Aufgaben', '{n} items'],
  start: ['Üben starten', 'Start practice'],
  noneTitle: ['Noch nichts gelernt', 'Nothing learned yet'],
  noneText: [
    'Gelernte Zeichen sammelst du im Kurs. Du kannst auch gleich mit allen Zeichen üben, das ist am Anfang aber viel auf einmal.',
    'You collect learned characters in the course. You can also practise with all characters right away, though that is a lot at once for a beginner.',
  ],
  toCourse: ['Zum Kurs', 'Go to the course'],
  useAll: ['Mit allen üben', 'Practise with all'],
  poolInfo: ['{n} Zeichen im Vorrat', '{n} characters in the set'],
  fewWords: [
    'Für Wörter reichen deine Zeichen noch nicht ganz; es kommen einzelne Zeichen.',
    'Your characters do not make enough words yet; you will get single characters instead.',
  ],
  car: ['Im Automodus üben', 'Practise in car mode'],
  carTitle: ['Üben im Auto', 'Car practice'],
  carHint: ['Nur Hören und laut antworten, ohne Tippen.', 'Listen and answer out loud only, nothing to tap.'],
  runRx: ['Hören üben', 'Listening practice'],
  runTx: ['Senden üben', 'Sending practice'],
  status: ['Dein Stand', 'Your progress'],
  statusHint: [
    'Der Ring zeigt, wie sicher du bei einem Zeichen bist. Die unsichersten stehen vorn. Antippen spielt das Zeichen.',
    'The ring shows how confident you are with a character. The shakiest come first. Tap to hear one.',
  ],
  statusEmpty: [
    'Sobald du die ersten Zeichen geübt hast, siehst du hier, welche schon sitzen.',
    'Once you have practised your first characters, you will see here which ones have stuck.',
  ],
  fresh: ['Noch nicht geübt', 'Not practised yet'],
  detail: ['Sicherheit {p} %', 'Confidence {p}%'],
  detailNew: ['noch nicht geübt', 'not practised yet'],
  conf: ['Häufig verwechselt', 'Often mixed up'],
  confHint: ['Hör dir beide nacheinander an und achte auf den Unterschied.', 'Listen to both, one after the other, and notice the difference.'],
});

type Dir = 'rx' | 'tx';
type Unit = 'char' | 'word';
type Pool = 'learned' | 'all';

/** Auswahl bleibt beim Wechsel der Bereiche erhalten. */
const opts = signal<{ dir: Dir; unit: Unit; pool: Pool; count: number }>({ dir: 'rx', unit: 'char', pool: 'learned', count: 10 });

interface Run {
  car?: boolean;
  steps: Step[];
  pool: string[];
  dir: Dir;
  n: number;
}

export function PracticeScreen() {
  const lang = settings.value.lang;
  const o = opts.value;
  const prog = progress.value;
  const player = usePlayer();
  const [run, setRun] = useState<Run | null>(null);
  const [sel, setSel] = useState<string | null>(null);

  const set = (patch: Partial<typeof o>) => (opts.value = { ...opts.value, ...patch });

  const learned = learnedChars(lang);
  const everything = allChars(lang);
  const pool = o.pool === 'learned' ? learned : everything;
  const empty = pool.length === 0;
  const fewWords = !empty && o.unit === 'word' && practiceWords(pool, lang).length < 3;

  const start = (car = false) => {
    const cur = opts.value;
    const p = cur.pool === 'learned' ? learnedChars(settings.value.lang) : allChars(settings.value.lang);
    const steps = buildPractice({ dir: cur.dir, unit: cur.unit, pool: p, lang: settings.value.lang, count: cur.count });
    if (!steps.length) return;
    audio.wake();
    player.stop();
    setRun((r) => ({ steps, pool: p, dir: cur.dir, car, n: (r?.n ?? 0) + 1 }));
  };

  // Stand: geübte Zeichen, unsicherste zuerst; danach die noch nicht geübten in Kursreihenfolge.
  const seen = everything.filter((c) => (prog.chars[c]?.n ?? 0) > 0).sort((a, b) => mastery(a) - mastery(b));
  const fresh = everything.filter((c) => !(prog.chars[c]?.n ?? 0));
  const pairs = topConfusions(5).filter((p) => CODE[p.a] && CODE[p.b]);

  return (
    <section class="pr" aria-labelledby="pr-title">
      <div class="pr-setup">
        <header class="pr-head">
          <h2 id="pr-title" class="pr-title">
            {tr('title')}
          </h2>
          <p class="muted">{tr('lead')}</p>
        </header>

        <div class="pr-opts">
          <div class="pr-opt">
            <span class="pr-label text-s muted">{tr('dir')}</span>
            <Segmented
              label={tr('dir')}
              value={o.dir}
              onChange={(dir) => set({ dir })}
              options={[
                { value: 'rx', label: tr('rx') },
                { value: 'tx', label: tr('tx') },
              ]}
            />
          </div>
          <div class="pr-opt">
            <span class="pr-label text-s muted">{tr('unit')}</span>
            <Segmented
              label={tr('unit')}
              value={o.unit}
              onChange={(unit) => set({ unit })}
              options={[
                { value: 'char', label: tr('char') },
                { value: 'word', label: tr('word') },
              ]}
            />
          </div>
          <div class="pr-opt">
            <span class="pr-label text-s muted">{tr('pool')}</span>
            <Segmented
              label={tr('pool')}
              value={o.pool}
              onChange={(p) => set({ pool: p })}
              options={[
                { value: 'learned', label: tr('learned') },
                { value: 'all', label: tr('all') },
              ]}
            />
          </div>
          <div class="pr-opt">
            <span class="pr-label text-s muted">{tr('count')}</span>
            <Segmented
              label={tr('count')}
              value={o.count}
              onChange={(count) => set({ count })}
              options={[
                { value: 10, label: tr('items', { n: 10 }) },
                { value: 20, label: tr('items', { n: 20 }) },
              ]}
            />
          </div>
        </div>

        {empty ? (
          <div class="pr-none">
            <h3>{tr('noneTitle')}</h3>
            <p class="muted">{tr('noneText')}</p>
            <div class="pr-none-actions">
              <button type="button" class="btn btn-primary" onClick={() => (tab.value = 'course')}>
                {tr('toCourse')}
              </button>
              <button type="button" class="btn" onClick={() => set({ pool: 'all' })}>
                {tr('useAll')}
              </button>
            </div>
          </div>
        ) : (
          <div class="pr-go">
            <button type="button" class="btn btn-primary btn-l btn-block" onClick={() => start()}>
              {tr('start')}
            </button>
            {settings.value.voice && o.dir === 'rx' && (
              <button type="button" class="btn btn-quiet pr-car" onClick={() => start(true)}>
                <Icon name="car" /> {tr('car')}
              </button>
            )}
            <p class="muted text-s" aria-live="polite">
              {fewWords ? tr('fewWords') : tr('poolInfo', { n: pool.length })}
            </p>
          </div>
        )}
      </div>

      <div class="pr-status">
        <h3 class="pr-h">{tr('status')}</h3>
        {seen.length === 0 ? <p class="muted">{tr('statusEmpty')}</p> : <p class="muted text-s">{tr('statusHint')}</p>}

        <p class="pr-detail" aria-live="polite">
          {sel && (
            <>
              <span class="pr-detail-ch">{sel}</span>
              <CodeMarks code={CODE[sel] ?? ''} active={player.playing && player.symbol >= 0 ? player.symbol : undefined} />
              <span class="muted text-s">
                {(prog.chars[sel]?.n ?? 0) > 0 ? tr('detail', { p: Math.round(mastery(sel) * 100) }) : tr('detailNew')}
              </span>
            </>
          )}
        </p>

        {seen.length > 0 && (
          <div class="pr-chars">
            {seen.map((c) => (
              <CharButton key={c} ch={c} player={player} onPlay={setSel} />
            ))}
          </div>
        )}
        {fresh.length > 0 && (
          <>
            {seen.length > 0 && <h4 class="pr-sub text-s muted">{tr('fresh')}</h4>}
            <div class="pr-chars">
              {fresh.map((c) => (
                <CharButton key={c} ch={c} player={player} onPlay={setSel} dim />
              ))}
            </div>
          </>
        )}

        {pairs.length > 0 && (
          <div class="pr-conf">
            <h3 class="pr-h">{tr('conf')}</h3>
            <p class="muted text-s">{tr('confHint')}</p>
            <ConfusionList pairs={pairs} player={player} />
          </div>
        )}
      </div>

      {run && run.car && (
        <CarMode
          key={run.n}
          kind="practice"
          title={tr('carTitle')}
          steps={run.steps}
          onClose={() => setRun(null)}
          onAgain={() => start(true)}
        />
      )}
      {run && !run.car && (
        <LessonRunner
          key={run.n}
          kind="practice"
          title={run.dir === 'rx' ? tr('runRx') : tr('runTx')}
          steps={run.steps}
          pool={run.pool}
          onClose={() => setRun(null)}
          onAgain={() => start()}
        />
      )}
    </section>
  );
}
