/* 離線快取：App 本體「先用快取、馬上打開」，每次更新版本號時新版在背景下載好，下次開啟就是新版；資料一律走網路（Apps Script） */
const CACHE = 'wen-kakeibo-v41';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
  'js/parse.js', 'js/core.js', 'js/ui.js', 'js/salary.js', 'js/records.js', 'js/data.js', 'js/pending.js', 'js/main.js', 'js/crew.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js'];
// 安裝時略過瀏覽器的 HTTP 快取，確保存進去的是這一版的檔案
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const shellPath = new Set(SHELL.map(u => new URL(u, self.location).pathname));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const net = () => fetch(req).then(res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return res; });
  if (req.mode === 'navigate' || shellPath.has(url.pathname)) {
    // App 本體：快取有就直接用（不等網路）；沒有才上網拿
    e.respondWith(caches.open(CACHE).then(c => c.match(req, {ignoreSearch: true}).then(hit => hit || (req.mode === 'navigate' ? c.match('index.html') : null)))
      .then(hit => hit || net()).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(net().catch(() => caches.match(req)));   // 其他（seed 資料等）：先網路，失敗才用快取
});
