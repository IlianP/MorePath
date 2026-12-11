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

/**
 * Merkwörter von innen nach außen (nur Deutsch): Sie beginnen dort, wo der Weg auf der Karte beginnt,
 * also mit E (erstes Zeichen Punkt, nach links) oder mit T (erstes Zeichen Strich, nach rechts).
 * Gleiche Regel wie oben: Silben mit O oder Ö sind Striche. Wo möglich ist die O-Silbe auch die
 * lange, betonte (Ton, Tor), die anderen bleiben leicht.
 */
export const ROUTE_DE: Record<string, string> = {
  E: 'Eis',
  I: 'Ei-mer',
  S: 'E-le-fant',
  H: 'Ei-er-sa-lat',
  A: 'E-cho',
  U: 'E-lek-tron',
  V: 'Ei-er-li-kör',
  F: 'Ei-er-ko-cher',
  R: 'E-po-che',
  L: 'Ein-topf-ge-richt',
  W: 'E-cho-lot',
  P: 'Er-go-no-mie',
  J: 'Ein-mo-tor-boot',
  Ä: 'Er-ho-lungs-ort',
  Ü: 'Ei-sen-ko-loss',
  T: 'Ton',
  N: 'Ton-band',
  D: 'Ton-lei-ter',
  B: 'Ton-band-ge-rät',
  X: 'Ton-stu-di-o',
  K: 'Tro-pen-holz',
  C: 'Tor-ten-bo-den',
  Y: 'Tro-pen-holz-boot',
  M: 'Ton-kopf',
  G: 'Tom-bo-la',
  Z: 'Top-mo-del-le',
  Q: 'Tor-pfos-ten-holz',
  O: 'Ton-mo-tor',
  Ö: 'To-po-lo-gie',
  CH: 'Ton-pro-to-koll',
};

/** Gibt es die Merkwörter von innen nach außen in dieser Sprache? */
export function hasRouteMnemonics(lang: Lang): boolean {
  return lang === 'de';
}

/** Silben des Merkworts, in der Reihenfolge der Zeichen des Codes. route = Merkwörter von innen nach außen. */
export function mnemonic(ch: string, lang: Lang, route = false): string[] | null {
  const word = (route && hasRouteMnemonics(lang) ? ROUTE_DE : MNEMONICS[lang])[ch];
  return word ? word.split('-') : null;
}
