import { beforeEach, describe, expect, it } from 'vitest';
import { CODE, DIGITS, LETTERS, PUNCT, UMLAUTS, tokenize } from '../src/core/morse';
import {
  BASICS_PAGES, LESSONS, allChars, buildLesson, buildPractice, candidateWords, charsUpTo, lessonById, lessonWords,
  lessonsFor, nextLesson, practiceWords, seededRng, splitChars, stepChars, type Step,
} from '../src/core/course';
import { DIGIT_WORDS, PUNCT_WORDS, UMLAUT_WORDS, WORDS } from '../src/core/words';
import { completeLesson, emptyProgress, progress, recordAnswer, resetProgress } from '../src/core/store';

const LANGS = ['de', 'en'] as const;

beforeEach(() => resetProgress());

describe('Wortlisten', () => {
  it('haben je Sprache mindestens 260 Wörter aus A–Z mit 2 bis 7 Buchstaben, ohne Dubletten', () => {
    for (const lang of LANGS) {
      const words = WORDS[lang];
      expect(words.length).toBeGreaterThanOrEqual(260);
      expect(new Set(words).size).toBe(words.length);
      for (const w of words) expect(w, `${lang} ${w}`).toMatch(/^[A-Z]{2,7}$/);
    }
  });

  it('enthalten die Themenwörter', () => {
    const de = 'ANTENNE MORSE RADIO TON TASTE SENDER SENDEN FUNK FUNKEN PUNKT STRICH SIGNAL WELLE DRAHT CODE PFAD WEG KURZ LANG PAUSE ZEIT HALLO HILFE';
    const en = 'ANTENNA MORSE RADIO TONE DOT DASH SIGNAL WIRE CODE PATH WAVE SOUND HELLO HELP SHORT LONG';
    for (const w of de.split(' ')) expect(WORDS.de, w).toContain(w);
    for (const w of en.split(' ')) expect(WORDS.en, w).toContain(w);
  });

  it('Umlautwörter nutzen Umlaute, aber nie die Folge CH', () => {
    expect(UMLAUT_WORDS.length).toBeGreaterThanOrEqual(20);
    for (const w of UMLAUT_WORDS) {
      expect(w, w).toMatch(/^[A-ZÄÖÜ]{2,7}$/);
      expect(w, w).toMatch(/[ÄÖÜ]/);
      expect(w.includes('CH'), w).toBe(false);
    }
  });

  it('Zahlen und Satzzeichenwörter sind morsbar', () => {
    for (const w of ['73', '88', '112', '911', '1844', '1912', '2026', '42', '007', '360']) expect(DIGIT_WORDS).toContain(w);
    for (const w of DIGIT_WORDS) expect(w).toMatch(/^[0-9]{2,5}$/);
    for (const lang of LANGS)
      for (const w of PUNCT_WORDS[lang]) {
        expect(w, w).toMatch(/^[A-Z]{2,6}[.,?]$/);
      }
  });

  it('jedes Wort ist vollständig morsbar', () => {
    for (const lang of LANGS)
      for (const w of [...WORDS[lang], ...DIGIT_WORDS, ...PUNCT_WORDS[lang], ...UMLAUT_WORDS])
        for (const t of tokenize(w, 'de')) expect(t.code, w).toBeTruthy();
  });
});

