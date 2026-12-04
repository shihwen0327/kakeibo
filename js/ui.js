/* Wen 記帳 v3 — 共用介面元件 */
'use strict';
{
const {esc} = W;
W.$ = (s, r = document) => r.querySelector(s);
W.$$ = (s, r = document) => [...r.querySelectorAll(s)];
const sv = (d, st = '') => `<svg class="ic" viewBox="0 0 24 24" ${st}>${d}</svg>`;
W.I = {
  x: sv('<path d="M6 6l12 12M18 6 6 18"/>'), back: sv('<path d="m15 5-7 7 7 7"/>'), ok: sv('<path d="m5 12.5 4.5 4.5L19 7"/>', 'style="stroke-width:2.6"'),
  plus: sv('<path d="M12 5v14M5 12h14"/>', 'style="stroke-width:2.4"'), search: sv('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.5-4.5"/>', 'style="stroke-width:2.4"'),
  pen: sv('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), trash: sv('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6"/>'),
  doc: sv('<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>'), up: sv('<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'), down: sv('<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>'),
  yen: sv('<path d="M6 4l6 8 6-8M12 12v8M8 13h8M8 16.5h8"/>')
};
const I = W.I;
/* ---- 動畫共用 ----
 * 柔和、不變暗：換內容時新舊兩層同時開始、同樣時間、同樣曲線，舊 opacity 1→0、新 0→1，兩層都 mix-blend-mode:plus-lighter
 * （外層 #app 加 .xfing → isolation:isolate），任何時間點加起來都是 100%，亮度不會掉。
 * 時間、曲線一律讀 style.css 最上面的 --dur／--dur-s／--dur-l／--ease；「減少動態效果」時這些變數變成 0.2 秒、不位移不縮放 */
W.reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const ms = n => (parseFloat(cssv(n)) || .38) * 1000, EASE = () => cssv('--ease') || 'ease';
const leave = (el, t = ms('--dur-l')) => { el.classList.add('out'); el.style.pointerEvents = 'none'; if (W.reduced()) el.remove(); else setTimeout(() => el.remove(), t); };   // 滑出／淡出後才移除，期間不擋點擊
W.restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); el.addEventListener('animationend', e => { if (e.target === el) el.classList.remove(cls); }, {once: true}); };
const txOf = el => { if (!el) return 0; const t = getComputedStyle(el).transform; return t && t !== 'none' ? new DOMMatrix(t).m41 : 0; };
// 數字從舊值跑到新值（0.5 秒 ease-out，維持千分位）；el._v 記住上一次的值，第一次從 0 開始
W.countUp = (el, to, fmt = v => Math.round(v).toLocaleString('ja-JP')) => {
  const from = el._v ?? 0, pre = el.dataset.pre || ''; el._v = to; cancelAnimationFrame(el._raf);
  if (W.reduced() || from === to) { el.textContent = pre + fmt(to); return; }
  const t0 = performance.now(), D = 500; el.textContent = pre + fmt(from);
  const step = now => { const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3); el.textContent = pre + fmt(k < 1 ? from + (to - from) * e : to); if (k < 1) el._raf = requestAnimationFrame(step); };
  el._raf = requestAnimationFrame(step);
};
// 圖表、大數字要不要播：key 帶分頁前綴（'pay:bar'、'sum:bar'、'rec:pie'）
//  播：進入分頁（W.setTab 清掉該頁簽章）、進入 App（start 清掉全部）、換年月／種類／幣別／篩選（animOn 且資料真的變了）
//  不播：同頁背景重畫（W.render 直接呼叫）、存檔／匯入後（quiet）、從明細／modal／提示視窗返回
const sigs = {}, cntPrev = {}; let animOn = false;
W.changed = (key, sig) => { const had = key in sigs, c = sigs[key] !== sig; sigs[key] = sig; return !W.reduced() && (!had || (c && animOn)); };
W.resetFx = tab => { for (const o of [sigs, cntPrev]) for (const k of Object.keys(o)) if (!tab || k.startsWith(tab + ':')) delete o[k]; };
W.countAll = root => root.querySelectorAll('[data-count]').forEach(el => { if (el.closest('.slold, .spo')) return;
  const k = ((W.U && W.U.tab) || '') + ':' + el.dataset.count, to = +el.dataset.val, cur = el.dataset.cur || 'JPY', had = k in cntPrev;
  el._v = had ? (animOn || W.patchAnim ? cntPrev[k] : to) : 0; cntPrev[k] = to; W.countUp(el, to, v => W.amt(v, cur)); });

/* ---- 換內容 ----
 * W.transition(update, dir, opts)：
 *   'left'／'right'：主分段、年份／月份 → 內容區推移 35%＋加亮混合交叉淡化（--dur-l）；手勢放開時從手指位置接續
 *   'tab'：底部分頁 → 加亮混合交叉淡化，新內容同時從 translateY(10px) 移到 0（--dur）
 *   其他：直接換（同頁小操作用 W.render({patch:true})，被換掉的區塊在 W.patch 裡交叉淡化）
 * opts.quiet：圖表、數字不重播（存檔、匯入後）；opts.top：捲回頂端 */
