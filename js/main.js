/* Wen 記帳 — 主控 */
'use strict';
{
const {S, esc} = W;
// W.render()：整頁重畫；W.render({patch: true})：同頁小操作，只換有變的區塊（沒變的節點完全不動）
W.render = (o = {}) => {
  if (!S.meta) return;
  W.$$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === W.U.tab));
  tabFx();
  const y = window.scrollY; W.patchMode = !!o.patch;
  try { ({pend: W.renderPending, pay: W.renderSalary, rec: W.renderRecords, sum: W.renderSummary, data: W.renderData})[W.U.tab](); } finally { W.patchMode = false; }
  window.scrollTo(0, y);
  W.patchAnim = !!o.patch; try { fx(W.$('#app')); } finally { W.patchAnim = false; }
  W.syncBadge(); W.pendBadge();
};
/* 底部分頁：目前分頁底下那塊亮玻璃（.tabi）滑到新位置，0.25 秒；滑動中 scaleX 1.15、停下回到 1（像液體）；第一次直接放好 */
let tabX = null;
function tabFx() {
  const tabs = W.$('#tabs'), on = tabs && tabs.querySelector('button.on'); if (!on || tabs.hidden) return;
  let i = tabs.querySelector('.tabi'); if (!i) { i = document.createElement('span'); i.className = 'tabi'; i.setAttribute('aria-hidden', 'true'); tabs.prepend(i); }
  const x = on.offsetLeft, w = on.offsetWidth, from = tabX; tabX = x;
  i.style.width = w + 'px'; i.style.transform = `translateX(${x}px)`;
  if (from == null || from === x || W.reduced()) return;
  i.getAnimations().forEach(a => a.cancel());
  const e = getComputedStyle(document.documentElement).getPropertyValue('--ease').trim(), d = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-s')) * 1000;   // 曲線套在每一段（整體線性），中點正好是拉長最多的時候
  i.animate([{transform: `translateX(${from}px)`, easing: e}, {transform: `translateX(${(from + x) / 2}px) scaleX(1.15)`, easing: e}, {transform: `translateX(${x}px)`}], {duration: d});
}
/* 重畫之後：分段按鈕亮塊、大數字（播不播看 W.changed／cntPrev 的規則） */
function fx(app) { W.segFx(app); W.countAll(app); }
// 底部分頁：內容瞬間換（不轉場），捲回頂端；進入的那一頁圖表、大數字重播
const TABS = ['pend', 'pay', 'rec', 'sum', 'data'];
W.setTab = t => { if (t === W.U.tab) return; const dir = TABS.indexOf(t) > TABS.indexOf(W.U.tab) ? 'pushL' : 'pushR';
  W.transition(() => { W.resetFx(t); W.U.tab = t; W.render(); }, dir, {top: true}); };   // 整頁從旁邊推入（往右邊的分頁 → 從右邊進來）
