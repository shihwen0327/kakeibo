/* Wen 記帳 v3 — 薪資明細 */
'use strict';
{
const {S, I, esc, yen} = W;
const U = W.U = {tab: 'pay', year: null};
const sum = o => Object.values(o || {}).reduce((s, v) => s + (+v || 0), 0);
const label = p => p.kind === '未払い賃金' ? (p.title || '未払い賃金') : p.kind === '賞与' ? (p.title || `${p.payDate.slice(0, 4)} 賞与`) : `${p.workMonth ? `${+p.workMonth.slice(5, 7)}月分` : ''}`;

const short = c => String(c || '').replace(/（.*?）/, '').replace(/株式会社\s*/, '').trim();
const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const MM = p => p.payDate.slice(5, 7);
const wm = p => (p.kind === '給与' && p.workMonth) || p.payDate.slice(0, 7);   // 明細用：勤務月（賞与、未払い賃金→支払日／入帳日）
const tag = p => p.kind === '賞与' ? '<span class="tagb">賞与</span>' : p.kind === '未払い賃金' ? '<span class="tagb tagu">未払い</span>' : '';
const slipName = p => isSelf(p) ? SELF_LBL[p.kind] : p.kind === '賞与' ? (p.title || '賞与') : (label(p) || '給与');
const dLbl = p => p.kind === '未払い賃金' ? '入帳' : '支払';
const OV = {net: ['實領', p => +p.net || 0], ded: ['控除', p => +p.deduction || 0], soc: ['健康保險・年金', p => Object.entries(p.deduct || {}).filter(([k]) => W.isHP(k)).reduce((s, [, v]) => s + (+v || 0), 0)], tax: ['稅金', p => { const x = W.split(p); return x.itax + x.rtax; }]};
const SELF = {'住民税': 'tax', '国民年金': 'soc', '国民健康保険': 'soc'};   // 另外繳的紀錄 → 算進總覽哪一格
const SELF_LBL = {'住民税': '住民税（普通徴収）', '国民年金': '国民年金', '国民健康保険': '国民健康保険'};   // 顯示名稱（kind 不變）
const isSelf = p => !!SELF[p.kind];
const val = (k, p) => isSelf(p) ? (SELF[p.kind] === k ? +p.amount || 0 : 0) : OV[k][1](p);
const opt = (v, t, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`;
W.renderSalary = () => {
  const all = W.slips(); const years = [...new Set([...all.map(p => p.payDate.slice(0, 4)), ...W.gensen().map(g => String(g.year))])].sort();
  if (!U.year) U.year = years.at(-1) || String(new Date().getFullYear());
  if (!U.sub) U.sub = 'ov';
  const L = all.filter(p => p.payDate.startsWith(U.year));
  const tot = {gross: 0, bonus: 0, unpaid: 0};
  for (const p of L) { tot.gross += +p.gross; if (p.kind === '賞与') tot.bonus += +p.gross; if (p.kind === '未払い賃金') tot.unpaid += +p.gross; }
  const yi = years.indexOf(U.year);
  const cos = []; for (const p of L.slice().reverse()) if (!cos.includes(p.company)) cos.push(p.company);
  let h = `<div class="top"><span class="sp"></span><button class="cb" data-add aria-label="新增">${I.plus}</button><span class="t">薪資</span></div>`;
  h += `<div class="segc mseg" role="tablist">${[['ov', '總覽'], ['ls', '明細'], ['tx', '稅金']].map(([k, t]) => `<button role="tab" data-sub="${k}" class="${U.sub === k ? 'on' : ''}" aria-selected="${U.sub === k}">${t}</button>`).join('')}</div>`;
  if (S.offline) h += `<div class="banner">${esc(S.offline)}</div>`;   // 提示列放在主分段按鈕下面：各頁的主分段按鈕位置一致
  if (U.sub === 'ov') h += W.remindCard();   // 每月提醒放在最上面
  if (U.sub !== 'ls') h += `<div class="pnav"><button class="ar" data-y="${years[yi - 1] || ''}" ${yi > 0 ? '' : 'disabled'} aria-label="前一年">‹</button><span class="lb nolb">${U.year} 年<small>（${W.reiwa(+U.year)}）</small></span><button class="ar" data-y="${years[yi + 1] || ''}" ${yi >= 0 && yi < years.length - 1 ? '' : 'disabled'} aria-label="後一年">›</button></div>`;

  if (U.sub === 'ov') {
    const X = [...L, ...Object.values(S.ps).filter(p => isSelf(p) && p.payDate.startsWith(U.year))];
    const tv = k => X.reduce((s, p) => s + val(k, p), 0);
    h += `<div class="card hero2" data-k="hero"><small>${U.year} 年總支給（依支払日）</small><b class="num" data-count="sal-gross" data-val="${tot.gross}" data-pre="¥">¥${yen(tot.gross)}</b>
      <div class="h2r">${['net', 'ded', 'soc', 'tax'].map(k => `<button class="h2b${U.ov === k ? ' on' : ''}" data-ov="${k}" aria-pressed="${U.ov === k}"><small>${OV[k][0]} <i class="cv">▾</i></small><span class="num${k === 'net' ? ' green' : ''}">¥${yen(tv(k))}</span></button>`).join('')}</div>${tot.bonus || tot.unpaid ? `<div class="note" style="margin-top:6px">其中${[tot.bonus && `賞与 ¥${yen(tot.bonus)}`, tot.unpaid && `未払い賃金 ¥${yen(tot.unpaid)}`].filter(Boolean).join('、')}</div>` : ''}${X.length ? `<div class="note" style="margin-top:6px"${U.ov ? ' hidden' : ''}>點上面的項目可以看每個月的金額</div>` : ''}</div>`;
    if (U.ov && X.length) h += monthList(X.filter(p => !isSelf(p) || val(U.ov, p)));
    if (L.length) h += `<div class="card" data-k="chart"><div class="ch"><b>每月總支給與實領</b></div><div class="fig" id="payFig"></div>${W.legend([['總支給', '#8e8e93'], ['實領', '#4cc760'], ['控除（右軸）', '#f2a33a']])}</div>`;
    if (cos.length) h += `<div class="sec" data-k="co-h">各公司</div><div class="lst" data-k="co">${cos.map(c => { const Q = L.filter(p => p.company === c); const g = Q.reduce((a, p) => a + +p.gross, 0), n = Q.reduce((a, p) => a + +p.net, 0);
      return `<button class="li" data-co="${esc(c)}"><span class="l"><b>${esc(short(c))}</b><small>${Q.length} 份・${md(Q[0].payDate)}〜${md(Q.at(-1).payDate)} 支払</small></span><span class="r"><b class="num">${yen(g)}</b><small class="green num">實領 ${yen(n)}</small></span><span class="chev">›</span></button>`; }).join('')}</div>`;
    else h += `<div class="empty" style="padding:60px 16px">這一年沒有薪資單</div>`;
  }

  if (U.sub === 'ls') {
    const grid = U.view === 'grid';
    const lys = [...new Set(all.map(p => wm(p).slice(0, 4)))].sort();
    if (!U.lyear) U.lyear = lys.includes(U.year) ? U.year : lys.at(-1) || U.year;
    const LY = all.filter(p => wm(p).startsWith(U.lyear)).sort((a, b) => wm(a) + a.payDate < wm(b) + b.payDate ? -1 : 1);
    const cos = []; for (const p of LY.slice().reverse()) if (!cos.includes(p.company)) cos.push(p.company);
    const MM = p => wm(p).slice(5, 7);
    if (U.co && !cos.includes(U.co)) U.co = '';
    const LC = U.co ? LY.filter(p => p.company === U.co) : LY;
    const ms = [...new Set(LC.map(MM))].sort();
    if (U.fm && !ms.includes(U.fm)) U.fm = undefined;
    const fm = U.fm === undefined ? (ms.at(-1) || '') : U.fm;
    if (U.to && (!fm || U.to <= fm || !ms.includes(U.to))) U.to = '';
    const to = U.to || '', one = grid && fm && !to;
    const inR = p => !grid || !fm || (to ? MM(p) >= fm && MM(p) <= to : MM(p) === fm);
    h += `<div class="segc sm">${[['list', '清單'], ['grid', '逐項表']].map(([k, t]) => `<button data-view="${k}" class="${(grid ? 'grid' : 'list') === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    h += `<div class="flt"><label><span>年份</span><select data-f="year">${(lys.length ? lys : [U.lyear]).slice().reverse().map(y => opt(y, `${y} 年`, U.lyear)).join('')}</select></label>
      <label><span>公司</span><select data-f="co">${opt('', '全部公司', U.co || '')}${cos.map(c => opt(c, short(c), U.co)).join('')}</select></label>
      ${grid ? `<label><span>從（薪資月）</span><select data-f="fm">${opt('', '全年', fm)}${ms.map(m => opt(m, `${+m} 月`, fm)).join('')}</select></label>
      <label><span>到</span><select data-f="to"${fm ? '' : ' disabled'}>${opt('', '—', to)}${ms.filter(m => fm && m > fm).map(m => opt(m, `${+m} 月`, to)).join('')}</select></label>` : ''}</div>`;
    const R0 = LC.filter(inR);
    if (!LY.length) h += `<div class="empty" style="padding:60px 16px">這一年沒有薪資單</div>`;
    else if (!R0.length) h += `<div class="empty" style="padding:60px 16px">這段期間沒有薪資單</div>`;
    else if (one) {
      for (const p of R0.slice().reverse()) h += `<div class="sec">${esc(short(p.company))}・${esc(slipName(p))}<span class="secr num">${md(p.payDate)} ${dLbl(p)}</span></div>${slipDetail(p)}<div class="bb"><button class="pb lnk" data-ps="${esc(p.id)}">${I.doc}<span>開啟（編輯・PDF）</span></button></div>`;
    } else for (const co of (U.co ? [U.co] : cos)) {
      const Q = R0.filter(p => p.company === co), R = Q.slice().reverse(); if (!Q.length) continue;
      h += `<div class="sec">${esc(short(co))}<span class="secr num">${grid && fm ? `${+fm}〜${+to} 月` : `${U.lyear} 年`} ${Q.length} 份</span></div>`;
      if (!grid) {
        h += `<div class="lst">${R.map(p => { const w = W.checkSlip(p).length;
          return `<div class="swr" data-sw="${esc(p.id)}"><div class="swa"><button class="swe" data-swe="${esc(p.id)}">編輯</button><button class="swd" data-swd="${esc(p.id)}">刪除</button></div><button class="li" data-ps="${esc(p.id)}"><span class="l"><b>${p.kind !== '給与' ? tag(p) + ' ' + esc(p.title || '') : esc(label(p))}${w ? ' <span class="red">⚠</span>' : ''}</b><small>${md(p.payDate)} ${dLbl(p)}・總 <span class="num">${yen(p.gross)}</span>・扣 <span class="num">${yen(p.deduction)}</span></small></span><span class="r"><b class="green num">${yen(p.net)}</b><small>實領</small></span><span class="chev">›</span></button></div>`; }).join('')}</div>`;
      } else {
        const cols = key => { const o = []; for (const p of R) for (const k of Object.keys(p[key] || {})) if (!o.includes(k) && Q.some(q => +(q[key] || {})[k])) o.push(k); return o; };
        const PC = cols('pay'), DC = cols('deduct');
        const sm = f => Q.reduce((t, p) => t + (+f(p) || 0), 0);
        const cell = (o, k) => { const v = (o || {})[k]; return `<td class="n">${v == null || v === '' ? '<span class="dim">—</span>' : yen(v)}</td>`; };
        h += `<div class="scroll grid"><table class="tbl mt dt"><thead>
          <tr class="grp"><th></th><th class="n gp" colspan="${PC.length + 1}">支給</th><th class="n gd" colspan="${DC.length + 1}">控除</th><th></th></tr>
          <tr><th>月分</th>${PC.map(k => `<th class="n">${itemBtn(Q[0], 'pay', k)}</th>`).join('')}<th class="n">總支給額</th>${DC.map(k => `<th class="n">${itemBtn(Q[0], 'deduct', k)}</th>`).join('')}<th class="n">控除合計</th><th class="n">差引支給額</th></tr></thead><tbody>`;
        for (const p of R) h += `<tr data-ps="${esc(p.id)}" tabindex="0"><td>${p.kind !== '給与' ? tag(p) : esc(label(p))}<div class="co">${md(p.payDate)}</div></td>${PC.map(k => cell(p.pay, k)).join('')}<td class="n b">${yen(p.gross)}</td>${DC.map(k => cell(p.deduct, k)).join('')}<td class="n b">${yen(p.deduction)}</td><td class="n green b">${yen(p.net)}</td></tr>`;
        h += `</tbody><tfoot><tr><td>合計</td>${PC.map(k => `<td class="n">${yen(sm(p => (p.pay || {})[k]))}</td>`).join('')}<td class="n">${yen(sm(p => p.gross))}</td>${DC.map(k => `<td class="n">${yen(sm(p => (p.deduct || {})[k]))}</td>`).join('')}<td class="n">${yen(sm(p => p.deduction))}</td><td class="n green">${yen(sm(p => p.net))}</td></tr></tfoot></table></div>`;
      }
    }
    if (grid && !one && R0.length) h += `<div class="note" style="padding:8px 16px">項目照各公司薪資單；「—」表示那張沒有這個項目。表格可以左右滑動。</div>`;
  }

  if (U.sub === 'tx') {
    h += taxCards(+U.year);
    const G = W.gensen().filter(g => String(g.year) === U.year);
    if (G.length) h += `<div class="sec">源泉徴収票</div>`;
    for (const g of G) { const f = g.fields || {};
      if (g.sep) { h += `<div class="card"><div class="ch"><b>${esc(short(g.company))}<span class="tagb" style="margin-left:6px">另計</span></b><button class="lk" data-ps="${esc(g.id)}">查看 ›</button></div><table class="tbl sm tx">${Object.entries(f).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${yen(v)}</td></tr>`).join('')}</table>${g.note ? `<div class="note">${esc(g.note)}</div>` : ''}</div>`; continue; }
      const ck = W.gensenCheck(g);
      const rowc = (k, a, b) => { const ok = a == null || a === '' || +a === b; return `<tr><td>${k}</td><td class="n">${a == null || a === '' ? '—' : yen(a)}</td><td class="n">${yen(b)}</td><td class="n ${ok ? 'green' : 'red'}">${a == null || a === '' ? '' : ok ? '✓' : (b - a > 0 ? '+' : '') + yen(b - a)}</td></tr>`; };
      h += `<div class="card" id="gc-${esc(g.id)}"><div class="ch"><b>${esc(short(g.company))}</b><button class="lk" data-ps="${esc(g.id)}">查看 ›</button></div>
        <table class="tbl sm tx tx4"><thead><tr><th></th><th class="n">源泉徴収票</th><th class="n">薪資單（課税分）</th><th class="n">差</th></tr></thead><tbody>${ck.rows.map(([k, a, b]) => rowc(k, a, b)).join('')}</tbody></table>${ck.nt ? `<div class="note">薪資單已扣掉非課税部分 ${yen(ck.nt)}（非課税手当、宿直手当每晚 4,000 円以內）。</div>` : ''}${g.note ? `<div class="note">${esc(g.note)}</div>` : ''}</div>`; }
    if (!h.includes('class="card')) h += `<div class="empty" style="padding:60px 16px">這一年沒有稅金資料</div>`;
  }

  const app = W.$('#app'); W.setApp(app, h);
  const fig = app.querySelector('#payFig');
  if (fig) { const ym = []; for (let m = 1; m <= 12; m++) ym.push(`${U.year}-${W.pad(m)}`);
    const by = m => L.filter(p => p.payDate.slice(0, 7) === m);
    const sumM = (m, f) => by(m).length ? by(m).reduce((s, p) => s + f(p), 0) : null;   // 沒發薪的月份＝null（不畫柱、折線斷開），不是 0
    W.barChart(fig, ym.map(m => `${+m.slice(5)}`), [{name: '總支給', color: '#8e8e93', vals: ym.map(m => sumM(m, p => +p.gross))}, {name: '實領', color: '#4cc760', vals: ym.map(m => sumM(m, p => +p.net))}],
      {line: {color: '#f2a33a', vals: ym.map(m => sumM(m, p => +p.deduction || 0))}}); }
  app.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { if (b.dataset.y) W.transition(() => { U.year = b.dataset.y; U.ovOpen = null; W.render(); }, W.navDir(b)); });
  app.querySelectorAll('[data-ov]').forEach(b => b.onclick = () => { U.ov = U.ov === b.dataset.ov ? null : b.dataset.ov; U.ovOpen = null; W.render({patch: true}); });
  // 每月清單展開／收合：只切 DOM（細項淡入、收起時淡出後才隱藏、箭頭轉 90°）
  const om = (m, on) => { const b = app.querySelector(`[data-om="${m}"]`), x = app.querySelector(`[data-mx="${m}"]`); if (!b || !x) return;
    b.setAttribute('aria-expanded', on); b.querySelector('.chev').classList.toggle('op', on); clearTimeout(x._t); x.classList.remove('rin', 'rout');
    if (on) { x.hidden = false; if (!W.reduced()) W.restart(x, 'rin'); }
    else if (W.reduced()) x.hidden = true; else { x.classList.add('rout'); x._t = setTimeout(() => { if (U.ovOpen !== m) x.hidden = true; x.classList.remove('rout'); }, 150); } };
  app.querySelectorAll('[data-om]').forEach(b => b.onclick = () => { const m = b.dataset.om, prev = U.ovOpen; U.ovOpen = prev === m ? null : m; if (prev && prev !== m) om(prev, false); om(m, U.ovOpen === m); });
  app.querySelectorAll('[data-f]').forEach(s => s.onchange = () => { const f = s.dataset.f, v = s.value;
    if (f === 'year') { U.lyear = v; U.fm = undefined; U.to = ''; } else if (f === 'co') { U.co = v; U.fm = undefined; U.to = ''; } else if (f === 'fm') { U.fm = v; U.to = ''; } else U.to = v;
    W.render({patch: true}); });
  app.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { if (!b.classList.contains('on')) W.transition(() => { U.sub = b.dataset.sub; W.render(); }, W.segPushDir(b)); });
  app.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { U.view = b.dataset.view; W.render({patch: true}); });
  app.querySelectorAll('[data-co]').forEach(b => b.onclick = () => W.transition(() => { U.sub = 'ls'; U.lyear = U.year; U.co = b.dataset.co; U.fm = undefined; U.to = ''; W.render(); }, 'left'));
  app.querySelectorAll('[data-ps]').forEach(r => r.onclick = () => { if (r.closest(".swr.open")) return W.swClose(); openSlip(r.dataset.ps); });   // 打開的列點一下＝收回
  app.querySelectorAll('[data-swe]').forEach(b => b.onclick = e => { e.stopPropagation(); W.swClose(); editSlip(S.ps[b.dataset.swe]); });
  app.querySelectorAll('[data-swd]').forEach(b => b.onclick = e => { e.stopPropagation(); const id = b.dataset.swd;
    W.confirm('刪除這份紀錄？', '刪除後無法復原（原始 PDF 檔案會保留）。', '刪除', () => { W.delSlip(id); W.render({patch: true}); }); });
  app.querySelectorAll('[data-cp]').forEach(b => b.onclick = () => W.copy(b.dataset.cp));
  app.querySelectorAll('[data-gto]').forEach(b => b.onclick = () => { const el = document.getElementById(b.dataset.gto); if (el) { el.scrollIntoView({behavior: W.reduced() ? 'auto' : 'smooth', block: 'center'}); W.restart(el, 'flash'); } });
  W.bindRemind(app);
  const aj = app.querySelector('[data-addj]'); if (aj) aj.onclick = () => openAdd('住民税');
  const an = app.querySelector('[data-addn]'); if (an) an.onclick = () => openAdd('国民年金');
  app.querySelector('[data-add]').onclick = () => openAdd();
};

