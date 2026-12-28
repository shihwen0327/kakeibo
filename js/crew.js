/* Wen 記帳 — 小幫手：四隻原創小角色，各自住在底部一個分頁後面
 *  小か（綠，計算機）：薪資　　小お（藍，筆記本）：收支紀錄
 *  小ち（紫，長條圖小牌子）：每月彙總　　小ね（橘，背信封）：資料、同步到 Google 試算表
 * 點到哪個分頁，那一隻就從分頁列後面探出頭來；沒事做的會隨機從畫面的上下左右四個邊探頭
 * 互動：點畫面轉頭看、點按鈕時跳過去幫你按、切頁講數字、存檔／匯入一起冒出來、開關頁面幫忙拉、可以抓、長按摸頭
 * 設定：資料頁「小幫手」可以關掉（存在這台裝置）；減少動態效果時不跳、不探頭、不做閒置動畫 */
'use strict';
{
const {S, esc} = W;
const KEY = 'wen_crew', HI = 'wen_crew_hi2', RMD = 'wen_crew_rmd';
const ls = {get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }};
const yen = v => '¥' + W.yen(v);
const pick = a => a[Math.random() * a.length | 0];
const rnd = (a, b) => a + Math.random() * (b - a);

/* ---- 角色圖（viewBox 60×64，腳底在 y≈62） ---- */
const eyes = (y = 33) => `<g class="c-eyes"><ellipse cx="23" cy="${y}" rx="5" ry="6" fill="#fff"/><ellipse cx="37" cy="${y}" rx="5" ry="6" fill="#fff"/>
  <g class="c-pupils"><circle cx="24" cy="${y + 1}" r="2.7" fill="#1b1b1f"/><circle cx="38" cy="${y + 1}" r="2.7" fill="#1b1b1f"/><circle cx="25" cy="${y - .3}" r=".9" fill="#fff"/><circle cx="39" cy="${y - .3}" r=".9" fill="#fff"/></g></g>`;
const mouths = (y = 44, c = '#1b1b1f') => `<path class="m-n" d="M26 ${y} Q30 ${y + 3} 34 ${y}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>
  <path class="m-h" d="M25 ${y - 1} Q30 ${y + 7} 35 ${y - 1} Z" fill="${c}"/><path class="m-s" d="M26 ${y + 2} Q30 ${y - 1} 34 ${y + 2}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`;
const cheeks = (y = 40) => `<ellipse cx="17" cy="${y}" rx="3" ry="2" fill="#ff7aa2" opacity=".55"/><ellipse cx="43" cy="${y}" rx="3" ry="2" fill="#ff7aa2" opacity=".55"/>`;
const sweat = `<path class="c-sweat" d="M47 20 Q49 25 47 27 Q45 25 47 20 Z" fill="#7cc4ff"/>`;
// 養成：閉眼（打瞌睡）、配件（Lv2 星星徽章、Lv3 蝴蝶結髮夾、Lv4 小皇冠；Lv5 光環用 CSS）
const HEAD = {ki: 13, zen: 14, chi: 14, so: 9}, EYE = {ki: 32, zen: 32, chi: 32, so: 33};
const extras = k => { const y = EYE[k], h = HEAD[k];
  return `<g class="c-sleep"><path d="M18.5 ${y} Q23 ${y + 3} 27.5 ${y}" fill="none" stroke="#1b1b1f" stroke-width="1.8" stroke-linecap="round"/><path d="M32.5 ${y} Q37 ${y + 3} 41.5 ${y}" fill="none" stroke="#1b1b1f" stroke-width="1.8" stroke-linecap="round"/></g>
  <g class="acc acc2"><path d="M19 47 l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#ffd60a" stroke="#c99a00" stroke-width=".6"/></g>
  <g class="acc acc3"><path d="M13 ${h + 9} l-5 -4 1 7z M13 ${h + 9} l5 -4 -1 7z" fill="#ff6b9a" stroke="#d94a7a" stroke-width=".6"/><circle cx="13" cy="${h + 10.5}" r="1.6" fill="#ffd1e0"/></g>
  <g class="acc acc4"><path d="M23 ${h + 1} L24.5 ${h - 6} L28 ${h - 1.5} L30 ${h - 8} L32 ${h - 1.5} L35.5 ${h - 6} L37 ${h + 1} Z" fill="#ffd60a" stroke="#c99a00" stroke-width=".7"/><circle cx="30" cy="${h - 8}" r="1.2" fill="#ff453a"/></g>`; };