const run = (update, opts = {}) => { animOn = !opts.quiet; try { update(); } finally { animOn = false; } if (opts.top) window.scrollTo({top: 0, behavior: 'instant'}); };
W.transition = (update, dir, opts = {}) => (dir === 'segL' || dir === 'segR') ? segPush(update, dir, opts) : (dir === 'pushL' || dir === 'pushR') ? push(update, dir, opts) : (dir === 'left' || dir === 'right' || dir === 'tab') ? xfade(update, dir, opts) : run(update, opts);
/* 底部四個分頁：整頁（含標題列）從旁邊推入、舊頁同步推出，兩頁並排移動、不重疊、不淡化 → 沒有殘影。
   'pushL'：新頁從右邊進來（往右邊的分頁）；'pushR'：從左邊進來。時間 --dur-tab、緩入緩出（--ease-tab），不搶眼 */
let pushCur = null;
function push(update, dir, opts = {}) {
  const app = document.getElementById('app'); if (pushCur) pushCur.cancel(); if (spCur) spCur.finish();
  if (!app || !app.children.length || document.hidden || W.reduced()) return run(update, opts);
  const sy = window.scrollY, r = app.getBoundingClientRect();
  // 舊頁：照目前畫面的樣子複製一份，固定在畫面上（標題列一樣停在最上面）
  const old = document.createElement('div'); old.className = 'pushold'; old.setAttribute('aria-hidden', 'true'); old.inert = true;
  old.style.left = r.left + 'px'; old.style.width = r.width + 'px';
  const inner = document.createElement('div'); inner.style.transform = `translateY(${-sy}px)`; inner.style.paddingTop = getComputedStyle(app).paddingTop; old.append(inner);
  for (const c of app.children) { if (c.matches('.slold, .xfold, .spo, .spb')) continue; const k = c.cloneNode(true); k.removeAttribute('id'); k.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
    k.classList.remove('xfn'); k.style.opacity = ''; k.style.transform = ''; if (c.matches('.top')) { k.style.position = 'relative'; k.style.top = sy + 'px'; } inner.append(k); }
  if (slideCur) { slideCur.cancel(); slideCur = null; }
  run(update, opts); document.body.append(old);
  const Wd = r.width, sg = dir === 'pushL' ? -1 : 1, D = ms('--dur-tab'), E = cssv('--ease-tab') || 'ease-in-out', nw = [...app.children].filter(c => !c.matches('.slold, .xfold, .spo, .spb'));
  const as = [old.animate([{transform: 'translateX(0)'}, {transform: `translateX(${sg * Wd}px)`}], {duration: D, easing: E, fill: 'forwards'}),
    ...nw.map(c => c.animate([{transform: `translateX(${-sg * Wd}px)`}, {transform: 'translateX(0)'}], {duration: D, easing: E}))];
  let done = false; const fin = () => { if (done) return; done = true; old.remove(); if (pushCur === s) pushCur = null; };
  const s = pushCur = {cancel: () => { as.forEach(a => a.finish()); fin(); }};
  Promise.all(as.map(a => a.finished.catch(() => {}))).then(fin); xfGuard(as, fin, D);
}
/* 小分頁（主分段：薪資 總覽／明細／稅金、收支 全部／支出／收入、彙總 支出／收入）：新內容「疊上去推入」
 * 'segL'：新內容從右邊進來（點的選項在目前選項右邊）；'segR'：從左邊進來
 * 新層（.spb 不透明背景＋內容區每個區塊）全程 opacity 1，translateX(±100%)→0，前緣有陰影；
 * 舊層（.spo 裡的複製）全程 opacity 1，0→∓30%，上面黑色遮罩 0→.35。兩層、遮罩同時開始、同時結束（--dur-l、--ease）。
 * 新層的背景跟頁面背景（--bg-glow＋--bg）一樣，依新層在視窗中的位置算好 background-size／position（iOS 不支援 background-attachment:fixed），
 * 停下那一刻跟頁面背景完全重合；結束時拿掉 .spo／.spb、清掉 transform，畫面不會變。標題列、主分段不動。 */
