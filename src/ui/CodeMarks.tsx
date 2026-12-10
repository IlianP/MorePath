/** Morsezeichen als Formen: Kreis = Punkt (dit), Balken = Strich (dah). Nie als Textzeichen. */

export interface CodeMarksProps {
  /** Code aus '.' und '-' */
  code: string;
  size?: 's' | 'm' | 'l';
  /** Index des gerade klingenden Zeichens; alle späteren werden blasser dargestellt. */
  active?: number;
  class?: string;
}

export function spoken(code: string): string {
  return code
    .split('')
    .map((s) => (s === '-' ? 'dah' : 'dit'))
    .join(' ');
}

export function CodeMarks({ code, size = 'm', active, class: cls }: CodeMarksProps) {
  const syms = code.split('').filter((s) => s === '.' || s === '-');
  return (
    <span class={`cm cm-${size}${syms.length ? '' : ' cm-empty'}${cls ? ' ' + cls : ''}`} role="img" aria-label={spoken(code)}>
      {syms.map((s, i) => (
        <span
          key={i}
          class={`${s === '-' ? 'cm-dah' : 'cm-dit'}${active === i ? ' cm-on' : ''}${active !== undefined && i > active ? ' cm-wait' : ''}`}
        />
      ))}
    </span>
  );
}
