/** Wiedergabe mit mitleuchtender Karte (usePlayer) und die eigene Morsetaste (useKeyer). */

import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { audio, playTokens, stopPlayback } from '../core/audio';
import { decode, prefixes, type Sym, type Token } from '../core/morse';
import { adaptiveThreshold, classify, classifyLetter, initialFist, keyTiming, learnFist, pace, type FistEstimate, type KeyTiming, type Mark } from '../core/timing';
import { settings } from '../core/store';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/* ---------- Wiedergabe ---------- */

export interface PlayOptions {
  onDone?: () => void;
  /** Das letzte Zeichen bleibt nach dem Ende beleuchtet. */
  keepLit?: boolean;
}

export interface Player {
  /** Codes der leuchtenden Knoten (Weg bis zum aktuellen Ton) */
  lit: string[];
  /** Code des Knotens, dessen Ton gerade klingt */
  sounding: string | null;
  playing: boolean;
  /** Index des aktuellen Zeichens in der Token-Liste oder -1 */
  token: number;
  /** Index des aktuellen Punkts/Strichs im Zeichen oder -1 (für CodeMarks active) */
  symbol: number;
  play: (tokens: Token[], opts?: PlayOptions) => void;
  stop: () => void;
  /** Löscht die Beleuchtung (z. B. nach keepLit). */
  clear: () => void;
}

interface PlayerState {
  lit: string[];
  sounding: string | null;
  playing: boolean;
  token: number;
  symbol: number;
}

const IDLE: PlayerState = { lit: [], sounding: null, playing: false, token: -1, symbol: -1 };

export function usePlayer(): Player {
  const [state, setState] = useState<PlayerState>(IDLE);
  const run = useRef(0);
  const stopFn = useRef<(() => void) | null>(null);
  const clearTimer = useRef(0);

  const api = useMemo(() => {
    const patch = (p: Partial<PlayerState>) => setState((s) => ({ ...s, ...p }));
    const stop = () => {
      run.current++;
      window.clearTimeout(clearTimer.current);
      stopFn.current?.();
      stopFn.current = null;
      setState(IDLE);
    };
    const clear = () => {
      window.clearTimeout(clearTimer.current);
      patch({ lit: [], sounding: null });
    };
    const play = (tokens: Token[], opts: PlayOptions = {}) => {
      stop();
      const id = ++run.current;
      const mine = () => run.current === id;
      const s = settings.value;
      const p = pace(s.charWpm, s.effWpm);
      let last = -1;
      tokens.forEach((t, i) => {
        if (t.code && !t.space) last = i;
      });
      if (last < 0) {
        opts.onDone?.();
        return;
      }
      setState({ ...IDLE, playing: true });
      stopFn.current = playTokens(tokens, p, {
        vibrate: s.vibrate,
        onChar: (token) => {
          if (!mine()) return;
          window.clearTimeout(clearTimer.current);
          patch({ token, symbol: -1, lit: [], sounding: null });
        },
        onTone: (token, index) => {
          if (!mine()) return;
          const part = (tokens[token].code ?? '').slice(0, index + 1);
          patch({ token, symbol: index, lit: prefixes(part), sounding: part });
        },
        onToneEnd: () => {
          if (mine()) patch({ sounding: null });
        },
        onCharEnd: (token) => {
          if (!mine()) return;
          if (opts.keepLit && token === last) return;
          // Der Weg erlischt kurz nach dem Zeichen, spätestens vor dem nächsten.
          const ms = Math.min(420, p.letterGap * 600);
          clearTimer.current = window.setTimeout(() => {
            if (mine()) patch({ lit: [], symbol: -1 });
          }, ms);
        },
        onDone: () => {
          if (!mine()) return;
          stopFn.current = null;
          patch({ playing: false, token: -1, sounding: null, symbol: -1 });
          opts.onDone?.();
        },
        onStop: () => {
          if (!mine()) return;
          stopFn.current = null;
          run.current++;
          window.clearTimeout(clearTimer.current);
          setState(IDLE);
        },
      });
    };
    return { play, stop, clear };
  }, []);

  useEffect(
    () => () => {
      run.current++;
      window.clearTimeout(clearTimer.current);
      stopFn.current?.();
    },
    [],
  );

  return { ...state, ...api };
}

/* ---------- Eigene Taste ---------- */

export interface TapeGroup {
  /** Zeiten in Sekunden (performance.now() / 1000) */
  marks: Mark[];
  /** undefined = Zeichen noch offen, null = kein gültiges Zeichen */
  ch?: string | null;
}