let spCur = null;
W.segPushDir = b => W.segDir(b) === 'left' ? 'segL' : 'segR';
function segPush(update, dir, opts = {}) {
  if (spCur) spCur.finish();   // 動畫中又點：目前這次立刻完成，再開始新的（不會疊出三層）
  if (slideCur) { slideCur.cancel(); slideCur = null; }
  const app = document.getElementById('app'), cur = app ? contentOf(app) : [];
  if (!app || !cur.length || document.hidden || W.reduced()) return run(update, {...opts, top: true});
  const r0 = cur[0].getBoundingClientRect(), olds = cur.map(c => { const k = c.cloneNode(true); k.removeAttribute('id'); k.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); k.classList.remove('xfn'); k.style.transform = ''; k.style.opacity = ''; return k; });
  run(update, {...opts, top: true});
  const nw = contentOf(app); if (!nw.length) return;
  const prev = nw[0].previousElementSibling, ct = prev ? prev.offsetTop + prev.offsetHeight : 0;   // 內容區的上緣（主分段／提示列下面）
  const ar = app.getBoundingClientRect(), T = ar.top + ct, H = Math.max(0, document.documentElement.clientHeight - T), Wd = app.clientWidth;
  const mk = (cls, css) => { const d = document.createElement('div'); d.className = cls; d.setAttribute('aria-hidden', 'true'); d.style.cssText = css; return d; };
  const box = `top:${ct}px;height:${H}px`;
  const spo = mk('spo', box), spoi = mk('spoi', ''), spm = mk('spm', ''); spo.inert = true; spoi.append(...olds); spo.append(spoi, spm);
  const from = dir === 'segL' ? 1 : -1;
  const spb = mk('spb', `${box};background-color:var(--bg);background-image:var(--bg-glow);background-repeat:no-repeat;background-size:${document.documentElement.clientWidth}px ${document.documentElement.clientHeight}px;background-position:${-ar.left}px ${-T}px;box-shadow:${from > 0 ? '-8px' : '8px'} 0 24px rgba(0,0,0,.5)`);
  app.insertBefore(spo, nw[0]); app.insertBefore(spb, nw[0]);   // DOM 順序＝疊的順序：舊層 → 新層背景 → 新內容
  const dy = r0.top - olds[0].getBoundingClientRect().top;   // 舊層停在原本的捲動位置
  const D = ms('--dur-l'), E = EASE(), X = from * Wd, o = {duration: D, easing: E};
  const as = [spb.animate([{transform: `translateX(${X}px)`}, {transform: 'translateX(0)'}], o),
    ...nw.map(c => c.animate([{transform: `translateX(${X}px)`}, {transform: 'translateX(0)'}], o)),
    spoi.animate([{transform: `translate(0,${dy}px)`}, {transform: `translate(${-from * .3 * Wd}px,${dy}px)`}], {...o, fill: 'forwards'}),
    spm.animate([{opacity: 0}, {opacity: .35}], {...o, fill: 'forwards'})];
  let done = false; const fin = () => { if (done) return; done = true; spo.remove(); spb.remove(); if (spCur === s) spCur = null; };
  const s = spCur = {finish: () => { as.forEach(a => { try { a.finish(); } catch (e) {} }); fin(); }};
  Promise.all(as.map(a => a.finished.catch(() => {}))).then(fin); xfGuard(as, fin, D);
}
// 固定不動的部分：標題列、提示列、主分段按鈕；其餘是內容區
const isFixed = c => c.matches('.top, .banner, .mseg, .slold, .xfold, .spo, .spb');
const contentOf = app => [...app.children].filter(c => !isFixed(c));
// 交叉淡化期間：#app 加 .xfing（isolation + 卡片改用不靠 backdrop-filter 的玻璃底色，見 style.css），全部結束才拿掉
// 交叉淡化時加亮混合的卡片看不到頁面背景（backdrop-filter 失效），淡化結束恢復模糊時會輕輕跳一下 →
// 淡化期間（.xf）卡片改用「模糊＋飽和後的背景平均色」當底色：背景光暈是自己畫的（style.css 的 --bg-glow），
// 在畫布上照樣畫一份，取卡片底下的平均色、套 saturate(180%)，前後外觀一致
const GLOW = [[.08, .06, .6, .45, [10, 132, 255, .18]], [1, .45, .5, .45, [48, 209, 88, .10]], [.5, 1.05, .7, .45, [191, 90, 242, .12]]];   // 跟 --bg-glow 同步：中心 x,y、半徑 x,y（比例）、顏色
let glowCv = null;
const glowCanvas = () => { const w = innerWidth, h = innerHeight; if (glowCv && glowCv.width === w && glowCv.height === h) return glowCv;
  const c = glowCv = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', {willReadFrequently: true});
  g.fillStyle = cssv('--bg') || '#06070b'; g.fillRect(0, 0, w, h);
  for (const [cx, cy, rx, ry, [r, gg, b, a]] of GLOW.slice().reverse()) { g.save(); g.translate(cx * w, cy * h); g.scale(1, (ry * h) / (rx * w));
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx * w); gr.addColorStop(0, `rgba(${r},${gg},${b},${a})`); gr.addColorStop(.7, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = gr; g.fillRect(-w * 3, -h * 3, w * 6, h * 6); g.restore(); }
  return c; };
const SAT = (c, s = 1.8) => { const [R, G, B] = c; return [
  (.213 + .787 * s) * R + (.715 - .715 * s) * G + (.072 - .072 * s) * B, (.213 - .213 * s) * R + (.715 + .285 * s) * G + (.072 - .072 * s) * B,
  (.213 - .213 * s) * R + (.715 - .715 * s) * G + (.072 + .928 * s) * B].map(v => Math.max(0, Math.min(255, Math.round(v)))); };
