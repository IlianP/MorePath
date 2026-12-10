/** Papierstreifen wie am Morseschreiber: Tinte, solange die Taste unten ist; darunter das erkannte Zeichen. */

import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { keyTiming, type Mark } from '../core/timing';
import { settings } from '../core/store';
import { strings } from '../i18n';
import { useReducedMotion, type Keyer, type TapeGroup } from './hooks';

const tr = strings({
  tape: ['Papierstreifen', 'Paper tape'],
  empty: ['Hier erscheint, was du tastest.', 'What you key shows up here.'],
  ideal: ['Soll', 'Ideal'],
  you: ['Du', 'You'],
  rhythm: ['Rhythmus im Vergleich', 'Rhythm compared'],
  none: ['kein Zeichen', 'no character'],
});

/** Pixel je Zeiteinheit (ein Punkt ist eine Einheit lang). */
const PX_PER_UNIT = 12;
/** Länge des Laufbands in Pixeln; reicht für gut eine halbe Stunde ununterbrochenes Tasten. */
const RUN = 200000;

export interface TapeProps {
  /** Marken (ein Zeichen) oder Gruppen mit erkanntem Zeichen; fehlt die Angabe, gilt keyer.tape. */
  marks?: Mark[] | TapeGroup[];
  /** Liefert den Verlauf und den Zustand der Taste für den laufenden Streifen. */
  keyer?: Keyer;
  /** Der Streifen läuft von rechts nach links, während getastet wird. */
  live?: boolean;
  /** Hinweistext auf leerem Streifen anzeigen (Standard: nur im Live-Modus). */
  placeholder?: boolean;
  class?: string;
}

function toGroups(marks: Mark[] | TapeGroup[] | undefined): TapeGroup[] {
  if (!marks || !marks.length) return [];
  if ('sym' in marks[0]) return [{ marks: marks as Mark[], ch: undefined }];
  return marks as TapeGroup[];
}

/** Kein gültiges Zeichen: ein Kreuz, damit ein wirklich getastetes Fragezeichen eindeutig bleibt. */
export const NO_CHAR = '×';

const shown = (ch: string | null | undefined) => (ch === undefined ? '' : ch === null ? NO_CHAR : ch);

const describe = (groups: TapeGroup[]) =>
  groups
    .filter((g) => g.ch !== undefined)
    .map((g) => (g.ch === null ? tr('none') : shown(g.ch)))
    .join(' ');

export function Tape({ marks, keyer, live, placeholder, class: cls }: TapeProps) {
  const groups = toGroups(marks ?? keyer?.tape);
  const reduced = useReducedMotion();
  const u = keyer?.timing.u ?? keyTiming(settings.value.charWpm, settings.value.keyWpm).u;
  const speed = PX_PER_UNIT / u;
  const empty = !groups.length && !keyer?.down;
  const hint = (placeholder ?? !!live) && empty ? <span class="tp-empty">{tr('empty')}</span> : null;
  const label = `${tr('tape')}${groups.length ? ': ' + describe(groups) : ''}`;
  return (
    <div class={`tp${cls ? ' ' + cls : ''}`} role="img" aria-label={label}>
      {hint}
      {live && !reduced ? (
        <LiveStrip groups={groups} down={!!keyer?.down} pressStart={keyer?.pressStart ?? 0} speed={speed} u={u} />
      ) : (
        <StaticStrip groups={groups} speed={speed} />
      )}
    </div>
  );
}