export interface KeyerOptions {
  enabled: boolean;
  onSymbol?: (sym: Sym, seq: string) => void;
  /** Ein Zeichen ist abgeschlossen (Stille länger als letterGap). Zeiten der Marken in Sekunden. */
  onLetter: (seq: string, marks: Mark[]) => void;
  onWord?: () => void;
}

interface PressHandlers {
  onPointerDown: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
  onPointerCancel: (e: PointerEvent) => void;
  onLostPointerCapture: (e: PointerEvent) => void;
  onContextMenu: (e: Event) => void;
}

export interface Keyer {
  enabled: boolean;
  mode: 'straight' | 'paddles';
  /** Bisher getastete Zeichen des offenen Buchstabens */
  seq: string;
  down: boolean;
  /** performance.now() in ms beim Drücken, sonst 0 */
  pressStart: number;
  /** performance.now() in ms, seit dem Stille herrscht (Zeichen noch offen), sonst 0 */
  gapStart: number;
  /** Zuletzt gedrücktes Paddle (für die Anzeige), sonst null */
  paddle: Sym | null;
  timing: KeyTiming;
  /** Verlauf für den Papierstreifen: abgeschlossene Zeichen und das offene */
  tape: TapeGroup[];
  /** Für den Knopf der Morsetaste */
  handlers: PressHandlers;
  /** Für die beiden Tasten im Zwei-Tasten-Modus */
  ditHandlers: PressHandlers;
  dahHandlers: PressHandlers;
  /** Verwirft das offene Zeichen und leert den Papierstreifen. */
  reset: () => void;
}

const MAX_TAPE = 40;
const MAX_SEQ = 8;

interface KeyerState {
  seq: string;
  down: boolean;
  pressStart: number;
  gapStart: number;
  paddle: Sym | null;
  tape: TapeGroup[];
  open: Mark[];
  letterTimer: number;
  wordTimer: number;
  paddleTimer: number;
  /** Noch ausstehende Töne der Zwei-Tasten-Eingabe */
  soundTimers: number[];
  viaKey: boolean;
  /** Zeiger, der die Taste gerade hält (-1 = Tastatur oder keiner) */
  pointerId: number;
}

/**
 * Gehört der Tastendruck einem anderen Bedienelement? Dann bleibt er dort: Textfelder, offene Dialoge
 * und sichtbar fokussierte Schaltflächen (Tab-Bedienung) behalten Leertaste und Pfeile für sich.
 * Ein nur angeklickter Knopf hält den Fokus unsichtbar und stört das Tasten nicht.
 */
function foreignTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName || typeof el.closest !== 'function') return false;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable) return true;
  if (el.closest('dialog')) return true;
  const control = el.closest('button, a[href], [role="button"], [role="radio"], [role="switch"], summary');
  if (!control || control.classList.contains('ky-knob') || control.classList.contains('ky-paddle')) return false;
  try {
    return control.matches(':focus-visible');
  } catch {
    return true;
  }
}

/** Dein Tempo an der Taste; gilt für alle Bildschirme und beginnt neu, wenn sich das Abspieltempo ändert. */
let fist: { u: number; est: FistEstimate } | null = null;

function fistFor(u: number): FistEstimate {
  if (!fist || fist.u !== u) fist = { u, est: initialFist(u) };
  return fist.est;
}

