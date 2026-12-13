// Service worker: chơi được khi mở từ màn hình chính kể cả lúc mất mạng.
// Trang + levels.js: lấy mạng trước (luôn có bản mới), mất mạng thì dùng bản đã lưu.
// Ảnh/âm thanh: lấy bản đã lưu trước, chưa có thì tải rồi lưu.
const CACHE = 'gem-sorting-v1';
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './index.html', './levels.js?v=orig2', './manifest.webmanifest'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const fresh = req.mode === 'navigate' || /\.(html|js|webmanifest)(\?|$)/.test(req.url) && !/\/sw\.js/.test(req.url);
  if (fresh) {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return r; })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
  } else {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; })));
  }
});
