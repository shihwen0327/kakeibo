/* Wen 記帳 — 小幫手：三隻原創小角色，坐在分頁列左上方一起工作
 *  小記（藍，拿筆記本）：收支紀錄 → 寫好的紙條傳給小錢
 *  小錢（綠，拿計算機）：薪資、稅金 → 算好的信封交給小送
 *  小送（橘，背信封）：同步到 Google 試算表、備份
 * 互動：對操作有反應（看 toast、待送清單）、說話泡泡（提醒、數字）、點角色會有反應
 * 設定：資料頁「小幫手」可以關掉（存在這台裝置）；減少動態效果時不跳、不做閒置動畫 */
'use strict';
{
const {S, esc} = W;
const KEY = 'wen_crew', HI = 'wen_crew_hi', RMD = 'wen_crew_rmd';
const ls = {get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }};
const yen = v => '¥' + W.yen(v);

/* ---- 角色圖（viewBox 60×64，腳底在 y≈62） ---- */
const eyes = (y = 33) => `<g class="c-eyes"><ellipse cx="23" cy="${y}" rx="5" ry="6" fill="#fff"/><ellipse cx="37" cy="${y}" rx="5" ry="6" fill="#fff"/>
  <g class="c-pupils"><circle cx="24" cy="${y + 1}" r="2.7" fill="#1b1b1f"/><circle cx="38" cy="${y + 1}" r="2.7" fill="#1b1b1f"/><circle cx="25" cy="${y - .3}" r=".9" fill="#fff"/><circle cx="39" cy="${y - .3}" r=".9" fill="#fff"/></g></g>`;
const mouths = (y = 44, c = '#1b1b1f') => `<path class="m-n" d="M26 ${y} Q30 ${y + 3} 34 ${y}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>
  <path class="m-h" d="M25 ${y - 1} Q30 ${y + 7} 35 ${y - 1} Z" fill="${c}"/><path class="m-s" d="M26 ${y + 2} Q30 ${y - 1} 34 ${y + 2}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`;