/* 內容區左右滑：換月份／年份（有 ‹ › 的頁面）。內容跟著手指，放開超過 30% 寬度或速度夠快就換，否則彈回；垂直捲動優先 */
{
  const app = W.$('#app'); let nodes = null, btns = null;
  const kids = () => [...app.children].filter(c => !c.matches('.top, .banner, .mseg, .slold, .xfold, .spo, .spb'));
  const ok = b => b && !b.disabled && b.dataset.y !== '';
  W.drag(app, {axis: 'x',
    start: (e, t) => { const nav = app.querySelector(':scope > .pnav'); if (!nav || e.target.closest('.scroll, .top, .mseg, input, select, textarea, .swr')) return false;
      const a = nav.querySelectorAll('.ar'); btns = {prev: a[0], next: a[a.length - 1]}; nodes = null; return true; },
    move: d => { nodes = nodes || kids(); const x = ok(d < 0 ? btns.next : btns.prev) ? d : d / 3;
      nodes.forEach(n => { n.getAnimations().forEach(a => a.cancel()); n.style.transform = `translateX(${x}px)`; }); },
    end: (d, v) => { const b = d < 0 ? btns.next : btns.prev, ns = nodes || []; nodes = null;
      if (ok(b) && (Math.abs(d) > app.clientWidth * .3 || Math.abs(v) > .5)) { W.slideFrom = d; b.click(); return; }
      ns.forEach(n => { const x = new DOMMatrix(getComputedStyle(n).transform).m41; n.style.transform = '';
        if (!W.reduced() && x) n.animate([{transform: `translateX(${x}px)`}, {transform: 'translateX(0)'}], {duration: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-s')) * 1000, easing: getComputedStyle(document.documentElement).getPropertyValue('--ease').trim()}); }); }});
}
// iOS Safari 要有 touchstart 監聽 :active 才會生效（按壓回饋）
document.addEventListener('touchstart', () => {}, {passive: true});
W.$$('#tabs button').forEach(b => b.onclick = () => W.setTab(b.dataset.tab));
let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(W.render, 250); });
addEventListener('beforeunload', e => { if (W.Store.be?.busy?.()) { e.preventDefault(); e.returnValue = ''; } });

/* 連線設定：Google Apps Script 的網址和密碼（只存在這台裝置） */
W.openConnect = (fromSettings) => {
  const g = W.Store.gasCfg() || {};
  const html = `<div style="max-width:420px;margin:0 auto;padding:24px 16px">
    <div style="font-size:40px;text-align:center">📒</div><h2 style="text-align:center;margin:6px 0 4px">Wen 記帳</h2>
    <p class="note" style="text-align:center">連到你自己的 Google 試算表。網址和密碼在 Apps Script 部署後取得，只會存在這台裝置。</p>
    <div class="fc" style="margin:16px 0"><label class="fr"><span class="k">網址</span><input id="cu" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(g.url || '')}" autocomplete="off"></label>
    <label class="fr"><span class="k">密碼</span><input id="ct" placeholder="setup 時產生的密碼" value="${esc(g.token || '')}" autocomplete="off"></label></div>
    <button class="pb big" id="cgo">連線</button><p id="cmsg" class="note" style="text-align:center;min-height:20px;margin-top:10px"></p>
    <div class="bb col" style="padding:0">${fromSettings && g.url ? '<button class="pb" id="coff" style="width:100%;color:var(--red)">中斷連線（資料留在試算表）</button>' : ''}<button class="pb" id="cloc" style="width:100%">${fromSettings ? '取消' : '先不連線，只存在這台裝置'}</button></div></div>`;
  const pg = W.page('modal', p => { p.in.innerHTML = html;
    const g2 = s => p.in.querySelector(s);
    g2('#cgo').onclick = async () => { const url = g2('#cu').value.trim(), token = g2('#ct').value.trim();
      if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) return g2('#cmsg').textContent = '網址要是 https://script.google.com/… 開頭';
      if (!token) return g2('#cmsg').textContent = '請輸入密碼';
      g2('#cgo').disabled = true; g2('#cmsg').textContent = '連線中…';
      try { const res = await fetch(url, {method: 'POST', body: JSON.stringify({token, action: 'ping'})}); const j = await res.json(); if (!j.ok) throw new Error(j.error || '密碼不對');
        W.Store.setGas({url, token}); location.reload(); }
      catch (e) { g2('#cmsg').textContent = '連不上：' + e.message; g2('#cgo').disabled = false; } };
    g2('#cloc').onclick = () => { if (fromSettings) return p.close(); p.close(); W.Store.useLocal(); boot2(); };
    if (g2('#coff')) g2('#coff').onclick = () => W.confirm('中斷連線？', '這台裝置之後會看不到資料，資料仍在你的 Google 試算表。', '中斷', () => { W.Store.setGas(null); location.reload(); });
  });
  return pg;
};
async function welcome() {
  W.hideSplash();
  const seed = await W.hasSeed();
  W.$('#app').innerHTML = `<div class="loading"><div style="max-width:340px">
    <div style="font-size:44px">📒</div><h2 style="margin:8px 0">Wen 記帳</h2>
    <p class="sub" style="font-size:15px">還沒有資料。${seed ? '可以載入內建的薪資單與收支紀錄，或' : ''}匯入之前下載的備份檔（wen-kakeibo-backup-….json），也可以直接開始，之後再上傳薪資單、匯入 CSV。</p>
    <p class="sub" style="font-size:13px">儲存位置：${esc(W.Store.label())}</p>
    <div class="bb col">${seed ? '<button class="pb big" id="go">載入內建資料</button>' : ''}<button class="pb big" id="bk" ${seed ? 'style="background:#2c2c2e"' : ''}>匯入備份檔</button><button class="pb" id="emp">直接開始（空白）</button>${W.Store.mode === 'local' && !W.Store.inClaude ? '<button class="pb" id="cn" style="color:var(--blue)">改連 Google 試算表</button>' : ''}</div><p id="prog" class="sub" style="font-size:13px"></p></div></div>`;
  const prog = (i, n) => W.$('#prog').textContent = `寫入中… ${i}/${n}`;
  const lock = v => W.$$('.loading button').forEach(b => b.disabled = v);
  const run = async f => { lock(true); try { await f(); start(); } catch (e) { W.$('#prog').textContent = '失敗：' + (e && (e.code || e.message) || '請重新整理再試'); lock(false); } };
  if (seed) W.$('#go').onclick = () => run(() => W.seed(prog));
  W.$('#bk').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = () => i.files[0] && run(async () => W.importBackup(await W.readBackup(i.files[0]), prog)); i.click(); };
  const cn = W.$('#cn'); if (cn) cn.onclick = () => W.openConnect(true);
  W.$('#emp').onclick = () => run(() => W.importBackup({app: 'wen-kakeibo', slips: [], recs: []}, prog));
}
function start() { if (W.pendCount()) W.U.tab = 'pend';   // 有待記的付款：打開就先看待記
  W.transition(() => { W.resetFx(); W.$('#tabs').hidden = false; W.render(); }); W.hideSplash(); }   // 從歡迎畫面／載入完成進入 App：瞬間換，圖表、數字重播
async function prep() {   // 每次拿到伺服器資料後做的一次性整理（已做過的會直接跳過）
  try { await W.seedUpdate(); } catch (e) {}
  try { if (W.purgeOnce()) await W.flush(); } catch (e) { console.error("purge", e); }
}
async function boot2() {
  // 有上次留在這台裝置的資料 → 馬上顯示，不等 Google 試算表（Apps Script 冷啟動常要好幾秒），背景再同步
  const key = W.Store.be.key, [snap] = await Promise.all([key ? W.Snap.get(key) : null, W.Store.be.ready]);
  if (snap && snap.meta) { W.setData(W.Store.be.apply(snap)); start(); W.refresh(); W.Store.be.tick(); return; }
  let d = null;
  try { d = await W.Store.be.load(); }
  catch (e) { W.hideSplash(); W.$('#app').innerHTML = `<div class="loading"><div><p>讀取資料失敗：${esc(e.message || e.code || '')}</p><p class="note">請確認網路後重新整理。</p>${W.Store.mode === 'gas' ? '<button class="pb" id="rc">檢查連線設定</button>' : ''}</div></div>`; const rc = W.$('#rc'); if (rc) rc.onclick = () => W.openConnect(true); return; }
  if (W.Store.mode === 'local') S.offline = W.Store.inClaude ? '沒有連到 Claude 的資料庫（未登入或預覽模式），資料只存在這台裝置的瀏覽器。' : '目前只存在這台裝置。到「資料 → 儲存位置」可以連到 Google 試算表。';
  if (!d) return welcome();
  W.setData(d);
  await prep(); W.snapSave(true);
  start();
}
// 背景跟 Google 試算表同步：資料有變才安靜地換掉有變的區塊；同步期間自己有新增／修改就以這台的為準（已在送往試算表的路上）
let refreshing = null;
const idle = () => new Promise(ok => { const f = () => W.stack.length ? setTimeout(f, 800) : ok(); f(); });   // 有開著的頁面／視窗就等關掉再換資料
W.refresh = () => refreshing || (refreshing = (async () => {
  const be = W.Store.be; if (!be || !be.key) return;
  try {
    const m0 = be.muts(), d = await be.load(); if (!d) return;
    await idle(); if (be !== W.Store.be || be.muts() !== m0) return;   // 同步期間這台又改了東西：這份伺服器資料可能是舊的，先不換
    be.apply(d);   // 還沒送出的動作先套上去，不會被伺服器資料蓋掉
    const before = JSON.stringify(W.snapData()); W.setData(d); await prep();
    if (JSON.stringify(W.snapData()) !== before) W.render({patch: true});
    W.snapSave(true); W.lastSync = Date.now();
  } catch (e) { W.toast('目前連不到 Google 試算表，先顯示上次的資料'); }
  finally { refreshing = null; }
})());
// 放到背景一段時間後再回來（iOS 常常沒有重新開啟、只是恢復）→ 也在背景同步一次
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); return; }
  W.Store.be?.retry?.();   // 回到前景：有待送的馬上重送
  if (hiddenAt && Date.now() - hiddenAt > 5 * 60e3 && S.meta) W.refresh(); });