const ART = {
  ki: `<svg viewBox="0 0 60 64" aria-hidden="true"><ellipse cx="30" cy="62" rx="14" ry="2.2" fill="rgba(0,0,0,.35)"/><g class="c-body">
    <path d="M27 14 Q29 6 33 9 Q31 11 31 15 Z" fill="#2f6fd6"/>
    <rect x="10" y="14" width="40" height="47" rx="20" fill="#3d8bfd"/><ellipse cx="30" cy="48" rx="13" ry="11" fill="#bcd8ff"/>
    ${eyes(32)}${cheeks(40)}<path d="M27.5 38.5 L32.5 38.5 L30 42 Z" fill="#ffb02e"/>${mouths(45)}
    <g class="c-arm c-arm-r"><rect x="31" y="47" width="15" height="12" rx="2" fill="#fff"/><path d="M34 51h9M34 54h9M34 57h6" stroke="#9db8e6" stroke-width="1"/></g>
    <g class="c-arm c-pen"><path d="M14 50 L22 44" stroke="#ffd60a" stroke-width="3" stroke-linecap="round"/><path d="M22 44 L23.5 43" stroke="#333" stroke-width="2" stroke-linecap="round"/></g>${sweat}${extras('ki')}</g></svg>`,
  zen: `<svg viewBox="0 0 60 64" aria-hidden="true"><ellipse cx="30" cy="62" rx="14" ry="2.2" fill="rgba(0,0,0,.35)"/><g class="c-body">
    <ellipse cx="23" cy="60" rx="5" ry="2.6" fill="#2fb24a"/><ellipse cx="37" cy="60" rx="5" ry="2.6" fill="#2fb24a"/>
    <circle cx="30" cy="37" r="22" fill="#4cd964" stroke="#2fb24a" stroke-width="3"/><circle cx="30" cy="37" r="16.5" fill="none" stroke="#7ee68f" stroke-width="1.2" opacity=".8"/>
    <path d="M27 13.5 L30 17 L33 13.5" fill="none" stroke="#1d7a31" stroke-width="1.8" stroke-linecap="round"/>
    ${eyes(32)}${cheeks(40)}${mouths(44, '#123d1a')}
    <g class="c-arm c-calc"><rect x="34" y="44" width="15" height="17" rx="2.5" fill="#2b2b30"/><rect x="36" y="46" width="11" height="4" rx="1" fill="#9be7a9"/>
      <g fill="#8e8e93"><rect x="36" y="52" width="3" height="2.4" rx=".6"/><rect x="40" y="52" width="3" height="2.4" rx=".6"/><rect x="44" y="52" width="3" height="2.4" rx=".6"/><rect x="36" y="56" width="3" height="2.4" rx=".6"/><rect x="40" y="56" width="3" height="2.4" rx=".6"/><rect x="44" y="56" width="3" height="2.4" rx=".6" fill="#ff9f0a"/></g></g>
    <g class="c-arm c-tap"><ellipse cx="34" cy="50" rx="3.4" ry="2.8" fill="#4cd964" stroke="#2fb24a" stroke-width="1.5"/></g>${sweat}${extras('zen')}</g></svg>`,
  chi: `<svg viewBox="0 0 60 64" aria-hidden="true"><ellipse cx="30" cy="62" rx="14" ry="2.2" fill="rgba(0,0,0,.35)"/><g class="c-body">
    <circle cx="15" cy="17" r="6" fill="#9a3fd0"/><circle cx="45" cy="17" r="6" fill="#9a3fd0"/><circle cx="15" cy="17" r="3" fill="#e7c6ff"/><circle cx="45" cy="17" r="3" fill="#e7c6ff"/>
    <rect x="9" y="15" width="42" height="46" rx="19" fill="#bf5af2"/><ellipse cx="30" cy="49" rx="12" ry="10" fill="#e7c6ff"/>
    ${eyes(32)}${cheeks(40)}<ellipse cx="30" cy="39.5" rx="2.2" ry="1.6" fill="#5c1d80"/>${mouths(45, '#3d1056')}
    <g class="c-arm c-chart"><rect x="33" y="43" width="16" height="15" rx="2" fill="#fff"/><rect x="35.5" y="51" width="3" height="5" rx=".6" fill="#ff9f0a"/><rect x="39.8" y="47.5" width="3" height="8.5" rx=".6" fill="#4cd964"/><rect x="44.1" y="45" width="3" height="11" rx=".6" fill="#3d8bfd"/></g>${sweat}${extras('chi')}</g></svg>`,
  so: `<svg viewBox="0 0 60 64" aria-hidden="true"><ellipse cx="30" cy="62" rx="14" ry="2.2" fill="rgba(0,0,0,.35)"/><g class="c-body">
    <g class="c-leg c-leg1"><rect x="20" y="53" width="7" height="9" rx="3.5" fill="#c46f00"/></g><g class="c-leg c-leg2"><rect x="33" y="53" width="7" height="9" rx="3.5" fill="#c46f00"/></g>
    <rect x="11" y="17" width="38" height="41" rx="18" fill="#ff9f0a"/>
    <path d="M12 24 Q30 8 48 24 Z" fill="#c46f00"/><path d="M40 22 Q52 22 54 25 Q46 26 40 25 Z" fill="#a95f00"/><circle cx="30" cy="15.5" r="2" fill="#ffd60a"/>
    ${eyes(33)}${cheeks(41)}${mouths(45, '#4a2a00')}
    <path d="M14 30 L44 54" stroke="#7a4a00" stroke-width="2" opacity=".6"/>
    <g class="c-arm c-env"><rect x="33" y="46" width="15" height="11" rx="1.5" fill="#fff"/><path d="M33.5 46.5 L40.5 52 L47.5 46.5" fill="none" stroke="#c9c9ce" stroke-width="1.2"/></g>${sweat}${extras('so')}</g></svg>`
};
// 順序＝底部分頁的順序
const CREW = [{k: 'zen', tab: 'pay', name: '小か', role: '薪資'}, {k: 'ki', tab: 'rec', name: '小お', role: '收支紀錄'}, {k: 'chi', tab: 'sum', name: '小ち', role: '每月彙總'}, {k: 'so', tab: 'data', name: '小ね', role: '資料、同步'}];
const byTab = t => (CREW.find(c => c.tab === t) || CREW[0]).k, nameOf = k => CREW.find(c => c.k === k).name;
const owner = () => byTab(W.U && W.U.tab);

/* ---- 養成：等級、經驗值、心情（全部從記帳資料算出來，不另外存） ----
 * 小お：記帳的月份數×8＋匯入 CSV 次數×10　　小か：薪資單×12＋源泉徴収票×15
 * 小ち：結餘為正的月份×15＋儲蓄率 20% 以上的月份×10　　小ね：連上試算表 30＋收支每 200 筆 10＋薪資單×3
 * 心情：sleep（該做的事逾期）／worried（儲蓄率負、同步失敗）／happy／ok */