/* 每月提醒卡（薪資總覽、資料頁的頂端） */
W.remindCard = () => { const L = W.reminders(); if (!L.length) return '';
  return `<div class="card rmd" data-k="rmd">${L.map((x, i) => `<div class="rmi"><b>${esc(x.title)}</b><div class="note">${esc(x.msg)}</div><div class="rmb"><button class="pb sm" data-rmact="${i}">${esc(x.act)}</button><button class="lk" data-rmskip="${x.k}">這個月先不提醒</button></div></div>`).join('')}</div>`; };
W.bindRemind = app => { const L = W.reminders();
  app.querySelectorAll('[data-rmskip]').forEach(b => b.onclick = () => { S.meta.remindSkip = {...(S.meta.remindSkip || {}), [b.dataset.rmskip]: W.today().slice(0, 6)}; W.saveMeta(); W.render({patch: true}); });
  app.querySelectorAll('[data-rmact]').forEach(b => b.onclick = () => { const x = L[+b.dataset.rmact]; if (!x) return;
    if (x.k === 'csv') W.pickCsv(); else if (x.k === 'slip') openAdd();
    else { const go = () => { U.year = x.year; U.sub = 'tx'; W.render(); }; W.U.tab === 'pay' ? W.transition(go, 'segL') : (U.year = x.year, U.sub = 'tx', W.setTab('pay')); } }); };
