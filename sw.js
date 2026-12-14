/* خدمة العمل دون اتصال: تخزين ملفات التطبيق محلياً */
const V = 'cj-v5';
const FILES = ['./', 'index.html', 'style.css', 'fonts.css', 'app.js', 'engine.js', 'data.js', 'base_units.js', 'pdfunits.js', 'pdfui.js', 'manifest.webmanifest',
  'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'cairo-arabic-400-normal.woff2', 'cairo-arabic-600-normal.woff2', 'cairo-arabic-700-normal.woff2', 'cairo-arabic-800-normal.woff2',
  'cairo-latin-400-normal.woff2', 'cairo-latin-600-normal.woff2', 'cairo-latin-700-normal.woff2', 'cairo-latin-800-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