export function useKeyer(opts: KeyerOptions): Keyer {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const s = settings.value;
  const base = useMemo(() => keyTiming(s.charWpm, s.keyWpm), [s.charWpm, s.keyWpm]);
  // Die Grenze Punkt/Strich passt sich deinem Tempo an (siehe adaptiveThreshold).
  const timing: KeyTiming = { ...base, ditMax: adaptiveThreshold(fistFor(base.u), base.u) };
  const live = useRef({ timing, mode: s.keyMode, lang: s.lang, vibrate: s.vibrate });
  live.current = { timing, mode: s.keyMode, lang: s.lang, vibrate: s.vibrate };

  const st = useRef<KeyerState>({
    seq: '',
    down: false,
    pressStart: 0,
    gapStart: 0,
    paddle: null,
    tape: [],
    open: [],
    letterTimer: 0,
    wordTimer: 0,
    paddleTimer: 0,
    soundTimers: [],
    viaKey: false,
    pointerId: -1,
  }).current;

  const api = useMemo(() => {
    const buzz = (ms: number) => {
      if (live.current.vibrate && 'vibrate' in navigator) navigator.vibrate(ms);
    };
    const syncTape = () => {
      const done = st.tape.filter((g) => g.ch !== undefined);
      st.tape = (st.open.length ? [...done, { marks: st.open }] : done).slice(-MAX_TAPE);
    };
    const commit = () => {
      window.clearTimeout(st.letterTimer);
      if (!st.seq) return;
      let seq = st.seq;
      let marks = st.open;
      if (live.current.mode === 'straight') {
        // Im fertigen Buchstaben zählt das Verhältnis der Töne zueinander, wie beim Hören.
        const u = live.current.timing.u;
        const syms = classifyLetter(marks.map((m) => m.dur), adaptiveThreshold(fistFor(u), u));
        marks = marks.map((m, i) => ({ ...m, sym: syms[i] }));
        seq = syms.join('');
        fist = { u, est: learnFist(fistFor(u), marks, u) };
      }
      const done = st.tape.filter((g) => g.ch !== undefined);
      st.tape = [...done, { marks, ch: decode(seq, live.current.lang) }].slice(-MAX_TAPE);
      st.seq = '';
      st.open = [];
      st.gapStart = 0;
      const t = live.current.timing;
      st.wordTimer = window.setTimeout(() => optsRef.current.onWord?.(), Math.max(0, t.wordGap - t.letterGap) * 1000);
      bump(0);
      optsRef.current.onLetter(seq, marks);
    };
    /** Ein Punkt oder Strich ist fertig; danach läuft die Frist bis zum Zeichenende. */
    const add = (sym: Sym, startMs: number, durMs: number) => {
      st.open = [...st.open, { start: startMs / 1000, dur: durMs / 1000, sym }];
      st.seq += sym;
      st.gapStart = startMs + durMs;
      syncTape();
      window.clearTimeout(st.letterTimer);
      bump(0);
      optsRef.current.onSymbol?.(sym, st.seq);
      // Der Rückruf darf die Taste zurücksetzen; dann gibt es nichts mehr abzuschließen.
      if (!st.seq) return;
      const wait = live.current.timing.letterGap * 1000 + Math.max(0, startMs + durMs - performance.now());
      if (st.seq.length >= MAX_SEQ) commit();
      else st.letterTimer = window.setTimeout(commit, wait);
    };
    const press = (viaKey: boolean, pointerId = -1, at = performance.now()) => {
      if (!optsRef.current.enabled || st.down) return;
      // Eigene Taste und Wiedergabe klingen nie gleichzeitig.
      stopPlayback();
      st.pointerId = pointerId;
      window.clearTimeout(st.letterTimer);
      window.clearTimeout(st.wordTimer);
      st.down = true;
      st.viaKey = viaKey;
      st.pressStart = Math.min(at, performance.now());
      st.gapStart = 0;
      audio.keyDown();
      buzz(3000);
      bump(0);
    };
    const release = (at = performance.now()) => {
      if (!st.down) return;
      audio.keyUp();
      buzz(0);
      const start = st.pressStart;
      // Zeitstempel des Ereignisses statt Verarbeitungszeitpunkt: Verzögerungen im Browser kürzen oder dehnen den Ton nicht.
      const dur = Math.max(1, Math.min(at, performance.now()) - start);
      st.down = false;
      st.pointerId = -1;
      st.pressStart = 0;
      add(classify(dur / 1000, adaptiveThreshold(fistFor(live.current.timing.u), live.current.timing.u)), start, dur);
    };
    const tap = (sym: Sym) => {
      if (!optsRef.current.enabled) return;
      stopPlayback();
      window.clearTimeout(st.wordTimer);
      const u = live.current.timing.u;
      const dur = (sym === '-' ? 3 : 1) * u * 1000;
      // Schnell hintereinander getippte Zeichen reihen sich mit einer Einheit Abstand auf.
      const last = st.open[st.open.length - 1];
      const earliest = last ? (last.start + last.dur + u) * 1000 : 0;
      const now = performance.now();
      const start = Math.max(now, earliest);
      const sound = () => {
        audio.blip(dur / 1000);
        buzz(dur);
      };
      if (start - now > 4) {
        const id = window.setTimeout(() => {
          st.soundTimers = st.soundTimers.filter((x) => x !== id);
          sound();
        }, start - now);
        st.soundTimers.push(id);
      } else sound();
      st.paddle = sym;
      window.clearTimeout(st.paddleTimer);
      st.paddleTimer = window.setTimeout(() => {
        st.paddle = null;
        bump(0);
      }, start - now + dur);
      add(sym, start, dur);
    };
    const abort = () => {
      window.clearTimeout(st.letterTimer);
      window.clearTimeout(st.wordTimer);
      window.clearTimeout(st.paddleTimer);
      // Aufgereihte Töne der Zwei-Tasten-Eingabe verfallen mit, ein klingender Ton verstummt.
      const queued = st.soundTimers.length > 0;
      st.soundTimers.forEach((id) => window.clearTimeout(id));
      st.soundTimers = [];
      if (st.down || queued || st.paddle) {
        audio.keyUp();
        buzz(0);
      }
      st.down = false;
      st.pointerId = -1;
      st.pressStart = 0;
      st.gapStart = 0;
      st.seq = '';
      st.open = [];
      st.paddle = null;
      syncTape();
    };
    const reset = () => {
      abort();
      st.tape = [];
      bump(0);
    };

    const guard = (e: PointerEvent) => !(e.pointerType === 'mouse' && e.button !== 0);
    const capture = (e: PointerEvent) => {
      try {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      } catch {
        // Ohne Zeigerbindung funktioniert die Taste trotzdem.
      }
    };
    const noMenu = (e: Event) => e.preventDefault();
    const handlers: PressHandlers = {
      onPointerDown: (e) => {
        if (!guard(e)) return;
        e.preventDefault();
        capture(e);
        audio.wake();
        press(false, e.pointerId, e.timeStamp);
      },
      // Nur der Zeiger, der gedrückt hat, lässt auch los (zweiter Finger auf dem Knopf).
      onPointerUp: (e) => {
        if (!st.viaKey && e.pointerId === st.pointerId) release(e.timeStamp);
      },
      onPointerCancel: (e) => {
        if (!st.viaKey && e.pointerId === st.pointerId) release();
      },
      onLostPointerCapture: (e) => {
        if (!st.viaKey && e.pointerId === st.pointerId) release();
      },
      onContextMenu: noMenu,
    };
    const paddle = (sym: Sym): PressHandlers => ({
      onPointerDown: (e) => {
        if (!guard(e)) return;
        e.preventDefault();
        audio.wake();
        tap(sym);
      },
      onPointerUp: () => undefined,
      onPointerCancel: () => undefined,
      onLostPointerCapture: () => undefined,
      onContextMenu: noMenu,
    });

    return { press, release, tap, abort, reset, handlers, ditHandlers: paddle('.'), dahHandlers: paddle('-') };
  }, []);

  // Tastatur: Leertaste = Morsetaste; im Zwei-Tasten-Modus Punkt/Pfeil links und Minus/Pfeil rechts.
  useEffect(() => {
    if (!opts.enabled) return;
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || foreignTarget(e.target)) return;
      if (live.current.mode === 'straight') {
        if (e.code !== 'Space' && e.key !== ' ') return;
        e.preventDefault();
        if (e.repeat) return;
        audio.wake();
        api.press(true, -1, e.timeStamp);
      } else {
        const sym: Sym | null =
          e.key === '.' || e.key === 'ArrowLeft' ? '.' : e.key === '-' || e.key === 'ArrowRight' ? '-' : null;
        if (!sym) return;
        e.preventDefault();
        if (e.repeat) return;
        audio.wake();
        api.tap(sym);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (st.down && st.viaKey) {
        e.preventDefault();
        api.release(e.timeStamp);
      }
    };
    const blur = () => api.release();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [opts.enabled, api]);

  // Wird die Taste abgeschaltet oder der Modus gewechselt, verfällt das offene Zeichen.
  useEffect(() => {
    if (!opts.enabled) {
      api.abort();
      bump(0);
    }
  }, [opts.enabled, api]);
  useEffect(() => {
    api.abort();
    bump(0);
  }, [s.keyMode, api]);
  useEffect(() => () => api.abort(), [api]);

  return {
    enabled: opts.enabled,
    mode: s.keyMode,
    seq: st.seq,
    down: st.down,
    pressStart: st.pressStart,
    gapStart: st.down ? 0 : st.gapStart,
    paddle: st.paddle,
    timing,
    tape: st.tape,
    handlers: api.handlers,
    ditHandlers: api.ditHandlers,
    dahHandlers: api.dahHandlers,
    reset: api.reset,
  };
}