addEventListener('online', () => W.Store.be?.retry?.());
setInterval(() => { const be = W.Store.be; if (be && be.pending().length) be.tick(); }, 60e3);   // 有待送才跑；失敗後的退避時間由後端判斷

/* 待送清單的徽章：標題列右側「N 筆待同步」。送出失敗、或排隊超過 4 秒才出現（平常存檔一下就送完，不閃）；全部送完 toast「已同步」 */
let badgeOn = false, badgeT = 0;
const OUTN = {putRecs: x => `收支紀錄 ${x.payload.recs.length} 筆（新增／更新）`, delRecs: x => `刪除收支紀錄 ${x.payload.ids.length} 筆`,
  putSlip: x => `儲存 ${x.payload.slip.kind || ''} ${x.payload.slip.payDate || x.payload.slip.year || ''} ${x.payload.slip.company || ''}`.replace(/\s+/g, ' '), delSlip: x => `刪除薪資單等紀錄（${x.payload.id}）`,
  putPends: x => `待記 ${x.payload.items.length} 筆（新增／更新）`, delPends: x => `刪除待記 ${x.payload.ids.length} 筆`,
  putMeta: () => '設定、匯入紀錄', saveFile: x => `上傳檔案 ${x.label || x.payload.name || ''}`};
W.syncBadge = () => {
  const be = W.Store.be, L = be ? be.pending() : [], now = Date.now();
  const show = L.length > 0 && (be.fails() > 0 || L[0].at < now - 4000);
  clearTimeout(badgeT); if (L.length && !show) badgeT = setTimeout(W.syncBadge, 4100 - (now - L[0].at));
  const top = W.$('#app > .top'); let b = top && top.querySelector(':scope > .obadge');
  if (show && top) { if (!b) { b = document.createElement('button'); b.className = 'obadge'; b.onclick = openOutbox; const cb = top.querySelector(':scope > .cb'); cb ? top.insertBefore(b, cb) : top.append(b); }
    b.textContent = `${L.length} 筆待同步`; b.setAttribute('aria-label', `${L.length} 筆修改還沒同步到 Google 試算表，點一下查看`); }
  else if (b) b.remove();
  if (show) badgeOn = true; else if (!L.length && badgeOn) { badgeOn = false; W.toast('已同步'); }
  if (outPg && !outPg.closing) outPg.refresh();
};
W.outboxChanged = () => W.syncBadge();
let outPg = null;
function openOutbox() {
  outPg = W.page('modal', pg => { const be = W.Store.be, L = be.pending(), t = be.nextAt();
    pg.in.innerHTML = W.head(W.bx('x', W.I.x, '關閉'), '待同步') + `<div class="note" style="padding:0 16px 8px">這些修改已經存在這台裝置，還沒送到 Google 試算表。${be.lastErr() ? `上次失敗：${esc(be.lastErr())}。` : ''}${t > Date.now() ? `約 ${Math.max(1, Math.round((t - Date.now()) / 60e3))} 分鐘後自動重送。` : ''}</div>
      <div class="lst">${L.map(x => `<div class="li"><span class="l"><b style="font-weight:500">${esc(OUTN[x.action] ? OUTN[x.action](x) : x.action)}</b><small>${new Date(x.at).toLocaleString('ja-JP', {dateStyle: 'short', timeStyle: 'short'})}</small></span></div>`).join('') || '<div class="li"><span class="l sub">全部都送出了</span></div>'}</div>
      <div class="bb"><button class="pb big" data-retry ${L.length && !be.sending() ? '' : 'disabled'}>${be.sending() ? '傳送中…' : '立即重送'}</button></div>`;
    pg.in.querySelector('[data-x]').onclick = () => pg.close();
    pg.in.querySelector('[data-retry]').onclick = () => be.retry(); });
  outPg.onclose = () => { outPg = null; };
}
/* 新版本：新的 service worker 接手（controllerchange）時，底部跳出「已有新版本，點一下更新」，點了才重新載入（可能正在輸入，不自動重整）。
   有開著的明細頁、modal、提示視窗時先不顯示，關掉後再出現。第一次安裝（原本沒有 service worker）不算 */
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) W.showUpdate(); });
}
W.showUpdate = () => { const f = () => { if (document.querySelector('.upd')) return; if (W.stack.length || document.querySelector('.mask')) return setTimeout(f, 700);
  const b = document.createElement('button'); b.className = 'upd'; b.setAttribute('role', 'status'); b.textContent = '已有新版本，點一下更新'; b.onclick = () => location.reload(); document.body.append(b); }; f(); };
(async () => { await W.Store.init(); if (W.Store.mode === 'setup') { W.hideSplash(); return W.openConnect(false); } boot2(); })();
}