describe('Kurs', () => {
  it('hat die Lektionen in der vorgesehenen Reihenfolge', () => {
    expect(lessonsFor('de').map((l) => l.id)).toEqual(
      ['basics', 'et', 'an', 'im', 'sr', 'od', 'uk', 'gw', 'hl', 'fp', 'bv', 'cj', 'zy', 'xq', 'd15', 'd60', 'punct', 'uml'],
    );
    expect(lessonsFor('en').map((l) => l.id)).toEqual(lessonsFor('de').map((l) => l.id).filter((id) => id !== 'uml'));
    expect(lessonById('od')?.chars).toEqual(['O', 'D']);
    expect(lessonById('nope')).toBeNull();
  });

  it('führt jedes Zeichen genau einmal ein', () => {
    const de = allChars('de');
    expect(new Set(de).size).toBe(de.length);
    expect([...de].sort()).toEqual(Object.keys(CODE).sort());
    const en = allChars('en');
    expect([...en].sort()).toEqual([...Object.keys(LETTERS), ...Object.keys(DIGITS), ...Object.keys(PUNCT)].sort());
    for (const ch of Object.keys(UMLAUTS)) expect(en).not.toContain(ch);
  });

  it('führt Buchstaben nie vor ihrem Elternknoten im Baum ein (bis auf bewusste Ausnahmen)', () => {
    const order = allChars('de');
    const byCode = new Map(Object.entries({ ...LETTERS, ...UMLAUTS }).map(([ch, c]) => [c, ch]));
    for (const ch of Object.keys(LETTERS)) {
      const parent = byCode.get(LETTERS[ch].slice(0, -1));
      if (parent) expect(order.indexOf(parent), `${parent} vor ${ch}`).toBeLessThan(order.indexOf(ch));
    }
  });

  it('charsUpTo wächst mit jeder Lektion', () => {
    expect(charsUpTo('basics')).toEqual([]);
    expect(charsUpTo('an')).toEqual(['E', 'T', 'A', 'N']);
    expect(charsUpTo('xq').slice().sort()).toEqual(Object.keys(LETTERS).sort());
    expect(charsUpTo('nope')).toEqual([]);
  });

  it('hat für jede Lektion Titel und Merksatz in beiden Sprachen', () => {
    for (const l of LESSONS) {
      for (const pair of [l.title, l.insight]) {
        expect(pair).toHaveLength(2);
        for (const s of pair) expect(s.trim().length).toBeGreaterThan(3);
      }
      for (const s of l.insight) expect(s, l.id).not.toMatch(/[.\-]{2,}|→/);
    }
  });

  it('Abschlusswörter nutzen nur gelernte Zeichen und (außer bei Satzzeichen) ein neues', () => {
    for (const l of LESSONS) {
      if (l.kind === 'basics') {
        expect(l.finale).toBeNull();
        continue;
      }
      const allowed = new Set(charsUpTo(l.id));
      for (const word of l.finale!) {
        const cs = splitChars(word);
        for (const c of cs) expect(allowed.has(c), `${l.id}: ${c} in ${word}`).toBe(true);
        if (l.kind !== 'punct') expect(cs.some((c) => l.chars.includes(c)), `${l.id}: ${word}`).toBe(true);
      }
    }
    expect(lessonById('an')!.finale).toEqual(['ANTENNE', 'ANTENNA']);
    expect(lessonById('od')!.finale).toEqual(['MORSE', 'MORSE']);
    expect(lessonById('hl')!.finale).toEqual(['HALLO', 'HELLO']);
  });

  it('MORSE und RADIO sind nach der Lektion OD sendbar', () => {
    const allowed = new Set(charsUpTo('od'));
    for (const w of ['MORSE', 'RADIO']) for (const c of w) expect(allowed.has(c), c).toBe(true);
  });

  it('jede Lektion hat genug Wörter mit einem neuen Zeichen', () => {
    for (const lang of LANGS)
      for (const l of lessonsFor(lang)) {
        if (l.kind === 'basics') {
          expect(candidateWords(l.id, lang)).toEqual([]);
          continue;
        }
        const { words, fresh } = lessonWords(l.id, lang);
        const allowed = new Set(charsUpTo(l.id));
        for (const w of words) for (const c of splitChars(w)) expect(allowed.has(c), `${l.id} ${w}`).toBe(true);
        for (const w of words.slice(0, fresh)) expect(splitChars(w).some((c) => l.chars.includes(c)), w).toBe(true);
        if (l.id === 'et') expect(words.length).toBeGreaterThanOrEqual(1);
        else expect(fresh, `${lang} ${l.id}: ${words.slice(0, fresh).join(' ')}`).toBeGreaterThanOrEqual(5);
      }
  });

  it('frühe Lektionen haben genug kurze Wörter', () => {
    for (const lang of LANGS)
      for (const id of ['an', 'im', 'sr', 'od', 'uk', 'gw']) {
        const { words, fresh } = lessonWords(id, lang);
        const short = words.slice(0, fresh).filter((w) => w.length <= 5);
        expect(short.length, `${lang} ${id}`).toBeGreaterThanOrEqual(4);
      }
  });

  it('die Einführung besteht aus den vier Mitmach-Seiten', () => {
    expect(buildLesson('basics', 'de')).toEqual(BASICS_PAGES.map((id) => ({ kind: 'info', id })));
    expect(BASICS_PAGES).toEqual(['sos', 'ditdah', 'route', 'gap']);
  });

  it('baut für jede Lektion gültige Schritte', () => {
    for (const lang of LANGS)
      for (const l of lessonsFor(lang)) {
        if (l.kind === 'basics') continue;
        for (let seed = 1; seed <= 25; seed++) {
          const steps = buildLesson(l.id, lang, seededRng(seed * 7919));
          const tag = `${lang} ${l.id} #${seed}`;
          const allowed = new Set(charsUpTo(l.id));
          for (const s of steps) for (const c of stepChars(s)) {
            expect(allowed.has(c), `${tag}: ${c}`).toBe(true);
            expect(CODE[c], `${tag}: ${c}`).toBeTruthy();
          }
          // Zuerst die Einführungen, genau eine je neuem Zeichen.
          expect(steps.slice(0, l.chars.length)).toEqual(l.chars.map((ch) => ({ kind: 'intro', ch })));
          expect(steps.filter((s) => s.kind === 'intro')).toHaveLength(l.chars.length);
          const drills = steps.filter((s): s is Extract<Step, { kind: 'rx' | 'tx' }> => s.kind === 'rx' || s.kind === 'tx');
          const of = (kind: string, unit: string) => drills.filter((s) => s.kind === kind && s.unit === unit);
          expect(of('rx', 'char').length, tag).toBeGreaterThanOrEqual(6);
          expect(of('tx', 'char').length, tag).toBeGreaterThanOrEqual(5);
          for (const ch of l.chars) {
            expect(of('rx', 'char').some((s) => s.text === ch), `${tag}: rx ${ch}`).toBe(true);
            expect(of('tx', 'char').some((s) => s.text === ch), `${tag}: tx ${ch}`).toBe(true);
          }
          for (const s of drills.filter((d) => d.unit === 'char')) expect(!!s.isNew, tag).toBe(l.chars.includes(s.text));
          if (l.id !== 'et') expect(of('rx', 'word'), tag).toHaveLength(2);
          else expect(of('rx', 'word').length).toBeGreaterThanOrEqual(1);
          const txWords = of('tx', 'word');
          expect(txWords.length, tag).toBeGreaterThanOrEqual(1);
          expect(txWords.length, tag).toBeLessThanOrEqual(2);
          const last = steps[steps.length - 1];
          expect(last, tag).toEqual({ kind: 'tx', unit: 'word', text: l.finale![lang === 'de' ? 0 : 1], finale: true });
          expect(drills.filter((s) => s.finale)).toHaveLength(1);
          const texts = drills.filter((s) => s.unit === 'word').map((s) => s.text);
          if (l.id !== 'et') expect(new Set(texts).size, `${tag}: ${texts}`).toBe(texts.length);
          expect(steps.length, tag).toBeLessThanOrEqual(26);
          // CH kommt nur als Einzelzeichen vor.
          for (const s of drills.filter((d) => d.unit === 'word')) expect(s.text.includes('CH') && l.id === 'uml', tag).toBe(false);
        }
      }
  });

  it('mischt etwa 70 % neue Zeichen mit Wiederholung', () => {
    let fresh = 0;
    let total = 0;
    for (let seed = 1; seed <= 200; seed++)
      for (const s of buildLesson('hl', 'de', seededRng(seed))) {
        if (s.kind !== 'rx' && s.kind !== 'tx') continue;
        if (s.unit !== 'char') continue;
        total++;
        if (s.isNew) fresh++;
      }
    expect(fresh / total).toBeGreaterThan(0.68);
    expect(fresh / total).toBeLessThan(0.86);
  });

  it('fragt nie dreimal hintereinander dasselbe Zeichen ab', () => {
    for (const id of ['et', 'an', 'hl', 'd15', 'uml'])
      for (let seed = 1; seed <= 60; seed++) {
        const steps = buildLesson(id, 'de', seededRng(seed * 31));
        for (const kind of ['rx', 'tx']) {
          const seq = steps.filter((s) => s.kind === kind && 'unit' in s && s.unit === 'char').map((s) => stepChars(s)[0]);
          for (let i = 2; i < seq.length; i++) expect(seq[i] === seq[i - 1] && seq[i] === seq[i - 2], `${id} #${seed} ${seq}`).toBe(false);
        }
      }
  });

  it('gibt die Umlaut-Lektion nur auf Deutsch aus', () => {
    expect(buildLesson('uml', 'en')).toEqual([]);
    expect(buildLesson('uml', 'de', seededRng(1)).length).toBeGreaterThan(10);
    expect(buildLesson('nope', 'de')).toEqual([]);
  });

  it('nextLesson nennt die erste offene Lektion', () => {
    expect(nextLesson(emptyProgress(), 'de')?.id).toBe('basics');
    completeLesson('basics', 1);
    completeLesson('et', 1);
    expect(nextLesson(progress.value, 'en')?.id).toBe('an');
    for (const l of lessonsFor('en')) completeLesson(l.id, 1);
    expect(nextLesson(progress.value, 'en')).toBeNull();
    expect(nextLesson(progress.value, 'de')?.id).toBe('uml');
  });
});