const GLASSY = '.card, .lst, .segc:not(.mseg), .cap.seg, .pnav .ar';
const xfPaint = root => { if (W.reduced && matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
  const g = glowCanvas().getContext('2d', {willReadFrequently: true}), w = glowCv.width, h = glowCv.height;
  root.querySelectorAll(GLASSY).forEach(el => { const r = el.getBoundingClientRect(), x = Math.max(0, Math.floor(r.left)), y = Math.max(0, Math.floor(r.top)),
    x2 = Math.min(w, Math.ceil(r.right)), y2 = Math.min(h, Math.ceil(r.bottom)); if (x2 <= x || y2 <= y) return;
    const d = g.getImageData(x, y, x2 - x, y2 - y).data; let R = 0, G = 0, B = 0, n = 0; for (let i = 0; i < d.length; i += 16) { R += d[i]; G += d[i + 1]; B += d[i + 2]; n++; }
    el.style.setProperty('--xfbg', `rgb(${SAT([R / n, G / n, B / n]).join(',')})`); }); };
// 收尾保險：每隔一段時間看動畫是否真的都跑完（暫停中不算），跑完就收尾；不依賴牆上時間
const xfGuard = (as, fin, D) => { const chk = () => as.every(a => a.playState === 'finished' || a.playState === 'idle' || (a.currentTime ?? 0) >= D) ? fin() : setTimeout(chk, Math.max(100, D / 2)); setTimeout(chk, D + 50); };
let xfN = 0; const xfBegin = app => { xfPaint(app); xfN++; app.classList.add('xfing'); }, xfEnd = app => { if (--xfN <= 0) { xfN = 0; app.classList.remove('xfing'); } };
const cloneOf = nodes => { const old = document.createElement('div'); old.className = 'slold'; old.setAttribute('aria-hidden', 'true'); old.inert = true;
  for (const c of nodes) { const k = c.cloneNode(true); k.removeAttribute('id'); k.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); k.classList.remove('xfn'); k.style.transform = ''; k.style.opacity = ''; old.append(k); }
  return old; };
// cubic-bezier(x1,y1,x2,y2) 曲線：時間 t → 進度（推移逐幀算透明度用）
const bezier = css => { const m = /cubic-bezier\(([^)]+)\)/.exec(css); if (!m) return t => t; const [x1, y1, x2, y2] = m[1].split(',').map(Number);
  const f = (a, b, u) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
  return t => { let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const u = (lo + hi) / 2; if (f(x1, x2, u) < t) lo = u; else hi = u; } return f(y1, y2, (lo + hi) / 2); }; };
// 新舊錯開：舊的在前 40% 時間淡出、新的從 30% 開始淡入 → 兩份幾乎不會同時半透明疊在一起（不會有殘影）
const OUT_END = .4, IN_START = .3, cl = x => Math.max(0, Math.min(1, x));
const fadeOutAt = t => { const u = cl(t / OUT_END); return (1 - u) * (1 - u); }, fadeInAt = t => { const v = cl((t - IN_START) / (1 - IN_START)); return 1 - (1 - v) ** 3; };
let slideCur = null;
W.slideFrom = null;   // 手勢放開時的位置（px），讓推移從手指所在處接續
function xfade(update, dir, opts = {}) {
  const app = document.getElementById('app'), cur = app ? contentOf(app) : [];
  if (!app || !cur.length || document.hidden) { W.slideFrom = null; return run(update, opts); }
  const first = cur[0], x0 = W.slideFrom ?? txOf(first), o0 = +getComputedStyle(first).opacity || 1; W.slideFrom = null;
  if (slideCur) { slideCur.cancel(); slideCur = null; }   // 推移中又點：舊的那份直接拿掉，目前畫面當成「舊的」從現在的位置接續
  const red = W.reduced(), Wd = app.clientWidth, sy = window.scrollY;
  const old = cloneOf(cur), mt = parseFloat(getComputedStyle(first).marginTop) || 0, r = first.getBoundingClientRect();
  old.style.top = (first.offsetTop - mt - (opts.top ? sy : 0)) + 'px'; old.style.height = Math.max(0, innerHeight - r.top + mt) + 'px';
  run(update, opts);
  if (opts.top) old.style.top = (parseFloat(old.style.top) + window.scrollY) + 'px';
  app.append(old); xfBegin(app);
  const nw = contentOf(app), D = ms(dir === 'tab' ? '--dur' : '--dur-l'), E = EASE(), sg = dir === 'left' ? -1 : 1, mv = red ? 0 : 1;
  nw.forEach(c => { c.style.transform = ''; c.classList.add('xfn'); });
  // 外層只負責位置（不加 transform、z-index，否則會自成一組、加亮混合失效）；移動和淡化都放在每個複製區塊上
  // 位置照曲線移動；透明度新舊錯開（見 fadeOutAt／fadeInAt），推移時再按「還在畫面上的比例」補一點，滑出邊緣的那層不會顯得太淡
  const bz = bezier(E), kOld = [], kNew = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16, e = bz(t), a = o0 * fadeOutAt(t), b = fadeInAt(t);
    if (dir === 'tab') { kOld.push({offset: t, opacity: a}); kNew.push({offset: t, transform: `translateY(${mv * 10 * (1 - e)}px)`, opacity: b}); continue; }
    const xo = x0 + mv * sg * .35 * Wd * e, xn = mv * (x0 - sg * .35 * Wd) * (1 - e), vo = Math.max(.05, 1 - Math.abs(xo) / Wd), vn = Math.max(.05, 1 - Math.abs(xn) / Wd);
    kOld.push({offset: t, transform: `translateX(${xo}px)`, opacity: Math.min(1, a / vo)}); kNew.push({offset: t, transform: `translateX(${xn}px)`, opacity: Math.min(1, b === 1 ? 1 : b / vn)}); }
  const as = [...[...old.children].map(k => k.animate(kOld, {duration: D, easing: 'linear', fill: 'forwards'})), ...nw.map(c => c.animate(kNew, {duration: D, easing: 'linear'}))];
  let done = false; const fin = () => { if (done) return; done = true; old.remove(); nw.forEach(c => c.classList.remove('xfn')); xfEnd(app); if (slideCur === s) slideCur = null; };
  const s = slideCur = {cancel: () => { as.forEach(a => a.cancel()); fin(); }};
  Promise.all(as.map(a => a.finished.catch(() => {}))).then(fin); xfGuard(as, fin, D);   // 保險：動畫被打斷也一定收尾
}
W.slide = (update, dir, opts) => xfade(update, dir, opts);
// 同一頁的小操作（W.render({patch:true})）：只換有變的區塊（最上層區塊用 data-k 對應，沒有 data-k 就用順序）；HTML 相同的保留舊節點、完全不動。
// 有變的區塊瞬間換，不用透明度：結構相同（只差文字、屬性）就在原節點上改 → 選中狀態等 CSS transition 照常動、數字（.num）從舊值跑到新值；
// 結構不同、或含輸入欄位的區塊直接換成新節點
const FORM = 'input, select, textarea';
const sameShape = (a, b) => { if (a.nodeType !== b.nodeType) return false; if (a.nodeType !== 1) return true;
  if (a.tagName !== b.tagName || a.childNodes.length !== b.childNodes.length) return false;
  for (let i = 0; i < a.childNodes.length; i++) if (!sameShape(a.childNodes[i], b.childNodes[i])) return false; return true; };
