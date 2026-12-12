/** Rahmen der App: Kopfzeile, drei Bereiche, Einstellungen. */

import { useEffect, useState } from 'preact/hooks';
import './styles/shell.css';
import { settings } from './core/store';
import { stopPlayback } from './core/audio';
import { strings } from './i18n';
import { CourseScreen } from './ui/Course';
import { Explore } from './ui/Explore';
import { PracticeScreen } from './ui/Practice';
import { SettingsSheet, settingsOpen } from './ui/Settings';
import { IconButton } from './ui/kit';
import { tab, type Tab } from './ui/shell';
import { Wordmark } from './ui/Wordmark';

const tr = strings({
  map: ['Karte', 'Map'],
  course: ['Kurs', 'Course'],
  practice: ['Üben', 'Practice'],
  nav: ['Bereiche', 'Sections'],
  full: ['Vollbild', 'Full screen'],
  fullExit: ['Vollbild beenden', 'Exit full screen'],
  settings: ['Einstellungen', 'Settings'],
  skip: ['Zum Inhalt springen', 'Skip to content'],
});

const TABS: Tab[] = ['map', 'course', 'practice'];

/** Kleine Zeichen für die Leiste: Ringkarte, Strecke mit Stationen, Taste. */
function TabGlyph({ name }: { name: Tab }) {
  return (
    <svg class="sh-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {name === 'map' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="1.6" class="sh-glyph-fill" />
          <path d="M12 12H6.5M12 12h5.5" />
        </>
      )}
      {name === 'course' && (
        <>
          <path d="M7 4.500v15" />
          <circle cx="7" cy="6" r="2.2" class="sh-glyph-fill" />
          <circle cx="7" cy="12" r="2.2" class="sh-glyph-fill" />
          <circle cx="7" cy="18" r="2.2" />
          <path d="M12.5 6h7M12.5 12h7M12.5 18h4.5" />
        </>
      )}
      {name === 'practice' && (
        <>
          <path d="M3.5 18.500h17" />
          <path d="M5.5 14.500h13" />
          <path d="M14.5 14.500V9.5" />
          <rect x="11" y="5.5" width="7" height="4" rx="2" class="sh-glyph-fill" />
          <path d="M7.5 14.500v4" />
        </>
      )}
    </svg>
  );
}

function Tabs({ place }: { place: 'top' | 'bottom' }) {
  const current = tab.value;
  return (
    <nav class={`sh-nav sh-nav-${place}`} aria-label={tr('nav')}>
      {TABS.map((t) => (
        <button
          key={t}
          type="button"
          class={`sh-tab${current === t ? ' sh-tab-on' : ''}`}
          aria-current={current === t ? 'page' : undefined}
          onClick={() => {
            if (tab.value === t) return;
            stopPlayback();
            tab.value = t;
            window.scrollTo(0, 0);
          }}
        >
          <TabGlyph name={t} />
          <span>{tr(t)}</span>
        </button>
      ))}
    </nav>
  );
}

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void; webkitFullscreenEnabled?: boolean };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

/** Vollbild blendet die Leisten des Browsers aus, damit die Karte größer wird. Wo der Browser es nicht kann (iPhone), fehlt der Knopf. */
function FullscreenButton() {
  const d = document as FsDoc;
  const supported = !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
  const isFull = () => !!(d.fullscreenElement || d.webkitFullscreenElement);
  const [full, setFull] = useState(isFull);
  useEffect(() => {
    const on = () => setFull(isFull());
    document.addEventListener('fullscreenchange', on);
    document.addEventListener('webkitfullscreenchange', on);
    return () => {
      document.removeEventListener('fullscreenchange', on);
      document.removeEventListener('webkitfullscreenchange', on);
    };
  }, []);
  if (!supported) return null;
  const toggle = async () => {
    try {
      if (isFull()) await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.());
      else {
        const el = document.documentElement as FsEl;
        await (el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.());
      }
    } catch {
      /* abgelehnt: nichts zu tun */
    }
  };
  return <IconButton icon={full ? 'shrink' : 'expand'} label={tr(full ? 'fullExit' : 'full')} pressed={full} onClick={() => void toggle()} />;
}

export function App() {
  const lang = settings.value.lang;
  const current = tab.value;

  // Der Seitentitel folgt der Sprache.
  useEffect(() => {
    document.title = lang === 'de' ? 'MorsePath – Morse lernen, Punkt für Strich' : 'MorsePath – learn Morse code, dot by dash';
  }, [lang]);

  return (
    <div class="sh">
      <a class="sh-skip" href="#inhalt">
        {tr('skip')}
      </a>
      <header class="sh-head">
        <div class="sh-head-in">
          <h1 class="sh-brand">
            <Wordmark />
          </h1>
          <Tabs place="top" />
          <div class="sh-tools">
            <FullscreenButton />
            <IconButton icon="gear" label={tr('settings')} onClick={() => (settingsOpen.value = true)} />
          </div>
        </div>
      </header>
      <main class="sh-main" id="inhalt" tabIndex={-1}>
        {current === 'map' && <Explore />}
        {current === 'course' && <CourseScreen />}
        {current === 'practice' && <PracticeScreen />}
      </main>
      <Tabs place="bottom" />
      <SettingsSheet />
    </div>
  );
}
