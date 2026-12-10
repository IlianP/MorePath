/**
 * Merkwörter. Jede Silbe steht für ein Zeichen des Codes.
 * Deutsch: Silben mit O (oder Ö) sind Striche, alle anderen Punkte.
 * Englisch: betonte, GROSS geschriebene Silben sind Striche.
 */

import type { Lang } from './morse';

const DE: Record<string, string> = {
  A: 'A-tom',
  B: 'Boh-nen-sup-pe',
  C: 'Co-burg-Go-tha',
  D: 'Dro-ge-rie',
  E: 'Eis',
  F: 'Fens-ter-bo-gen',
  G: 'Groß-mo-gul',
  H: 'Hüh-ner-au-ge',
  I: 'In-sel',
  J: 'Jagd-mo-tor-boot',
  K: 'Kom-man-do',
  L: 'Li-mo-na-de',
  M: 'Mo-tor',
  N: 'Nor-den',
  O: 'O-por-to',
  P: 'Phi-lo-so-phie',
  Q: 'Quo-ko-ri-ko',
  R: 'Ra-mo-na',
  S: 'Sau-se-wind',
  T: 'Ton',
  U: 'U-ni-form',
  V: 'Ven-ti-la-tor',
  W: 'Wind-mo-tor',
  X: 'Xo-chi-mil-co',
  Y: 'Yo-shi-mo-to',
  Z: 'Zo-ro-as-ter',
  Ä: 'Ä-sop-ist-tot',
  Ö: 'Ö-ko-no-mie',
  Ü: 'Ü-ber-holt-schon',
  CH: 'Chor-probt-So-lo',
};

const EN: Record<string, string> = {
  A: 'a-PART',
  B: 'BOB-is-the-man',
  C: 'CO-ca-CO-la',
  D: 'DOG-did-it',
  E: 'eh',
  F: 'fetch-a-FIRE-man',
  G: 'GOOD-GRA-vy',
  H: 'hip-pi-ty-hop',
  I: 'is-it',
  J: "ju-LY'S-HOT-SUN",
  K: 'KAN-ga-ROO',
  L: 'los-AN-ge-les',
  M: 'MA-MA',
  N: 'NA-vy',
  O: 'OH-OH-OH',
  P: 'pe-TITE-PRIN-cess',
  Q: 'GOD-SAVE-the-QUEEN',
  R: 'ro-TA-tion',
  S: 'sip-sip-sip',
  T: 'TEA',
  U: 'u-ni-FORM',
  V: 'vic-to-ry-VEE',
  W: 'a-WHITE-WHALE',
  X: 'X-marks-the-SPOT',
  Y: 'YEL-low-YO-YO',
  Z: 'ZINC-ZOO-kee-per',
};

export const MNEMONICS: Record<Lang, Record<string, string>> = { de: DE, en: EN };

/** Silben des Merkworts, in der Reihenfolge der Zeichen des Codes. */
export function mnemonic(ch: string, lang: Lang): string[] | null {
  const word = MNEMONICS[lang][ch];
  return word ? word.split('-') : null;
}