const LV = [0, 40, 120, 250, 450], ACC = ['', '星星徽章', '蝴蝶結髮夾', '小皇冠', '閃亮光環'];
const lvOf = xp => { let l = 1; while (l < LV.length && xp >= LV[l]) l++; return l; };
function stateOf() {
  const o = {}, rmd = (() => { try { return W.reminders(); } catch (e) { return []; } })(), has = x => rmd.find(r => r.k === x);
  const months = new Set(S.recs.map(r => r.d.slice(0, 6))).size, imports = ((S.meta && S.meta.imports) || []).filter(x => !x.manual).length;
  const slips = W.slips(), gs = W.gensen();
  let pos = 0, good = 0, last = null; try { const ys = [...new Set(slips.map(p => +p.payDate.slice(0, 4)))]; for (const y of ys) { const B = W.monthBalance(y); for (const r of B.rows) { if (r.nSlip && r.bal > 0) pos++; if (r.rate != null && r.rate >= .2) good++; } }
    const y0 = new Date().getFullYear(); for (const y of [y0, y0 - 1]) { last = W.monthBalance(y).rows.filter(r => r.nSlip).at(-1) || null; if (last) break; } } catch (e) {}   // 最近一個有薪資單的月份（年初看去年）
  const be = W.Store.be, gas = W.Store.mode === 'gas', pend = be && be.pending ? be.pending().length : 0, fails = be && be.fails ? be.fails() : 0;
  const mk = (k, xp, mood, why, tip, go) => { const lv = lvOf(xp); o[k] = {xp, lv, cur: LV[lv - 1], next: LV[lv] ?? null, mood, why, tip, go}; };
  const c = has('csv'), sl = has('slip');
  mk('ki', months * 8 + imports * 10, c ? 'sleep' : 'happy', c ? c.title : `已經記了 ${months} 個月`, c ? '匯入上個月的每日家計簿 CSV，小お就會醒來' : '每個月初匯入 CSV，小お會一直很有精神', c ? 'csv' : null);
  mk('zen', slips.length * 12 + gs.length * 15, sl ? 'sleep' : 'happy', sl ? sl.title : `管理了 ${slips.length} 份薪資單`, sl ? '上傳這個月的薪資單，小か就會醒來' : '發薪日後兩天內上傳薪資單', sl ? 'slip' : null);
  const rate = last && last.rate;
  mk('chi', pos * 15 + good * 10, rate == null ? 'ok' : rate < 0 ? 'worried' : rate >= .2 ? 'happy' : 'ok',
    rate == null ? '今年還沒有可以算儲蓄率的月份' : `${+last.k.slice(4)} 月儲蓄率 ${Math.round(rate * 100)}%`, rate != null && rate < 0 ? '這個月少花一點，結餘回正小ち就不擔心了' : '儲蓄率 20% 以上的月份越多，小ち長得越快', null);
  mk('so', (gas ? 30 : 0) + Math.floor(S.recs.length / 200) * 10 + slips.length * 3, !gas ? 'ok' : fails && pend ? 'worried' : 'happy',
    !gas ? '資料只存在這台手機' : fails && pend ? `有 ${pend} 筆送不出去` : '資料都同步好了', !gas ? '到「資料 → 儲存位置」連上 Google 試算表' : fails && pend ? '網路恢復後我會自動重送' : '連著試算表，小ね就會一直很開心', null);
  return o;
}
let ST = {};
// 把等級、心情套到每一隻身上（分頁那隻、探頭的、分身都一樣）
function applyState(o = stateOf()) {
  ST = o; for (const k in o) { const s = o[k]; document.querySelectorAll(`[data-who="${k}"]`).forEach(x => { x.classList.remove('lv1', 'lv2', 'lv3', 'lv4', 'lv5', 'sleep', 'worried');
    x.classList.add('lv' + s.lv); if (s.mood === 'sleep') x.classList.add('sleep'); if (s.mood === 'worried') x.classList.add('worried'); }); }
}
const LVK = 'wen_crew_lv', XPK = 'wen_crew_xp';
// 資料變了：經驗值增加的飄「+N」；升級的慶祝；剛醒來的道謝
function growCheck(quiet) {
  const prev = ST, o = stateOf(); applyState(o);
  const save = () => { ls.set(LVK, JSON.stringify(Object.fromEntries(CREW.map(c => [c.k, o[c.k].lv])))); ls.set(XPK, JSON.stringify(Object.fromEntries(CREW.map(c => [c.k, o[c.k].xp])))); };
  if (quiet || !root || root.hidden) return save();   // 第一次：只記下目前的等級、經驗，不慶祝
  let seen = {}; try { seen = JSON.parse(ls.get(LVK) || '{}'); } catch (e) {}
  let xp0 = {}; try { xp0 = JSON.parse(ls.get(XPK) || '{}'); } catch (e) {}
  let t = 0;
  for (const c of CREW) { const k = c.k, s = o[k], p = prev[k];
    if (xp0[k] != null && s.xp > xp0[k]) setTimeout(() => act(k, () => gain(k, s.xp - xp0[k]), 2200), t += 350);
    if (seen[k] && s.lv > seen[k]) setTimeout(() => act(k, () => { levelUp(k); say(k, `升級了！Lv${s.lv}，得到「${ACC[s.lv - 1]}」✦`); }, 3500), t += 900);
    else if (p && p.mood === 'sleep' && s.mood !== 'sleep') setTimeout(() => act(k, () => { wake(k); say(k, pick(['醒來了！謝謝你', '呼啊～精神來了', '謝謝你，我又有力氣了'])); }, 3000), t += 700); }
  save();
}
function gain(k, n) { const b = el(k); if (!b || red()) return; const f = document.createElement('span'); f.className = 'crew-xp'; f.textContent = `+${n}`; b.append(f); setTimeout(() => f.remove(), 1300); hop(k); }
function levelUp(k) { const b = el(k); if (!b) return; hop(k); if (red()) return;
  for (let i = 0; i < 6; i++) { const sp = document.createElement('span'); sp.className = 'crew-spark'; sp.textContent = '✦'; sp.style.left = (15 + i * 14) + '%'; sp.style.animationDelay = i * 70 + 'ms'; b.append(sp); setTimeout(() => sp.remove(), 1200); } }
function wake(k) { const i = cmOf(k) && cmOf(k).querySelector('.cm-i'); if (!i || red()) return; i.animate([{transform: 'translateY(6px) scale(1,.9)'}, {offset: .4, transform: 'translateY(-8px) scale(.94,1.1)'}, {offset: .7, transform: 'translateY(0) scale(1.05,.95)'}, {transform: 'none'}], {duration: 800, easing: 'ease-out'}); }
W.crewState = stateOf;

/* ---- 台詞：照 App 裡的數字講 ---- */
const monthRecs = () => { const k = W.monthKey(W.today()), [a, b] = W.monthRange(k); return S.recs.filter(r => r.cur === 'JPY' && r.d >= a && r.d <= b); };
const LINES = {
  ki: () => { const L = monthRecs(), e = L.filter(r => !r.t), by = {}; e.forEach(r => { const g = r.p || r.c; by[g] = (by[g] || 0) + r.a; });
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0], latest = S.recs[0];
    return [e.length ? `這個月記了 ${e.length} 筆支出，一共 ${yen(e.reduce((s, r) => s + r.a, 0))}` : '這個月還沒有支出紀錄，匯入 CSV 我就開始寫！',
      top && `這個月花最多的是「${top[0]}」${yen(top[1])}`, latest && `收支紀錄最新是 ${W.ymd(latest.d)}，我都記下來了`].filter(Boolean); },
  zen: () => { const y = new Date().getFullYear(), L = W.slips().filter(p => +p.payDate.slice(0, 4) === y), out = [];
    if (L.length) out.push(`${y} 年總支給 ${yen(L.reduce((s, p) => s + +p.gross, 0))}，實領 ${yen(L.reduce((s, p) => s + +p.net, 0))}`);
    try { const t = W.taxYear(y); if (t.inc) out.push(t.diff >= 0 ? `所得税試算：年底大概可以退 ${yen(t.diff)}` : `所得税試算：可能要補 ${yen(-t.diff)}`); } catch (e) {}
    out.push(L.length ? '薪資單交給我，我來對帳' : '還沒有今年的薪資單，右上角「＋」可以上傳'); return out; },
  chi: () => { const y = new Date().getFullYear(), out = [];
    try { const B = W.monthBalance(y), last = B.rows.filter(o => o.nSlip).at(-1);
      if (B.avg != null) out.push(`今年平均儲蓄率 ${Math.round(B.avg * 100)}%，${B.avg >= .2 ? '存得很棒！' : '我們一起加油'}`);
      if (last) out.push(`${+last.k.slice(4)} 月結餘 ${last.bal < 0 ? '−' : ''}${yen(Math.abs(last.bal))}`);
      if (B.rows.length) out.push(`今年到現在一共存了 ${B.total < 0 ? '−' : ''}${yen(Math.abs(B.total))}`); } catch (e) {}
    out.push('每個月的收支我都畫成圖了'); return out; },
  so: () => { const be = W.Store.be, n = be && be.pending ? be.pending().length : 0;
    if (W.Store.mode !== 'gas') return ['目前資料只存在這台手機', '到「資料 → 儲存位置」連上 Google 試算表，我就能幫你送過去'];
    return [n ? `還有 ${n} 筆等我送到試算表${be.fails() ? '，網路好了我馬上送' : ''}` : '資料都同步到 Google 試算表了 ✓',
      W.lastSync && `上次跟試算表同步是 ${new Date(W.lastSync).toLocaleTimeString('ja-JP', {hour: '2-digit', minute: '2-digit'})}`, '每月 1 日我會把備份放到 Drive'].filter(Boolean); }
};