/** Ruhende Darstellung: Gruppen rechtsbündig, lange Pausen auf einen festen Abstand gekürzt. */
function StaticStrip({ groups, speed }: { groups: TapeGroup[]; speed: number }) {
  const GAP = 22;
  const items: { x: number; w: number; key: string }[] = [];
  const labels: { x: number; text: string; none: boolean; key: string }[] = [];
  let x = 0;
  groups.forEach((g, gi) => {
    if (!g.marks.length) return;
    const t0 = g.marks[0].start;
    const from = x;
    let end = x;
    g.marks.forEach((m, mi) => {
      const left = from + (m.start - t0) * speed;
      const w = Math.max(9, m.dur * speed);
      items.push({ x: left, w, key: `${gi}-${mi}` });
      end = Math.max(end, left + w);
    });
    if (g.ch !== undefined) labels.push({ x: (from + end) / 2, text: shown(g.ch), none: g.ch === null, key: `l${gi}` });
    x = end + GAP;
  });
  const total = Math.max(0, x - GAP);
  return (
    <div class="tp-strip tp-static" aria-hidden="true">
      {items.map((it) => (
        <span key={it.key} class="tp-mark" style={{ left: `${(it.x - total).toFixed(1)}px`, width: `${it.w.toFixed(1)}px` }} />
      ))}
      {labels.map((l) => (
        <span key={l.key} class={`tp-label${l.none ? ' tp-label-none' : ''}`} style={{ left: `${(l.x - total).toFixed(1)}px` }}>
          {l.text}
        </span>
      ))}
    </div>
  );
}

interface LiveProps {
  groups: TapeGroup[];
  down: boolean;
  /** ms (performance.now) */
  pressStart: number;
  /** Pixel je Sekunde */
  speed: number;
  u: number;
}

/**
 * Laufender Streifen. Das Papier bewegt sich nur, solange getastet wird: eine eigene „Bandzeit“
 * läuft dann mit und steht in den Pausen. Die Bewegung selbst übernimmt eine Web-Animation,
 * es gibt keinen Zustand pro Bild.
 */