W.openAdd = k => openAdd(k);
/* 總覽：實領／控除／稅金 每月清單，點月份展開細項 */
function monthList(L) {
  const name = OV[U.ov][0], f = p => val(U.ov, p); const by = {}; for (const p of L.slice().sort((a, b) => a.payDate < b.payDate ? -1 : 1)) (by[MM(p)] = by[MM(p)] || []).push(p);
  let h = `<div class="sec" data-k="ml-h">${name}・每月（依支払日）<span class="secr num">合計 ¥${yen(L.reduce((s, p) => s + f(p), 0))}</span></div><div class="lst" data-k="ml">`;
  for (const m of Object.keys(by).sort()) { const Q = by[m], open = U.ovOpen === m;
    h += `<button class="li" data-om="${m}" aria-expanded="${open}"><span class="l"><b>${+m} 月</b><small>${Q.map(p => esc(slipName(p))).join('・')}</small></span><span class="r"><b class="num${U.ov === 'net' ? ' green' : ''}">${yen(Q.reduce((s, p) => s + f(p), 0))}</b></span><span class="chev${open ? ' op' : ''}">›</span></button>`;
    h += `<div class="mx" data-mx="${m}"${open ? '' : ' hidden'}>${Q.map(monthDetail).join('')}</div>`; }
  h += '</div>';
  if (U.ov === 'soc') h += `<div class="note" data-k="ml-n" style="padding:0 20px 4px">薪資單上扣的健康保険・厚生年金＋另外繳的国民年金・国民健康保険。</div>`;
  if (U.ov === 'tax') h += `<div class="note" data-k="ml-n" style="padding:0 20px 4px">稅金＝薪資單上扣的所得税（含年末調整）＋住民税（含普通徴収）。<button class="lk" data-sub="tx">所得税試算・住民税 ›</button></div>`;
  return h;
}
function monthDetail(p) {
  if (isSelf(p)) return `<div class="mxh"><span>${esc(SELF_LBL[p.kind])}・${md(p.payDate)} 繳納</span><button class="lk" data-ps="${esc(p.id)}">編輯 ›</button></div><table class="tbl sm"><tr><td>${esc(p.note || p.kind)}</td><td class="n">${yen(p.amount)}</td></tr></table>`;
  const rows = (o, keep, cls = '') => Object.entries(o || {}).filter(([k, v]) => +v && (!keep || keep(k))).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n ${cls}">${yen(v)}</td></tr>`).join('');
  let t;
  if (U.ov === 'net') t = `${rows(p.pay)}<tr class="tt"><td>總支給額</td><td class="n">${yen(p.gross)}</td></tr><tr><td>控除合計</td><td class="n red">−${yen(p.deduction)}</td></tr><tr class="tt"><td>實領</td><td class="n green">${yen(p.net)}</td></tr>`;
  else if (U.ov === 'ded') t = `${rows(p.deduct, null, 'red')}<tr class="tt"><td>控除合計</td><td class="n red">${yen(p.deduction)}</td></tr>`;
  else if (U.ov === 'soc') t = `${rows(p.deduct, W.isHP) || '<tr><td class="sub">這份沒有扣健康保険・厚生年金</td><td></td></tr>'}<tr class="tt"><td>合計</td><td class="n">${yen(OV.soc[1](p))}</td></tr>`;
  else t = `${rows(p.deduct, W.isTax) || '<tr><td class="sub">這份沒有扣稅</td><td></td></tr>'}<tr class="tt"><td>稅金合計</td><td class="n">${yen(OV.tax[1](p))}</td></tr>`;
  return `<div class="mxh"><span>${esc(slipName(p))}・${esc(short(p.company))}・${md(p.payDate)} ${dLbl(p)}</span><button class="lk" data-ps="${esc(p.id)}">完整明細 ›</button></div><table class="tbl sm">${t}</table>`;
}
/* 一份薪資單的細項（明細頁單月、薪資單頁共用）
 * 跟同公司、同種類的上一份比：每個項目旁邊顯示差額（增加 綠 ▲、減少 紅 ▼）、新出現的標「新」、上一份有這次沒有的列在最下面「本月沒有」；第一份不顯示 */
