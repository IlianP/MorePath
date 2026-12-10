/** Tonerzeugung (Sinuston mit weichen Flanken, wie der Mithörton eines Funkgeräts) und taktgenaue Wiedergabe. */

import type { Sym, Token } from './morse';
import { buildTimeline, type Pace } from './timing';

const RAMP = 0.005;

class Engine {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private playGain: GainNode | null = null;
  private keyGain: GainNode | null = null;
  private master: GainNode | null = null;
  private freq = 620;
  private volume = 0.8;

  /** Muss aus einer Nutzeraktion heraus aufgerufen werden (Autoplay-Regeln der Browser). */
  wake(): void {
    try {
      if (!this.ctx) {
        const Ctor: typeof AudioContext | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        // iOS: Ton auch bei stummgeschaltetem Klingelschalter abspielen.
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (session) session.type = 'playback';
        const ctx = new Ctor({ latencyHint: 'interactive' });
        const master = ctx.createGain();
        master.gain.value = this.level();
        master.connect(ctx.destination);
        const playGain = ctx.createGain();
        const keyGain = ctx.createGain();
        playGain.gain.value = 0;
        keyGain.gain.value = 0;
        playGain.connect(master);
        keyGain.connect(master);
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = this.freq;
        osc.connect(playGain);
        osc.connect(keyGain);
        osc.start();
        Object.assign(this, { ctx, osc, playGain, keyGain, master });
      }
      if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  private level(): number {
    return 0.35 * this.volume * this.volume;
  }

  private running(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Wartet kurz, bis der Ton läuft (Safari startet ihn erst nach resume()). */
  ready(): Promise<void> {
    this.wake();
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'running') return Promise.resolve();
    return Promise.race([ctx.resume().catch(() => undefined), new Promise<void>((r) => setTimeout(r, 400))]);
  }

  /**
   * Uhr in Sekunden samt Verzögerung bis zum Lautsprecher. Läuft kein Ton, dient die Systemuhr,
   * damit Karte und Übungen trotzdem funktionieren.
   */
  clock(): { now: () => number; latency: number; audible: boolean } {
    if (!this.running()) return { now: () => performance.now() / 1000, latency: 0, audible: false };
    const ctx = this.ctx as AudioContext & { outputLatency?: number };
    const latency = Math.min(0.25, (ctx.outputLatency || 0) + (ctx.baseLatency || 0));
    return { now: () => ctx.currentTime, latency, audible: true };
  }

  setFreq(freq: number): void {
    this.freq = freq;
    if (this.osc && this.ctx) this.osc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.01);
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.01);
  }

  scheduleTone(start: number, dur: number): void {
    if (!this.playGain) return;
    const g = this.playGain.gain;
    g.setValueAtTime(0, start);
    g.linearRampToValueAtTime(1, start + RAMP);
    g.setValueAtTime(1, Math.max(start + RAMP, start + dur - RAMP));
    g.linearRampToValueAtTime(0, start + dur);
  }

  cancelScheduled(): void {
    if (!this.ctx || !this.playGain) return;
    const t = this.ctx.currentTime;
    this.playGain.gain.cancelScheduledValues(t);
    this.playGain.gain.setTargetAtTime(0, t, 0.004);
  }

  private held = false;

  /** Ton der eigenen Taste an. */
  keyDown(): void {
    this.held = true;
    const on = () => {
      if (!this.held || !this.running() || !this.keyGain) return;
      const t = this.ctx!.currentTime;
      this.keyGain.gain.cancelScheduledValues(t);
      this.keyGain.gain.setTargetAtTime(1, t, 0.003);
    };
    if (this.running()) on();
    else void this.ready().then(on);
  }

  keyUp(): void {
    this.held = false;
    if (!this.ctx || !this.keyGain) return;
    const t = this.ctx.currentTime;
    this.keyGain.gain.cancelScheduledValues(t);
    this.keyGain.gain.setTargetAtTime(0, t, 0.003);
  }