/* ---- 畫面 ----
 * .crew：蓋在分頁列正上方的一條（下緣＝分頁列上緣、overflow:hidden），四隻各對準自己的分頁，平常躲在下緣外面
 * .up：探出頭（目前分頁那隻常駐）；.pk：從畫面四個邊探頭的那一隻；.fly：跳出去幫忙按、被抓起來時用的分身 */
const red = () => W.reduced();
let root = null, bubble = null, bubT = 0, turn = {}, active = null, syncing = false;
const el = k => root && root.querySelector(`.cmb[data-crew="${k}"]`);
const all = k => [...document.querySelectorAll(`[data-who="${k}"]`)];
const visible = () => [...document.querySelectorAll('.cm.up, .pk.on .cm, .fly .cm')];
const inst = (k, extra = '') => { const s = ST[k]; return `<span class="cm cm-${k} ${extra} ${s ? 'lv' + s.lv + (s.mood === 'sleep' ? ' sleep' : s.mood === 'worried' ? ' worried' : '') : ''}" data-who="${k}"><span class="cm-i">${ART[k]}</span><span class="zz" aria-hidden="true">z</span></span>`; };
function build() {
  root = document.createElement('div'); root.className = 'crew'; root.hidden = true; root.setAttribute('aria-label', '小幫手');
  root.innerHTML = CREW.map(c => `<button class="cmb" data-crew="${c.k}" aria-label="${c.name}（${c.role}）：點一下聽牠說">${inst(c.k)}</button>`).join('');
  bubble = document.createElement('div'); bubble.className = 'crew-bub'; bubble.setAttribute('role', 'status'); bubble.hidden = true;
  document.body.append(root, bubble);
  root.addEventListener('click', e => { const b = e.target.closest('[data-crew]'); if (!b) return; const k = b.dataset.crew;
    if (b._noClick) { b._noClick = false; return; } talkTo(k); });
  root.addEventListener('pointerdown', e => { const b = e.target.closest('[data-crew]'); if (b && !red() && b.querySelector('.cm.up')) grab(b, e); });
  bubble.addEventListener('click', e => { const a = e.target.closest('[data-bact]'); hideBubble(); if (a && bubble._act) bubble._act(); });
}
const cmOf = k => { const b = el(k); return b && b.querySelector('.cm'); };
// 每一隻對準自己的分頁
function place() {
  const tabs = W.$('#tabs'); if (!root || !tabs || tabs.hidden) return; const r = tabs.getBoundingClientRect();
  root.style.left = r.left + 'px'; root.style.width = r.width + 'px'; root.style.bottom = (innerHeight - r.top) + 'px';
  CREW.forEach(c => { const t = tabs.querySelector(`[data-tab="${c.tab}"]`), b = el(c.k); if (!t || !b) return; const tr = t.getBoundingClientRect(); b.style.left = (tr.left - r.left + tr.width / 2 - 23) + 'px'; });
}
// 探出頭／躲回去（分頁列那一排）
function setUp(k, on) { const m = cmOf(k); if (!m) return; m.classList.toggle('up', on); el(k).tabIndex = on ? 0 : -1; el(k).style.pointerEvents = on ? '' : 'none'; }
function setActive(k) {
  if (!root) return; if (k === active) return; const prev = active; active = k;
  CREW.forEach(c => { if (c.k !== k && !cmOf(c.k)._peekT) setUp(c.k, false); });
  setUp(k, true);   // 切分頁：前一隻慢慢縮回去、這一隻慢慢升上來，不跳不揮手
}
const peekDock = (k, ms = 1600) => { const m = cmOf(k); if (!m || root.hidden) return; if (k === active) return; clearTimeout(m._peekT); setUp(k, true);
  m._peekT = setTimeout(() => { m._peekT = 0; if (k !== active) setUp(k, false); }, ms); };
// 要對某一隻做動作：目前分頁那隻直接做；其他的先從自己的分頁探頭再做
const act = (k, fn, ms = 1800) => { if (!root || root.hidden) return; if (k !== active) { peekDock(k, ms); setTimeout(fn, red() ? 0 : 260); } else fn(); };

const mood = (k, m, ms = 1600) => all(k).forEach(x => { x.classList.remove('happy', 'sad'); if (m) x.classList.add(m); clearTimeout(x._mt); if (m && ms) x._mt = setTimeout(() => x.classList.remove(m), ms); });
const HOP = [{transform: 'translateY(0) scale(1,1)'}, {offset: .18, transform: 'translateY(0) scale(1.12,.86)'}, {offset: .5, transform: 'translateY(-15px) scale(.94,1.08)'},
  {offset: .8, transform: 'translateY(0) scale(1.08,.92)'}, {transform: 'translateY(0) scale(1,1)'}];
function hop(k, delay = 0) { if (!root || root.hidden) return; act(k, () => { mood(k, 'happy'); if (red()) return; const i = cmOf(k).querySelector('.cm-i'); i.animate(HOP, {duration: 620, delay, easing: 'cubic-bezier(.3,.7,.4,1)'}); }); }
function wave(k) { const i = cmOf(k) && cmOf(k).querySelector('.cm-i'); if (!i || red()) return;
  i.animate([{transform: 'translateY(8px)'}, {offset: .4, transform: 'translateY(-10px) scale(.95,1.06)'}, {offset: .6, transform: 'translateY(0) rotate(-8deg)'}, {offset: .75, transform: 'rotate(8deg)'}, {offset: .9, transform: 'rotate(-4deg)'}, {transform: 'none'}], {duration: 900, easing: 'ease-out'}); }
const lookAt = (m, x, y, ms = 1100) => { const r = m.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height * .45, d = Math.hypot(x - cx, y - cy) || 1;
  m.querySelector('.c-pupils').animate([{transform: `translate(${(x - cx) / d * 2.6}px,${(y - cy) / d * 2.2}px)`}, {offset: .75, transform: `translate(${(x - cx) / d * 2.6}px,${(y - cy) / d * 2.2}px)`}, {transform: 'translate(0,0)'}], {duration: ms, easing: 'ease-out'}); };