const prevSlip = p => W.slips().filter(q => q.id !== p.id && q.company === p.company && q.kind === p.kind && q.payDate < p.payDate).at(-1) || null;
W.prevSlip = prevSlip;
const dlt = (v, pv) => { if (pv == null) return ''; const d = (+v || 0) - (+pv || 0); return d ? `<small class="dlt ${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼−'}${yen(Math.abs(d))}</small>` : '<small class="dlt eq">±0</small>'; };
const itemBtn = (p, grp, k) => `<button class="itm" data-itk="${esc(k)}" data-itg="${grp}" data-itc="${esc(p.company)}">${esc(k)}</button>`;
function slipDetail(p, cmp = true) {
  const w = W.checkSlip(p), pv = cmp ? prevSlip(p) : null;
  const tbl = (grp, cls) => { const o = p[grp] || {}, po = pv ? pv[grp] || {} : null;
    let r = Object.entries(o).map(([k, v]) => `<tr><td>${itemBtn(p, grp, k)}${po && !(k in po) ? '<span class="tagb tagn">新</span>' : ''}</td><td class="n ${cls || ''}">${yen(v)}${po && k in po ? dlt(v, po[k]) : ''}</td></tr>`).join('');
    if (po) r += Object.entries(po).filter(([k, v]) => !(k in o) && +v).map(([k, v]) => `<tr class="gone"><td>${itemBtn(p, grp, k)}<span class="tagb tagg">本月沒有</span></td><td class="n sub">上次 ${yen(v)}</td></tr>`).join('');
    return r; };
  const sum3 = (lab, k, cls = '') => `<div><small>${lab}</small><b class="${cls}">${yen(p[k])}</b>${pv ? dlt(p[k], pv[k]) : ''}</div>`;
  return `${w.length ? `<div class="banner">${w.map(esc).join('<br>')}</div>` : ''}
    ${pv ? `<div class="note cmpn">跟上一份（${esc(pv.payDate)} ${pv.kind === '給与' && pv.workMonth ? `${+pv.workMonth.slice(5, 7)}月分` : esc(pv.title || pv.kind)}）比。點項目名稱看歷月走勢。</div>` : ''}
    <div class="g4 c3">${sum3('總支給', 'gross')}${sum3('控除合計', 'deduction')}${sum3('實領', 'net', 'green')}</div>
    <div class="sec">支給</div><div class="card"><table class="tbl sm">${tbl('pay')}<tr class="tt"><td>總支給額</td><td class="n">${yen(p.gross)}${pv ? dlt(p.gross, pv.gross) : ''}</td></tr></table></div>
    <div class="sec">控除</div><div class="card"><table class="tbl sm">${tbl('deduct', 'red')}<tr class="tt"><td>控除合計</td><td class="n red">${yen(p.deduction)}${pv ? dlt(p.deduction, pv.deduction) : ''}</td></tr></table></div>
    ${Object.keys(p.attendance || {}).length ? `<div class="sec">勤怠</div><div class="card"><table class="tbl sm">${Object.entries(p.attendance).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${esc(v)}</td></tr>`).join('')}</table></div>` : ''}
    ${p.note ? `<div class="note" style="padding:0 16px">${esc(p.note)}</div>` : ''}`;
}

/* 單一項目的歷史走勢：點薪資單明細、逐項表的項目名稱 → 從底部升起，折線圖（依支払日）＋每個月的金額；可切換「這家公司」／「全部公司（同名項目）」 */
function openItem(co, grp, key) {
  let all = false;
  W.page('modal', pg => {
    const L = W.slips().filter(p => (all || p.company === co) && p[grp] && key in p[grp] && p[grp][key] !== '' && p[grp][key] != null);
    const lab = p => `${p.payDate.slice(2, 4)}/${+p.payDate.slice(5, 7)}`, vals = L.map(p => +p[grp][key] || 0);
    const tot = vals.reduce((a, v) => a + v, 0), many = new Set(L.map(p => p.company)).size > 1;
    pg.in.innerHTML = W.head(W.bx('x', I.x, '關閉'), key) + `<div class="segc sm itseg" style="width:min(320px,calc(100% - 32px))">${[['0', '這家公司'], ['1', '全部公司（同名項目）']].map(([v, t]) => `<button data-ita="${v}" class="${String(+all) === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="sub" style="text-align:center;font-size:13px;margin:-2px 0 8px">${all ? '所有公司' : esc(short(co))}・${grp === 'pay' ? '支給' : '控除'}・${L.length} 份</div>
      <div class="card"><div class="fig" id="itFig" style="height:190px"></div></div>
      <div class="lst">${L.slice().reverse().map(p => `<div class="li"><span class="l"><b style="font-weight:500">${W.ymd(p.payDate.replace(/-/g, ''))} ${dLbl(p)}${p.kind !== '給与' ? ' ' + tag(p) : ''}</b><small>${esc(slipName(p))}${many ? '・' + esc(short(p.company)) : ''}</small></span><span class="r"><b class="num">${yen(p[grp][key])}</b></span></div>`).join('') || '<div class="li"><span class="l sub">沒有資料</span></div>'}</div>
      ${L.length ? `<div class="note" style="padding:8px 16px">合計 ${yen(tot)}・平均 ${yen(tot / L.length)}。換公司後名稱不同的項目不合併。</div>` : ''}<div style="height:24px"></div>`;
    pg.in.querySelector('[data-x]').onclick = () => pg.close();
    pg.in.querySelectorAll('[data-ita]').forEach(b => b.onclick = () => { if (String(+all) === b.dataset.ita) return; all = b.dataset.ita === '1'; pg.refresh(); });
    requestAnimationFrame(() => W.lineChart(pg.in.querySelector('#itFig'), L.map(lab), vals, {color: grp === 'pay' ? '#5fd07a' : '#ff8a65'}));
  });
}
W.openItem = openItem;
// 項目名稱（任何頁面、明細頁裡）：委派點擊
document.addEventListener('click', e => { const b = e.target.closest('[data-itk]'); if (!b) return; e.stopPropagation(); openItem(b.dataset.itc, b.dataset.itg, b.dataset.itk); }, true);

/* 明細清單左滑：露出「編輯」「刪除」，列跟著手指；放開超過按鈕寬度一半就停在打開，否則彈回；點別處或捲動時收回 */
{
  const app = W.$('#app'), OPEN = 144; let row = null, open = null;
  const set = (sw, x, anim) => { const li = sw.querySelector('.li'), a = sw.querySelector('.swa');
    for (const e of [li, a]) e.style.transition = anim ? '' : 'none';
    li.style.transform = x ? `translateX(${x}px)` : ''; a.style.transform = `translateX(${OPEN + x}px)`; sw.classList.toggle('open', x < 0); sw._x = x; };
  W.swClose = () => { if (open && open.isConnected) set(open, 0, true); open = null; };
  W.drag(app, {axis: 'x',
    start: (e, t) => { const sw = e.target.closest('.swr'); if (!sw) return false; if (open && open !== sw) W.swClose(); row = sw; return true; },
    move: d => set(row, Math.min(0, Math.max(-OPEN * 1.15, (open === row ? -OPEN : 0) + d)), false),
    end: (d, v) => { const x = row._x || 0, o = x < -OPEN / 2 || (v < -.5 && x < 0); set(row, o ? -OPEN : 0, true); open = o ? row : null; }});
  addEventListener('scroll', () => W.swClose(), {passive: true});
  document.addEventListener('touchstart', e => { if (open && !e.target.closest(".swr.open")) W.swClose(); }, {passive: true, capture: true});
}