const cheeks = (y = 40) => `<ellipse cx="17" cy="${y}" rx="3" ry="2" fill="#ff7aa2" opacity=".55"/><ellipse cx="43" cy="${y}" rx="3" ry="2" fill="#ff7aa2" opacity=".55"/>`;
const sweat = `<path class="c-sweat" d="M47 20 Q49 25 47 27 Q45 25 47 20 Z" fill="#7cc4ff"/>`;
const ART = {
  ki: `<svg viewBox="0 0 60 64" aria-hidden="true"><ellipse cx="30" cy="62" rx="14" ry="2.2" fill="rgba(0,0,0,.35)"/><g class="c-body">
    <path d="M27 14 Q29 6 33 9 Q31 11 31 15 Z" fill="#2f6fd6"/>
    <rect x="10" y="14" width="40" height="47" rx="20" fill="#3d8bfd"/><ellipse cx="30" cy="48" rx="13" ry="11" fill="#bcd8ff"/>
    ${eyes(32)}${cheeks(40)}<path d="M27.5 38.5 L32.5 38.5 L30 42 Z" fill="#ffb02e"/>${mouths(45)}
    <g class="c-arm c-arm-r"><rect x="31" y="47" width="15" height="12" rx="2" fill="#fff"/><path d="M34 51h9M34 54h9M34 57h6" stroke="#9db8e6" stroke-width="1"/></g>
    <g class="c-arm c-pen"><path d="M14 50 L22 44" stroke="#ffd60a" stroke-width="3" stroke-linecap="round"/><path d="M22 44 L23.5 43" stroke="#333" stroke-width="2" stroke-linecap="round"/></g>${sweat}</g></svg>`,
  zen: `<svg viewBox="0 0 60 64" aria-hidden="true"><ellipse cx="30" cy="62" rx="14" ry="2.2" fill="rgba(0,0,0,.35)"/><g class="c-body">
    <ellipse cx="23" cy="60" rx="5" ry="2.6" fill="#2fb24a"/><ellipse cx="37" cy="60" rx="5" ry="2.6" fill="#2fb24a"/>
    <circle cx="30" cy="37" r="22" fill="#4cd964" stroke="#2fb24a" stroke-width="3"/><circle cx="30" cy="37" r="16.5" fill="none" stroke="#7ee68f" stroke-width="1.2" opacity=".8"/>
    <path d="M27 13.5 L30 17 L33 13.5" fill="none" stroke="#1d7a31" stroke-width="1.8" stroke-linecap="round"/>
    ${eyes(32)}${cheeks(40)}${mouths(44, '#123d1a')}
    <g class="c-arm c-calc"><rect x="34" y="44" width="15" height="17" rx="2.5" fill="#2b2b30"/><rect x="36" y="46" width="11" height="4" rx="1" fill="#9be7a9"/>
      <g fill="#8e8e93"><rect x="36" y="52" width="3" height="2.4" rx=".6"/><rect x="40" y="52" width="3" height="2.4" rx=".6"/><rect x="44" y="52" width="3" height="2.4" rx=".6"/><rect x="36" y="56" width="3" height="2.4" rx=".6"/><rect x="40" y="56" width="3" height="2.4" rx=".6"/><rect x="44" y="56" width="3" height="2.4" rx=".6" fill="#ff9f0a"/></g></g>
    <g class="c-arm c-tap"><ellipse cx="34" cy="50" rx="3.4" ry="2.8" fill="#4cd964" stroke="#2fb24a" stroke-width="1.5"/></g>${sweat}</g></svg>`,
  so: `<svg viewBox="0 0 60 64" aria-hidden="true"><ellipse cx="30" cy="62" rx="14" ry="2.2" fill="rgba(0,0,0,.35)"/><g class="c-body">
    <g class="c-leg c-leg1"><rect x="20" y="53" width="7" height="9" rx="3.5" fill="#c46f00"/></g><g class="c-leg c-leg2"><rect x="33" y="53" width="7" height="9" rx="3.5" fill="#c46f00"/></g>
    <rect x="11" y="17" width="38" height="41" rx="18" fill="#ff9f0a"/>
    <path d="M12 24 Q30 8 48 24 Z" fill="#c46f00"/><path d="M40 22 Q52 22 54 25 Q46 26 40 25 Z" fill="#a95f00"/><circle cx="30" cy="15.5" r="2" fill="#ffd60a"/>
    ${eyes(33)}${cheeks(41)}${mouths(45, '#4a2a00')}
    <path d="M14 30 L44 54" stroke="#7a4a00" stroke-width="2" opacity=".6"/>
    <g class="c-arm c-env"><rect x="33" y="46" width="15" height="11" rx="1.5" fill="#fff"/><path d="M33.5 46.5 L40.5 52 L47.5 46.5" fill="none" stroke="#c9c9ce" stroke-width="1.2"/></g>${sweat}</g></svg>`
};
const CREW = [{k: 'ki', name: '小記', role: '收支紀錄'}, {k: 'zen', name: '小錢', role: '薪資、稅金'}, {k: 'so', name: '小送', role: '同步'}];

