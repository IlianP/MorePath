/** Anbindung an die Spracherkennung und Sprachausgabe des Browsers sowie das Wachhalten des Bildschirms. */

import type { Lang } from './morse';

interface RecEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}
interface Rec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  phrases?: unknown[];
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecCtor = new () => Rec;

function recCtor(): RecCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function recognitionSupported(): boolean {
  return typeof window !== 'undefined' && recCtor() !== null;
}

export function speechOutputSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export interface Heard {
  /** Hörvarianten, wahrscheinlichste zuerst; leer, wenn nichts zu verstehen war */
  alts: string[];
  /** Fehlercode des Browsers („not-allowed“, „network“ …), sonst leer. Stille ist kein Fehler. */
  error?: string;
  /** true: Erkennung lief auf dem Gerät, false: über den Dienst des Browsers */
  local?: boolean;
}

export interface Listening {
  promise: Promise<Heard>;
  cancel: () => void;
}

const BCP47: Record<Lang, string> = { de: 'de-DE', en: 'en-US' };

interface RecStatic {
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string>;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<unknown>;
}

/** Sprachen, für die die Erkennung auf dem Gerät nicht funktioniert hat (dann nur noch online). */
const localOff = new Set<Lang>();

/**
 * Erkennung direkt auf dem Gerät (schneller, ohne Internet), wenn das Sprachpaket da ist. Fehlt es, wird es
 * im Hintergrund geladen und diesmal online erkannt; das Mikrofon wartet nie darauf.
 * Hilfswörter („Anton“, „nochmal“) gibt es nur mit lokaler Erkennung: die Online-Erkennung weist sie ab.
 */
async function prepareLocal(Ctor: RecCtor, rec: Rec, lang: Lang, hints: [string, number][]): Promise<boolean> {
  if (localOff.has(lang)) return false;
  try {
    const S = Ctor as unknown as RecStatic;
    if (typeof S.available !== 'function' || !('processLocally' in rec)) return false;
    const opt = { langs: [BCP47[lang]], processLocally: true };
    const state = await S.available(opt);
    if ((state === 'downloadable' || state === 'downloading') && typeof S.install === 'function') {
      void Promise.resolve(S.install(opt)).catch(() => undefined);
    }
    if (state !== 'available') return false;
    rec.processLocally = true;
    const Phrase = (window as unknown as { SpeechRecognitionPhrase?: new (p: string, b: number) => unknown }).SpeechRecognitionPhrase;
    if (Phrase && 'phrases' in rec && hints.length) rec.phrases = hints.map(([p, b]) => new Phrase(p, b));
    return true;
  } catch {
    return false;
  }
}

/** Hört einmal zu, bis zu einer Antwort oder bis timeoutMs vergangen sind. */
export function listen(lang: Lang, timeoutMs = 7000, hints: [string, number][] = []): Listening {
  let cancelled = false;
  let current: Rec | null = null;

  const attempt = (tryLocal: boolean) =>
    new Promise<Heard & { localFailed?: boolean }>((resolve) => {
      const Ctor = recCtor();
      if (!Ctor) {
        resolve({ alts: [], error: 'unsupported' });
        return;
      }
      let alts: string[] = [];
      let error: string | undefined;
      let usedLocal = false;
      let done = false;
      let timer = 0;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        if (cancelled) return resolve({ alts: [] });
        // Fehler der lokalen Erkennung, bevor etwas gehört wurde: einmal online wiederholen.
        const localFailed =
          usedLocal && !alts.length && (error === 'language-not-supported' || error === 'service-not-allowed' || error === 'phrases-not-supported');
        if (localFailed) localOff.add(lang);
        resolve({ alts, error: localFailed ? undefined : error, localFailed, local: usedLocal });
      };
      void (async () => {
        try {
          const rec = new Ctor();
          current = rec;
          rec.lang = BCP47[lang];
          rec.continuous = false;
          rec.interimResults = false;
          rec.maxAlternatives = 4;
          if (tryLocal) usedLocal = await prepareLocal(Ctor, rec, lang, hints);
          if (cancelled) return finish();
          rec.onresult = (e) => {
            const last = e.results[e.results.length - 1];
            if (!last) return;
            alts = Array.from({ length: last.length }, (_, i) => (last[i]?.transcript ?? '').trim()).filter(Boolean);
          };
          rec.onerror = (e) => {
            if (e.error !== 'no-speech' && e.error !== 'aborted') error = e.error;
          };
          rec.onend = finish;
          rec.start();
          timer = window.setTimeout(() => {
            try {
              rec.stop();
            } catch {
              finish();
            }
            // Manche Browser melden das Ende nach stop() nicht; dann endet das Zuhören hier.
            timer = window.setTimeout(finish, 1500);
          }, timeoutMs);
        } catch {
          error = 'start-failed';
          finish();
        }
      })();
    });

  const promise = (async () => {
    let r = await attempt(true);
    if (r.localFailed && !cancelled) r = await attempt(false);
    return { alts: r.alts, error: r.error } as Heard;
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      try {
        current?.abort();
      } catch {
        /* schon beendet */
      }
    },
  };
}

export interface Speaking {
  promise: Promise<void>;
  cancel: () => void;
}

/** Liest einen Text vor. Endet auch, wenn der Browser das Ende nicht meldet. */
export function speak(text: string, lang: Lang): Speaking {
  let cancelled = false;
  let finishNow: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    if (!speechOutputSupported()) {
      resolve();
      return;
    }
    let done = false;
    let timer = 0;
    finishNow = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve();
    };
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = BCP47[lang];
      u.rate = 0.95;
      u.onend = finishNow;
      u.onerror = finishNow;
      // Chrome meldet das Ende bei manchen Stimmen nicht: Zeitgrenze nach Länge des Textes.
      timer = window.setTimeout(finishNow, 2500 + text.length * 110);
      if (!cancelled) synth.speak(u);
      else finishNow();
    } catch {
      finishNow();
    }
  });
  return {
    promise,
    cancel: () => {
      cancelled = true;
      try {
        if (speechOutputSupported()) window.speechSynthesis.cancel();
      } catch {
        /* nichts zu stoppen */
      }
      finishNow();
    },
  };
}

interface Sentinel {
  release(): Promise<void>;
  addEventListener(type: 'release', cb: () => void): void;
}

/** Hält den Bildschirm an, solange die Übung läuft (sonst bricht die Spracherkennung bei Sperrung ab). */
export function keepAwake(): () => void {
  let sentinel: Sentinel | null = null;
  let stopped = false;
  const nav = navigator as unknown as { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } };
  const request = async () => {
    if (stopped || !nav.wakeLock) return;
    try {
      sentinel = await nav.wakeLock.request('screen');
    } catch {
      sentinel = null;
    }
  };
  // Die Sperre endet, wenn die Seite verdeckt wird; beim Zurückkommen neu anfordern.
  const onVisible = () => {
    if (document.visibilityState === 'visible') void request();
  };
  document.addEventListener('visibilitychange', onVisible);
  void request();
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', onVisible);
    void sentinel?.release().catch(() => undefined);
  };
}
