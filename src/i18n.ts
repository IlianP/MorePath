/** Zweisprachige Texte: jedes Modul hält seine eigenen Texte als [Deutsch, Englisch]. */

import type { Lang } from './core/morse';
import { settings } from './core/store';

export type Vars = Record<string, string | number>;

/** Liest die Sprache aus dem Signal; Komponenten rendern beim Umschalten dadurch neu. */
export function lang(): Lang {
  return settings.value.lang;
}

/** Wählt aus einem [Deutsch, Englisch]-Paar den Text der aktuellen Sprache. */
export function pick(pair: readonly [string, string]): string {
  return pair[lang() === 'de' ? 0 : 1];
}

/**
 * const tr = strings({ start: ['Kurs starten', 'Start course'], n: ['{n} Zeichen', '{n} characters'] });
 * tr('start'), tr('n', { n: 3 })
 */
export function strings<K extends string>(dict: Record<K, readonly [string, string]>): (key: K, vars?: Vars) => string {
  return (key, vars) => {
    const text = pick(dict[key]);
    if (!vars) return text;
    return text.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));
  };
}

/** Zahl in der Schreibweise der Sprache (1,6 bzw. 1.6). */
export function num(value: number, digits = 0): string {
  const s = value.toFixed(digits);
  return lang() === 'de' ? s.replace('.', ',') : s;
}