/* ---- 說話泡泡：放在說話那一隻旁邊（下半部→上面、上半部→下面） ---- */
function say(k, text, a, anchor) {
  if (!root || root.hidden || !text) return; clearTimeout(bubT);
  bubble.innerHTML = `<b>${esc(nameOf(k))}</b><span>${esc(text)}</span>${a ? `<button class="pb sm" data-bact>${esc(a.label)}</button>` : ''}`;
  bubble._act = a && a.f; bubble.hidden = false; bubble.classList.remove('in', 'below');
  // 跟著說話的那一隻走：每一幀對準牠（探頭、縮回、跳出去都跟著）；牠躲回去或探頭結束就收起泡泡
  const who = () => anchor && anchor.isConnected ? anchor : (document.querySelector(`.fly [data-who="${k}"]`) || cmOf(k));
  bubble._k = k; bubble._gone = 0; bubble._side = null; void bubble.offsetWidth; bubble.classList.add('in');
  const id = bubble._id = (bubble._id || 0) + 1;
  const follow = () => { if (bubble.hidden || bubble._id !== id) return; const m = who();
    const hidden = !m || !m.isConnected || (m !== anchor && m.closest('.cmb') && !m.classList.contains('up'));   // 說話的那隻躲回去了
    if (hidden) { if (++bubble._gone > 20) return hideBubble(); } else bubble._gone = 0;
    if (m && m.isConnected) { const r = m.getBoundingClientRect(), w = bubble.offsetWidth, h = bubble.offsetHeight, cx = r.left + r.width / 2, vw = document.documentElement.clientWidth;
      const below = bubble._side ?? (bubble._side = r.top < innerHeight * .45), left = Math.max(12, Math.min(vw - w - 12, cx - w / 2));
      bubble.style.left = left + 'px'; bubble.style.top = (below ? Math.min(innerHeight - h - 8, r.bottom + 12) : Math.max(8, r.top - h - 12)) + 'px';
      bubble.classList.toggle('below', below); bubble.style.setProperty('--tail', Math.max(14, Math.min(w - 26, cx - left - 6)) + 'px'); }
    requestAnimationFrame(follow); };
  follow();
  bubT = setTimeout(hideBubble, a ? 9000 : 4800);
}
function hideBubble() { clearTimeout(bubT); if (bubble) { bubble.hidden = true; bubble._act = null; bubble._id = (bubble._id || 0) + 1; } }
function talkTo(k) {
  hop(k); const s = ST[k], L = [s ? (s.mood === 'sleep' ? `好睏……${s.why}` : s.mood === 'worried' ? `有點擔心：${s.why}` : `Lv${s.lv}・${s.why}`) : null, ...LINES[k]()].filter(Boolean);
  turn[k] = turn[k] || 0; say(k, L[turn[k]++ % L.length]);
  // 旁邊的兩隻也探頭出來看牠
  const i = CREW.findIndex(c => c.k === k); [i - 1, i + 1].filter(j => j >= 0 && j < CREW.length).forEach(j => { const o = CREW[j].k; peekDock(o, 1500);
    setTimeout(() => { const m = cmOf(o), t = cmOf(k); if (m && t && !red()) { const r = t.getBoundingClientRect(); lookAt(m, r.left + r.width / 2, r.top + 10, 1200); } }, 250); });
}

/* ---- 從畫面四個邊探頭：沒事做的那幾隻，每 3〜7 秒一隻 ---- */
const live = () => root && !root.hidden && !red() && !document.hidden;
const pageOpen = () => W.stack.some(p => !p.closing);
const EDGE = {   // 起點（藏在邊外）、探頭後；旋轉讓頭朝向畫面裡面
  left: () => ({css: `left:0;top:${rnd(.22, .7) * innerHeight}px`, from: 'translateX(-60px) rotate(90deg)', to: 'translateX(-12px) rotate(90deg)'}),
  right: () => ({css: `right:0;top:${rnd(.22, .7) * innerHeight}px`, from: 'translateX(60px) rotate(-90deg)', to: 'translateX(12px) rotate(-90deg)'}),
  top: () => ({css: `top:0;left:${rnd(.15, .8) * innerWidth}px`, from: 'translateY(-60px) rotate(180deg)', to: 'translateY(-10px) rotate(180deg)'}),
  bottom: () => ({css: `bottom:0;left:${rnd(.15, .8) * innerWidth}px`, from: 'translateY(60px)', to: 'translateY(12px)'})
};
let peekN = 0;
function edgePeek(k, edge) {
  const g = EDGE[edge](), p = document.createElement('div'); p.className = 'pk'; p.style.cssText = g.css; p.innerHTML = inst(k); p.setAttribute('aria-hidden', 'true'); document.body.append(p); peekN++;
  const m = p.querySelector('.cm'), hold = rnd(1400, 2400), D = 420 + hold + 320;
  const a = p.animate([{transform: g.from}, {offset: 420 / D, transform: g.to, easing: 'ease-in-out'}, {offset: (420 + hold) / D, transform: g.to}, {transform: g.from}], {duration: D, easing: 'cubic-bezier(.3,1.3,.5,1)'});
  p.classList.add('on');
  setTimeout(() => m.querySelector('.c-pupils').animate([{transform: 'translate(0,0)'}, {offset: .2, transform: 'translate(-2.4px,-1.5px)'}, {offset: .5, transform: 'translate(2.4px,-1.5px)'}, {offset: .8, transform: 'translate(0,-2px)'}, {transform: 'translate(0,0)'}], {duration: hold}), 420);
  let caught = false;
  p.addEventListener('pointerdown', e => { if (caught) return; caught = true; e.stopPropagation(); a.pause(); mood(k, 'happy', 0);
    m.querySelector('.cm-i').animate(HOP, {duration: 560}); say(k, pick(['被你發現了！', '嘿嘿，我在這裡', '偷看一下下', '找到我了～']), null, m);
    setTimeout(() => { a.currentTime = 420 + hold; a.play(); }, 900); });
  const done = () => { p.remove(); peekN--; }; a.finished.then(done, done);
}
function peekLoop() {
  setTimeout(peekLoop, rnd(3500, 7000));
  if (!live() || peekN > 1) return;
  const idle = CREW.filter(c => (pageOpen() || c.k !== active) && !(ST[c.k] && ST[c.k].mood === 'sleep')); const c = pick(idle); if (!c) return;
  const edges = ['left', 'right', 'top', 'bottom'];
  const e = pick(edges);
  if (e === 'bottom' && !pageOpen()) { peekDock(c.k, rnd(1400, 2200)); setTimeout(() => { const m = cmOf(c.k); if (m && !red()) m.querySelector('.c-pupils').animate([{transform: 'translate(0,0)'}, {offset: .3, transform: 'translate(-2.4px,-2px)'}, {offset: .7, transform: 'translate(2.4px,-2px)'}, {transform: 'translate(0,0)'}], {duration: 1400}); }, 300); }
  else edgePeek(c.k, e);
}
// 目前分頁那隻：每 3〜7 秒做個小動作
const FID = {
  hop: i => i.animate([{transform: 'translateY(0)'}, {offset: .35, transform: 'translateY(-9px)'}, {offset: .7, transform: 'translateY(0) scale(1.06,.94)'}, {transform: 'translateY(0)'}], {duration: 520, easing: 'ease-out'}),
  wiggle: i => i.animate([{transform: 'rotate(0)'}, {transform: 'rotate(-9deg)'}, {transform: 'rotate(8deg)'}, {transform: 'rotate(-5deg)'}, {transform: 'rotate(0)'}], {duration: 700, easing: 'ease-in-out'}),
  spin: i => i.animate([{transform: 'scaleX(1)'}, {offset: .5, transform: 'scaleX(-1)'}, {transform: 'scaleX(1)'}], {duration: 600, easing: 'ease-in-out'}),
  duck: i => i.animate([{transform: 'translateY(0)'}, {offset: .3, transform: 'translateY(22px)'}, {offset: .7, transform: 'translateY(22px)'}, {transform: 'translateY(0)'}], {duration: 1100, easing: 'ease-in-out'})
};
function fidget() {
  setTimeout(fidget, rnd(3000, 7000));
  if (!live() || !active) return; const i = cmOf(active).querySelector('.cm-i');
  if (i.getAnimations().some(x => !(window.CSSAnimation && x instanceof CSSAnimation))) return;
  FID[pick(['hop', 'wiggle', 'spin', 'duck', 'hop'])](i);
}

