import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** Schreibt nach dem Build einen kleinen Service Worker, der alle Dateien für die Offline-Nutzung vorhält. */
function offlineServiceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'morsepath-offline-sw',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          if (statSync(full).isDirectory()) walk(full);
          else files.push(full);
        }
      };
      walk(outDir);
      const hash = createHash('sha256');
      const urls = files
        .map((f) => {
          hash.update(readFileSync(f));
          return '/' + relative(outDir, f).split(sep).join('/');
        })
        .filter((u) => u !== '/sw.js' && u !== '/_headers')
        .map((u) => (u === '/index.html' ? '/' : u))
        .sort();
      const version = hash.digest('hex').slice(0, 12);
      const sw = `// Automatisch erzeugt (vite.config.ts). Nicht von Hand ändern.
const CACHE = 'morsepath-${version}';
const FILES = ${JSON.stringify(urls)};
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith('morsepath-') || k.startsWith('morepath-')) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Erst das Netz, sonst die App-Hülle aus dem Cache. Der Cache wird nur bei der Installation befüllt,
    // damit Hülle und Dateien immer zusammenpassen.
    const shell = () => caches.match('/', { ignoreVary: true });
    event.respondWith(
      fetch(req)
        .then((res) => (res.status >= 500 ? shell().then((hit) => hit || res) : res))
        .catch(() => shell().then((hit) => hit || Response.error())),
    );
    return;
  }
  // ignoreVary: Skripte mit crossorigin senden einen Origin-Kopf; ein "Vary: Origin" des Servers darf den Treffer nicht verhindern.
  event.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req)));
});
`;
      writeFileSync(join(outDir, 'sw.js'), sw);
    },
  };
}

export default defineConfig({
  plugins: [preact(), offlineServiceWorker()],
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
