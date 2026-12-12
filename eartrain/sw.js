/* EarTrainMine — service worker of the hosted build (site/eartrain/, scope …/eartrain/). A copy of Solo Loop Player's
 * src/pwa/sw.js with its own cache prefix: build.py fills in VERSION (a content hash of this app's shell) and SHELL.
 * - install: precache the shell into 'etm-shell-<VERSION>' (bypassing the HTTP cache); a new version WAITS until the page's
 *   "Update ready – reload" is tapped (first install: activates at once).
 * - activate: delete older 'etm-shell-*' caches (never Solo Loop Player's 'slp-shell-*'), claim the open page.
 * - fetch: same-origin GET inside this scope only: navigations → the cached index.html, shell files cache first, network
 *   as fallback. https://api.github.com (the shared-progress sync) and anything else: not intercepted, never cached.
 */
'use strict';
const VERSION = 'c1f23636c8ee';
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];
const CACHE = 'etm-shell-' + VERSION;
const scopeUrl = new URL(self.registration.scope);
const shellUrls = SHELL.map((f) => new URL(f, scopeUrl).href);
const INDEX = new URL('index.html', scopeUrl).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' skips the HTTP cache (GitHub Pages sends max-age=600), so a new version never mixes in old files
    await cache.addAll(shellUrls.map((u) => new Request(u, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('etm-shell-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const m = event.data || {};
  if (m.type === 'skipWaiting') self.skipWaiting();
  else if (m.type === 'version' && event.source) event.source.postMessage({ type: 'version', version: VERSION });
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== scopeUrl.origin || !url.href.startsWith(scopeUrl.href)) return; // the GitHub API and anything else: network only
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(INDEX)) || fetch(req);
    })());
    return;
  }
  const clean = url.origin + url.pathname;
  if (!shellUrls.includes(clean)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(clean)) || fetch(req);
  })());
});