const morph = (a, b, nums) => {
  if (a.nodeType === 3) { if (a.data !== b.data) { const n = a.parentElement && a.parentElement.closest('.num'); if (n && !n.hasAttribute('data-count')) nums.add(n); n && (n._from ??= n.textContent); a.data = b.data; } return; }
  if (a.nodeType !== 1) return;
  for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
  for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  for (let i = 0; i < a.childNodes.length; i++) morph(a.childNodes[i], b.childNodes[i], nums);
};
const NUMRX = /^(\D*?)(-?[\d,]+)(\D*)$/;
W.patch = (box, html) => {
  const skip = c => c.matches('.slold, .xfold, .spo, .spb');
  const t = document.createElement('template'); t.innerHTML = html;
  const before = [...box.children].filter(c => !skip(c)), old = new Map(); before.forEach((c, i) => old.set(c.dataset.k || '#' + i, c));
  const nums = new Set();
  const out = [...t.content.children].map((n, i) => { const o = old.get(n.dataset.k || '#' + i), src = n.outerHTML; if (o && o._src === src) return o;
    if (o && !document.hidden && !o.querySelector(FORM) && !n.querySelector(FORM) && sameShape(o, n)) { morph(o, n, nums); o._src = src; return o; }
    n._src = src; return n; });
  const keep = new Set(out); before.forEach(c => { if (!keep.has(c)) c.remove(); });
  let ref = box.firstElementChild; while (ref && skip(ref)) ref = ref.nextElementSibling;
  for (const n of out) { if (n === ref) { ref = ref.nextElementSibling; while (ref && skip(ref)) ref = ref.nextElementSibling; continue; } box.insertBefore(n, ref); }
  for (const el of nums) { const f = NUMRX.exec(el._from || ''), g = NUMRX.exec(el.textContent); delete el._from;
    if (!f || !g || W.reduced()) continue; const a = +f[2].replace(/,/g, ''), b = +g[2].replace(/,/g, ''); if (a === b) continue;
    el._v = a; W.countUp(el, b, v => g[1] + Math.round(v).toLocaleString('ja-JP') + g[3]); }
};
// 各頁把 HTML 放進 #app：一般整個換；W.render({patch: true}) 時只換有變的區塊
W.setApp = (app, h) => { if (W.patchMode) return W.patch(app, h); app.innerHTML = h; for (const c of app.children) c._src = c.outerHTML; };
// 分段按鈕往哪邊換：點的按鈕在目前選的右邊 → 'left'（新內容從右邊來）；‹ › 同理
W.segDir = b => { const bs = [...b.parentElement.querySelectorAll(':scope > button')], on = b.parentElement.querySelector(':scope > button.on'); return bs.indexOf(b) > bs.indexOf(on) ? 'left' : 'right'; };
W.navDir = b => b === b.parentElement.querySelector('.ar') ? 'right' : 'left';
// 分段按鈕：選中的亮塊（.segi）用 transform 從舊位置滑到新位置（0.25 秒）
const segPos = {};
W.segFx = root => root.querySelectorAll('.segc, .cap.seg').forEach(c => {
  if (c.closest('.slold, .spo')) return;
  const on = c.querySelector(':scope > button.on'); if (!on) return;
  const a0 = [...c.querySelector(':scope > button').attributes].find(a => a.name.startsWith('data-'));
  const key = (W.U && W.U.tab || '') + ':' + (a0 ? a0.name : '') + ':' + [...c.querySelectorAll(':scope > button')].length;
  let ind = c.querySelector(':scope > .segi'); if (!ind) { ind = document.createElement('span'); ind.className = 'segi'; ind.setAttribute('aria-hidden', 'true'); c.prepend(ind); }
  c.classList.add('hasi');
  const x = on.offsetLeft, w = on.offsetWidth, prev = segPos[key], v = on.textContent; segPos[key] = {x, w, v};
  ind.style.width = w + 'px';
  if (prev && prev.v !== v && !W.reduced()) {
    ind.style.transition = 'none'; ind.style.transform = `translateX(${prev.x}px) scaleX(${prev.w / w})`; void ind.offsetWidth;
    ind.style.transition = ''; ind.style.transform = `translateX(${x}px)`;
  } else { ind.style.transition = 'none'; ind.style.transform = `translateX(${x}px)`; void ind.offsetWidth; ind.style.transition = ''; }
});

