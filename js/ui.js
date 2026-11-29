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
 * 時間、曲線在 style.css 最上面的 --dur、--ease；「減少動態效果」時 W.reduced() 為真，JS 端的動畫一律跳過 */
W.reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const msVar = (n, d) => (parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)) || d) * 1000;   // 讀 style.css 的 --dur 等變數（秒）
const leave = (el, ms = msVar('--dur-l', .55)) => { el.classList.add('out'); el.style.pointerEvents = 'none'; if (W.reduced()) el.remove(); else setTimeout(() => el.remove(), ms); };   // 淡出／滑出後才移除，期間不擋點擊
W.restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); el.addEventListener('animationend', e => { if (e.target === el) el.classList.remove(cls); }, {once: true}); };
// 數字從舊值跑到新值（0.8 秒 ease-out，維持千分位）；el._v 記住上一次的值，第一次從 0 開始
W.countUp = (el, to, fmt = v => Math.round(v).toLocaleString('ja-JP')) => {
  const from = el._v ?? 0, pre = el.dataset.pre || ''; el._v = to; cancelAnimationFrame(el._raf);
  if (W.reduced() || from === to) { el.textContent = pre + fmt(to); return; }
  const t0 = performance.now(), D = 800; el.textContent = pre + fmt(from);
  const step = now => { const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3); el.textContent = pre + fmt(k < 1 ? from + (to - from) * e : to); if (k < 1) el._raf = requestAnimationFrame(step); };
  el._raf = requestAnimationFrame(step);
};
// 畫面重畫後，data-count 的大數字從上次的值跑到新值（同一個 key、值沒變就不重播）
// 規則同圖表：進入分頁（W.setTab）、進入 App 時從 0 重跑；換年月、篩選等（經過 W.transition）從舊值跑；同頁背景重畫直接顯示
const cntPrev = {};
W.countAll = root => root.querySelectorAll('[data-count]').forEach(el => { const k = ((W.U && W.U.tab) || '') + ':' + el.dataset.count, to = +el.dataset.val, cur = el.dataset.cur || 'JPY';
  const had = k in cntPrev; el._v = had ? (animOn ? cntPrev[k] : to) : 0; cntPrev[k] = to; W.countUp(el, to, v => W.amt(v, cur)); });
/* ---- 換畫面轉場：所有會換掉整塊內容的地方都經過 W.transition(update, dir) ----
 * dir：'fade'（只淡入淡出）、'left'（新內容從右邊來）、'right'（從左邊來）、'up'（從下方飄上來）
 * opts.top：順便捲回頂端（在舊內容還蓋著時跳，看不到畫面跳）；opts.long：用 --dur-l（大轉場）
 * 有 View Transitions API 就用它（只動主畫面，底部分頁不動）；沒有就把舊內容複製一份疊在上面淡出，新內容在底下淡入，中間不會空白。
 * 連點時新的直接接手（View Transitions 會跳過舊的；備用做法直接拿掉舊的那份），不排隊。 */
