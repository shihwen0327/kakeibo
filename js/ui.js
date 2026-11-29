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
/* ---- 動畫共用（iOS 原生做法）----
 * 換畫面只有兩種：瞬間換，或整塊不透明地滑動（只動 transform，內容任何時候都不半透明）。
 * 例外只有遮罩、提示視窗、toast 可以淡入淡出。
 * 時間、曲線在 style.css 最上面（--t-push、--e-push、--e-sheet…）；「減少動態效果」時 W.reduced() 為真 → 全部瞬間到位 */
W.reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const E_PUSH = 'cubic-bezier(.2,.8,.2,1)', E_SHEET = 'cubic-bezier(.32,.72,0,1)', T_PUSH = 350;
const leave = (el, ms = T_PUSH) => { el.classList.add('out'); el.style.pointerEvents = 'none'; if (W.reduced()) el.remove(); else setTimeout(() => el.remove(), ms); };   // 滑出／淡出後才移除，期間不擋點擊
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
W.countAll = root => root.querySelectorAll('[data-count]').forEach(el => { if (el.closest('.slold')) return;
  const k = ((W.U && W.U.tab) || '') + ':' + el.dataset.count, to = +el.dataset.val, cur = el.dataset.cur || 'JPY', had = k in cntPrev;
  el._v = had ? (animOn ? cntPrev[k] : to) : 0; cntPrev[k] = to; W.countUp(el, to, v => W.amt(v, cur)); });

/* ---- 換內容 ----
 * W.transition(update, dir, opts)：dir 'left'／'right' → 內容區整塊推移（W.slide）；其他 → 瞬間換。
 * opts.quiet：圖表、數字不重播（存檔、匯入後）；opts.top：捲回頂端；opts.patch：只換有變的區塊（W.patch） */
