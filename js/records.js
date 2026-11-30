/* Wen 記帳 v3 — 收支紀錄（留存資料瀏覽、搜尋、每月彙總） */
'use strict';
{
const {S, I, esc, yen} = W;
const R = W.R = {mk: null, cur: 'JPY', q: '', sy: null, scur: 'JPY', skind: 0, kind: 'all', sel: null, sopen: new Set()};   // sopen：每月彙總展開的大類別

/* ---- 收支紀錄的圓餅圖（依大類別；沒有大類別用類別） ---- */
const groupOf = r => r.p || r.c;   // 要改成依類別：r => r.c
// 分類配色（dataviz 預設色盤的深色版，已用 validate_palette 對 #1c1c1e 驗過）；「其他」用中性灰
const PIE_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'], PIE_OTHER = '#8e8e93';
const PIE_MIN = 0.03, PIE_MAX = 8;
function pieData(V, kind, cur) {
  const by = {}; for (const r of V) { const g = groupOf(r); by[g] = (by[g] || 0) + r.a; }
  const total = Object.values(by).reduce((s, v) => s + v, 0); if (!total) return null;
  const all = Object.entries(by).map(([g, v]) => ({g, v})).sort((a, b) => b.v - a.v || (a.g < b.g ? -1 : 1));
  let keep = all.filter(x => x.v / total >= PIE_MIN), rest = all.filter(x => x.v / total < PIE_MIN);
  const cap = rest.length || keep.length > PIE_MAX ? PIE_MAX - 1 : PIE_MAX;
  if (keep.length > cap) { rest = [...keep.slice(cap), ...rest]; keep = keep.slice(0, cap); }
  // 顏色跟著類別走（依全部紀錄的排名固定），不跟著當月排名變
  const rank = {}; S.recs.filter(r => r.t === kind && r.cur === cur).forEach(r => { const g = groupOf(r); rank[g] = (rank[g] || 0) + r.a; });
  const order = Object.keys(rank).sort((a, b) => rank[b] - rank[a]), used = new Set(), sl = [];
  for (const x of keep) { const gi = order.indexOf(x.g); let c = gi >= 0 && gi < PIE_COLORS.length && !used.has(PIE_COLORS[gi]) ? PIE_COLORS[gi] : null; sl.push({...x, c}); if (c) used.add(c); }
  for (const x of sl) if (!x.c) { x.c = PIE_COLORS.find(c => !used.has(c)); used.add(x.c); }
  if (rest.length) sl.push({g: '其他', v: rest.reduce((s, x) => s + x.v, 0), c: PIE_OTHER, members: rest.map(x => x.g)});
  return {total, sl};
}
const pct = (v, t) => { const p = v / t * 100; return (p < 10 ? p.toFixed(1) : Math.round(p)) + '%'; };
function pieSvg(P, cur, anim) {
  const S0 = 220, c = S0 / 2, ro = 88, ri = 56, POP = 9; let a0 = -Math.PI / 2, h = '';
  const pt = (r, a) => `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`;
  P.sl.forEach((x, i) => {
    const a1 = a0 + x.v / P.total * Math.PI * 2, mid = (a0 + a1) / 2, big = a1 - a0 > Math.PI ? 1 : 0;
    const d = a1 - a0 >= Math.PI * 2 - 1e-6
      ? `M ${pt(ro, a0)} A ${ro} ${ro} 0 1 1 ${pt(ro, a0 + Math.PI)} A ${ro} ${ro} 0 1 1 ${pt(ro, a0)} M ${pt(ri, a0)} A ${ri} ${ri} 0 1 0 ${pt(ri, a0 + Math.PI)} A ${ri} ${ri} 0 1 0 ${pt(ri, a0)} Z`
      : `M ${pt(ro, a0)} A ${ro} ${ro} 0 ${big} 1 ${pt(ro, a1)} L ${pt(ri, a1)} A ${ri} ${ri} 0 ${big} 0 ${pt(ri, a0)} Z`;
    const lab = `${x.g} ${W.CURSYM[cur] || ''}${W.amt(x.v, cur)}，${pct(x.v, P.total)}`;
    h += `<path class="slice" d="${d}" fill="${x.c}" fill-rule="evenodd" data-pk="${esc(x.g)}" style="--dx:${(Math.cos(mid) * POP).toFixed(2)}px;--dy:${(Math.sin(mid) * POP).toFixed(2)}px" tabindex="0" role="button" aria-pressed="false" aria-label="${esc(lab)}"><title>${esc(lab)}</title></path>`;
    a0 = a1; });
  // 進場：遮罩的圓環從 12 點方向順時針畫開（stroke-dashoffset 1→0）
  const mk = anim ? `<defs><mask id="pieMask" maskUnits="userSpaceOnUse" x="0" y="0" width="${S0}" height="${S0}"><circle class="pmk" cx="${c}" cy="${c}" r="${S0 / 4}" fill="none" stroke="#fff" stroke-width="${S0 / 2}" pathLength="1" transform="rotate(-90 ${c} ${c})"/></mask></defs>` : '';
  return `<svg class="pie" viewBox="0 0 ${S0} ${S0}" role="group" aria-label="依類別的圓餅圖">${mk}<g${anim ? ' mask="url(#pieMask)"' : ''}>${h}</g><g class="pc" aria-live="polite"><text class="pc1" x="${c}" y="${c - 16}"></text><text class="pc2" x="${c}" y="${c + 8}"></text><text class="pc3" x="${c}" y="${c + 28}"></text></g></svg>`;
}

const CURS = [['JPY', '日圓'], ['TWD', '台幣'], ['USD', '美元']];
const amt = r => `${r.cur !== 'JPY' ? `<small>${W.CURSYM[r.cur] || r.cur}</small>` : ''}${W.amt(r.a, r.cur)}`;
const row = (r, date) => `<div class="row" data-r="${esc(r.id)}" role="button" tabindex="0"><div class="mid"><div class="t1">${esc(r.c)}${r.p ? `<span class="sub" style="font-size:13px"> ${esc(r.p)}</span>` : ''}</div>
  <div class="t2">${date ? W.ymd(r.d) + '・' : ''}${esc(r.ac)}${r.m && r.m !== '自己' ? '・' + esc(r.m) : ''}${r.memo ? '・' + esc(r.memo) : ''}</div>${r.tg.length ? `<div class="tg">${r.tg.map(t => `<span class="pill">${esc(t)}</span>`).join('')}</div>` : ''}</div>
  <div class="r"><b class="${r.t ? 'green' : ''}">${amt(r)}</b></div></div>`;
function totals(L) { const o = {}; for (const r of L) { const x = o[r.cur] || (o[r.cur] = {i: 0, e: 0}); if (r.t) x.i += r.a; else x.e += r.a; } return o; }
const totHtml = (o, cur) => { const x = o[cur] || {i: 0, e: 0}; const n = x.i - x.e; return `<div class="g3"><div><small>收入</small><b class="green" data-count="rec-i" data-val="${x.i}" data-cur="${cur}">${W.amt(x.i, cur)}</b></div><div><small>支出</small><b class="red" data-count="rec-e" data-val="${x.e}" data-cur="${cur}">${W.amt(x.e, cur)}</b></div><div><small>收支</small><b class="${n < 0 ? 'red' : 'green'}" data-count="rec-n" data-val="${Math.abs(n)}" data-cur="${cur}">${W.amt(Math.abs(n), cur)}</b></div></div>`; };
function bindRows(root) { root.querySelectorAll('[data-r]').forEach(el => el.onclick = () => detail(el.dataset.r)); }
function detail(id) {
  const [, r] = W.findRec(id); if (!r) return;
  W.page('push', pg => { pg.in.innerHTML = W.head(W.bx('back', I.back, '返回'), '紀錄內容') + `<div class="hero"><small>${esc(r.t ? '收入' : '支出')}・${esc(r.c)}</small><b class="${r.t ? 'green' : ''}">${W.CURSYM[r.cur] || ''}${W.amt(r.a, r.cur)}</b><span>${W.ymd(r.d)}（${W.wd(r.d)}）</span></div>
    <div class="card"><table class="tbl sm">${[['類別', r.c], ['大類別', r.p || '—'], ['帳戶', r.ac], ['幣別', r.cur], ['成員', r.m], ['標籤', r.tg.join('、') || '—'], ['備註', r.memo || '—'], ['每日家計簿最後更新', r.upd || '—'], ['UUID', r.id]].map(([k, v]) => `<tr><td>${k}</td><td class="n" style="white-space:normal;word-break:break-all">${esc(v)}</td></tr>`).join('')}</table></div>
    <div class="note" style="padding:0 16px">這是從每日家計簿匯入的留存資料。要修改請在每日家計簿改，下個月匯入 CSV 時會自動更新。</div>`;
    pg.in.querySelector('[data-back]').onclick = () => pg.close(); });
}

W.renderRecords = () => {
  if (!R.mk) R.mk = W.monthKey(W.today());
  const [a, b] = W.monthRange(R.mk); const L = S.recs.filter(r => r.d >= a && r.d <= b); const tot = totals(L);
  const curs = CURS.filter(([c]) => c === 'JPY' || tot[c]); if (!curs.some(([c]) => c === R.cur)) R.cur = 'JPY';
  const V0 = L.filter(r => r.cur === R.cur), kind = R.kind === 'all' ? null : +R.kind;
  const V = kind == null ? V0 : V0.filter(r => r.t === kind);
  const P = kind == null ? null : pieData(V, kind, R.cur);
  if (R.sel && !(P && P.sl.some(x => x.g === R.sel))) R.sel = null;
  let h = `<div class="top"><span class="sp"></span><button class="cb" data-s aria-label="搜尋">${I.search}</button><span class="t">收支紀錄</span></div>
    <div class="segc kseg mseg" role="tablist" aria-label="收支">${[['all', '全部'], ['0', '支出'], ['1', '收入']].map(([k, t]) => `<button role="tab" data-kind="${k}" class="${String(R.kind) === k ? 'on' : ''}" aria-selected="${String(R.kind) === k}">${t}</button>`).join('')}</div>
    <div class="pnav"><button class="ar" data-m="-1" aria-label="上個月">‹</button><button class="lb" data-today>${R.mk.slice(0, 4)}年${+R.mk.slice(4)}月</button><button class="ar" data-m="1" aria-label="下個月">›</button></div>
    <div class="sub" style="text-align:center;font-size:12px;margin:-6px 0 8px">${W.md(a)}〜${W.md(b)}・${L.length} 筆</div>
    ${curs.length > 1 ? `<div style="display:flex;justify-content:center;padding-bottom:10px">${W.seg('cur', curs, R.cur)}</div>` : ''}${totHtml(tot, R.cur)}`;
  if (P) h += `<div class="card piec"><div class="piew">${pieSvg(P, R.cur, W.changed('rec:pie', JSON.stringify([R.mk, R.kind, R.cur, P.sl.map(x => [x.g, x.v])])))}</div><div class="plg" role="list">${P.sl.map(x => `<button class="pli" role="listitem" data-pk="${esc(x.g)}" aria-pressed="false"><i style="background:${x.c}"></i><span class="pn">${esc(x.g)}</span><span class="pv num">${W.amt(x.v, R.cur)}</span><span class="pp num">${pct(x.v, P.total)}</span></button>`).join('')}</div></div>`;
  h += '<div id="reclist"></div>';
  const app = W.$('#app'); W.setApp(app, h);
  const drawList = () => {
    const x0 = P && R.sel ? P.sl.find(x => x.g === R.sel) : null, inSel = x0 ? (x0.members ? new Set(x0.members) : new Set([x0.g])) : null;
    const Vs = inSel ? V.filter(r => inSel.has(groupOf(r))) : V;
    let o = x0 ? `<div class="onlyc"><button class="pill only" data-unsel>只看：${esc(x0.g)} <span aria-hidden="true">✕</span><span class="vh">取消篩選</span></button></div>` : '';
    const byD = {}; for (const r of Vs) (byD[r.d] || (byD[r.d] = [])).push(r);
    const days = Object.keys(byD).sort().reverse();
    if (!days.length) o += `<div class="empty">這個月沒有${kind == null ? '' : kind ? '收入' : '支出'}紀錄</div>`;
    for (const d of days) { const x = byD[d]; const e = x.filter(r => !r.t).reduce((s, r) => s + r.a, 0), i = x.filter(r => r.t).reduce((s, r) => s + r.a, 0);
      o += `<div class="dh"><b>${W.md(d)}（${W.wd(d)}）</b><span>${e ? '支出 ' + W.amt(e, R.cur) : ''}${e && i ? '　' : ''}${i ? '收入 ' + W.amt(i, R.cur) : ''}</span></div><div class="list">${x.map(r => row(r)).join('')}</div>`; }
    const box = app.querySelector('#reclist'); box.innerHTML = o; bindRows(box);
    const u = box.querySelector('[data-unsel]'); if (u) u.onclick = () => select(null);
  };
  const setCenter = () => { if (!P) return; const x = R.sel ? P.sl.find(y => y.g === R.sel) : null, c = app.querySelector('.pie .pc');
    c.querySelector('.pc1').textContent = x ? (x.g.length > 7 ? x.g.slice(0, 6) + '…' : x.g) : (kind ? '收入合計' : '支出合計');
    c.querySelector('.pc2').textContent = (W.CURSYM[R.cur] || '') + W.amt(x ? x.v : P.total, R.cur);
    c.querySelector('.pc3').textContent = x ? pct(x.v, P.total) : `${P.sl.length} 類`;
    app.querySelectorAll('[data-pk]').forEach(el => { const on = el.dataset.pk === R.sel; el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); });
    app.querySelector('.pie').classList.toggle('has', !!x); };
  const select = g => { R.sel = g && g !== R.sel ? g : null; setCenter(); drawList(); };
  app.querySelectorAll('[data-pk]').forEach(el => { el.onclick = () => select(el.dataset.pk);
    if (el.tagName === 'path') el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(el.dataset.pk); } }; });
  setCenter(); drawList();
  app.querySelectorAll('[data-m]').forEach(x => x.onclick = () => W.transition(() => { R.mk = W.shiftKey(R.mk, +x.dataset.m); R.sel = null; W.render(); }, +x.dataset.m > 0 ? 'left' : 'right'));
  app.querySelector('[data-today]').onclick = () => W.transition(() => { R.mk = W.monthKey(W.today()); R.sel = null; W.render(); });
  app.querySelectorAll('[data-cur]').forEach(x => x.onclick = () => !x.classList.contains('on') && W.transition(() => { R.cur = x.dataset.cur; R.sel = null; W.render(); }, W.segDir(x)));
  app.querySelectorAll('[data-kind]').forEach(x => x.onclick = () => !x.classList.contains('on') && W.transition(() => { R.kind = x.dataset.kind === 'all' ? 'all' : +x.dataset.kind; R.sel = null; W.render(); }, W.segPushDir(x)));
  app.querySelector('[data-s]').onclick = openSearch;
};
function openSearch() {
  W.page('push', pg => {
    if (!pg.in.innerHTML) { pg.in.innerHTML = W.head(W.bx('back', I.back, '返回'), '搜尋') + `<div style="padding:0 16px 10px"><div class="cap" style="width:100%;height:44px;padding:0 14px;gap:8px">${I.search}<input id="sq" placeholder="類別、備註、帳戶、標籤、金額、日期 20261123" autocomplete="off"></div></div><div id="sr"></div>`;
      pg.in.querySelector('[data-back]').onclick = () => pg.close(); const inp = pg.in.querySelector('#sq'); inp.value = R.q; inp.oninput = () => { R.q = inp.value.trim(); draw(); }; setTimeout(() => inp.focus(), 80); }
    draw();
    function draw() { const box = pg.in.querySelector('#sr'); if (!R.q) { box.innerHTML = '<div class="empty">輸入關鍵字，搜尋全部留存紀錄</div>'; return; }
      const ws = R.q.toLowerCase().split(/\s+/); const L = S.recs.filter(r => { const hay = [r.c, r.p, r.memo, r.ac, r.m, r.cur, r.d, String(r.a), ...r.tg].join(' ').toLowerCase(); return ws.every(w => hay.includes(w)); });
      const tot = totals(L); box.innerHTML = `<div class="gh">${L.length} 筆${L.length > 500 ? '（只列出最新 500 筆）' : ''}</div>${Object.keys(tot).map(c => `<div class="gh" style="padding-top:0">${c}：支出 ${W.amt(tot[c].e, c)}・收入 ${W.amt(tot[c].i, c)}</div>`).join('')}<div class="list">${L.slice(0, 500).map(r => row(r, true)).join('')}</div>`; bindRows(box); }
  });
}

