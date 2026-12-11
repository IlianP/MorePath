/** Der Kurs als Strecke: Station für Station vom Inneren des Baums nach außen. */

import { useState } from 'preact/hooks';
import '../styles/course.css';
import { audio } from '../core/audio';
import { buildLesson, charsUpTo, lessonsFor, nextLesson, type Lesson, type Step } from '../core/course';
import { progress, settings } from '../core/store';
import { pick, strings } from '../i18n';
import { Icon } from './kit';
import { CarMode } from './CarMode';
import { CharBadge, LessonRunner, Stars } from './Lesson';

const tr = strings({
  title: ['Kurs', 'Course'],
  lead: [
    'Von der Antenne nach außen, meist zwei Zeichen auf einmal. Jede Lektion dauert drei bis vier Minuten.',
    'From the antenna outwards, usually two characters at a time. Each lesson takes three to four minutes.',
  ],
  count: ['{k} von {n} Lektionen abgeschlossen', '{k} of {n} lessons completed'],
  allDone: [
    'Alle Lektionen abgeschlossen. Unter „Üben“ bleibst du in Form.',
    'All lessons completed. Head to Practice to stay sharp.',
  ],
  start: ['Starten', 'Start'],
  startNamed: ['Lektion {name} starten', 'Start lesson {name}'],
  repeat: ['Wiederholen', 'Repeat'],
  repeatNamed: ['Lektion {name} wiederholen', 'Repeat lesson {name}'],
  car: ['Automodus', 'Car mode'],
  carNamed: ['Lektion {name} im Automodus', 'Lesson {name} in car mode'],
  next: ['Als Nächstes', 'Up next'],
  done: ['abgeschlossen', 'completed'],
  route: ['Lektionen', 'Lessons'],
  newChars: ['Neue Zeichen: {list}', 'New characters: {list}'],
});

interface Run {
  car?: boolean;
  lesson: Lesson;
  steps: Step[];
  n: number;
}

export function CourseScreen() {
  const lang = settings.value.lang;
  const prog = progress.value;
  const lessons = lessonsFor(lang);
  const upNext = nextLesson(prog, lang);
  const doneCount = lessons.filter((l) => prog.lessons[l.id]).length;
  const [run, setRun] = useState<Run | null>(null);

  const start = (lesson: Lesson, car = false) => {
    audio.wake();
    setRun((r) => ({ lesson, steps: buildLesson(lesson.id, settings.value.lang), car, n: (r?.n ?? 0) + 1 }));
  };

  const following = run ? (lessonsFor(lang)[lessons.findIndex((l) => l.id === run.lesson.id) + 1] ?? null) : null;

  return (
    <section class="co" aria-labelledby="co-title">
      <header class="co-head">
        <h2 id="co-title" class="co-title">
          {tr('title')}
        </h2>
        <p class="muted">{tr('lead')}</p>
        <p class="co-count text-s">{upNext ? tr('count', { k: doneCount, n: lessons.length }) : tr('allDone')}</p>
      </header>

      <ol class="co-route" aria-label={tr('route')}>
        {lessons.map((l) => {
          const res = prog.lessons[l.id];
          const isNext = upNext?.id === l.id;
          const name = pick(l.title);
          return (
            <li key={l.id} class={`co-st${res ? ' co-st-done' : ''}${isNext ? ' co-st-next' : ''}`}>
              <span class={`co-dot${res ? ' co-dot-done' : isNext ? ' co-dot-next' : ''}`} aria-hidden="true">
                {res && <Icon name="check" />}
              </span>
              <div class="co-body">
                {isNext && <span class="co-flag text-s">{tr('next')}</span>}
                <div class="co-line">
                  {l.chars.length > 0 && (
                    <span class="co-badges" role="img" aria-label={tr('newChars', { list: l.chars.join(', ') })}>
                      {l.chars.map((c) => (
                        <CharBadge key={c} ch={c} class="co-badge" />
                      ))}
                    </span>
                  )}
                  <h3 class="co-name">{name}</h3>
                  {res && <Stars n={res.stars} class="co-stars" />}
                  {res && <span class="sr-only">{tr('done')}</span>}
                </div>
                <p class="co-insight muted">{pick(l.insight)}</p>
                <button
                  type="button"
                  class={`btn co-start${isNext ? ' btn-primary' : ' btn-quiet co-start-quiet'}`}
                  aria-label={res ? tr('repeatNamed', { name }) : tr('startNamed', { name })}
                  onClick={() => start(l)}
                >
                  {!isNext && <Icon name={res ? 'replay' : 'play'} />}
                  {res ? tr('repeat') : tr('start')}
                </button>
                {settings.value.voice && l.kind !== 'basics' && (
                  <button type="button" class="btn btn-quiet co-car" aria-label={tr('carNamed', { name })} onClick={() => start(l, true)}>
                    <Icon name="car" /> {tr('car')}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {run && run.car && (
        <CarMode
          key={run.n}
          kind="lesson"
          lessonId={run.lesson.id}
          title={pick(run.lesson.title)}
          steps={run.steps}
          onClose={() => setRun(null)}
          onNext={following && following.kind !== 'basics' ? () => start(following, true) : null}
        />
      )}
      {run && !run.car && (
        <LessonRunner
          key={run.n}
          kind="lesson"
          lessonId={run.lesson.id}
          title={pick(run.lesson.title)}
          steps={run.steps}
          pool={charsUpTo(run.lesson.id)}
          onClose={() => setRun(null)}
          onNext={following ? () => start(following) : null}
        />
      )}
    </section>
  );
}