function LiveStrip({ groups, down, pressStart, speed, u }: LiveProps) {
  const strip = useRef<HTMLDivElement>(null);
  const anim = useRef<Animation | null>(null);
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const clock = useRef({ running: false, base: 0, resumedAt: 0, speed, idle: 0 }).current;
  const xs = useRef(new Map<number, number>()).current;

  // Ändert sich das Tempo, beginnt das Band neu; alte Positionen wären sonst falsch skaliert.
  if (clock.speed !== speed) {
    clock.speed = speed;
    clock.base = 0;
    clock.running = false;
    xs.clear();
  }

  const bandTime = (ms: number) => (clock.running ? clock.base + Math.max(0, ms - clock.resumedAt) : clock.base);
  const resume = (ms: number) => {
    if (clock.running) return;
    clock.running = true;
    clock.resumedAt = ms;
  };
  const xOf = (startSec: number) => {
    let x = xs.get(startSec);
    if (x === undefined) {
      resume(startSec * 1000);
      x = (bandTime(startSec * 1000) / 1000) * speed;
      xs.set(startSec, x);
    }
    return x;
  };

  if (down && pressStart) resume(pressStart);
  const liveX = down && pressStart ? (bandTime(pressStart) / 1000) * speed : 0;

  const keep = new Set<number>();
  const marksOut: { x: number; w: number; key: number }[] = [];
  const labels: { x: number; text: string; none: boolean; key: number }[] = [];
  let lastEnd = 0;
  for (const g of groups) {
    if (!g.marks.length) continue;
    let from = Infinity;
    let to = -Infinity;
    for (const m of g.marks) {
      const x = xOf(m.start);
      const w = Math.max(9, m.dur * speed);
      keep.add(m.start);
      marksOut.push({ x, w, key: m.start });
      from = Math.min(from, x);
      to = Math.max(to, x + w);
      lastEnd = Math.max(lastEnd, (m.start + m.dur) * 1000);
    }
    if (g.ch !== undefined) labels.push({ x: (from + to) / 2, text: shown(g.ch), none: g.ch === null, key: g.marks[0].start });
  }
  for (const k of xs.keys()) if (!keep.has(k)) xs.delete(k);

  // Die Web-Animation folgt der Bandzeit.
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el || typeof el.animate !== 'function') return;
    if (!anim.current) {
      anim.current = el.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-RUN}px)` }], {
        duration: (RUN / speed) * 1000,
        easing: 'linear',
        fill: 'both',
      });
      anim.current.pause();
    }
    const a = anim.current;
    a.currentTime = bandTime(performance.now());
    if (clock.running) a.play();
    else a.pause();
  });

  // Nach einer Wortpause bleibt das Papier stehen.
  useEffect(() => {
    window.clearTimeout(clock.idle);
    if (down || !clock.running) return;
    const stopAt = lastEnd + (11 * u + 0.5) * 1000;
    clock.idle = window.setTimeout(
      () => {
        clock.base = bandTime(performance.now());
        clock.running = false;
        bump(0);
      },
      Math.max(0, stopAt - performance.now()),
    );
    return () => window.clearTimeout(clock.idle);
  });

  useEffect(
    () => () => {
      anim.current?.cancel();
      anim.current = null;
    },
    [speed],
  );

  return (
    <>
      <div class="tp-strip" ref={strip} aria-hidden="true">
        {marksOut.map((m) => (
          <span key={m.key} class="tp-mark" style={{ left: `${m.x.toFixed(1)}px`, width: `${m.w.toFixed(1)}px` }} />
        ))}
        {down && pressStart > 0 && (
          <span
            key={`p${pressStart}`}
            class="tp-mark tp-inking"
            style={{ left: `${liveX.toFixed(1)}px`, '--tp-run': `${(speed * 60).toFixed(0)}px` }}
          />
        )}
        {labels.map((l) => (
          <span key={`l${l.key}`} class={`tp-label${l.none ? ' tp-label-none' : ''}`} style={{ left: `${l.x.toFixed(1)}px` }}>
            {l.text}
          </span>
        ))}
      </div>
      <span class="tp-pen" aria-hidden="true" />
    </>
  );
}

export interface RhythmStripProps {
  /** Soll-Code des Zeichens ('.' und '-') */
  ideal: string;
  /** Gemessene Marken (Zeiten in Sekunden) */
  marks: Mark[];
  class?: string;
}

/** Zwei Zeilen im selben Maßstab: oben das ideale 1:3-Verhältnis, unten die eigene Messung. */
export function RhythmStrip({ ideal, marks, class: cls }: RhythmStripProps) {
  // Einheit der Soll-Zeile: der kürzeste eigene Punkt, sonst ein Drittel des kürzesten Strichs, sonst das Tasttempo.
  const dits = marks.filter((m) => m.sym === '.').map((m) => m.dur);
  const dahs = marks.filter((m) => m.sym === '-').map((m) => m.dur);
  const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  const fallback = keyTiming(settings.value.charWpm, settings.value.keyWpm).u;
  const u = Math.max(0.03, dits.length ? avg(dits) : dahs.length ? avg(dahs) / 3 : fallback);

  const idealMarks: { start: number; dur: number }[] = [];
  let t = 0;
  for (const s of ideal) {
    if (s !== '.' && s !== '-') continue;
    const dur = (s === '-' ? 3 : 1) * u;
    idealMarks.push({ start: t, dur });
    t += dur + u;
  }
  const idealTotal = Math.max(0, t - u);
  const t0 = marks.length ? marks[0].start : 0;
  const own = marks.map((m) => ({ start: m.start - t0, dur: m.dur }));
  const ownTotal = own.reduce((mx, m) => Math.max(mx, m.start + m.dur), 0);
  const total = Math.max(idealTotal, ownTotal, u);
  const pct = (v: number) => `${((v / total) * 100).toFixed(2)}%`;
  const row = (list: { start: number; dur: number }[]) =>
    list.map((m, i) => <span key={i} class="tp-mark" style={{ left: pct(m.start), width: pct(m.dur) }} />);

  return (
    <div class={`tp-rhythm${cls ? ' ' + cls : ''}`} role="img" aria-label={tr('rhythm')}>
      <span class="tp-rowlabel">{tr('ideal')}</span>
      <div class="tp-track tp-ideal">{row(idealMarks)}</div>
      <span class="tp-rowlabel">{tr('you')}</span>
      <div class="tp-track">{row(own)}</div>
    </div>
  );
}