/* ---- 手勢共用：水平／垂直判定（移動超過 10px，且該方向較大才算），跟著手指，放開看距離或速度 ---- */
// opts: {axis:'x'|'y', start(e,t)→bool, move(d), end(d, v)}；d 是位移 px，v 是放開前的速度 px/ms
W.drag = (el, o) => {
  let g = null;
  el.addEventListener('touchstart', e => { if (e.touches.length !== 1) return; const t = e.touches[0]; if (!o.start(e, t)) return;
    g = {x: t.clientX, y: t.clientY, on: false, pts: [[performance.now(), 0]]}; }, {passive: true});
  el.addEventListener('touchmove', e => { if (!g) return; const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y, d = o.axis === 'y' ? dy : dx, other = o.axis === 'y' ? dx : dy;
    if (!g.on) { if (Math.abs(d) > 10 && Math.abs(d) > Math.abs(other)) g.on = true; else { if (Math.abs(other) > 10) g = null; return; } }
    e.preventDefault(); g.pts.push([performance.now(), d]); if (g.pts.length > 6) g.pts.shift(); o.move(d); }, {passive: false});
  const end = () => { if (!g) return; const on = g.on, p = g.pts, a = p[0], b = p[p.length - 1]; g = null; if (!on) return;
    o.end(b[1], b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0); };
  el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
};

/* ---- 開場動畫：圖示放大 1.35 倍淡出、黑底同時淡出（0.5 秒）；減少動態效果時只淡出 ---- */
W.hideSplash = () => { const sp = document.getElementById('splash'); if (!sp || sp._out) return; sp._out = true;
  const red = W.reduced(), D = red ? 200 : 500, E = 'cubic-bezier(.4,0,.2,1)';
  const as = [sp.animate([{opacity: 1}, {opacity: 0}], {duration: D, easing: E, fill: 'forwards', delay: red ? 0 : 60})];
  if (!red) as.push(sp.querySelector('svg').animate([{transform: 'scale(1)', opacity: 1}, {transform: 'scale(1.35)', opacity: 0}], {duration: D, easing: E, fill: 'forwards'}));
  sp.querySelector('span').style.display = 'none';
  Promise.all(as.map(a => a.finished.catch(() => {}))).then(() => sp.remove()); setTimeout(() => sp.remove(), D + 400); };
/* ---- 提示、toast ---- */
// toast：o.act＋o.f＝右邊加一個按鈕（例如「復原」），o.ms＝顯示多久
W.toast = (m, o = {}) => { const t = document.createElement('div'); t.className = 'toast' + (o.act ? ' tact' : ''); t.setAttribute('role', 'status'); t.textContent = m;
  let done = false; const bye = () => { if (done) return; done = true; leave(t, ms('--dur-s')); };
  if (o.act) { const b = document.createElement('button'); b.className = 'tbtn'; b.textContent = o.act; b.onclick = () => { if (done) return; bye(); o.f && o.f(); }; t.append(b); }
  document.body.append(t); setTimeout(bye, o.ms || 2600); };
W.alert = (title, msg, btns) => {
  const m = document.createElement('div'); m.className = 'mask dim'; m.style.cssText = 'display:grid;place-items:center';
  m.innerHTML = `<div class="alert" role="dialog"><div class="at">${esc(title)}</div>${msg ? `<div class="am">${esc(msg)}</div>` : ''}<div class="ab2">${btns.map((b, i) => `<button data-i="${i}" class="${b.s || ''}">${esc(b.t)}</button>`).join('')}</div></div>`;
  m.onclick = e => { const b = e.target.closest('button'); if (!b || m.classList.contains('out')) return; leave(m, ms('--dur-s')); btns[+b.dataset.i].f?.(); };
  document.body.append(m);
};
// 複製到剪貼簿（不支援 navigator.clipboard 時用隱藏的 textarea）
W.copy = async v => { v = String(v); try { await navigator.clipboard.writeText(v); } catch (e) { const t = document.createElement('textarea'); t.value = v; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); try { document.execCommand('copy'); } catch (e2) {} t.remove(); } W.toast('已複製 ' + v); };
W.confirm = (title, msg, ok, f) => W.alert(title, msg, [{t: '取消'}, {t: ok, s: 'd', f}]);

/* ---- 明細頁（push）、新增／編輯（modal） ----
 * push：新頁從右邊滑入，舊頁往左移 30%＋上面 rgba(0,0,0,.25) 遮罩；返回反向。左邊緣往右滑可以返回（超過 40% 或速度夠快）
 * modal：面板從底部滑上來，後面頁面不動，遮罩 0→.4；關閉往下滑。把手、標題列往下拉可以關（超過 25% 或速度夠快）
 * 都用 transition：手勢中途放開、或連點時，從目前位置接續 */