describe('Freies Training', () => {
  it('liefert Zeichen aus dem Vorrat ohne direkte Wiederholung', () => {
    const pool = ['E', 'T', 'A', 'N'];
    const steps = buildPractice({ dir: 'rx', unit: 'char', pool, lang: 'en', count: 20, rng: seededRng(3) });
    expect(steps).toHaveLength(20);
    steps.forEach((s, i) => {
      expect(s).toMatchObject({ kind: 'rx', unit: 'char' });
      if (s.kind === 'rx') expect(pool).toContain(s.text);
      if (i) expect(stepChars(s)).not.toEqual(stepChars(steps[i - 1]));
    });
  });

  it('liefert Wörter, die nur Zeichen aus dem Vorrat nutzen', () => {
    const pool = charsUpTo('sr');
    const steps = buildPractice({ dir: 'tx', unit: 'word', pool, lang: 'de', count: 10, rng: seededRng(5) });
    expect(steps).toHaveLength(10);
    const texts = steps.map((s) => (s.kind === 'tx' ? s.text : ''));
    expect(new Set(texts).size).toBe(10);
    for (const s of steps) {
      expect(s).toMatchObject({ kind: 'tx', unit: 'word' });
      for (const c of stepChars(s)) expect(pool).toContain(c);
    }
  });

  it('weicht ohne passende Wörter auf Zeichen aus', () => {
    const steps = buildPractice({ dir: 'rx', unit: 'word', pool: ['E', 'T'], lang: 'en', count: 10, rng: seededRng(1) });
    expect(steps).toHaveLength(10);
    for (const s of steps) expect(s).toMatchObject({ kind: 'rx', unit: 'char' });
  });

  it('kommt mit leerem Vorrat, Einzelzeichen und fremden Zeichen zurecht', () => {
    expect(buildPractice({ dir: 'rx', unit: 'char', pool: [], lang: 'de', count: 10 })).toEqual([]);
    expect(buildPractice({ dir: 'rx', unit: 'char', pool: ['E'], lang: 'de', count: 3 })).toHaveLength(3);
    const en = buildPractice({ dir: 'rx', unit: 'char', pool: ['Ä', 'CH', '#'], lang: 'en', count: 3 });
    expect(en).toEqual([]);
    const all = practiceWords(allChars('en'), 'en');
    expect(all).toContain('1844');
    expect(all).toContain('HELLO,');
    expect(all).not.toContain('GLÜCK');
    expect(practiceWords(allChars('de'), 'de')).toContain('GLÜCK');
  });

  it('bevorzugt unsichere Zeichen', () => {
    for (let i = 0; i < 12; i++) {
      recordAnswer('E', 'rx', true);
      recordAnswer('E', 'tx', true);
    }
    const steps = buildPractice({ dir: 'rx', unit: 'char', pool: ['E', 'T', 'A'], lang: 'en', count: 600, rng: seededRng(11) });
    const n = (ch: string) => steps.filter((s) => s.kind === 'rx' && s.text === ch).length;
    expect(n('T')).toBeGreaterThan(n('E') * 1.5);
    expect(n('A')).toBeGreaterThan(n('E') * 1.5);
  });
});
