/** Die Morsetaste: Bakelitknopf mit Zeitring, oder zwei Tasten für Punkt und Strich. */

import { strings } from '../i18n';
import { CodeMarks } from './CodeMarks';
import type { Keyer } from './hooks';

const tr = strings({
  key: ['Morsetaste', 'Morse key'],
  dit: ['Punkt (dit)', 'Dot (dit)'],
  dah: ['Strich (dah)', 'Dash (dah)'],
  capStraight: ['Halten: kurz = Punkt, lang = Strich', 'Hold: short = dot, long = dash'],
  capPaddles: ['Links tippen = Punkt, rechts = Strich', 'Tap left = dot, right = dash'],
});

export interface MorseKeyProps {
  keyer: Keyer;
  /** Erklärzeile unter der Taste ausblenden */
  noCaption?: boolean;
  class?: string;
}

const R = 67;
const C = 74;

/** Punkt auf dem Zeitring; frac = Anteil des Umlaufs (4 Einheiten) ab 12 Uhr im Uhrzeigersinn. */
function at(frac: number, r: number): [number, number] {
  const a = frac * 2 * Math.PI;
  return [C + r * Math.sin(a), C - r * Math.cos(a)];
}

function Tick({ frac, mid }: { frac: number; mid?: boolean }) {
  const [x1, y1] = at(frac, R - (mid ? 5 : 3.5));
  const [x2, y2] = at(frac, R + (mid ? 5 : 3.5));
  return <line class={`ky-tick${mid ? ' ky-tick-mid' : ''}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
}

export function MorseKey({ keyer, noCaption, class: cls }: MorseKeyProps) {
  // Der Ring ist auf deine Grenze geeicht: halber Umlauf = ab hier zählt es als Strich.
  const style = { '--ky-u': `${Math.round((keyer.mode === 'straight' ? keyer.timing.ditMax / 2 : keyer.timing.u) * 1000)}ms`, '--ky-gap': `${Math.round(keyer.timing.letterGap * 1000)}ms` };
  const waiting = !keyer.down && keyer.gapStart > 0 && keyer.seq !== '';

  if (keyer.mode === 'paddles') {
    return (
      <div class={`ky${cls ? ' ' + cls : ''}`} style={style}>
        <div class="ky-paddles">
          <button
            type="button"
            class={`ky-paddle${keyer.paddle === '.' ? ' ky-paddle-on' : ''}`}
            aria-label={tr('dit')}
            disabled={!keyer.enabled}
            {...keyer.ditHandlers}
          >
            <CodeMarks code="." />
          </button>
          <button
            type="button"
            class={`ky-paddle${keyer.paddle === '-' ? ' ky-paddle-on' : ''}`}
            aria-label={tr('dah')}
            disabled={!keyer.enabled}
            {...keyer.dahHandlers}
          >
            <CodeMarks code="-" />
          </button>
          {waiting && <span key={keyer.gapStart} class="ky-bar" aria-hidden="true" />}
        </div>
        {!noCaption && <p class="ky-caption">{tr('capPaddles')}</p>}
      </div>
    );
  }

  const [dx, dy] = at(0.25, R + 13);
  const [hx, hy] = at(0.75, R + 13);
  return (
    <div class={`ky${keyer.down ? ' ky-down' : ''}${cls ? ' ' + cls : ''}`} style={style}>
      <div class="ky-stage">
        <svg class="ky-ring" viewBox="0 0 148 148" aria-hidden="true">
          <circle class="ky-track" cx={C} cy={C} r={R} />
          {/* Zonen: erste Hälfte des Umlaufs zählt als Punkt, zweite als Strich. */}
          <circle class="ky-zone ky-zone-dit" cx={C} cy={C} r={R} pathLength={1} transform={`rotate(-90 ${C} ${C})`} />
          <circle class="ky-zone ky-zone-dah" cx={C} cy={C} r={R} pathLength={1} transform={`rotate(90 ${C} ${C})`} />
          {keyer.down && (
            <g key={keyer.pressStart}>
              <circle class="ky-fill ky-fill-dit" cx={C} cy={C} r={R} pathLength={1} transform={`rotate(-90 ${C} ${C})`} />
              <circle class="ky-fill ky-fill-dah" cx={C} cy={C} r={R} pathLength={1} transform={`rotate(90 ${C} ${C})`} />
            </g>
          )}
          <Tick frac={0.25} />
          <Tick frac={0.5} mid />
          <Tick frac={0.75} />
          <circle class="ky-tick-dit" cx={dx} cy={dy} r="3.5" />
          <rect class="ky-tick-dah" x={hx - 3.5} y={hy - 9} width="7" height="18" rx="3.5" />
          {waiting && (
            <circle
              key={keyer.gapStart}
              class="ky-count"
              cx={C}
              cy={C}
              r={R - 9}
              pathLength={1}
              transform={`rotate(-90 ${C} ${C})`}
            />
          )}
        </svg>
        <button type="button" class="ky-knob" aria-label={tr('key')} aria-pressed={keyer.down} disabled={!keyer.enabled} {...keyer.handlers} />
      </div>
      {!noCaption && <p class="ky-caption">{tr('capStraight')}</p>}
    </div>
  );
}
