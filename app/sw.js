// LFC Planner service worker: works offline, picks up new versions automatically
// Also handles phone notifications sent through OneSignal.
try {
  importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');
} catch (e) {}
const CACHE = 'lfc-planner-v7';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png'
];
const TAILWIND = 'https://cdn.tailwindcss.com/3.4.17';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS);
    try {
      const res = await fetch(TAILWIND, { mode: 'no-cors' });
      await cache.put(TAILWIND, res);
    } catch (e) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // App page: try the network first so updates show up, fall back to the saved copy offline
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put('./index.html', fresh.clone());
        return fresh;
      } catch (e) {
        return (await caches.match('./index.html')) || (await caches.match('./'));
      }
    })());
    return;
  }

  const url = new URL(req.url);
  if (url.hostname.endsWith('onesignal.com')) return;
  if (url.origin === self.location.origin || req.url.startsWith(TAILWIND)) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      const network = fetch(req).then(async (res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const cache = await caches.open(CACHE);
          cache.put(req, res.clone());
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })());
  }
});