const stack = W.stack = [];
W.page = (type, build) => {
  const push = type === 'push', under = push ? (stack.filter(x => !x.closing).at(-1)?.el || document.getElementById('app')) : null;
  const shade = document.createElement('div'); shade.className = push ? 'pshade' : 'pmask'; document.body.append(shade);
  const el = document.createElement('div'); el.className = 'page ' + type; el.innerHTML = '<div class="in"></div>';
  const red = W.reduced(), OFF = push ? 'translateX(100%)' : 'translateY(100%)', prop = red ? 'opacity' : 'transform', offV = red ? '0' : OFF;   // 減少動態效果：0.2 秒淡入，不位移
  el.style[prop] = offV; document.body.append(el); void el.offsetWidth;
  el.style[prop] = ''; shade.classList.add('on');
  if (under) under.classList.add('under');
  const p = {el, in: el.firstChild, under,
    close() { if (p.closing) return; p.closing = true; const i = stack.indexOf(p); if (i >= 0) stack.splice(i, 1);
      if (under && !stack.some(x => x.under === under)) { under.classList.remove('under'); under.style.transition = ''; under.style.transform = ''; }
      el.style.transition = ''; el.style[prop] = offV; shade.style.transition = ''; shade.style.opacity = ''; shade.classList.remove('on');
      leave(el); leave(shade); p.onclose?.(); },
    refresh() { const y = el.scrollTop; build(p); el.scrollTop = y; }};
  const snap = () => { for (const x of [el, shade, under]) if (x) { x.style.transition = ''; } el.style.transform = ''; shade.style.opacity = ''; if (under) under.style.transform = ''; };
  if (push) W.drag(el, {axis: 'x', start: (e, t) => t.clientX < 24 && !p.closing,
    move: d => { const x = Math.max(0, d), w = innerWidth; el.style.transition = shade.style.transition = 'none'; el.style.transform = `translateX(${x}px)`;
      shade.style.opacity = String(1 - x / w); if (under) { under.style.transition = 'none'; under.style.transform = `translateX(calc(-30% + ${x * .3}px))`; } },
    end: (d, v) => { (d > innerWidth * .4 || v > .5) ? p.close() : snap(); }});
  else W.drag(el, {axis: 'y', start: (e, t) => !p.closing && t.clientY - el.getBoundingClientRect().top < 64,
    move: d => { const y = Math.max(0, d); el.style.transition = shade.style.transition = 'none'; el.style.transform = `translateY(${y}px)`; shade.style.opacity = String(1 - y / el.offsetHeight); },
    end: (d, v) => { (d > el.offsetHeight * .25 || v > .5) ? p.close() : snap(); }});
  stack.push(p); queueMicrotask(() => build(p)); return p;
};
W.refreshAll = () => { for (const p of [...stack]) p.refresh(); };
W.head = (left, title, right = '') => `<div class="top">${left}<span class="sp"></span>${right}<span class="t">${esc(title)}</span></div>`;
W.bx = (id, icon, label, cls = 'cb') => `<button class="${cls}" data-${id} aria-label="${esc(label)}">${icon}</button>`;
W.popover = (anchor, items) => {
  const m = document.createElement('div'); m.className = 'mask'; const r = anchor.getBoundingClientRect(); const pop = document.createElement('div'); pop.className = 'pop';
  pop.innerHTML = items.map((it, i) => `<button class="pi ${it.d ? 'd' : ''}" data-i="${i}">${it.icon || ''}<span>${esc(it.t)}</span></button>`).join('');
  document.body.append(m, pop);
  const pw = pop.offsetWidth, ph = pop.offsetHeight; let left = r.right - pw; if (r.left + r.width / 2 < innerWidth / 2) left = r.left; left = Math.max(8, Math.min(left, innerWidth - pw - 8));
  let top = r.bottom + 6; if (top + ph > innerHeight - 10) top = Math.max(10, r.top - ph - 6); pop.style.left = left + 'px'; pop.style.top = top + 'px';
  pop.style.transformOrigin = `${left + pw / 2 < r.left + r.width / 2 ? 'right' : 'left'} ${top < r.top ? 'bottom' : 'top'}`;   // 從按鈕那一角展開
  const close = () => { m.remove(); leave(pop, ms('--dur-s')); }; m.onclick = close; pop.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; close(); items[+b.dataset.i].f(); };
};
W.seg = (name, opts, cur) => `<div class="cap seg">${opts.map(([v, t]) => `<button data-${name}="${esc(v)}" class="${String(v) === String(cur) ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>`;
W.drawFig = (el, fn) => { let lw = 0, lh = 0; const go = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || (w === lw && h === lh)) return; lw = w; lh = h; el.innerHTML = fn(w, h); }; go(); el._ro?.disconnect(); (el._ro = new ResizeObserver(go)).observe(el); };
W.ticks = (lo, hi, n = 4) => { if (lo === hi) hi = lo + 1; const st0 = (hi - lo) / n; const mag = 10 ** Math.floor(Math.log10(st0)); const st = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => x >= st0); const t = []; for (let v = Math.floor(lo / st) * st; v <= Math.ceil(hi / st) * st + st / 2; v += st) t.push(v); return t; };
W.wan = v => { const a = Math.abs(v); return a >= 1e4 ? `${+(v / 1e4).toFixed(a >= 1e5 ? 0 : 1)}萬` : String(Math.round(v)); };
/* 長條圖：series=[{name,color,vals}]，line 可選 */
W.barChart = (el, labels, series, opts = {}) => { const sig = JSON.stringify([labels, series.map(s => s.vals), opts.line && opts.line.vals]); let anim = W.changed(((W.U && W.U.tab) || '') + ':bar:' + (el.id || ''), sig);
  if (el._bsig === sig && el.querySelector('svg')) return;   // 同頁 patch 保留下來的圖、資料沒變：不重畫
  el._bsig = sig; W.drawFig(el, (Wd, H) => {
  const A = anim; anim = false;   // 只有第一次畫（資料變了）才播：長條從底部長上來、折線由左畫到右
  const L = 44, R = opts.line ? 44 : 10, T = 12, B = 26, n = labels.length; if (!n) return '';
  // null＝沒有資料：不畫柱、不算進刻度
  const max = Math.max(1, ...series.flatMap(s => s.vals).filter(v => v != null)); const tk = W.ticks(0, max); const hi = tk.at(-1); const y = v => T + (hi - v) / hi * (H - T - B);
  const bw = (Wd - L - R) / n, g = Math.max(1, bw * .16), w = Math.max(1.5, (bw - g * (series.length + 1)) / series.length);
  let s = `<svg viewBox="0 0 ${Wd} ${H}">`;
  for (const v of tk) s += `<line x1="${L}" x2="${Wd - R}" y1="${y(v)}" y2="${y(v)}" stroke="#2c2c2e"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="#8e8e93">${W.wan(v)}</text>`;
  series.forEach((sr, j) => sr.vals.forEach((v, i) => { if (!v) return; s += `<rect ${A ? `class="bin" style="animation-delay:${i * 20}ms" ` : ''}x="${L + i * bw + g + j * (w + g)}" y="${y(v)}" width="${w}" height="${Math.max(0, y(0) - y(v))}" rx="1.5" fill="${sr.color}"><title>${esc(labels[i])} ${esc(sr.name)} ${W.yen(v)}</title></rect>`; }));
  if (opts.line) { const lv = opts.line.vals; const lt = W.ticks(0, Math.max(1, ...lv.filter(v => v != null))); const lh = lt.at(-1); const y2 = v => T + (lh - v) / lh * (H - T - B);
    for (const v of lt) s += `<text x="${Wd - R + 6}" y="${y2(v) + 4}" font-size="10" fill="${opts.line.color}">${W.wan(v)}</text>`;
    const segs = [[]]; lv.forEach((v, i) => { if (v == null) { if (segs.at(-1).length) segs.push([]); } else segs.at(-1).push(`${(L + i * bw + bw / 2).toFixed(1)},${y2(v).toFixed(1)}`); });   // null 處斷開
    for (const g of segs) if (g.length) s += `<polyline points="${g.join(' ')}" fill="none" stroke="${opts.line.color}" stroke-width="2"${A ? ' pathLength="1" class="lin"' : ''}/>`;
    s += lv.map((v, i) => v == null ? '' : `<circle cx="${L + i * bw + bw / 2}" cy="${y2(v)}" r="2.8" fill="${opts.line.color}"${A ? ' class="dot"' : ''}/>`).join(''); }
  const step = Math.ceil(n / (Wd < 420 ? 6 : 12));
  labels.forEach((lb, i) => { if (i % step === 0 || i === n - 1) s += `<text x="${L + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#8e8e93">${esc(lb)}</text>`; });
  return s + '</svg>';
}); };
/* 折線圖：vals 可有 null（斷開）；opts.neg＝負值的點用紅色（結餘用）；opts.color 線色 */
W.lineChart = (el, labels, vals, opts = {}) => { const color = opts.color || '#3d8bfd', sig = JSON.stringify([labels, vals, color]);
  if (el._lsig === sig && el.querySelector('svg')) return; el._lsig = sig;
  W.drawFig(el, (Wd, H) => {
    const L = 44, R = 12, T = 12, B = 26, n = labels.length; if (!n) return '';
    const vs = vals.filter(v => v != null), lo = Math.min(0, ...vs), hi = Math.max(1, ...vs), tk = W.ticks(lo, hi), t0 = tk[0], t1 = tk.at(-1);
    const x = i => n === 1 ? (L + Wd - R) / 2 : L + i * (Wd - L - R) / (n - 1), y = v => T + (t1 - v) / (t1 - t0 || 1) * (H - T - B);
    let s = `<svg viewBox="0 0 ${Wd} ${H}">`;
    for (const v of tk) s += `<line x1="${L}" x2="${Wd - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 && t0 < 0 ? '#636366' : '#2c2c2e'}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="#8e8e93">${W.wan(v)}</text>`;
    const segs = [[]]; vals.forEach((v, i) => { if (v == null) { if (segs.at(-1).length) segs.push([]); } else segs.at(-1).push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`); });
    for (const g of segs) if (g.length) s += `<polyline points="${g.join(' ')}" fill="none" stroke="${color}" stroke-width="2"/>`;
    vals.forEach((v, i) => { if (v != null) s += `<circle cx="${x(i)}" cy="${y(v)}" r="3.2" fill="${opts.neg && v < 0 ? '#ff5b55' : color}"><title>${esc(labels[i])} ${W.yen(v)}</title></circle>`; });
    const step = Math.ceil(n / (Wd < 420 ? 6 : 12));
    labels.forEach((lb, i) => { if (i % step === 0 || i === n - 1) s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#8e8e93">${esc(lb)}</text>`; });
    return s + '</svg>'; }); };
W.legend = items => `<div class="lgd">${items.map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div>`;
}