let vtCur = null, ghost = null;
// 固定不動的部分（標題列、提示列、主分段按鈕）：不跟著轉場（View Transitions 用各自的 view-transition-name；備用做法不複製它們）
const FIXED = ':scope > .top, :scope > .banner, :scope > .mseg';
W.transition = (update, dir = 'fade', opts = {}) => {
  const app = document.getElementById('app'), root = document.documentElement, d = W.reduced() ? 'fade' : dir;
  const run = () => { animOn = !opts.quiet; try { update(); } finally { animOn = false; } if (opts.top) window.scrollTo({top: 0, behavior: 'instant'}); };
  if (!app || document.hidden) return run();
  if (document.startViewTransition && !W.noVT) {
    root.dataset.vt = d; root.classList.toggle('vtl', !!opts.long);
    const t = vtCur = document.startViewTransition(run);
    t.finished.finally(() => { if (vtCur === t) { delete root.dataset.vt; root.classList.remove('vtl'); vtCur = null; } });
    return t;
  }
  if (ghost) { ghost.remove(); ghost = null; }
  const r = app.getBoundingClientRect(), g = app.cloneNode(true);
  g.removeAttribute('id'); g.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); g.classList.remove('vin', 'vlong', 'under');
  g.querySelectorAll(FIXED).forEach(e => { e.style.visibility = 'hidden'; });   // 只淡出內容區（固定部分留給新畫面，不重影）
  g.querySelectorAll('.vin').forEach(e => e.classList.remove('vin', 'vlong'));
  g.classList.add('vghost'); g.dataset.dir = d; g.setAttribute('aria-hidden', 'true'); g.inert = true;
  Object.assign(g.style, {left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: Math.max(0, innerHeight - r.top) + 'px'});
  document.body.append(g); ghost = g;
  run();
  app.dataset.dir = d;
  const fixed = new Set(app.querySelectorAll(FIXED));
  for (const c of app.children) if (!fixed.has(c)) { c.classList.toggle('vlong', !!opts.long); W.restart(c, 'vin'); }
  setTimeout(() => { g.remove(); if (ghost === g) ghost = null; }, 260);
};
// 分段按鈕往哪邊換：點的按鈕在目前選的右邊 → 'left'（新內容從右邊來）；‹ › 同理
W.segDir = b => { const bs = [...b.parentElement.querySelectorAll(':scope > button')], on = b.parentElement.querySelector(':scope > button.on'); return bs.indexOf(b) > bs.indexOf(on) ? 'left' : 'right'; };
W.navDir = b => b === b.parentElement.querySelector('.ar') ? 'right' : 'left';
// 分段按鈕：白色底塊（.segi）用 translateX 從舊位置滑到新位置；換了選項時，下面的內容淡入
const segPos = {};
W.segFx = root => root.querySelectorAll('.segc, .cap.seg').forEach(c => {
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
  } else { ind.style.transition = 'none'; ind.style.transform = `translateX(${x}px)`; void ind.offsetWidth; ind.style.transition = ''; }   // 沒換選項（或第一次畫）：直接放好，不從 0 滑過來
});
// 圖表進場動畫要不要播：key 帶分頁前綴（'pay:bar'、'sum:bar'、'rec:pie'）
//  播：進入分頁（W.setTab 清掉該頁簽章）、進入 App（start 清掉全部）、經過 W.transition 且資料真的變了（換年月、種類、篩選）
//  不播：同頁背景重畫（W.render 直接呼叫）、存檔／匯入後回列表（W.transition 帶 quiet）、從明細／新增畫面／提示視窗返回
const sigs = {}; let animOn = false;
W.changed = (key, sig) => { const had = key in sigs, c = sigs[key] !== sig; sigs[key] = sig; return !W.reduced() && (!had || (c && animOn)); };
W.resetFx = tab => { for (const o of [sigs, cntPrev]) for (const k of Object.keys(o)) if (!tab || k.startsWith(tab + ':')) delete o[k]; };
W.toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = m; document.body.append(t); setTimeout(() => leave(t, msVar('--dur-s', .28)), 2600); };
W.alert = (title, msg, btns) => {
  const m = document.createElement('div'); m.className = 'mask dim'; m.style.cssText = 'display:grid;place-items:center';
  m.innerHTML = `<div class="alert" role="dialog"><div class="at">${esc(title)}</div>${msg ? `<div class="am">${esc(msg)}</div>` : ''}<div class="ab2">${btns.map((b, i) => `<button data-i="${i}" class="${b.s || ''}">${esc(b.t)}</button>`).join('')}</div></div>`;
  m.onclick = e => { const b = e.target.closest('button'); if (!b || m.classList.contains('out')) return; leave(m, msVar('--dur', .42)); btns[+b.dataset.i].f?.(); };
  document.body.append(m);
};
W.confirm = (title, msg, ok, f) => W.alert(title, msg, [{t: '取消'}, {t: ok, s: 'd', f}]);
const stack = W.stack = [];
// push：新頁從右滑入，底下那層往左移 30% 並變暗（也不能再點，避免連點開兩頁）；modal：從下方升起＋遮罩淡入。關閉時反向
W.page = (type, build) => {
  const under = type === 'push' ? (stack.filter(x => !x.closing).at(-1)?.el || document.getElementById('app')) : null;
  let mask = null; if (type === 'modal') { mask = document.createElement('div'); mask.className = 'pmask'; document.body.append(mask); }
  const el = document.createElement('div'); el.className = 'page ' + type; el.innerHTML = '<div class="in"></div>'; document.body.append(el);
  if (under) under.classList.add('under');
  const p = {el, in: el.firstChild,
    close() { if (p.closing) return; p.closing = true; const i = stack.indexOf(p); if (i >= 0) stack.splice(i, 1);
      if (under && !stack.some(x => x.under === under)) under.classList.remove('under');
      leave(el); if (mask) leave(mask); p.onclose?.(); },
    refresh() { const y = el.scrollTop; build(p); el.scrollTop = y; }, under};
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
  const close = () => { m.remove(); leave(pop, msVar('--dur-s', .28)); }; m.onclick = close; pop.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; close(); items[+b.dataset.i].f(); };
};
W.seg = (name, opts, cur) => `<div class="cap seg">${opts.map(([v, t]) => `<button data-${name}="${esc(v)}" class="${String(v) === String(cur) ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>`;
W.drawFig = (el, fn) => { let lw = 0, lh = 0; const go = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || (w === lw && h === lh)) return; lw = w; lh = h; el.innerHTML = fn(w, h); }; go(); new ResizeObserver(go).observe(el); };
W.ticks = (lo, hi, n = 4) => { if (lo === hi) hi = lo + 1; const st0 = (hi - lo) / n; const mag = 10 ** Math.floor(Math.log10(st0)); const st = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => x >= st0); const t = []; for (let v = Math.floor(lo / st) * st; v <= Math.ceil(hi / st) * st + st / 2; v += st) t.push(v); return t; };
W.wan = v => { const a = Math.abs(v); return a >= 1e4 ? `${+(v / 1e4).toFixed(a >= 1e5 ? 0 : 1)}萬` : String(Math.round(v)); };
/* 長條圖：series=[{name,color,vals}]，line 可選 */
W.barChart = (el, labels, series, opts = {}) => { let anim = W.changed(((W.U && W.U.tab) || '') + ':bar:' + (el.id || ''), JSON.stringify([labels, series.map(s => s.vals), opts.line && opts.line.vals])); W.drawFig(el, (Wd, H) => {
  const A = anim; anim = false;   // 只有第一次畫（資料變了）才播：長條從底部長上來、折線由左畫到右
  const L = 44, R = opts.line ? 44 : 10, T = 12, B = 26, n = labels.length; if (!n) return '';
  // null＝沒有資料：不畫柱、不算進刻度
  const max = Math.max(1, ...series.flatMap(s => s.vals).filter(v => v != null)); const tk = W.ticks(0, max); const hi = tk.at(-1); const y = v => T + (hi - v) / hi * (H - T - B);
  const bw = (Wd - L - R) / n, g = Math.max(1, bw * .16), w = Math.max(1.5, (bw - g * (series.length + 1)) / series.length);
  let s = `<svg viewBox="0 0 ${Wd} ${H}">`;
  for (const v of tk) s += `<line x1="${L}" x2="${Wd - R}" y1="${y(v)}" y2="${y(v)}" stroke="#2c2c2e"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="#8e8e93">${W.wan(v)}</text>`;
  series.forEach((sr, j) => sr.vals.forEach((v, i) => { if (!v) return; s += `<rect ${A ? `class="bin" style="animation-delay:${i * 30}ms" ` : ''}x="${L + i * bw + g + j * (w + g)}" y="${y(v)}" width="${w}" height="${Math.max(0, y(0) - y(v))}" rx="1.5" fill="${sr.color}"><title>${esc(labels[i])} ${esc(sr.name)} ${W.yen(v)}</title></rect>`; }));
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
