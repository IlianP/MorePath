/**
 * Ring-Layout des Morse-Baums.
 *
 * Die Antenne sitzt in der Mitte. Erstes Zeichen: Punkt nach links, Strich nach rechts.
 * Jedes weitere Zeichen: Punkt nach oben, Strich nach unten. Der Ring ist die Anzahl der Zeichen.
 * Dadurch liegen sich Spiegelbilder (Punkt und Strich getauscht) genau gegenüber.
 */

export const VIEW = 360;
export const CENTER = VIEW / 2;
export const RING_R = [0, 42, 84, 124, 160];

export interface Pos {
  x: number;
  y: number;
  /** Winkel in Grad, im Uhrzeigersinn ab 12 Uhr */
  angle: number;
  r: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

function polar(r: number, angle: number): { x: number; y: number } {
  return { x: CENTER + r * Math.sin(rad(angle)), y: CENTER - r * Math.cos(rad(angle)) };
}

export function nodePos(code: string): Pos {
  if (code === '') return { x: CENTER, y: CENTER, angle: 0, r: 0 };
  let lo = 0;
  let hi = 180;
  for (const s of code.slice(1)) {
    const mid = (lo + hi) / 2;
    if (s === '.') hi = mid;
    else lo = mid;
  }
  const fromTop = (lo + hi) / 2;
  const angle = code[0] === '-' ? fromTop : 360 - fromTop;
  const r = RING_R[code.length];
  return { ...polar(r, angle), angle, r };
}

const f = (n: number) => n.toFixed(2);

/** Leitung vom Elternknoten zum Knoten: radial hinaus, auf halbem Weg ein Bogen, radial zum Ziel. */
export function edgePath(code: string): string {
  const child = nodePos(code);
  const parent = nodePos(code.slice(0, -1));
  if (code.length === 1) return `M${f(parent.x)} ${f(parent.y)}L${f(child.x)} ${f(child.y)}`;
  const rm = (parent.r + child.r) / 2;
  const a = polar(rm, parent.angle);
  const b = polar(rm, child.angle);
  const sweep = child.angle > parent.angle ? 1 : 0;
  return `M${f(parent.x)} ${f(parent.y)}L${f(a.x)} ${f(a.y)}A${f(rm)} ${f(rm)} 0 0 ${sweep} ${f(b.x)} ${f(b.y)}L${f(child.x)} ${f(child.y)}`;
}