/* ---- 台詞：照 App 裡的數字講 ---- */
const monthRecs = () => { const k = W.monthKey(W.today()), [a, b] = W.monthRange(k); return S.recs.filter(r => r.cur === 'JPY' && r.d >= a && r.d <= b); };
const LINES = {
  ki: () => { const L = monthRecs(), e = L.filter(r => !r.t), by = {}; e.forEach(r => { const g = r.p || r.c; by[g] = (by[g] || 0) + r.a; });
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0], latest = S.recs[0];
    return [e.length ? `這個月記了 ${e.length} 筆支出，一共 ${yen(e.reduce((s, r) => s + r.a, 0))}` : '這個月還沒有支出紀錄，匯入 CSV 我就開始寫！',
      top && `這個月花最多的是「${top[0]}」${yen(top[1])}`, latest && `收支紀錄最新是 ${W.ymd(latest.d)}，我都記下來了`, '紙條寫好就交給小錢算 ✎'].filter(Boolean); },
  zen: () => { const y = new Date().getFullYear(), L = W.slips().filter(p => +p.payDate.slice(0, 4) === y), out = [];
    if (L.length) out.push(`${y} 年總支給 ${yen(L.reduce((s, p) => s + +p.gross, 0))}，實領 ${yen(L.reduce((s, p) => s + +p.net, 0))}`);
    try { const t = W.taxYear(y); if (t.inc) out.push(t.diff >= 0 ? `所得税試算：年底大概可以退 ${yen(t.diff)}` : `所得税試算：可能要補 ${yen(-t.diff)}`); } catch (e) {}
    try { const B = W.monthBalance(y); if (B.avg != null) out.push(`今年平均儲蓄率 ${Math.round(B.avg * 100)}%，${B.avg >= .2 ? '很棒喔！' : '我們一起加油'}`); } catch (e) {}
    out.push(L.length ? '薪資單交給我，我來對帳' : '還沒有今年的薪資單，右上角「＋」可以上傳'); return out; },
  so: () => { const be = W.Store.be, n = be && be.pending ? be.pending().length : 0;
    if (W.Store.mode !== 'gas') return ['目前資料只存在這台手機', '到「資料 → 儲存位置」連上 Google 試算表，我就能幫你送過去'];
    return [n ? `還有 ${n} 筆等我送到試算表${be.fails() ? '，網路好了我馬上送' : ''}` : '資料都同步到 Google 試算表了 ✓',
      W.lastSync && `上次跟試算表同步是 ${new Date(W.lastSync).toLocaleTimeString('ja-JP', {hour: '2-digit', minute: '2-digit'})}`, '每月 1 日我會把備份放到 Drive'].filter(Boolean); }
};

/* ---- 畫面 ---- */
const red = () => W.reduced();
let root = null, bubble = null, bubT = 0, turn = {ki: 0, zen: 0, so: 0}, workT = 0, running = false, sadT = 0;
const el = k => root && root.querySelector(`[data-crew="${k}"]`);
function build() {
  root = document.createElement('div'); root.className = 'crew'; root.hidden = true; root.setAttribute('aria-label', '小幫手');
  root.innerHTML = CREW.map(c => `<button class="cm cm-${c.k}" data-crew="${c.k}" aria-label="${c.name}（${c.role}）：點一下聽它說"><span class="cm-i">${ART[c.k]}</span></button>`).join('') + '<span class="crew-fly" aria-hidden="true"></span>';
  bubble = document.createElement('div'); bubble.className = 'crew-bub'; bubble.setAttribute('role', 'status'); bubble.hidden = true;
  document.body.append(root, bubble);
  root.addEventListener('click', e => { const b = e.target.closest('[data-crew]'); if (!b) return; const k = b.dataset.crew;
    hop(k); const L = LINES[k](); say(k, L[turn[k]++ % L.length]); });
  bubble.addEventListener('click', e => { const a = e.target.closest('[data-bact]'); hideBubble(); if (a && bubble._act) bubble._act(); });
}
const mood = (k, m, ms = 1600) => { const b = el(k); if (!b) return; b.classList.remove('happy', 'sad'); if (m) b.classList.add(m); clearTimeout(b._mt); if (m && ms) b._mt = setTimeout(() => b.classList.remove(m), ms); };
const HOP = [{transform: 'translateY(0) scale(1,1)'}, {offset: .18, transform: 'translateY(0) scale(1.12,.86)'}, {offset: .5, transform: 'translateY(-15px) scale(.94,1.08)'},
  {offset: .8, transform: 'translateY(0) scale(1.08,.92)'}, {transform: 'translateY(0) scale(1,1)'}];
function hop(k, delay = 0) { const b = el(k); if (!b || root.hidden) return; mood(k, 'happy'); if (red()) return;
  b.animate(HOP, {duration: 620, delay, easing: 'cubic-bezier(.3,.7,.4,1)'}); }