/* ---- 跟著操作一起動 ---- */
let tapAt = 0;
function onTap(x, y) {
  if (!live()) return; const quick = performance.now() - tapAt < 260; tapAt = performance.now();
  visible().forEach(m => lookAt(m, x, y));
  if (quick || !active) return; const r = cmOf(active).getBoundingClientRect(), lean = Math.max(-12, Math.min(12, (x - r.left - r.width / 2) / 18));
  cmOf(active).querySelector('.cm-i').animate([{transform: 'translateY(0) rotate(0)'}, {offset: .3, transform: `translateY(-7px) rotate(${lean}deg)`}, {offset: .6, transform: `translateY(0) rotate(${lean * .6}deg) scale(1.05,.95)`}, {transform: 'translateY(0) rotate(0)'}], {duration: 560, easing: 'cubic-bezier(.3,.7,.4,1)'});
}
let lastY = scrollY, scT = 0, scV = 0;
function onScroll() {
  const y = scrollY, dy = y - lastY; lastY = y; if (!live()) return;
  scV = scV * .6 + dy * .4; const lean = Math.max(-14, Math.min(14, -scV * .9)), look = Math.max(-2.4, Math.min(2.4, scV * .25));
  document.body.style.setProperty('--lean', lean + 'deg'); document.body.style.setProperty('--look', look + 'px'); root.classList.add('scrolling');
  clearTimeout(scT); scT = setTimeout(() => { scV = 0; document.body.style.setProperty('--lean', '0deg'); document.body.style.setProperty('--look', '0px'); root.classList.remove('scrolling'); }, 140);
}
function swing(dir) { if (!root || root.hidden || red() || !active) return;
  cmOf(active).querySelector('.cm-i').animate([{transform: 'translateX(0) rotate(0)'}, {offset: .35, transform: `translateX(${dir * 7}px) rotate(${dir * 10}deg)`}, {offset: .7, transform: `translateX(${-dir * 2}px) rotate(${-dir * 4}deg)`}, {transform: 'translateX(0) rotate(0)'}], {duration: 620, easing: 'ease-out'}); }
let typT = 0;
function onType() { if (!root || root.hidden || red()) return; document.body.classList.add('crew-typing'); clearTimeout(typT); typT = setTimeout(() => document.body.classList.remove('crew-typing'), 900); }

/* ---- 分身：跳出去幫你按、被抓起來 ---- */
function flyer(k) { const m = cmOf(k), r = m.getBoundingClientRect(), f = document.createElement('div'); f.className = 'fly'; f.innerHTML = inst(k, m.className.replace(/\bcm\b|\bcm-\w+\b|\bup\b/g, ''));
  f.style.left = r.left + 'px'; f.style.top = r.top + 'px'; document.body.append(f); m.style.visibility = 'hidden'; return {f, r, m, home: () => { f.remove(); m.style.visibility = ''; }}; }
