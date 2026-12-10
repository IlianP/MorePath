import { render } from 'preact';
import './styles/base.css';
import { CourseScreen } from './ui/Course';
import { PracticeScreen } from './ui/Practice';
import { tab } from './ui/shell';
import { settings, setSetting } from './core/store';

function H() {
  const t = tab.value;
  const l = settings.value.lang;
  return (
    <div>
      <div style="display:flex;gap:8px;padding:4px">
        <button id="h-course" onClick={() => (tab.value = 'course')}>course</button>
        <button id="h-practice" onClick={() => (tab.value = 'practice')}>practice</button>
        <button id="h-lang" onClick={() => setSetting('lang', l === 'de' ? 'en' : 'de')}>{l}</button>
      </div>
      {t === 'practice' ? <PracticeScreen /> : <CourseScreen />}
    </div>
  );
}
tab.value = 'course';
render(<H />, document.getElementById('app')!);