function look(dx) { if (!root || root.hidden || red()) return; root.querySelectorAll('.c-pupils').forEach(p => p.animate([{transform: 'translateX(0)'}, {offset: .2, transform: `translateX(${dx * 2}px)`}, {offset: .8, transform: `translateX(${dx * 2}px)`}, {transform: 'translateX(0)'}], {duration: 1200, easing: 'ease-in-out'})); }
function say(k, text, act) {
  if (!root || root.hidden || !text) return; clearTimeout(bubT);
  bubble.innerHTML = `<b>${esc(CREW.find(c => c.k === k).name)}</b><span>${esc(text)}</span>${act ? `<button class="pb sm" data-bact>${esc(act.label)}</button>` : ''}`;
  bubble._act = act && act.f; bubble.dataset.who = k; bubble.hidden = false;
  const b = el(k).getBoundingClientRect(); bubble.style.setProperty('--tail', Math.max(16, b.left + b.width / 2 - 16) + 'px');
  bubble.classList.remove('in'); void bubble.offsetWidth; bubble.classList.add('in');
  bubT = setTimeout(hideBubble, act ? 9000 : 4800);
}
function hideBubble() { clearTimeout(bubT); if (bubble) { bubble.hidden = true; bubble._act = null; } }
// 一起工作：小記把紙條丟給小錢、小錢把信封交給小送（每 25〜45 秒一次；在背景、減少動態、有開著的頁面時不做）
function pass(from, to, kind) { const f = root.querySelector('.crew-fly'), a = el(from).getBoundingClientRect(), b = el(to).getBoundingClientRect(), r = root.getBoundingClientRect();
  f.className = 'crew-fly ' + kind; const x0 = a.left - r.left + a.width * .62, x1 = b.left - r.left + b.width * .4, y = a.height * .45;
  return f.animate([{transform: `translate(${x0}px,${y}px) rotate(0)`, opacity: 1}, {offset: .5, transform: `translate(${(x0 + x1) / 2}px,${y - 26}px) rotate(180deg)`, opacity: 1}, {transform: `translate(${x1}px,${y}px) rotate(360deg)`, opacity: 1}],
    {duration: 700, easing: 'cubic-bezier(.4,0,.4,1)'}).finished.catch(() => {}).then(() => { f.className = 'crew-fly'; }); }
async function work() {
  clearTimeout(workT); workT = setTimeout(work, 9000 + Math.random() * 9000);
  if (!root || root.hidden || document.hidden || red() || running) return;
  await pass('ki', 'zen', 'paper'); hop('zen'); await new Promise(r => setTimeout(r, 1400));
  if (root.hidden) return; await pass('zen', 'so', 'env'); run(true); setTimeout(() => { if (!syncing) run(false); hop('so'); }, 1300);
}
const FID = {
  hop: b => b.animate([{transform: 'translateY(0)'}, {offset: .35, transform: 'translateY(-9px)'}, {offset: .7, transform: 'translateY(0) scale(1.06,.94)'}, {transform: 'translateY(0)'}], {duration: 520, easing: 'ease-out'}),
  wiggle: b => b.animate([{transform: 'rotate(0)'}, {transform: 'rotate(-9deg)'}, {transform: 'rotate(8deg)'}, {transform: 'rotate(-5deg)'}, {transform: 'rotate(0)'}], {duration: 700, easing: 'ease-in-out'}),
  spin: b => b.animate([{transform: 'scaleX(1)'}, {offset: .5, transform: 'scaleX(-1)'}, {transform: 'scaleX(1)'}], {duration: 600, easing: 'ease-in-out'}),
  peek: (b, k) => { const i = CREW.findIndex(c => c.k === k), d = i === 0 ? 1 : i === 2 ? -1 : (Math.random() < .5 ? -1 : 1);
    b.querySelector('.c-pupils').animate([{transform: 'translateX(0)'}, {offset: .15, transform: `translateX(${d * 2.5}px)`}, {offset: .85, transform: `translateX(${d * 2.5}px)`}, {transform: 'translateX(0)'}], {duration: 1600});
    return b.animate([{transform: 'rotate(0)'}, {offset: .2, transform: `rotate(${d * 7}deg)`}, {offset: .8, transform: `rotate(${d * 7}deg)`}, {transform: 'rotate(0)'}], {duration: 1600, easing: 'ease-in-out'}); }
};
function fidget() {
  setTimeout(fidget, 3000 + Math.random() * 4000);
  if (!root || root.hidden || document.hidden || red()) return;
  const c = CREW[Math.random() * 3 | 0], b = el(c.k), i = b && b.querySelector('.cm-i'); if (!i || i.getAnimations().some(x => !(window.CSSAnimation && x instanceof CSSAnimation)) || b.classList.contains('run')) return;   // 閒置晃動（CSS）不算「忙」
  const acts = ['hop', 'wiggle', 'peek', 'peek', 'hop', 'spin'], a = acts[Math.random() * acts.length | 0]; FID[a](i, c.k);
}
let syncing = false;
function run(on) { const b = el('so'); if (!b) return; running = on; b.classList.toggle('run', on); }
const show = on => { if (!root) return; const was = !root.hidden; root.hidden = !on; document.body.classList.toggle('crew-on', on); if (!on) hideBubble(); if (on && !was) setTimeout(greet, 1100); };
const enabled = () => ls.get(KEY) !== '0';
function sync() { if (!root) return; root.hidden = !(enabled() && !W.$('#tabs').hidden && S.meta); document.body.classList.toggle('crew-on', !root.hidden); if (root.hidden) hideBubble(); }
// 打開時：第一次自我介紹；之後有提醒就由負責的角色說一次（一天一次），可以直接點泡泡裡的按鈕去處理
function greet() {
  if (!root || root.hidden) return; const today = W.today();
  if (!ls.get(HI)) { ls.set(HI, '1'); CREW.forEach((c, i) => hop(c.k, i * 140)); return say('ki', '嗨！我們是小記、小錢、小送，會在這裡陪你記帳。點我們會說話喔'); }
  if (ls.get(RMD) === today) return; let L = []; try { L = W.reminders(); } catch (e) {}
  const x = L[0]; if (!x) return; ls.set(RMD, today);
  const k = x.k === 'csv' ? 'ki' : 'zen'; hop(k);
  say(k, x.title, {label: x.act, f: () => { if (x.k === 'csv') W.pickCsv(); else if (x.k === 'slip') W.openAdd(); else { W.U.year = x.year; W.U.sub = 'tx'; W.U.tab === 'pay' ? W.render() : W.setTab('pay'); } }});
}