let jumping = 0;
function jumpTo(x, y, k = active) {
  if (!live() || !k || performance.now() - jumping < 1150 || document.querySelector('.fly')) return; jumping = performance.now();
  const go = () => { const {f, r, home} = flyer(k), dx = x - (r.left + r.width / 2), dy = y - r.bottom + 8; if (Math.hypot(dx, dy) < 40) return home();
    const lift = Math.min(-50, dy - 50);
    const a = f.animate([{transform: 'translate(0,0) scale(1,1)'}, {offset: .1, transform: 'translate(0,0) scale(1.1,.86)'}, {offset: .3, transform: `translate(${dx * .5}px,${lift}px) scale(.92,1.08) rotate(${Math.sign(dx) * 12}deg)`},
      {offset: .45, transform: `translate(${dx}px,${dy}px) scale(1.18,.8)`}, {offset: .55, transform: `translate(${dx}px,${dy}px) scale(.96,1.05)`}, {offset: .62, transform: `translate(${dx}px,${dy}px) scale(1.06,.92)`},
      {offset: .8, transform: `translate(${dx * .5}px,${Math.min(-40, dy * .5 - 40)}px) scale(.95,1.05) rotate(${-Math.sign(dx) * 10}deg)`}, {offset: .93, transform: 'translate(0,0) scale(1.08,.9)'}, {transform: 'translate(0,0) scale(1,1)'}], {duration: 1150, easing: 'linear'});
    f.querySelector('.cm').classList.add('happy'); a.finished.then(home, home);
    visible().forEach(m => m !== f.querySelector('.cm') && lookAt(m, x, y, 1150)); };
  k === active ? go() : act(k, go, 1600);
}
const ACTIONABLE = 'button, a, select, label, [data-r], [data-ps], [data-om], [data-tgl], [data-cell], [role="button"], .li, .row';
function grab(b, e) {
  const k = b.dataset.crew, x0 = e.clientX, y0 = e.clientY; let moved = false, F = null, lx = x0;
  const lp = setTimeout(() => { if (moved) return; b._noClick = true; pet(k); }, 550);
  const mv = ev => { const dx = ev.clientX - x0, dy = ev.clientY - y0; if (!moved && Math.hypot(dx, dy) < 7) return;
    if (!moved) { moved = true; clearTimeout(lp); b._noClick = true; hideBubble(); F = flyer(k); F.f.querySelector('.cm').classList.add('held', 'happy');
      CREW.forEach(c => { if (c.k !== k) { peekDock(c.k, 2600); mood(c.k, 'sad', 2400); } }); }
    const tilt = Math.max(-25, Math.min(25, (ev.clientX - lx) * 2.5)); lx = ev.clientX;
    F.f.style.transform = `translate(${dx}px,${dy}px) rotate(${tilt}deg)`;
    CREW.forEach(c => { if (c.k === k) return; const m = cmOf(c.k); if (m && m.classList.contains('up')) lookAt(m, ev.clientX, ev.clientY, 400); }); };
  const up = () => { clearTimeout(lp); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    if (!moved) return; const m = /translate\(([-\d.]+)px,([-\d.]+)px\)/.exec(F.f.style.transform) || [0, 0, 0], tx = +m[1], ty = +m[2]; F.f.style.transform = '';
    const a = F.f.animate([{transform: `translate(${tx}px,${ty}px)`}, {offset: .55, transform: 'translate(0,0) scale(1.2,.78)'}, {offset: .72, transform: 'translate(0,-12px) scale(.94,1.06)'}, {offset: .86, transform: 'translate(0,0) scale(1.08,.92)'}, {transform: 'translate(0,0)'}],
      {duration: 700, easing: 'cubic-bezier(.5,0,.6,1)'}); a.finished.then(F.home, F.home);
    CREW.forEach(c => c.k !== k && mood(c.k, null));
    setTimeout(() => say(k, pick(['呼～嚇我一跳', '再玩一次！', '頭好暈……', '放我下來啦'])), 720); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
function pet(k) { const m = cmOf(k); if (!m) return; mood(k, 'happy', 1800); hop(k);
  if (!red()) for (let i = 0; i < 4; i++) { const h = document.createElement('span'); h.className = 'crew-heart'; h.textContent = '♥'; h.style.setProperty('--hx', (i - 1.5) * 9 + 'px'); h.style.animationDelay = i * 110 + 'ms'; el(k).append(h); setTimeout(() => h.remove(), 1300); }
  say(k, pick(['好舒服～', '嘿嘿，再摸一下', '最喜歡你了']));
}

/* ---- 切頁講數字 ---- */
let talkAt = 0;
function comment() {
  if (!root || root.hidden || performance.now() - talkAt < 4000 || (bubble && !bubble.hidden && bubble._act)) return; talkAt = performance.now();
  let t = ''; const k = owner();
  try { const R = W.R, U = W.U;
    if (U.tab === 'pay') { const L = W.slips().filter(p => p.payDate.startsWith(U.year));
      if (U.sub === 'tx') { const x = W.taxYear(+U.year); t = x.inc ? (x.diff >= 0 ? `${U.year} 年預估可以退 ${yen(x.diff)}，申報用的數字在下面` : `${U.year} 年可能要補 ${yen(-x.diff)}`) : `${U.year} 年還沒有薪資資料`; }
      else if (U.sub === 'ls') t = `${U.lyear || U.year} 年有 ${W.slips().filter(p => (p.workMonth || p.payDate).startsWith(U.lyear || U.year)).length} 份薪資單，點項目名稱看走勢`;
      else t = L.length ? `${U.year} 年實領 ${yen(L.reduce((s, p) => s + +p.net, 0))}，共 ${L.length} 份` : `${U.year} 年還沒有薪資單`; }
    else if (U.tab === 'rec') { const mk = R.mk || W.monthKey(W.today()), [a, b] = W.monthRange(mk), L = S.recs.filter(r => r.cur === R.cur && r.d >= a && r.d <= b), e = L.filter(r => !r.t).reduce((s, r) => s + r.a, 0), i = L.filter(r => r.t).reduce((s, r) => s + r.a, 0);
      t = L.length ? `${+mk.slice(4, 6)} 月${R.kind === 1 ? `收入 ${W.amt(i, R.cur)}` : `支出 ${W.amt(e, R.cur)}`}，${L.length} 筆` : `${+mk.slice(4, 6)} 月還沒有紀錄`; }
    else if (U.tab === 'sum') { const L = S.recs.filter(r => r.cur === R.scur && r.t === R.skind && W.monthKey(r.d).startsWith(R.sy)); t = `${R.sy} 年${R.skind ? '收入' : '支出'}合計 ${W.amt(L.reduce((s, r) => s + r.a, 0), R.scur)}`; }
    else t = LINES.so()[0];
  } catch (e) { return; }
  say(k, t);
}

/* ---- 幫忙開頁面：明細頁滑入＝拉繩子「拉開」；新增畫面升起＝「托上去」；關閉＝拉繩子「拉下」；返回＝往前推 ---- */
const msv = n => (parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)) || .4) * 1000;
let ropeSvg = null, helpN = 0;
const HELPS = {open: ['嘿咻！拉開了', '幫你打開囉', '一、二、拉——'], lift: ['托住了！', '我們撐著，慢慢填', '嘿——上去！'], down: ['收起來囉', '拉下來了', '好，關好了']};
function rope(m, target, edge, D) {
  if (!ropeSvg) { ropeSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ropeSvg.setAttribute('class', 'crew-rope'); ropeSvg.innerHTML = '<path fill="none" stroke="#e8d7b0" stroke-width="2.2" stroke-linecap="round"/><circle r="3" fill="#e8d7b0"/>'; document.body.append(ropeSvg); }
  const path = ropeSvg.firstChild, knot = ropeSvg.lastChild, t0 = performance.now(); ropeSvg.style.display = '';
  const step = now => { const a = m.getBoundingClientRect(), r = target.getBoundingClientRect(), x1 = a.left + a.width * .78, y1 = a.top + a.height * .6;
    const x2 = edge === 'left' ? r.left + 2 : x1 + 30, y2 = edge === 'left' ? y1 - 6 : r.top + 2, sag = Math.min(18, Math.abs(x2 - x1) * .08 + 4);
    path.setAttribute('d', `M${x1} ${y1} Q${(x1 + x2) / 2} ${Math.max(y1, y2) + sag} ${x2} ${y2}`); knot.setAttribute('cx', x2); knot.setAttribute('cy', y2);
    const past = edge === 'left' ? r.left <= x1 + 10 : r.top >= y1 - 10;
    if (now - t0 < D && !past) requestAnimationFrame(step); else ropeSvg.style.display = 'none'; };
  requestAnimationFrame(step);
}
function help(type, phase, pg) {
  if (!root || root.hidden || red() || !active) return; const D = msv('--t-push'), n = ++helpN, k = active, m = cmOf(k);
  hideBubble(); root.classList.add('raised');
  const P = phase === 'open' ? (type === 'push' ? 'pull' : 'lift') : (type === 'push' ? 'shove' : 'pull');
  m.classList.add(P); if (P === 'pull') rope(m, pg, type === 'push' ? 'left' : 'top', D);
  setTimeout(() => { m.classList.remove(P); if (n !== helpN) return; root.classList.remove('raised');
    if (performance.now() - talkAt > 2500) { talkAt = performance.now(); say(k, pick(HELPS[phase === 'open' ? (P === 'lift' ? 'lift' : 'open') : 'down'])); } }, D);
}
function opened() { if (!live() || !active) return; hop(active); const b = el(active); const sp = document.createElement('span'); sp.className = 'crew-spark'; sp.textContent = '✦'; b.append(sp); setTimeout(() => sp.remove(), 800); }