/* ---- 每月彙總 ---- */
/* 每月結餘卡：W.monthBalance（收入＝薪資單實領＋其他收入、支出＝家計簿、只算日圓） */
function balCard() {
  const B = W.monthBalance(R.sy); if (!B.rows.length) return '';
  const pc = v => v == null ? '—' : `${Math.round(v * 100)}%`, sg = v => `${v < 0 ? '−' : ''}${W.yen(Math.abs(v))}`;
  return `<div class="card bal" data-k="bal"><div class="ch"><b>每月結餘</b><span class="balh">全年 <b class="num ${B.total < 0 ? 'red' : 'green'}">${sg(B.total)}</b>・平均儲蓄率 <b class="num">${pc(B.avg)}</b></span></div>
    <div class="fig" id="balFig" style="height:150px"></div>
    <table class="tbl sm balt"><thead><tr><th>月</th><th class="n">收入</th><th class="n">支出</th><th class="n">結餘</th><th class="n">儲蓄率</th></tr></thead><tbody>
    ${B.rows.map(o => `<tr><td>${+o.k.slice(4)}月</td><td class="n">${W.yen(o.inc)}</td><td class="n">${W.yen(o.exp)}</td><td class="n ${o.bal < 0 ? 'red' : ''}">${sg(o.bal)}</td><td class="n ${o.rate == null ? 'sub' : o.rate < 0 ? 'red' : ''}">${o.nSlip ? pc(o.rate) : '無薪資'}</td></tr>`).join('')}</tbody></table>
    <div class="note">收入＝當月支付的薪資單實領（含賞与、未払い賃金）＋家計簿的其他收入；家計簿類別含「薪」的收入不算（已用薪資單代替）。支出＝家計簿支出。只算日圓，月份同下面的彙總。</div>
    ${B.recon.length ? `<div class="rcn"><b>對帳</b>${B.recon.map(o => `<div>${+o.k.slice(4)}月：家計簿記的薪資 ${W.yen(o.sal)}，薪資單實領 ${W.yen(o.slip)}，差 <span class="red">${sg(o.sal - o.slip)}</span></div>`).join('')}<div class="note">家計簿可能漏記或記錯（或薪資入帳月份不同）。</div></div>` : ''}</div>`;
}
W.renderSummary = () => {
  const years = [...new Set(S.recs.map(r => W.monthKey(r.d).slice(0, 4)))].sort(); if (!R.sy) R.sy = W.monthKey(W.today()).slice(0, 4);
  const ks = []; for (let m = 1; m <= 12; m++) ks.push(`${R.sy}${W.pad(m)}`);
  const L = S.recs.filter(r => r.cur === R.scur && r.t === R.skind && ks.includes(W.monthKey(r.d)));
  const has = c => S.recs.some(r => r.cur === c && W.monthKey(r.d).startsWith(R.sy));
  const curs = CURS.filter(([c]) => c === R.scur || has(c));
  const grid = {}, gpar = {}; for (const r of L) { const g = r.p || r.c; const k = W.monthKey(r.d); ((grid[g] || (grid[g] = {}))[r.c] || (grid[g][r.c] = {}))[k] = ((grid[g][r.c] || {})[k] || 0) + r.a; gpar[g] = !!r.p; }
  const colTot = k => L.filter(r => W.monthKey(r.d) === k).reduce((s, r) => s + r.a, 0);
  const sumO = o => Object.values(o).reduce((s, v) => s + v, 0);
  const groups = Object.keys(grid).map(g => { const cats = Object.keys(grid[g]).map(c => ({c, m: grid[g][c], t: sumO(grid[g][c])})).sort((a, b) => b.t - a.t); const m = {}; for (const c of cats) for (const k in c.m) m[k] = (m[k] || 0) + c.m[k]; return {g, par: gpar[g], cats, m, t: sumO(m)}; }).sort((a, b) => b.t - a.t);
  const total = L.reduce((s, r) => s + r.a, 0); const nonEmpty = ks.filter(k => colTot(k)).length || 1;
  const yi = years.indexOf(R.sy); const f = v => v ? W.amt(v, R.scur) : '';
  let h = `<div class="top"><span class="t">每月彙總</span></div>
    <div class="segc kseg mseg" role="tablist" aria-label="支出／收入">${[[0, '支出'], [1, '收入']].map(([k, t]) => `<button role="tab" data-kind="${k}" class="${R.skind === k ? 'on' : ''}" aria-selected="${R.skind === k}">${t}</button>`).join('')}</div>
    <div class="pnav"><button class="ar" data-y="${years[yi - 1] || ''}" ${yi > 0 ? '' : 'disabled'} aria-label="前一年">‹</button><span class="lb">${R.sy} 年</span><button class="ar" data-y="${years[yi + 1] || ''}" ${yi >= 0 && yi < years.length - 1 ? '' : 'disabled'} aria-label="後一年">›</button></div>
    ${balCard()}
    ${curs.length > 1 ? `<div style="display:flex;justify-content:center;padding-bottom:10px">${W.seg('scur', curs, R.scur)}</div>` : ''}
    <div class="g3"><div><small>全年${R.skind ? '收入' : '支出'}</small><b class="${R.skind ? 'green' : 'red'}" data-count="sum-total" data-val="${total}" data-cur="${R.scur}">${W.amt(total, R.scur)}</b></div><div><small>月平均（${nonEmpty} 個月）</small><b>${W.amt(total / nonEmpty, R.scur)}</b></div><div><small>筆數</small><b>${L.length}</b></div></div>
    <div class="card"><div class="fig" id="sumFig" style="height:200px"></div></div>
    <div class="note snote"><span>${S.meta.settings.monthStart === 1 ? '月份＝日曆月' : `月份＝每月 ${S.meta.settings.monthStart} 日到下個月 ${S.meta.settings.monthStart - 1} 日`}。點金額可以看明細。</span>${groups.some(G => G.par) ? `<button class="lk" data-sall></button>` : ''}</div>
    <div class="scroll"><table class="tbl mt sum"><thead><tr><th class="st">類別</th>${ks.map(k => `<th class="n">${+k.slice(4)}月</th>`).join('')}<th class="n">合計</th><th class="n">月平均</th></tr></thead><tbody>`;
  for (const G of groups) {
    const op = R.sopen.has(G.g);   // 有細項的大類別可以點名稱展開／收起
    h += `<tr class="${G.par ? 'pr' : ''}"><td class="st${G.par ? ' tgl' : ''}"${G.par ? ` data-tgl="${esc(G.g)}" role="button" tabindex="0" aria-expanded="${op}"` : ''}><span class="ar2${op ? ' open' : ''}" aria-hidden="true">${G.par ? '▸' : ''}</span>${esc(G.g)}</td>${ks.map(k => `<td class="n" data-cell="${esc(G.g)}||${k}">${f(G.m[k])}</td>`).join('')}<td class="n"><b>${f(G.t)}</b></td><td class="n">${f(G.t / nonEmpty)}</td></tr>`;
    if (G.par) for (const c of G.cats) h += `<tr class="cr" data-g="${esc(G.g)}"${op ? '' : ' hidden'}><td class="st"><span class="ar2"></span>${esc(c.c)}</td>${ks.map(k => `<td class="n" data-cell="${esc(G.g)}|${esc(c.c)}|${k}">${f(c.m[k])}</td>`).join('')}<td class="n">${f(c.t)}</td><td class="n">${f(c.t / nonEmpty)}</td></tr>`;
  }
  if (!groups.length) h += `<tr><td colspan="15" class="empty" style="padding:40px">這一年沒有紀錄</td></tr>`;
  h += `</tbody><tfoot><tr><td class="st">合計</td>${ks.map(k => `<td class="n">${f(colTot(k))}</td>`).join('')}<td class="n">${f(total)}</td><td class="n">${f(total / nonEmpty)}</td></tr></tfoot></table></div><div style="height:20px"></div>`;
  const app = W.$('#app'); W.setApp(app, h);
  const bf = app.querySelector('#balFig'); if (bf) { const B = W.monthBalance(R.sy); W.lineChart(bf, B.all.map(o => `${+o.k.slice(4)}月`), B.all.map(o => o.has ? o.bal : null), {color: '#3d8bfd', neg: true}); }
  W.barChart(app.querySelector('#sumFig'), ks.map(k => `${+k.slice(4)}月`), [{name: R.skind ? '收入' : '支出', color: R.skind ? '#4cc760' : '#e8493c', vals: ks.map(colTot)}]);
  // 展開／收起只切換 DOM（不整頁重畫，表格橫向捲動位置不會跳回最左邊）
  const pars = groups.filter(G => G.par).map(G => G.g);
  const setOpen = (g, on) => { if (on) R.sopen.add(g); else R.sopen.delete(g);
    const rows = [...app.querySelectorAll('tr.cr[data-g]')].filter(tr => tr.dataset.g === g), quiet = W.reduced();
    rows.forEach((tr, i) => { clearTimeout(tr._t); tr.classList.remove('rin', 'rout');
      if (on) { tr.hidden = false; if (!quiet) { tr.style.setProperty('--d', Math.min(i * 20, 200) + 'ms'); W.restart(tr, 'rin'); } }   // 依序淡入，每列延遲 20ms（最多 200ms）
      else if (quiet || tr.hidden) tr.hidden = true;
      else { tr.classList.add('rout'); tr._t = setTimeout(() => { if (!R.sopen.has(g)) tr.hidden = true; tr.classList.remove('rout'); }, 150); } });   // 淡出後才隱藏
    const td = [...app.querySelectorAll('[data-tgl]')].find(x => x.dataset.tgl === g); if (td) { td.querySelector('.ar2').classList.toggle('open', on); td.setAttribute('aria-expanded', on); } };
  const sall = app.querySelector('[data-sall]'), allOpen = () => pars.every(g => R.sopen.has(g));
  const label = () => { if (sall) sall.textContent = allOpen() ? '全部收合' : '全部展開'; }; label();
  if (sall) sall.onclick = () => { const on = !allOpen(); pars.forEach(g => setOpen(g, on)); label(); };
  app.querySelectorAll('[data-tgl]').forEach(td => { const go = () => { setOpen(td.dataset.tgl, !R.sopen.has(td.dataset.tgl)); label(); };
    td.onclick = go; td.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; });
  app.querySelectorAll('[data-y]').forEach(x => x.onclick = () => { if (x.dataset.y) W.transition(() => { R.sy = x.dataset.y; W.render(); }, W.navDir(x)); });
  app.querySelectorAll('[data-kind]').forEach(x => x.onclick = () => !x.classList.contains('on') && W.transition(() => { R.skind = +x.dataset.kind; W.render(); }, W.segPushDir(x)));
  app.querySelectorAll('[data-scur]').forEach(x => x.onclick = () => !x.classList.contains('on') && W.transition(() => { R.scur = x.dataset.scur; W.render(); }, W.segDir(x)));
  app.querySelectorAll('[data-cell]').forEach(td => { if (!td.textContent) return; td.classList.add('tap'); td.onclick = () => { const [g, c, k] = td.dataset.cell.split('|'); const [a, b] = W.monthRange(k);
    const M = L.filter(r => (r.p || r.c) === g && (!c || r.c === c) && r.d >= a && r.d <= b);
    W.page('push', pg => { pg.in.innerHTML = W.head(W.bx('back', I.back, '返回'), `${c || g}・${+k.slice(4)}月`) + `<div class="gh">${M.length} 筆・合計 ${W.amt(M.reduce((s, r) => s + r.a, 0), R.scur)}</div><div class="list">${M.map(r => row(r, true)).join('')}</div>`; pg.in.querySelector('[data-back]').onclick = () => pg.close(); bindRows(pg.in); }); }; });
};
}