/* ---- 聽 App 的事件 ---- */
function onToast(m) {
  if (!root || root.hidden) return; m = String(m || '');
  if (/^已匯入/.test(m)) { CREW.forEach((c, i) => hop(c.k, i * 120)); const n = (/新增 (\d+)/.exec(m) || [])[1]; if (n && +n) setTimeout(() => say('ki', `新增 ${n} 筆，全部記好了！`), 400); }
  else if (/^已儲存/.test(m)) { CREW.forEach((c, i) => hop(c.k, i * 110)); setTimeout(() => say('zen', ['記好了！', '收到，存起來了 ✓', '這筆我記住了'][Math.random() * 3 | 0]), 350); }
  else if (/^已刪除|^已復原/.test(m)) hop('ki');
  else if (/^已同步|^已備份/.test(m)) { run(false); hop('so'); }
  else if (/^已複製/.test(m)) hop('zen');
  else if (/連不到|同步到 Google 試算表失敗|沒有存到|備份失敗/.test(m)) { mood('so', 'sad', 4000); }
  else if (/失敗|無法|讀不/.test(m)) mood('ki', 'sad', 3000);
}
function onSync() { const be = W.Store.be; if (!be || !be.pending) return; const n = be.pending().length, s = be.sending(), f = be.fails();
  syncing = s; if (s) run(true); else if (!running || !s) run(false);
  if (f && n) { clearTimeout(sadT); mood('so', 'sad', 0); } else if (el('so') && el('so').classList.contains('sad') && !n) mood('so', null); }

/* ---- 幫忙開頁面：明細頁從右邊滑入＝小送拉繩子把它「拉開」；modal 升起＝三隻舉手「托上去」；
 *      modal 關閉＝小記拉繩子把它「拉下」；明細頁返回＝三隻往前推；月份、類別展開＝負責的角色「打開」 ---- */
