import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'replay-offline',
      generateBundle(_, bundle) {
        const assets = [
          './',
          './index.html',
          './manifest.webmanifest',
          './icon.svg',
          './icon-192.png',
          './icon-512.png',
          ...Object.keys(bundle)
            .filter((name) => name !== 'index.html')
            .map((name) => './' + name),
        ]
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: `
const cacheName = 'replay:' + self.registration.scope + ':' + ${JSON.stringify(assets.join('|'))};
self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(${JSON.stringify(assets)}))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('replay:' + self.registration.scope + ':') && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    if (event.request.mode === 'navigate') {
      try { return await fetch(event.request); } catch { return (await cache.match('./index.html')) || Response.error(); }
    }
    return (await cache.match(event.request, { ignoreVary: true })) || fetch(event.request);
  }));
});`,
        })
      },
    },
  ],
})