const run = (update, opts = {}) => { animOn = !opts.quiet; try { update(); } finally { animOn = false; } if (opts.top) window.scrollTo({top: 0, behavior: 'instant'}); };
W.transition = (update, dir, opts = {}) => (dir === 'left' || dir === 'right') ? W.slide(update, dir, opts) : run(update, opts);
// 固定不動的部分：標題列、提示列、主分段按鈕；其餘是內容區
const isFixed = c => c.matches('.top, .banner, .mseg, .slold');
const contentOf = app => [...app.children].filter(c => !isFixed(c));
// 內容區整塊推移：舊內容複製一份（不透明、不淡出）往一邊滑走，新內容從另一邊並排滑進來；0.35 秒
// 推移中又點：舊的那份直接拿掉，目前的新內容從它現在的位置接續當成「舊的」，不排隊、不疊出第三塊
let slideCur = null;
W.slideFrom = null;   // 手勢放開時的位置（px），讓推移從手指所在處接續
W.slide = (update, dir, opts = {}) => {
  const app = document.getElementById('app'), cur = app ? contentOf(app) : [];
  if (!app || !cur.length || document.hidden) { W.slideFrom = null; return run(update, opts); }
  const x0 = W.slideFrom ?? txOf(cur[0]); W.slideFrom = null;
  if (slideCur) { slideCur.old.remove(); slideCur = null; }
  if (W.reduced()) { cur.forEach(c => { c.style.transform = ''; }); return run(update, opts); }
  const Wd = app.clientWidth, sgn = dir === 'left' ? -1 : 1, first = cur[0];
  const old = document.createElement('div'); old.className = 'slold'; old.setAttribute('aria-hidden', 'true'); old.inert = true;
  for (const c of cur) { const k = c.cloneNode(true); k.removeAttribute('id'); k.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); k.getAnimations?.().forEach(a => a.cancel()); k.style.transform = ''; old.append(k); }
  const mt = parseFloat(getComputedStyle(first).marginTop) || 0, r = first.getBoundingClientRect();
  old.style.top = (first.offsetTop - mt) + 'px'; old.style.height = Math.max(0, innerHeight - r.top + mt) + 'px';
  run(update, opts);
  app.append(old);
  const nw = contentOf(app); nw.forEach(c => { c.style.transform = ''; });
  const a = old.animate([{transform: `translateX(${x0}px)`}, {transform: `translateX(${sgn * Wd}px)`}], {duration: T_PUSH, easing: E_PUSH, fill: 'forwards'});
  for (const c of nw) c.animate([{transform: `translateX(${x0 - sgn * Wd}px)`}, {transform: 'translateX(0)'}], {duration: T_PUSH, easing: E_PUSH});
  const s = slideCur = {old}; a.finished.then(() => { old.remove(); if (slideCur === s) slideCur = null; }, () => {});
};
// 同一頁的小操作：只換有變的區塊（最上層區塊用 data-k 對應，沒有 data-k 就用順序）；HTML 相同的保留舊節點完全不動，不同的瞬間替換
W.patch = (box, html) => {
  const t = document.createElement('template'); t.innerHTML = html;
  const old = new Map(); [...box.children].forEach((c, i) => { if (!c.classList.contains('slold')) old.set(c.dataset.k || '#' + i, c); });
  const out = [...t.content.children].map((n, i) => { const o = old.get(n.dataset.k || '#' + i), src = n.outerHTML; if (o && o._src === src) return o; n._src = src; return n; });
  const keep = new Set(out); [...box.children].forEach(c => { if (!keep.has(c) && !c.classList.contains('slold')) c.remove(); });
  let ref = box.firstElementChild; while (ref && ref.classList.contains('slold')) ref = ref.nextElementSibling;
  for (const n of out) { if (n === ref) { ref = ref.nextElementSibling; continue; } box.insertBefore(n, ref); }
};
// 各頁把 HTML 放進 #app：一般整個換；W.render({patch: true}) 時只換有變的區塊
W.setApp = (app, h) => { if (W.patchMode) return W.patch(app, h); app.innerHTML = h; for (const c of app.children) c._src = c.outerHTML; };
// 分段按鈕往哪邊換：點的按鈕在目前選的右邊 → 'left'（新內容從右邊來）；‹ › 同理
W.segDir = b => { const bs = [...b.parentElement.querySelectorAll(':scope > button')], on = b.parentElement.querySelector(':scope > button.on'); return bs.indexOf(b) > bs.indexOf(on) ? 'left' : 'right'; };
W.navDir = b => b === b.parentElement.querySelector('.ar') ? 'right' : 'left';
// 分段按鈕：選中的亮塊（.segi）用 transform 從舊位置滑到新位置（0.25 秒）
const segPos = {};
W.segFx = root => root.querySelectorAll('.segc, .cap.seg').forEach(c => {
  if (c.closest('.slold')) return;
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

/* ---- 提示、toast ---- */
W.toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = m; document.body.append(t); setTimeout(() => leave(t, 300), 2600); };
W.alert = (title, msg, btns) => {
  const m = document.createElement('div'); m.className = 'mask dim'; m.style.cssText = 'display:grid;place-items:center';
  m.innerHTML = `<div class="alert" role="dialog"><div class="at">${esc(title)}</div>${msg ? `<div class="am">${esc(msg)}</div>` : ''}<div class="ab2">${btns.map((b, i) => `<button data-i="${i}" class="${b.s || ''}">${esc(b.t)}</button>`).join('')}</div></div>`;
  m.onclick = e => { const b = e.target.closest('button'); if (!b || m.classList.contains('out')) return; leave(m, 250); btns[+b.dataset.i].f?.(); };
  document.body.append(m);
};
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
  const OFF = push ? 'translateX(100%)' : 'translateY(100%)';
  el.style.transform = OFF; document.body.append(el); void el.offsetWidth;
  el.style.transform = ''; shade.classList.add('on');
  if (under) under.classList.add('under');
  const p = {el, in: el.firstChild, under,
    close() { if (p.closing) return; p.closing = true; const i = stack.indexOf(p); if (i >= 0) stack.splice(i, 1);
      if (under && !stack.some(x => x.under === under)) { under.classList.remove('under'); under.style.transition = ''; under.style.transform = ''; }
      el.style.transition = ''; el.style.transform = OFF; shade.style.transition = ''; shade.style.opacity = ''; shade.classList.remove('on');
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
  const close = () => { m.remove(); leave(pop, 250); }; m.onclick = close; pop.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; close(); items[+b.dataset.i].f(); };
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
W.legend = items => `<div class="lgd">${items.map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div>`;
}