const msv = n => (parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)) || .4) * 1000;
let ropeSvg = null, helpN = 0;
const pose = (cls, on) => CREW.forEach(c => el(c.k) && el(c.k).classList.toggle(cls, on));
function rope(k, target, edge, D) {
  if (!ropeSvg) { ropeSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ropeSvg.setAttribute('class', 'crew-rope'); ropeSvg.innerHTML = '<path fill="none" stroke="#e8d7b0" stroke-width="2.2" stroke-linecap="round"/><circle r="3" fill="#e8d7b0"/>'; document.body.append(ropeSvg); }
  const path = ropeSvg.firstChild, knot = ropeSvg.lastChild, t0 = performance.now(); ropeSvg.style.display = '';
  const step = now => { const a = el(k).getBoundingClientRect(), r = target.getBoundingClientRect(), x1 = a.left + a.width * .78, y1 = a.top + a.height * .74;
    const x2 = edge === 'left' ? r.left + 2 : Math.max(x1 + 36, a.right + 30), y2 = edge === 'left' ? y1 - 6 : r.top + 2, sag = Math.min(18, Math.abs(x2 - x1) * .08 + 4);
    path.setAttribute('d', `M${x1} ${y1} Q${(x1 + x2) / 2} ${Math.max(y1, y2) + sag} ${x2} ${y2}`); knot.setAttribute('cx', x2); knot.setAttribute('cy', y2);
    const past = edge === 'left' ? r.left <= x1 + 10 : r.top >= y1 - 10;   // 頁面邊緣已經拉到角色手邊 → 收起繩子
    if (now - t0 < D && !past) requestAnimationFrame(step); else ropeSvg.style.display = 'none'; };
  requestAnimationFrame(step);
}
// 動作期間角色疊在頁面上面（.raised），做完淡出躲到頁面後面（.tuck）
function help(type, phase, pg) {
  if (!root || root.hidden || red()) return; const D = msv(type === 'push' ? '--t-push' : '--t-push'), n = ++helpN;
  hideBubble(); root.classList.remove('tuck'); root.classList.add('raised');
  const P = phase === 'open' ? (type === 'push' ? 'pull' : 'lift') : (type === 'push' ? 'shove' : 'pull');
  pose(P, true); if (P === 'pull') { if (type === 'push') { run(true); rope('so', pg, 'left', D); } else rope('ki', pg, 'top', D); }
  setTimeout(() => { if (n !== helpN) return; pose(P, false); if (P === 'pull' && !syncing) run(false);
    CREW.forEach((c, i) => hop(c.k, i * 90));
    root.classList.remove('raised'); onPage(); }, D);
}
function opened(k) { if (!root || root.hidden) return; hop(k); const b = el(k); if (!b || red()) return; b.classList.add('open'); setTimeout(() => b.classList.remove('open'), 700);
  const sp = document.createElement('span'); sp.className = 'crew-spark'; sp.textContent = '✦'; b.append(sp); setTimeout(() => sp.remove(), 800); }

/* ---- 跟著操作一起動 ----
 * 點畫面：三隻一起轉頭看點的位置、依序輕跳；捲動：跟著往後仰、眼睛跟著看，停下彈回；
 * 換頁、換月份、切小分頁：一起往畫面移動的方向擺；打字：寫字、按計算機變快 */