/* ---- 聽 App 的事件 ---- */
const everyone = (delay = 110) => CREW.forEach((c, i) => setTimeout(() => hop(c.k), i * delay));   // 四隻一起冒出來
function onToast(m) {
  if (!root || root.hidden) return; m = String(m || '');
  if (/^已匯入/.test(m)) { everyone(); const n = (/新增 (\d+)/.exec(m) || [])[1]; if (n && +n) setTimeout(() => say('ki', `新增 ${n} 筆，全部記好了！`), 500); }
  else if (/^已儲存/.test(m)) { everyone(90); setTimeout(() => say(owner(), pick(['記好了！', '收到，存起來了 ✓', '這筆我記住了'])), 450); }
  else if (/^已刪除|^已復原/.test(m)) hop('ki');
  else if (/^已同步|^已備份/.test(m)) { run(false); hop('so'); }
  else if (/^已複製/.test(m)) hop('zen');
  else if (/連不到|同步到 Google 試算表失敗|沒有存到|備份失敗/.test(m)) act('so', () => mood('so', 'sad', 4000), 4000);
  else if (/失敗|無法|讀不/.test(m)) act(owner(), () => mood(owner(), 'sad', 3000), 3000);
}
function run(on) { all('so').forEach(x => x.classList.toggle('run', on)); }
let sendT = 0;
function onSync() { const be = W.Store.be; if (!be || !be.pending) return; const n = be.pending().length, s = be.sending(), f = be.fails();
  if (s && !syncing) { clearTimeout(sendT); sendT = setTimeout(() => { if (syncing) { peekDock('so', 1800); run(true); } }, 700); }
  syncing = s; if (!s) { clearTimeout(sendT); run(false); }
  if (f && n) mood('so', 'sad', 0); else if (!n) all('so').forEach(x => x.classList.remove('sad')); }

/* ---- 開啟、設定 ---- */
const enabled = () => ls.get(KEY) !== '0';
function sync() { if (!root) return; const on = enabled() && !W.$('#tabs').hidden && !!S.meta; if (on) applyState(); root.hidden = !on; document.body.classList.toggle('crew-on', on);
  if (!on) { hideBubble(); document.querySelectorAll('.pk, .fly').forEach(x => x.remove()); } else { place(); setActive(owner()); } }
function greet() {
  if (!root || root.hidden) return; const today = W.today();
  if (!ls.get(HI)) { ls.set(HI, '1'); everyone(160); return setTimeout(() => say(owner(), '嗨！我們是小か、小お、小ち、小ね，各自住在下面的分頁裡。點分頁、點我們都會有反應喔'), 700); }
  if (ls.get(RMD) === today) return; let L = []; try { L = W.reminders(); } catch (e) {}
  const x = L[0]; if (!x) return; ls.set(RMD, today); const k = x.k === 'csv' ? 'ki' : 'zen';
  act(k, () => { mood(k, 'happy'); say(k, x.title, {label: x.act, f: () => { if (x.k === 'csv') W.pickCsv(); else if (x.k === 'slip') W.openAdd(); else { W.U.year = x.year; W.U.sub = 'tx'; W.U.tab === 'pay' ? W.render() : W.setTab('pay'); } }}); }, 9000);
}
function openStatus() {
  const o = stateOf(); applyState(o);
  W.page('modal', pg => { pg.in.innerHTML = W.head(W.bx('x', W.I.x, '關閉'), '小幫手的狀態') + `<div class="note" style="padding:0 16px 10px">等級和心情都是照你的記帳資料算的：按時匯入 CSV、上傳薪資單、存下錢，牠們就會長大、解鎖配件。</div>
    <div class="lst crs">${CREW.map(c => { const s = o[c.k], pct = s.next ? Math.round((s.xp - s.cur) / (s.next - s.cur) * 100) : 100;
      return `<div class="li cr"><span class="cr-av">${inst(c.k)}</span><span class="l"><b>${esc(c.name)} <small class="sub">${esc(c.role)}・Lv${s.lv}</small></b>
        <span class="xpb"><i style="width:${pct}%"></i></span><small>${s.next ? `經驗 ${s.xp}／${s.next}・下一級得到「${ACC[s.lv]}」` : `經驗 ${s.xp}・滿級`}</small>
        <small class="${s.mood === 'sleep' ? 'red' : s.mood === 'worried' ? 'red' : 'green'}">${{sleep: '打瞌睡中', worried: '有點擔心', happy: '很開心', ok: '普通'}[s.mood]}：${esc(s.why)}</small><small class="sub">${esc(s.tip)}</small>
        ${s.go ? `<button class="pb sm" data-go="${s.go}">${s.go === 'csv' ? '匯入 CSV' : '上傳薪資單'}</button>` : ''}</span></div>`; }).join('')}</div>
    <div class="note" style="padding:10px 16px 24px">配件：Lv2 星星徽章、Lv3 蝴蝶結髮夾、Lv4 小皇冠、Lv5 閃亮光環。</div>`;
    pg.in.querySelector('[data-x]').onclick = () => pg.close();
    pg.in.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { pg.close(); b.dataset.go === 'csv' ? W.pickCsv() : W.openAdd(); }); });
}
W.crew = {say, hop, mood, enabled, greet, openStatus, show: on => { ls.set(KEY, on ? '1' : '0'); sync(); if (on) everyone(); }};

function init() {
  build(); sync();
  const tabs = W.$('#tabs'); new MutationObserver(() => { const was = !root.hidden; sync(); if (!root.hidden && !was) setTimeout(greet, 1100); }).observe(tabs, {attributes: true, attributeFilter: ['hidden']});
  new ResizeObserver(place).observe(tabs); addEventListener('resize', place);
  const r0 = W.render; let sig = ''; W.render = o => { r0(o); try { if (root && !root.hidden) { place(); setActive(owner());
    const g = [S.recs.length, Object.keys(S.ps).length, (S.meta.imports || []).length, W.Store.be && W.Store.be.pending ? W.Store.be.pending().length : 0].join(); if (g !== sig) { const first = !sig; sig = g; growCheck(first && !ls.get(XPK)); } } } catch (e) {} };
  const t0 = W.toast; W.toast = (m, o) => { t0(m, o); try { onToast(m); } catch (e) {} };
  const s0 = W.syncBadge; W.syncBadge = () => { s0(); try { onSync(); } catch (e) {} };
  const pg0 = W.page; W.page = (type, build) => { const p = pg0(type, build); try { help(type, 'open', p.el); } catch (e) {}
    const c0 = p.close; p.close = () => { if (!p.closing) try { help(type, 'close', p.el); } catch (e) {} c0(); }; return p; };
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-om], [data-tgl], [data-sall]')) opened(); });
  document.addEventListener('pointerdown', e => { if (!e.target.closest || e.target.closest('.crew, .crew-bub, .pk, .fly, #tabs')) return; onTap(e.clientX, e.clientY);
    const t = e.target.closest(ACTIONABLE); if (!t || t.closest('.page.modal .fr, .page.modal .kv')) return;
    const tb = t.closest('#tabs [data-tab]'); if (tb) return;   // 點分頁：那一隻自己會探出頭
    jumpTo(e.clientX, e.clientY); }, {passive: true, capture: true});
  addEventListener('scroll', onScroll, {passive: true});
  document.addEventListener('input', e => { if (e.target.matches && e.target.matches('input, textarea')) onType(); }, true);
  const tr0 = W.transition; W.transition = (update, dir, opts) => { const d = {left: -1, segL: -1, right: 1, segR: 1}[dir]; /* 底部分頁（pushL/R）不擺、不講話 */ const r = tr0(update, dir, opts); if (d) try { swing(d); setTimeout(comment, 520); } catch (e) {} return r; };
  document.addEventListener('visibilitychange', () => document.body.classList.toggle('crew-paused', document.hidden));
  setTimeout(peekLoop, 3000); setTimeout(fidget, 2500);
}
init();
}