function taxCards(y) {
  const t = W.taxYear(y); let h = '';
  if (t.inc) {
    const rr = t.rows.map(r => `<tr><td>${esc(r.company.replace(/（.*?）/, '').replace(/株式会社\s*/, ''))}<div class="co">${r.src}${r.est ? `＋推估 ${r.est} 個月` : ''}</div></td><td class="n">${yen(r.inc)}</td><td class="n">${yen(r.soc)}</td><td class="n">${yen(r.wh)}</td></tr>`).join('');
    const d = t.diff;
    h += `<div class="sec">所得税試算</div><div class="card">
      <table class="tbl sm tx tx4"><thead><tr><th></th><th class="n">給与收入</th><th class="n">社保</th><th class="n">已扣稅</th></tr></thead><tbody>${rr}</tbody>
      <tfoot><tr><td>合計</td><td class="n">${yen(t.inc)}</td><td class="n">${yen(t.soc)}</td><td class="n">${yen(t.wh)}</td></tr></tfoot></table>
      <table class="tbl sm tx" style="margin-top:8px"><tr><td>給与所得（扣給与所得控除後）</td><td class="n">${yen(t.kyu)}</td></tr><tr><td>減 社会保険料</td><td class="n">${yen(t.soc)}</td></tr><tr><td>減 基礎控除</td><td class="n">${yen(t.kiso)}</td></tr>
      <tr><td>課税所得</td><td class="n">${yen(t.taxable)}</td></tr>${t.teigaku ? `<tr><td>減 定額減税</td><td class="n">${yen(t.teigaku)}</td></tr>` : ''}<tr><td>全年應繳（含復興特別所得税）</td><td class="n">${yen(t.total)}</td></tr><tr><td>已扣</td><td class="n">${yen(t.wh)}</td></tr>
      </table><div class="bigr"><span>${d >= 0 ? '預估可退' : '預估要補'}</span><b class="num ${d >= 0 ? 'green' : 'red'}">¥${yen(Math.abs(d))}</b></div>
      <div class="note">未計生命保険料、医療費、iDeCo、ふるさと納税等其他扣除；非課稅通勤手当、宿直手当非課稅部分不算收入。${t.est ? `還沒拿到的 ${t.est} 個月用最後一張薪資單推估。` : ''}僅供參考，以確定申告／年末調整為準。</div></div>`;
  }
  h += shinkoku(y, t);
  const paid = W.juminPaid(y), cur = W.juminEst(y), nxt = W.juminEst(y + 1);
  if (paid.items.length || cur || nxt) {
    h += `<div class="sec">住民税<button class="lk secr" data-addj>＋ 新增紀錄</button></div><div class="card">
      <div class="sub" style="font-size:13px;margin-bottom:4px">${y} 年度（${y}/6〜${y + 1}/5，依 ${y - 1} 年收入）</div>
      <table class="tbl sm tx tj">${paid.items.map(i => `<tr ${i.kind === '普通徴収' ? `data-ps="${esc(i.id)}" tabindex="0"` : ''}><td>${+i.d.slice(5, 7)}/${+i.d.slice(8, 10)}${i.d.slice(0, 4) != y ? `<span class="co"> ${i.d.slice(0, 4)}</span>` : ''}</td><td>${i.kind}${i.note ? `<div class="co">${esc(i.note)}</div>` : ''}</td><td class="n">${yen(i.amt)}</td></tr>`).join('') || '<tr><td colspan="3" class="sub">沒有紀錄</td></tr>'}
      <tr class="tt"><td colspan="2">已繳合計</td><td class="n">${yen(paid.total)}</td></tr>${cur ? `<tr><td colspan="2">試算全年（參考）</td><td class="n">約 ${yen(cur.total)}</td></tr>` : ''}</table>
      ${nxt ? `<div class="sub" style="font-size:13px;margin:12px 0 4px">${y + 1} 年度試算（${y + 1}/6〜${y + 2}/5，依 ${y} 年收入${nxt.est ? '，含推估' : ''}）</div>
      <table class="tbl sm tx"><tr><td>課稅所得（給与所得−社保−43 萬）</td><td class="n">${yen(nxt.taxable)}</td></tr><tr><td>所得割 10%（減調整控除 2,500）</td><td class="n">${yen(nxt.shotoku)}</td></tr><tr><td>均等割</td><td class="n">${yen(nxt.kinto)}</td></tr>
      <tr class="tt"><td>全年約</td><td class="n">${yen(nxt.total)}</td></tr><tr><td>每月約（特別徴収 12 期）</td><td class="n">${yen(nxt.monthly)}</td></tr>${cur ? `<tr><td>比 ${y} 年度試算</td><td class="n ${nxt.total > cur.total ? 'red' : 'green'}">${nxt.total >= cur.total ? '+' : '−'}${yen(Math.abs(nxt.total - cur.total))}</td></tr>` : ''}</table>` : ''}
      <div class="note">住民税的基礎控除是 43 萬（沒跟所得税一起調高）。均等割以約 5,500 計，實際以住民税決定通知書為準。</div></div>`;
  }
  const sp = Object.values(S.ps).filter(p => W.SELFSOC.includes(p.kind) && p.payDate.startsWith(String(y))).sort((a, b) => a.payDate < b.payDate ? -1 : 1);
  if (sp.length) h += `<div class="sec">国民年金・国民健康保険<button class="lk secr" data-addn>＋ 新增紀錄</button></div><div class="card">
    <table class="tbl sm tx tj">${sp.map(p => `<tr data-ps="${esc(p.id)}" tabindex="0"><td>${md(p.payDate)}</td><td>${esc(p.kind)}${p.note ? `<div class="co">${esc(p.note)}</div>` : ''}</td><td class="n">${yen(p.amount)}</td></tr>`).join('')}
    <tr class="tt"><td colspan="2">${y} 年已繳合計</td><td class="n">${yen(sp.reduce((a, p) => a + (+p.amount || 0), 0))}</td></tr></table>
    <div class="note">依繳納日算進 ${y} 年的社会保険料控除，上面的所得税試算已經算進去了。</div></div>`;
  return h;
}
/* 確定申告用：當年所有源泉徴収票的數字（含另計），每個數字可以複製，貼到國稅廳「確定申告書等作成コーナー」 */
const cpb = (v, lab) => `<button class="cpy" data-cp="${esc(v)}" aria-label="複製${esc(lab)}">複製</button>`;
function shinkoku(y, t) {
  const G = W.gensen().filter(g => String(g.year) === String(y)).sort((a, b) => (a.sep ? 1 : 0) - (b.sep ? 1 : 0));
  const cos = [...new Set(W.slips().filter(p => p.payDate.startsWith(String(y))).map(p => p.company))].filter(c => !G.some(g => W.sameCo(g.company, c)));
  if (!G.length && !cos.length) return '';
  const bad = G.filter(g => W.gensenCheck(g).bad);
  const F = g => g.fields || {}, num = (g, k) => +F(g)[k] || 0, tot = k => G.reduce((s, g) => s + num(g, k), 0);
  const line = (k, v, lab) => `<div class="skr"><span class="k">${k}</span><span class="v num">${yen(v)}</span>${cpb(Math.round(v), lab)}</div>`;
  let h = `<div class="sec" data-k="sk-h">確定申告用（${y} 年分）</div>`;
  for (const g of bad) h += `<div class="banner warnb" data-k="sk-w-${esc(g.id)}">⚠ ${esc(short(g.company))} 的源泉徴収票和薪資單對不上，申報前請先確認。<button class="lk" data-gto="gc-${esc(g.id)}">查看對照 ›</button></div>`;
  h += `<div class="card sk" data-k="sk">`;
  if (!G.length) h += `<div class="note">還沒有 ${y} 年的源泉徴収票。拿到後從右上角「＋」上傳，這裡會列出申報要填的數字。</div>`;
  for (const g of G) h += `<div class="skc"><div class="skr skn"><span class="k">支払者</span><span class="v">${esc(g.company)}${g.sep ? '<span class="tagb" style="margin-left:6px">另計</span>' : ''}</span>${cpb(g.company, '支払者')}</div>
    ${line('支払金額', num(g, '支払金額'), '支払金額')}${line('源泉徴収税額', num(g, '源泉徴収税額'), '源泉徴収税額')}${line('社会保険料等の金額', num(g, '社会保険料等の金額'), '社会保険料等の金額')}</div>`;
  if (G.length > 1) h += `<div class="skc skt"><div class="skr"><b>合計（${G.length} 張）</b></div>${line('支払金額', tot('支払金額'), '支払金額合計')}${line('源泉徴収税額', tot('源泉徴収税額'), '源泉徴収税額合計')}${line('社会保険料', tot('社会保険料等の金額'), '社会保険料合計')}</div>`;
  if (t && t.inc) h += `<div class="bigr"><span>${t.diff >= 0 ? '預估可退' : '預估要補'}</span><b class="num ${t.diff >= 0 ? 'green' : 'red'}">¥${yen(Math.abs(t.diff))}</b>${cpb(Math.abs(t.diff), '預估金額')}</div>`;
  if (cos.length) h += `<div class="note">${cos.map(c => esc(short(c))).join('、')} 還沒有 ${y} 年的源泉徴収票，申報時也要附上。</div>`;
  h += `<ul class="skn2"><li>只有退稅的申報（還付申告），${+y + 1} 年 1 月 1 日起就能提出（不用等 2 月 16 日），5 年內都可以。</li>
    <li>可以用 iPhone＋マイナンバーカード在 e-Tax 提出（確定申告書等作成コーナー → スマホで作成）。</li>
    <li>要準備：${y} 年全部的源泉徴収票、マイナンバーカード、退稅用的銀行帳戶。</li></ul></div>`;
  return h;
}
const SELF_ID = {'住民税': 'jumin', '国民年金': 'nenkin', '国民健康保険': 'kokuho'}, SELF_PH = {'住民税': '例：2026 年度 1 期', '国民年金': '例：2026 年 4 月分', '国民健康保険': '例：2026 年度 3 期'};
function editSelf(src, kind) { W.page('modal', selfForm(src, kind)); }
function selfForm(src, kind, opts = {}) {
  kind = src ? src.kind : kind || '住民税';
  const p = src ? W.clone(src) : {id: `${SELF_ID[kind]}-` + W.uid().slice(0, 8), kind, payDate: W.today().replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'), amount: '', fiscal: '', note: '', gross: 0};
  const rt = kind === '住民税';
  return pg => {
    pg.in.innerHTML = W.head(W.bx('x', I.x, '取消'), opts.title || SELF_LBL[kind], '<button class="pb" data-ok>儲存</button>') + (opts.top ? opts.top() : '') +
      `<div class="fc"><label class="fr"><span class="k">繳納日</span><input id="jd" type="date" value="${esc(p.payDate)}"></label><label class="fr"><span class="k">金額</span><input id="ja" inputmode="numeric" value="${esc(p.amount)}"></label>${rt ? `<label class="fr"><span class="k">年度</span><input id="jf" inputmode="numeric" placeholder="不填＝依繳納日" value="${esc(p.fiscal || '')}"></label>` : ''}</div>
      <div class="sec">備註</div><div class="fc memo"><textarea id="jn" rows="2" placeholder="${SELF_PH[kind]}">${esc(p.note || '')}</textarea></div>${src ? '<div class="bb"><button class="pb" data-del style="color:var(--red)">刪除</button></div>' : ''}`;
    const g = q => pg.in.querySelector(q);
    g('[data-x]').onclick = () => pg.close();
    if (g('[data-del]')) g('[data-del]').onclick = () => W.confirm(`刪除這筆${kind}紀錄？`, '', '刪除', () => { W.delSlip(p.id); pg.close(); W.transition(() => W.render(), 'fade', {quiet: true}); });
    g('[data-ok]').onclick = () => { p.payDate = g('#jd').value; p.amount = +String(g('#ja').value).replace(/[^\d]/g, '') || 0; const f = rt ? g('#jf').value.trim() : ''; if (rt) p.fiscal = f; p.note = g('#jn').value.trim();
      if (!p.payDate) return W.toast('請填繳納日'); if (!p.amount) return W.toast('請填金額'); if (f && !/^\d{4}$/.test(f)) return W.toast('年度請填西元年，例如 2026');
      W.putSlip(p); pg.close(); W.transition(() => W.render(), 'fade', {quiet: true}); W.toast('已儲存'); };
    opts.bind?.(pg);
  };
}

function pdfLink(p) { return W.fileReady(p.pdf) ? `<a class="pb lnk" href="${esc(W.fileUrl(p.pdf))}" target="_blank" rel="noopener">${I.doc}<span>原始 PDF</span></a>` : ''; }
function openSlip(id) {
  if (S.ps[id] && isSelf(S.ps[id])) return editSelf(S.ps[id]);
  W.page('push', pg => {
    const p = S.ps[id]; if (!p) return pg.close();
    if (p.kind === '源泉徴収票') {
      pg.in.innerHTML = W.head(W.bx('back', I.back, '返回'), `${p.year} 年 源泉徴収票`, '<button class="pb" data-ed>編輯</button>') + `<div class="card"><div class="sub">${esc(p.company)}</div>
        <table class="tbl sm">${Object.entries(p.fields || {}).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${yen(v)}</td></tr>`).join('')}</table>${p.note ? `<div class="note">${esc(p.note)}</div>` : ''}</div><div class="bb">${pdfLink(p)}<button class="pb" data-del style="color:var(--red)">刪除</button></div>`;
    } else {
      pg.in.innerHTML = W.head(W.bx('back', I.back, '返回'), p.kind === '賞与' ? '賞与明細' : p.kind === '未払い賃金' ? '未払い賃金' : '薪資明細', '<button class="pb" data-ed>編輯</button>') +
        `<div class="hero" style="padding-top:4px"><small>${esc(p.company)}</small><b class="green">¥${yen(p.net)}</b><span>實領・${W.ymd(p.payDate.replace(/-/g, ''))} ${dLbl(p)}${p.workMonth && p.kind === '給与' ? `・${p.workMonth.replace('-', '年')}月分` : ''}</span></div>
        ${slipDetail(p)}<div class="bb">${pdfLink(p)}<button class="pb" data-del style="color:var(--red)">刪除</button></div>`;
    }
    pg.in.querySelector('[data-back]').onclick = () => pg.close();
    pg.in.querySelector('[data-ed]').onclick = () => p.kind === '源泉徴収票' ? editGensen(p) : editSlip(p);
    pg.in.querySelector('[data-del]').onclick = () => W.confirm('刪除這份紀錄？', '刪除後無法復原（原始 PDF 檔案會保留）。', '刪除', () => { W.delSlip(id); pg.close(); W.transition(() => W.render(), 'fade', {quiet: true}); });
  });
}

/* ---- 編輯（也用在 PDF 判讀後的確認） ---- */
const kvRow = (name, k = '', v = '') => `<div class="kv" data-g="${name}"><input class="k" value="${esc(k)}" aria-label="項目名稱" enterkeyhint="next"><input class="v" inputmode="numeric" value="${esc(v)}" aria-label="金額" enterkeyhint="next"><button class="rm" data-rm aria-label="刪除這一列">×</button></div>`;
// 每一區最後都留一列空白列（iPhone 數字鍵盤沒有 Enter：點下一格就能一直往下輸入）；儲存時空白列會被忽略
function kvRows(name, o) { const es = Object.entries(o), last = es.at(-1), blankEnd = last && !String(last[0]).trim() && !String(last[1]).trim();
  return es.map(([k, v]) => kvRow(name, k, v)).join('') + (blankEnd ? '' : kvRow(name)) + `<button class="addrow" data-addrow="${name}">＋ 新增一列</button>`; }
/* 明細列的鍵盤操作（不重畫表單：直接在 DOM 插入新列，已輸入的內容、捲動位置、鍵盤都保持）
 *  名稱按 Enter → 同列金額；金額按 Enter → 下一列名稱（最後一列就新增一列）；名稱金額都空白的列按 Enter → 下一區第一格
 *  最後一列名稱、金額都填了 → 自動在下面多一列空白列（不移動游標）；刪除一列 → 游標到上一列金額 */
function kvBind(pg, changed = () => {}) {
  const root = pg.in;
  const rowsOf = g => [...root.querySelectorAll(`.kv[data-g="${g}"]`)], groups = () => [...root.querySelectorAll('[data-addrow]')].map(b => b.dataset.addrow);
  const blank = r => !r.querySelector('.k').value.trim() && !r.querySelector('.v').value.trim();
  const add = (g, focus) => { const t = document.createElement('template'); t.innerHTML = kvRow(g); const r = t.content.firstElementChild; r.classList.add('kvnew');
    root.querySelector(`[data-addrow="${g}"]`).before(r); if (focus) r.querySelector('.k').focus(); r.scrollIntoView({block: 'nearest'}); return r; };
  const go = el => { el.focus(); el.closest('.kv')?.scrollIntoView({block: 'nearest'}); };
  root._kvKey = e => {
    if (e.key !== 'Enter' || e.isComposing) return; const inp = e.target.closest && e.target.closest('.kv input'); if (!inp) return;
    e.preventDefault(); e.stopPropagation();   // Enter 不送出、不儲存
    const r = inp.closest('.kv'), g = r.dataset.g, rs = rowsOf(g), i = rs.indexOf(r);
    if (blank(r)) { const gs = groups(), ng = gs[gs.indexOf(g) + 1]; if (ng) go((rowsOf(ng)[0] || add(ng, false)).querySelector('.k')); else inp.blur(); return; }
    if (inp.classList.contains('k')) return go(r.querySelector('.v'));
    if (i === rs.length - 1) { add(g, true); changed(); } else go(rs[i + 1].querySelector('.k'));
  };
  root._kvInput = e => { const r = e.target.closest && e.target.closest('.kv'); if (!r) return; const rs = rowsOf(r.dataset.g);
    if (r === rs.at(-1) && r.querySelector('.k').value.trim() && r.querySelector('.v').value.trim()) add(r.dataset.g, false); };
  root._kvClick = e => {
    const rm = e.target.closest('[data-rm]'), ad = e.target.closest('[data-addrow]');
    if (rm) { const r = rm.closest('.kv'), prev = r.previousElementSibling; r.remove(); if (prev && prev.classList.contains('kv')) prev.querySelector('.v').focus(); changed(); }
    else if (ad) add(ad.dataset.addrow, true);
  };
  if (!root._kvHooked) { root._kvHooked = true;   // pg.refresh() 不會重複掛
    root.addEventListener('keydown', e => root._kvKey?.(e), true); root.addEventListener('input', e => root._kvInput?.(e)); root.addEventListener('click', e => root._kvClick?.(e)); }
}
function readKv(root, name) { const o = {}; root.querySelectorAll(`.kv[data-g="${name}"]`).forEach(r => { const k = r.querySelector('.k').value.trim(); const v = r.querySelector('.v').value.replace(/[,，\s]/g, ''); if (k) o[k] = name === 'attendance' ? v : (Math.round(+v) || 0); }); return o; }
function editSlip(src, opts = {}) { W.page('modal', slipForm(src, opts)); }
function slipForm(src, opts = {}) {
  const p = src ? W.clone(src) : {id: (opts.kind === '未払い賃金' ? 'unpaid-' : 'payslip-') + W.uid().slice(0, 8), kind: opts.kind || '給与', title: opts.kind === '未払い賃金' ? '未払い賃金' : '', company: W.slips().at(-1)?.company || '', workMonth: '', payDate: '', pay: {}, deduct: {}, attendance: {}, gross: 0, deduction: 0, net: 0, note: ''};
  // 合計：跟著項目自動算；合計和項目加總不同（例如 PDF 讀出來的印刷合計）就保留原值，交給 checkSlip 紅字提醒
  const sumOf = o => Object.values(o || {}).reduce((s, v) => s + (Math.round(+String(v).replace(/[,，\s]/g, '')) || 0), 0);
  const auto = {tg: !+p.gross || +p.gross === sumOf(p.pay), td: !+p.deduction || +p.deduction === sumOf(p.deduct)};
  auto.tn = !+p.net || +p.net === (+p.gross || 0) - (+p.deduction || 0);
  const kinds = opts.kinds || ['給与', '賞与', '未払い賃金'];
  return pg => {
    pg.in.innerHTML = W.head(W.bx('x', I.x, '取消'), opts.title || `${src ? '編輯' : '新增'}${p.kind === '未払い賃金' ? '未払い賃金' : '薪資單'}`, '<button class="pb" data-ok>儲存</button>') + (opts.top ? opts.top() : '') +
      (opts.msg ? `<div class="banner ${opts.ok ? 'okb' : ''}">${esc(opts.msg)}</div>` : '') +
      `<div class="fc">${kinds.length > 1 ? `<label class="fr"><span class="k">${opts.top ? '薪資種類' : '種類'}</span><select id="sk">${kinds.map(k => `<option ${p.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>` : ''}
      <label class="fr"><span class="k">公司</span><input id="sc" value="${esc(p.company)}"></label>
      <label class="fr"><span class="k">勤務月${p.kind === '給与' ? '' : '（選填）'}</span><input id="sw" type="month" value="${esc(p.workMonth)}"></label>
      <label class="fr"><span class="k">${p.kind === '未払い賃金' ? '入帳日' : '支払日'}</span><input id="sd" type="date" value="${esc(p.payDate)}"></label>
      ${p.kind !== '給与' ? `<label class="fr"><span class="k">標題</span><input id="st" value="${esc(p.title || '')}" placeholder="${p.kind === '賞与' ? '例：2026年上期 賞与' : '例：未払い賃金'}"></label>` : ''}</div>
      <div class="sec">支給</div><div class="fc kvs" id="gPay">${kvRows('pay', p.pay)}</div>
      <div class="sec">控除</div><div class="fc kvs" id="gDed">${kvRows('deduct', p.deduct)}</div>
      <div class="sec">勤怠（選填）</div><div class="fc kvs">${kvRows('attendance', p.attendance || {})}</div>
      <div class="sec">合計（自動計算，可手動改）<button class="lk secr" data-recalc>照項目重算</button></div><div class="fc"><label class="fr"><span class="k">總支給額</span><input id="tg" inputmode="numeric" value="${p.gross || ''}"></label><label class="fr"><span class="k">控除合計</span><input id="td" inputmode="numeric" value="${p.deduction || ''}"></label><label class="fr"><span class="k">差引支給額（實領）</span><input id="tn" inputmode="numeric" value="${p.net || ''}"></label></div>
      <div class="note" style="padding:0 16px;margin-top:-8px">合計跟著支給、控除各項自動算（勤怠不算）。要照薪資單上印的數字就直接改；清空就回到自動。</div>
      <div id="chk" class="note" style="padding:0 16px"></div>
      <div class="sec">備註</div><div class="fc memo"><textarea id="sn" rows="2">${esc(p.note || '')}</textarea></div>${p.pdf ? `<div class="bb">${pdfLink(p)}</div>` : ''}<div style="height:30px"></div>`;
    const g = s => pg.in.querySelector(s);
    const collect = () => { if (g('#sk')) p.kind = g('#sk').value; p.company = g('#sc').value.trim(); p.workMonth = g('#sw').value; p.payDate = g('#sd').value; if (g('#st')) p.title = g('#st').value.trim();
      p.pay = readKv(pg.in, 'pay'); p.deduct = readKv(pg.in, 'deduct'); p.attendance = readKv(pg.in, 'attendance'); const n = s => Math.round(+g(s).value.replace(/[,，\s]/g, '')) || 0; p.gross = n('#tg'); p.deduction = n('#td'); p.net = n('#tn'); p.note = g('#sn').value.trim(); };
    const check = () => { collect(); const w = W.checkSlip(p); g('#chk').innerHTML = w.length ? w.map(x => `<span class="red">⚠ ${esc(x)}</span>`).join('<br>') : '<span class="green">✓ 支給、控除、實領三個合計都對得上</span>'; };
    const num = s => Math.round(+g(s).value.replace(/[,，\s]/g, '')) || 0;
    const recalc = skip => { const v = {tg: sumOf(readKv(pg.in, 'pay')), td: sumOf(readKv(pg.in, 'deduct'))};
      for (const k of ['tg', 'td', 'tn']) { if (k === 'tn') v.tn = num('#tg') - num('#td'); if (auto[k] && k !== skip) g('#' + k).value = v[k] || ''; g('#' + k).closest('.fr').classList.toggle('isauto', auto[k]); } };
    pg.in.oninput = e => { if (!g('#tg')) return; const id = e.target.id; if (id in auto) auto[id] = e.target.value.trim() === ''; recalc(id); check(); };
    pg.onBlur = e => { if (e.target.id in auto && g('#tg')) { recalc(); check(); } };
    if (!pg.blurHooked) { pg.blurHooked = true; pg.in.addEventListener('focusout', e => pg.onBlur?.(e)); }
    g('[data-recalc]').onclick = () => { auto.tg = auto.td = auto.tn = true; recalc(); check(); };
    recalc(); check();
    g('[data-x]').onclick = () => pg.close();
    if (g('#sk')) g('#sk').onchange = () => { collect(); pg.refresh(); };
    kvBind(pg, () => { recalc(); check(); });   // Enter 換格、新增／刪除一列（不重畫）
    g('[data-ok]').onclick = () => { collect(); if (!/^\d{4}-\d{2}-\d{2}$/.test(p.payDate)) return W.toast('請填支払日');
      if (!p.workMonth && p.kind === '給与') return W.toast('請填勤務月');
      const save = () => { if (src && src.id !== p.id && S.ps[src.id]) W.delSlip(src.id); attachPdf(p, opts.job?.()); W.putSlip(p); pg.close(); W.transition(() => { U.year = p.payDate.slice(0, 4); U.lyear = wm(p).slice(0, 4); W.render(); }, 'fade', {quiet: true}); W.refreshAll(); W.toast('已儲存'); };
      const fresh = !src || opts.fresh;
      if (fresh && S.ps[p.id]) { const o = S.ps[p.id]; return W.alert('已經有這個月的薪資單', `${o.payDate} 支払 ${o.company}，實領 ${yen(o.net)}。要用這份取代嗎？`, [{t: '取消'}, {t: '取代', s: 'd', f: save}]); }
      const dup = W.slips().find(x => x.id !== p.id && x.payDate === p.payDate && x.kind === p.kind && x.company === p.company);
      const w = W.checkSlip(p);
      if (dup) return W.alert('已經有同一天的薪資單', `${dup.payDate} ${dup.company}。要用這份取代嗎？`, [{t: '取消'}, {t: '取代', s: 'd', f: () => { W.delSlip(dup.id); save(); }}]);
      if (w.length) return W.alert('合計對不上', w.join('\n'), [{t: '回去修改'}, {t: '照樣儲存', s: 'b', f: save}]);
      save(); };
    opts.bind?.(pg);
  };
}
function editGensen(src, opts = {}) { W.page('modal', gensenForm(src, opts)); }
function gensenForm(src, opts = {}) {
  const F = ['支払金額', '給与所得控除後の金額', '所得控除の額の合計額', '源泉徴収税額', '社会保険料等の金額'];
  const p = src ? W.clone(src) : {id: 'gensen-' + W.uid().slice(0, 8), kind: '源泉徴収票', company: '', year: String(new Date().getFullYear() - 1), fields: {}, note: ''};
  return pg => {
    pg.in.innerHTML = W.head(W.bx('x', I.x, '取消'), opts.title || '源泉徴収票', '<button class="pb" data-ok>儲存</button>') + (opts.top ? opts.top() : '') + (opts.msg ? `<div class="banner ${opts.ok ? 'okb' : ''}">${esc(opts.msg)}</div>` : '') +
      `<div class="fc"><label class="fr"><span class="k">年分</span><input id="gy" inputmode="numeric" value="${esc(p.year)}"></label><label class="fr"><span class="k">公司</span><input id="gc" value="${esc(p.company)}"></label></div>
      <div class="fc kvs">${kvRows('fields', Object.fromEntries([...F.map(k => [k, p.fields[k] ?? '']), ...Object.entries(p.fields).filter(([k]) => !F.includes(k))]))}</div>
      <div class="sec">備註</div><div class="fc memo"><textarea id="gn" rows="2">${esc(p.note || '')}</textarea></div>${p.pdf ? `<div class="bb">${pdfLink(p)}</div>` : ''}`;
    const g = s => pg.in.querySelector(s);
    g('[data-x]').onclick = () => pg.close();
    kvBind(pg);
    g('[data-ok]').onclick = () => { p.year = g('#gy').value.trim(); p.company = g('#gc').value.trim(); p.note = g('#gn').value.trim(); p.fields = Object.fromEntries(Object.entries(readKv(pg.in, 'fields')).filter(([, v]) => v !== 0 || true)); p.gross = p.fields['支払金額'] || 0;
      if (!/^\d{4}$/.test(p.year)) return W.toast('請填年分（西元，例如 2026）');
      const save = () => { attachPdf(p, opts.job?.()); W.putSlip(p); pg.close(); W.transition(() => { U.year = p.year; W.render(); }, 'fade', {quiet: true}); W.refreshAll(); W.toast('已儲存'); };
      // 同年分、同公司、支払金額相同的票已經存在 → 問要不要取代（避免重複計算）
      const dup = W.gensen().find(x => x.id !== p.id && String(x.year) === String(p.year) && W.sameCo(x.company, p.company) && +((x.fields || {})['支払金額']) === +(p.fields['支払金額'] || 0));
      if (dup) return W.alert('已經有這張源泉徴収票，要取代嗎？', `${dup.year} 年 ${dup.company}，支払金額 ${yen(+dup.fields['支払金額'] || 0)}。`, [{t: '取消'}, {t: '取代', s: 'd', f: () => { W.delSlip(dup.id); save(); }}]);
      save(); };
    opts.bind?.(pg);
  };
}

/* ---- PDF：先解析、馬上開確認畫面；原檔在背景上傳到 Drive，儲存時補上連結 ---- */
const PARSE_TIMEOUT = 20000;
const pdfUrl = f => new URL('vendor/' + f, location.href).href;
let pdfjsP = null, pdfjsTry = 0;
const pdfjs = () => pdfjsP || (pdfjsP = import(pdfUrl('pdf.min.js') + (pdfjsTry ? `?r=${pdfjsTry}` : '')).then(m => { m.GlobalWorkerOptions.workerSrc = pdfUrl('pdf.worker.min.js'); return m; }, e => { pdfjsP = null; throw e; }));
// 打開新增畫面時先載入 pdf.js（含 worker），選檔後就不用再等下載
const warmPdf = () => { pdfjs().catch(() => {}); fetch(pdfUrl('pdf.worker.min.js')).catch(() => {}); };
async function pdfItems(file) {
  const lib = await pdfjs(); const doc = await lib.getDocument({data: new Uint8Array(await file.arrayBuffer())}).promise; const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 2); i++) pages.push((await (await doc.getPage(i)).getTextContent()).items);
  return pages;
}
const withTimeout = (pr, ms) => Promise.race([pr, new Promise((_, ng) => setTimeout(() => ng(Object.assign(new Error('timeout'), {timeout: true})), ms))]);
// iOS Safari：input 不在 DOM 裡時 change 可能不觸發，所以先 append 再 click
function pickPdf(cb) {
  document.querySelectorAll('input.pdfpick').forEach(x => x.remove());
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/pdf,.pdf'; inp.className = 'pdfpick';
  inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
  document.body.append(inp);
  inp.onchange = () => { const f = inp.files[0]; inp.remove(); if (f) cb(f); };
  inp.addEventListener('cancel', () => inp.remove());
  inp.click();
}
// 背景上傳完成後才拿到 pdf id：儲存時已上傳完就直接帶上，還沒好就先存、上傳完再補
function attachPdf(p, job) {
  if (!job || !job.up) return;
  if (job.pdfId) { p.pdf = job.pdfId; return; }
  job.up.then(id => { if (!id) return; const c = S.ps[p.id]; if (c && !c.pdf) { c.pdf = id; W.putSlip(c); W.render(); W.refreshAll(); } });
}
const newSlip = (pdf, kind = '給与') => ({id: (kind === '未払い賃金' ? 'unpaid-' : 'payslip-') + W.uid().slice(0, 8), kind, title: kind === '未払い賃金' ? '未払い賃金' : '', company: W.slips().at(-1)?.company || '', workMonth: '', payDate: '', pay: {}, deduct: {}, attendance: {}, gross: 0, deduction: 0, net: 0, note: '', pdf});
const newGensen = pdf => ({id: 'gensen-' + W.uid().slice(0, 8), kind: '源泉徴収票', company: W.slips().at(-1)?.company || '', year: String(new Date().getFullYear() - 1), fields: {}, note: '', pdf});
// PDF 上的公司名稱對到已經在用的名稱（例：PDF 上印「株式会社乙ホテルズ」→ 已在用的「甲園（乙ホテルズ）」）
function knownCompany(name, text) {
  const T = String(text || '').replace(/\s+/g, ''), N = String(name || '').replace(/\s+/g, '');
  const cos = [...new Set(Object.values(S.ps).map(p => p.company).filter(Boolean))];
  const parts = c => c.split(/[（）()・]/).map(x => x.replace(/株式会社|有限会社|合同会社|\s+/g, '')).filter(x => x.length >= 3);
  return cos.find(c => parts(c).some(x => N.includes(x) || N && x.includes(N.replace(/株式会社|有限会社|合同会社/g, '')))) || cos.find(c => parts(c).some(x => T.includes(x))) || name;
}
function slipFromParse(res, pdf) {
  if (res.ok) { const d = res.data; d.company = knownCompany(d.company, res.text);
    return {ok: !d.warn.length, p: {id: d.kind === '賞与' ? (d.payDate ? `payslip-${d.payDate.slice(0, 7)}-bonus` : 'payslip-' + W.uid().slice(0, 8)) : d.workMonth ? `payslip-${d.workMonth}` : 'payslip-' + W.uid().slice(0, 8), kind: d.kind, company: d.company, workMonth: d.workMonth, payDate: d.payDate, title: d.title, pay: d.pay, deduct: d.deduct, attendance: d.attendance, gross: d.gross, deduction: d.deduction, net: d.net, note: d.note, pdf},
      msg: `已依「${d.profile}」格式讀出，請對照原始 PDF 確認後儲存。` + (d.payDateGuess ? `明細上沒有印支払日，先填 ${d.payDate}（每月 10 日，遇假日提前），不對請修改。` : '') + (!d.payDate ? '明細上沒讀到支払日，請補上。' : '') + (d.workGuess ? '沒讀到勤務月，先用支払日的前一個月，不對請修改。' : '') + (d.warn.length ? ' ⚠ ' + d.warn.join('；') : '')}; }
  return {ok: false, p: newSlip(pdf), msg: res.reason === 'gensen' ? '這份看起來是源泉徴収票：請把上面的種類改成「源泉徴収票」再讀一次。' : res.reason === 'scan' ? '這個 PDF 裡沒有文字（掃描檔、或是 Print to PDF 把字轉成線條），沒辦法自動讀，請手動填寫。' : res.reason === 'unknown' ? '這份 PDF 讀不出支給、控除的項目，請手動填寫；可以把這個 PDF 給我看看是哪裡讀不到。' : '讀取 PDF 失敗（' + (res.err || '') + '），請手動填寫。'};
}

/* ---- 新增畫面：種類下拉＋該種類的表單；薪資單、源泉徴収票可從 PDF 讀取 ---- */
const ADD_KINDS = [['slip', '薪資單（給与／賞与）'], ['unpaid', '未払い賃金'], ['gensen', '源泉徴収票'], ['住民税', '住民税（普通徴収）'], ['国民年金', '国民年金'], ['国民健康保険', '国民健康保険']];
function openAdd(kind = 'slip') {
  warmPdf();
  const st = {kind, job: null, form: null}; let pg = null;
  const hasPdf = () => st.kind === 'slip' || st.kind === 'gensen';
  const ico = x => x === 'run' ? '<i class="spin" aria-hidden="true"></i>' : x === 'done' ? '<b class="green">✓</b>' : x === 'err' ? '<b class="red">✕</b>' : '<b class="sub">—</b>';
  const progHtml = j => {
    const up = {run: '背景上傳中，可以先確認、儲存', done: '已保存', err: `沒有存到（${esc(j.upErr || '錯誤')}），只存數字`, na: '這個畫面不能保存原檔，只存數字'}[j.upState];
    const pr = {run: '讀取 PDF…', done: '讀取 PDF', err: '讀取 PDF 失敗'}[j.parse];
    return `<div class="prow2">${ico(j.parse)}<span>${pr}<small>${esc(j.file.name)}</small></span></div>
      <div class="prow2">${ico(j.upState === 'na' ? 'na' : j.upState)}<span>保存原檔到 Drive<small>${up}</small></span></div>
      ${j.parse === 'err' ? `<div class="perr">${esc(j.err)}</div><div class="pbtn"><button class="pb" data-retry>重試</button><button class="pb" data-manual>改手動填</button></div>` : ''}`;
  };
  const top = () => `<div class="fc"><label class="fr"><span class="k">種類</span><select id="addk">${ADD_KINDS.map(([v, t]) => opt(v, t, st.kind)).join('')}</select></label></div>
    ${hasPdf() ? `<div class="pdfbar"><button class="pb lnk" data-pdf>${I.up}<span>從 PDF 讀取</span></button></div>` : ''}
    <div class="card pprog" id="pdfprog" ${st.job && hasPdf() ? '' : 'hidden'}>${st.job ? progHtml(st.job) : ''}</div>`;
  const upd = () => { const el = pg.in.querySelector('#pdfprog'); if (!el || !st.job) return; el.hidden = false; el.innerHTML = progHtml(st.job); };
  const bind = pg => {
    pg.in.querySelector('#addk').onchange = e => { st.kind = e.target.value; st.job = null; st.form = mk(); pg.refresh(); };
    const b = pg.in.querySelector('[data-pdf]'); if (b) b.onclick = () => pickPdf(f => readPdf(f));
    pg.in.querySelector('#pdfprog').onclick = e => {
      if (e.target.closest('[data-retry]')) readPdf(st.job.file, true);
      if (e.target.closest('[data-manual]')) { st.job.parse = 'done'; st.job.err = ''; st.form = mk(null, {msg: '請照 PDF 手動填寫。'}); pg.refresh(); }
    };
  };
  const mk = (data, x = {}) => { if (pg) { pg.onBlur = null; pg.in.oninput = null; } const o = {title: '新增', top, bind, job: () => st.job, fresh: true, ...x};
    if (st.kind === 'slip') return slipForm(data || newSlip(st.job?.pdfId), {...o, kinds: ['給与', '賞与']});
    if (st.kind === 'unpaid') return slipForm(data || newSlip(st.job?.pdfId, '未払い賃金'), {...o, kinds: ['未払い賃金']});
    if (st.kind === 'gensen') return gensenForm(data || newGensen(st.job?.pdfId), o);
    return selfForm(null, st.kind, o);
  };
  async function readPdf(file, retry) {
    const kind = st.kind;
    let job = st.job;
    if (!retry || !job || job.file !== file) {
      job = st.job = {file, parse: 'run', upState: 'na', up: null, pdfId: null, err: '', n: 0};
      if (W.canFiles()) { job.upState = 'run';
        job.up = Promise.resolve().then(() => W.uploadFile(file, file.name, kind === 'gensen' ? '源泉徴収票' : '薪資單'))
          .then(id => { job.pdfId = id; job.upState = 'done'; upd(); return id; }, e => { job.upState = 'err'; job.upErr = e.code || e.message || '錯誤'; upd(); return null; }); }
    } else { job.parse = 'run'; job.err = ''; if (pdfjsP && job.timedOut) { pdfjsP = null; pdfjsTry++; } }
    const n = ++job.n; upd();
    let res;
    try { const items = await withTimeout(pdfItems(file), PARSE_TIMEOUT); res = kind === 'gensen' ? window.PayslipParser.parseGensen(items) : window.PayslipParser.parsePayslip(items); }
    catch (e) {
      if (st.job !== job || job.n !== n) return;
      if (e.timeout) { job.timedOut = true; job.err = `讀取超過 ${PARSE_TIMEOUT / 1000} 秒沒有回應。可以重試，或改手動填寫（原檔仍會在背景保存）。`; }
      else job.err = '讀不出這個 PDF（' + (e.message || '錯誤') + '）。可以重試，或改手動填寫。';
      job.parse = 'err'; upd(); return; }
    if (st.job !== job || job.n !== n || st.kind !== kind) return;
    if (kind === 'gensen') { job.parse = 'done';
      if (res.ok) { const d = res.data, g = newGensen(job.pdfId); g.year = d.year || g.year; g.company = knownCompany(d.company, res.text) || g.company; g.fields = d.fields; g.gross = d.fields['支払金額'] || 0;
        st.form = mk(g, {msg: '已讀出源泉徴収票，請對照原始 PDF 確認後儲存。' + (d.warn.length ? ' ⚠ ' + d.warn.join('；') : ''), ok: !d.warn.length}); }
      else st.form = mk(null, {msg: res.reason === 'scan' ? '這個 PDF 裡沒有文字，沒辦法自動讀，請照票上手動填寫（原始 PDF 會一起附上）。' : '這份 PDF 看起來不是源泉徴収票，請確認，或照票上手動填寫。'});
      pg.refresh(); return; }
    const r = slipFromParse(res, job.pdfId);
    job.parse = 'done'; st.form = mk(r.p, {msg: r.msg, ok: r.ok}); pg.refresh();
  }
  st.form = mk();
  pg = W.page('modal', p => st.form(p));
}

}