const live = () => root && !root.hidden && !red() && !document.hidden;
// 有開著的明細頁／新增畫面時，三隻跟著進去，坐到畫面左下角（分頁列被蓋住了）
const onPage = () => { if (root) root.classList.toggle('onpage', W.stack.some(p => !p.closing)); };
let tapAt = 0;
function onTap(x, y) {
  if (!live()) return; const now = performance.now(), quick = now - tapAt < 260; tapAt = now;
  CREW.forEach((c, i) => { const b = el(c.k); if (!b) return; const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height * .45;
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1, px = dx / d * 2.6, py = dy / d * 2.2, lean = Math.max(-12, Math.min(12, dx / 18));
    b.querySelector('.c-pupils').animate([{transform: `translate(${px}px,${py}px)`}, {offset: .75, transform: `translate(${px}px,${py}px)`}, {transform: 'translate(0,0)'}], {duration: 1100, easing: 'ease-out'});
    if (quick) return;
    b.querySelector('.cm-i').animate([{transform: 'translateY(0) rotate(0)'}, {offset: .3, transform: `translateY(-7px) rotate(${lean}deg)`}, {offset: .6, transform: `translateY(0) rotate(${lean * .6}deg) scale(1.05,.95)`}, {transform: 'translateY(0) rotate(0)'}],
      {duration: 560, delay: i * 70, easing: 'cubic-bezier(.3,.7,.4,1)'}); });
}
let lastY = scrollY, scT = 0, scV = 0;
function onScroll() {
  const y = scrollY, dy = y - lastY; lastY = y; if (!live()) return;
  scV = scV * .6 + dy * .4; const lean = Math.max(-14, Math.min(14, -scV * .9)), look = Math.max(-2.4, Math.min(2.4, scV * .25));
  root.style.setProperty('--lean', lean + 'deg'); root.style.setProperty('--look', look + 'px'); root.classList.add('scrolling');
  clearTimeout(scT); scT = setTimeout(() => { scV = 0; root.style.setProperty('--lean', '0deg'); root.style.setProperty('--look', '0px'); root.classList.remove('scrolling'); }, 140);
}
function swing(dir) {   // dir：-1＝畫面往左（新內容從右邊來）、1＝往右
  if (!root || root.hidden || red()) return;
  CREW.forEach((c, i) => { const b = el(c.k); if (!b) return;
    b.querySelector('.cm-i').animate([{transform: 'translateX(0) rotate(0)'}, {offset: .35, transform: `translateX(${dir * 7}px) rotate(${dir * 10}deg)`}, {offset: .7, transform: `translateX(${-dir * 2}px) rotate(${-dir * 4}deg)`}, {transform: 'translateX(0) rotate(0)'}],
      {duration: 620, delay: (dir < 0 ? 2 - i : i) * 60, easing: 'ease-out'}); });
}
let typT = 0;
function onType() { if (!root || root.hidden || red()) return; root.classList.add('typing'); clearTimeout(typT); typT = setTimeout(() => root.classList.remove('typing'), 900);
  const k = CREW[Math.random() * 3 | 0].k, b = el(k); if (b && Math.random() < .35) b.querySelector('.cm-i').animate([{transform: 'translateY(0)'}, {transform: 'translateY(-4px)'}, {transform: 'translateY(0)'}], {duration: 240}); }

W.crew = {say, hop, look, mood, show: on => { ls.set(KEY, on ? '1' : '0'); sync(); if (on) { hop('ki'); hop('zen', 120); hop('so', 240); } }, enabled, greet};
function init() {
  build(); sync();
  const tabs = W.$('#tabs'); new MutationObserver(() => { const was = !root.hidden; sync(); if (!root.hidden && !was) setTimeout(greet, 1100); }).observe(tabs, {attributes: true, attributeFilter: ['hidden']});
  const t0 = W.toast; W.toast = (m, o) => { t0(m, o); try { onToast(m); } catch (e) {} };
  const s0 = W.syncBadge; W.syncBadge = () => { s0(); try { onSync(); } catch (e) {} };
  const pg0 = W.page; W.page = (type, build) => { const p = pg0(type, build); try { help(type, 'open', p.el); } catch (e) {}
    const c0 = p.close; p.close = () => { if (!p.closing) try { help(type, 'close', p.el); } catch (e) {} c0(); }; return p; };
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-om], [data-tgl], [data-sall]'); if (t) opened(t.closest('[data-tgl], [data-sall]') ? 'ki' : 'zen'); });
  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('.crew, .crew-bub')) return; onTap(e.clientX, e.clientY); }, {passive: true, capture: true});
  addEventListener('scroll', onScroll, {passive: true});
  document.addEventListener('input', e => { if (e.target.matches && e.target.matches('input, textarea')) onType(); }, true);
  const tr0 = W.transition; W.transition = (update, dir, opts) => { const d = {left: -1, segL: -1, pushL: -1, right: 1, segR: 1, pushR: 1}[dir]; const r = tr0(update, dir, opts); if (d) try { swing(d); } catch (e) {} return r; };
  const st0 = W.setTab; W.setTab = t => { const TABS = ['pay', 'rec', 'sum', 'data'], d = Math.sign(TABS.indexOf(t) - TABS.indexOf(W.U.tab)); st0(t); if (d) look(d); };
  document.addEventListener('visibilitychange', () => root.classList.toggle('paused', document.hidden));
  workT = setTimeout(work, 4500); setTimeout(fidget, 2500);
}
init();
}