  /** Kurzer Ton fester Länge (für die Zwei-Tasten-Eingabe). */
  blip(dur: number): void {
    void this.ready().then(() => {
      if (!this.running() || !this.keyGain) return;
      const t = this.ctx!.currentTime + 0.005;
      const g = this.keyGain.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(1, t + RAMP);
      g.setValueAtTime(1, t + dur - RAMP);
      g.linearRampToValueAtTime(0, t + dur);
    });
  }
}

export const audio = new Engine();

export interface PlayHandlers {
  /** Ein Punkt oder Strich beginnt zu klingen. */
  onTone?: (token: number, index: number, sym: Sym, dur: number) => void;
  onToneEnd?: (token: number, index: number) => void;
  onChar?: (token: number) => void;
  /** Der letzte Ton eines Zeichens ist verklungen. */
  onCharEnd?: (token: number) => void;
  onDone?: () => void;
  /** Die Wiedergabe wurde vorzeitig angehalten (auch durch eine neue Wiedergabe an anderer Stelle). */
  onStop?: () => void;
  vibrate?: boolean;
}

let stopCurrent: (() => void) | null = null;

/** Hält die laufende Wiedergabe an. */
export function stopPlayback(): void {
  stopCurrent?.();
}

/** Spielt Zeichen ab und meldet jeden Ton taktgenau, damit die Karte mitleuchten kann. Gibt eine Stopp-Funktion zurück. */
export function playTokens(tokens: Token[], p: Pace, h: PlayHandlers = {}): () => void {
  stopPlayback();
  const tl = buildTimeline(tokens, p);

  type Ev = { t: number; run: () => void };
  const evs: Ev[] = [];
  for (const c of tl.chars) {
    evs.push({ t: c.start, run: () => h.onChar?.(c.token) });
    evs.push({ t: c.end, run: () => h.onCharEnd?.(c.token) });
    if (h.vibrate && 'vibrate' in navigator) {
      const pattern: number[] = [];
      const own = tl.tones.filter((x) => x.token === c.token);
      own.forEach((x, i) => {
        pattern.push(Math.round(x.dur * 1000));
        if (i < own.length - 1) pattern.push(Math.round((own[i + 1].start - x.start - x.dur) * 1000));
      });
      evs.push({ t: c.start, run: () => navigator.vibrate(pattern) });
    }
  }
  for (const tone of tl.tones) {
    evs.push({ t: tone.start, run: () => h.onTone?.(tone.token, tone.index, tone.sym, tone.dur) });
    evs.push({ t: tone.start + tone.dur, run: () => h.onToneEnd?.(tone.token, tone.index) });
  }
  evs.sort((a, b) => a.t - b.t);

  let i = 0;
  let raf = 0;
  let timer = 0;
  let stopped = false;
  let clock = audio.clock();
  let t0 = 0;
  const step = () => {
    cancelAnimationFrame(raf);
    if (stopped) return;
    const t = clock.now() - clock.latency - t0;
    while (i < evs.length && evs[i].t <= t) evs[i++].run();
    if (i >= evs.length) {
      finish(true);
      return;
    }
    raf = requestAnimationFrame(step);
  };
  const finish = (natural: boolean) => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    clearInterval(timer);
    if (stopCurrent === stop) stopCurrent = null;
    if (natural) {
      h.onDone?.();
    } else {
      audio.cancelScheduled();
      if (h.vibrate && 'vibrate' in navigator) navigator.vibrate(0);
      h.onStop?.();
    }
  };
  const stop = () => finish(false);
  stopCurrent = stop;
  void audio.ready().then(() => {
    if (stopped) return;
    clock = audio.clock();
    t0 = clock.now() + 0.08;
    if (clock.audible) for (const tone of tl.tones) audio.scheduleTone(t0 + tone.start, tone.dur);
    raf = requestAnimationFrame(step);
    // Im Hintergrund pausiert requestAnimationFrame; der Timer sorgt dafür, dass die Wiedergabe trotzdem endet.
    timer = window.setInterval(() => {
      if (document.hidden) step();
    }, 250);
  });
  return stop;
}
