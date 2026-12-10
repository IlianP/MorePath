import { render } from 'preact';
import './styles/base.css';
import { App } from './app';

render(<App />, document.getElementById('app')!);

// Offline-Betrieb: Der Service Worker entsteht erst beim Build, in der Entwicklung gibt es ihn nicht.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
