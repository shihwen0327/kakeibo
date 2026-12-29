/* Wen 記帳 — 待記：iPhone 捷徑送來的付款。只收集、提醒、檢查漏記；記帳仍在每日家計簿（這裡不做記帳畫面、餘額、預算、圖表）
 *  待記：每筆「已記」「不用記」「改成轉帳／支出」，按完 toast 可以復原；點金額、店名可以補資料
 *  已處理：按錯了可以「改回待記」
 *  每月比對：跟匯入的每日家計簿 CSV 比（W.pendMatch），只顯示結果，不改 CSV 的資料 */
'use strict';
{
const {S, I, esc} = W;
const PV = W.PV = {view: 'todo', mk: null};
const UNDO_MS = 6000;
const money = p => p.a == null ? '<span class="orange">金額待補</span>' : `${p.cur !== 'JPY' ? `<small>${esc(W.CURSYM[p.cur] || p.cur)}</small>` : '¥'}${W.amt(p.a, p.cur)}`;
const when = p => { const m = String(p.at || '').match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/); return m ? `${+m[2]}/${+m[3]}（${W.wd(m[1] + m[2] + m[3])}）${m[4]}` : esc(p.at || ''); };
const todoList = () => Object.values(S.pend).filter(p => p.st === '待記').sort((a, b) => a.at < b.at ? 1 : -1);
W.pendCount = () => Object.values(S.pend || {}).filter(p => p.st === '待記').length;
// 底部分頁「待記」上的數字
W.pendBadge = () => { const b = W.$('#tabs [data-tab="pend"]'); if (!b) return; let n = b.querySelector('.tbn'); const c = S.meta ? W.pendCount() : 0;
  if (!c) { if (n) n.remove(); return; } if (!n) { n = document.createElement('i'); n.className = 'tbn'; b.append(n); } n.textContent = c > 99 ? '99+' : c; b.setAttribute('aria-label', `待記，${c} 筆`); };

// 改一筆（或幾筆）：先存起來，toast「復原」就寫回原本的樣子
function change(L, f, msg) {
  const old = L.map(W.clone); L.forEach(f); W.putPends(L); W.render({patch: true});
  W.toast(msg, {act: '復原', ms: UNDO_MS, f: () => { W.putPends(old); W.render({patch: true}); W.toast('已復原'); }});
}
const flags = (p, dups) => [W.pendNeedFill(p) && '<span class="pill pf">待補</span>', dups.has(p.id) && '<span class="pill pdup">可能重複</span>'].filter(Boolean).join('');
const card = (p, dups) => `<div class="card pd" data-k="p-${esc(p.id)}"><button class="pdi" data-ed="${esc(p.id)}" aria-label="編輯這一筆">
    <span class="pdh"><b class="num">${money(p)}</b><span class="pill ${p.ty === '轉帳' ? 'ptr' : 'pex'}">${esc(p.ty)}</span></span>
    <span class="pdm">${p.shop ? esc(p.shop) : (p.src === '手動' ? '<span class="sub">（手動補的）</span>' : '<span class="orange">店名待補</span>')}・${p.pm ? esc(p.pm) : '<span class="orange">支付方式待補</span>'}</span>
    <span class="pds">${when(p)}・${esc(p.src || '')}${flags(p, dups)}</span></button>
  <div class="pdb"><button class="pb" data-st="已記" data-id="${esc(p.id)}">已記</button><button class="pb" data-st="不用記" data-id="${esc(p.id)}">不用記</button><button class="pb" data-ty="${esc(p.id)}">改成${p.ty === '轉帳' ? '支出' : '轉帳'}</button></div></div>`;

W.renderPending = () => {
  const all = Object.values(S.pend), todo = todoList(), dups = W.pendDups(all);
  let h = `<div class="top"><span class="sp"></span><button class="cb" data-padd aria-label="手動補一筆">${I.plus}</button><span class="t">待記</span></div>${S.offline ? `<div class="banner">${esc(S.offline)}</div>` : ''}
    <div class="segc mseg" role="tablist" aria-label="待記">${[['todo', `待記${todo.length ? ' ' + todo.length : ''}`], ['done', '已處理'], ['cmp', '每月比對']].map(([k, t]) => `<button role="tab" data-pv="${k}" class="${PV.view === k ? 'on' : ''}" aria-selected="${PV.view === k}">${t}</button>`).join('')}</div>`;
  if (PV.view === 'todo') {
    const dn = todo.filter(p => dups.has(p.id)).length;
    h += todo.length ? `<div class="note" style="padding:0 20px 8px">在每日家計簿記好後按「已記」。${dn ? `有 ${dn} 筆<b>可能重複</b>（同支付方式、同金額、3 分鐘內），多的那筆按「不用記」。` : ''}</div>` + todo.map(p => card(p, dups)).join('')
      : `<div class="card" style="text-align:center;padding:28px 16px"><div style="font-size:34px">✓</div><b>都記好了</b><div class="note">iPhone 捷徑送來的付款會出現在這裡。現金或沒送到的，按右上角 ＋ 手動補一筆。</div></div>`;
  } else if (PV.view === 'done') {
    const L = all.filter(p => p.st !== '待記').sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 200);
    h += `<div class="note" style="padding:0 20px 8px">最近 ${L.length} 筆。按錯了可以改回待記。</div><div class="lst">${L.map(p => `<div class="li" data-k="d-${esc(p.id)}"><span class="l"><b>${money(p)} ${esc(p.shop || '')}</b><small>${when(p)}・${esc(p.pm || '—')}・${esc(p.ty)}</small></span><span class="pill ${p.st === '已記' ? 'pok' : 'pno'}">${esc(p.st)}</span><button class="pb sm" data-back="${esc(p.id)}">改回待記</button></div>`).join('') || '<div class="li"><span class="l sub">還沒有</span></div>'}</div>`;
  } else h += cmpHtml();
  h += '<div style="height:24px"></div>';
  const app = W.$('#app'); W.setApp(app, h);
  app.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => { if (PV.view === b.dataset.pv) return; const d = W.segDir(b); PV.view = b.dataset.pv; W.transition(() => W.render(), d === 'left' ? 'segL' : 'segR'); });
  app.querySelector('[data-padd]').onclick = openAdd;
  app.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { const p = S.pend[b.dataset.id]; if (p) change([p], x => { x.st = b.dataset.st; }, `已標成「${b.dataset.st}」`); });
  app.querySelectorAll('[data-ty]').forEach(b => b.onclick = () => { const p = S.pend[b.dataset.ty]; if (p) change([p], x => { x.ty = x.ty === '轉帳' ? '支出' : '轉帳'; }, `已改成${p.ty === '轉帳' ? '支出' : '轉帳'}`); });
  app.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { const p = S.pend[b.dataset.back]; if (p) change([p], x => { x.st = '待記'; }, '已改回待記'); });
  app.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => openEdit(b.dataset.ed));
  if (PV.view === 'cmp') bindCmp(app);
};

/* ---- 手動補一筆：只要金額和支付方式（時間＝現在） ---- */
const payBtns = cur => `<div class="pays">${W.PAYS.map(m => `<button class="chip ${m === cur ? 'on' : ''}" data-pm="${esc(m)}">${esc(m)}</button>`).join('')}</div>`;
const numOf = v => { const s = String(v || '').normalize('NFKC').replace(/[,\s¥￥円]/g, ''); return s === '' ? null : (isFinite(+s) && +s >= 0 ? +s : NaN); };
function openAdd() {
  const st = {pm: W.PAYS[0]};
  W.page('modal', pg => {
    pg.in.innerHTML = W.head(W.bx('x', I.x, '取消'), '手動補一筆') + `
      <div class="fc"><label class="fr"><span class="k">金額</span><input id="pa" inputmode="decimal" placeholder="0" autocomplete="off"></label></div>
      <div class="sec">支付方式</div>${payBtns(st.pm)}
      <div class="note" style="padding:0 20px">時間記成現在、類型「支出」。之後點這一筆可以補店名、改時間。</div>
      <div class="bb"><button class="pb big" data-go>新增</button></div><p class="note red" id="pmsg" style="text-align:center"></p>`;
    const g = q => pg.in.querySelector(q);
    pg.in.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => { st.pm = b.dataset.pm; pg.in.querySelectorAll('[data-pm]').forEach(x => x.classList.toggle('on', x === b)); });
    g('[data-x]').onclick = () => pg.close();
    g('[data-go]').onclick = () => { const a = numOf(g('#pa').value); if (a == null || isNaN(a)) return g('#pmsg').textContent = '請輸入金額';
      const p = {id: W.uid(), at: W.pendNow(), a, cur: 'JPY', shop: '', pm: st.pm, src: '手動', ty: '支出', st: '待記', raw: ''};
      W.putPends([p]); pg.close(); W.render({patch: true});
      W.toast(`已新增 ¥${W.yen(a)}（${st.pm}）`, {act: '復原', ms: UNDO_MS, f: () => { W.delPends([p.id]); W.render({patch: true}); W.toast('已復原'); }}); };
    setTimeout(() => g('#pa') && g('#pa').focus(), 350);
  });
}
/* ---- 編輯一筆：補金額、店名、支付方式、時間 ---- */
function openEdit(id) {
  const p0 = S.pend[id]; if (!p0) return; const st = {pm: p0.pm};
  const at = String(p0.at || '').replace(' ', 'T').slice(0, 16);
  W.page('modal', pg => {
    pg.in.innerHTML = W.head(W.bx('x', I.x, '取消'), '這一筆') + `
      <div class="fc"><label class="fr"><span class="k">金額</span><input id="ea" inputmode="decimal" placeholder="待補" value="${p0.a == null ? '' : esc(p0.a)}" autocomplete="off"></label>
        <label class="fr"><span class="k">店名</span><input id="es" placeholder="待補" value="${esc(p0.shop || '')}" autocomplete="off"></label>
        <label class="fr"><span class="k">時間</span><input id="et" type="datetime-local" value="${esc(at)}"></label></div>
      <div class="sec">支付方式</div>${payBtns(st.pm)}${st.pm && !W.PAYS.includes(st.pm) ? `<div class="note" style="padding:0 20px">目前是「${esc(st.pm)}」，可以改成上面其中一個。</div>` : ''}
      ${p0.raw ? `<div class="sec">原始文字</div><div class="card note" style="white-space:pre-wrap;word-break:break-all">${esc(p0.raw)}</div>` : ''}
      <div class="bb"><button class="pb big" data-go>儲存</button></div><p class="note red" id="emsg" style="text-align:center"></p>`;
    const g = q => pg.in.querySelector(q);
    pg.in.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => { st.pm = b.dataset.pm; pg.in.querySelectorAll('[data-pm]').forEach(x => x.classList.toggle('on', x === b)); });
    g('[data-x]').onclick = () => pg.close();
    g('[data-go]').onclick = () => { const a = numOf(g('#ea').value); if (isNaN(a)) return g('#emsg').textContent = '金額只能填數字';
      const t = g('#et').value; const p = S.pend[id]; if (!p) return pg.close(); pg.close();
      change([p], x => { x.a = a; x.shop = g('#es').value.trim(); x.pm = st.pm || ''; if (t) x.at = t.replace('T', ' ').slice(0, 16) + ':' + (String(p0.at).slice(17, 19) || '00'); }, '已儲存'); };
  });
}

/* ---- 每月比對 ---- */
const recLine = r => `<span class="l"><b>${r.cur !== 'JPY' ? esc(r.cur) + ' ' : '¥'}${W.amt(r.a, r.cur)} ${esc(r.c)}</b><small>${W.ymd(r.d)}・${esc(r.ac)}${r.memo ? '・' + esc(r.memo) : ''}</small></span>`;
const pendLine = p => `<span class="l"><b>${money(p)} ${esc(p.shop || '')}</b><small>${when(p)}・${esc(p.pm)}${p.st === '待記' ? '・還沒按已記' : ''}</small></span>`;
function cmpHtml() {
  if (!PV.mk) PV.mk = W.monthKey(W.shiftKey(W.today().slice(0, 6), -1) + '15');   // 預設上個月（CSV 每月初匯入上個月的）
  const M = W.pendMatch(PV.mk), sec = (t, n, body, tip) => `<div class="sec">${t}<span>${n} 筆</span></div>${tip ? `<div class="note" style="padding:0 20px 6px">${tip}</div>` : ''}<div class="lst">${body || '<div class="li"><span class="l sub">沒有</span></div>'}</div>`;
  const lastImp = S.recs[0] ? S.recs[0].d : '';
  return `<div class="pnav"><button class="ar" data-cm="-1" aria-label="上個月">‹</button><button class="lb nolb">${PV.mk.slice(0, 4)}年${+PV.mk.slice(4)}月</button><button class="ar" data-cm="1" aria-label="下個月">›</button></div>
    <div class="sub" style="text-align:center;font-size:12px;margin:-6px 0 8px">${W.md(M.a)}〜${W.md(M.b)}・對上 ${M.ok} 筆・只顯示結果，不會改 CSV 的資料</div>
    ${lastImp && lastImp < W.addD(M.b, -3) ? `<div class="banner">家計簿紀錄最新是 ${W.ymd(lastImp)}。這個月的 CSV 還沒匯入的話，之後的付款都會被當成漏記，先到「資料」匯入。</div>` : ''}
    ${M.unmapped.length ? `<div class="banner">家計簿有 ${M.unmapped.length} 個帳戶還沒對到支付方式（${M.unmapped.map(esc).join('、')}），這些紀錄先不比對。<button class="lk" data-amap>去設定</button></div>` : ''}
    <div class="g4"><div><small>漏記</small><b class="${M.miss.length ? 'red' : ''}">${M.miss.length}</b></div><div><small>金額不符</small><b class="${M.diff.length ? 'orange' : ''}">${M.diff.length}</b></div><div><small>可能重複記</small><b class="${M.dup.length ? 'orange' : ''}">${M.dup.length}</b></div><div><small>只有 CSV 有</small><b>${M.csvOnly.length}</b></div></div>
    ${sec('漏記', M.miss.length, M.miss.map(p => `<div class="li">${pendLine(p)}</div>`).join(''), '有付款、家計簿找不到（金額、前後 1 天、支付方式都對不上）。')}
    ${sec('金額不符', M.diff.length, M.diff.map(x => `<div class="li"><span class="l"><b>付款 ${money(x.p)} → 家計簿 ¥${W.amt(x.r.a, x.r.cur)}</b><small>${when(x.p)}・${esc(x.p.pm)}・${esc(x.p.shop || '')}｜家計簿 ${W.ymd(x.r.d)} ${esc(x.r.c)}</small></span></div>`).join(''), '同支付方式、前後 1 天，金額不一樣（雙方都只有這一筆可以配）。')}
    ${sec('可能重複記', M.dup.length, M.dup.map(x => `<div class="li"><span class="l"><b>¥${W.amt(x.p.a, x.p.cur)} ${esc(x.p.shop || '')}</b><small>付款 1 筆，家計簿 2 筆：${W.ymd(x.r.d)} ${esc(x.r.c)}、${W.ymd(x.extra.d)} ${esc(x.extra.c)}</small></span></div>`).join(''), '家計簿裡同金額、同支付方式、前後 1 天記了兩次。要刪請到每日家計簿刪。')}
    ${sec('只有 CSV 有', M.csvOnly.length, M.csvOnly.map(r => `<div class="li">${recLine(r)}</div>`).join(''), '家計簿有、待記沒有（例如捷徑沒送到、手動記的）。不一定有錯。')}
    ${M.fill.length ? `<div class="note" style="padding:8px 20px">另有 ${M.fill.length} 筆金額待補，沒辦法比對，到「待記」點那一筆補上金額。</div>` : ''}
    <div class="sec">設定</div><div class="sl">
      <button class="sr" data-amap><span class="k">家計簿帳戶 → 支付方式</span><span class="gt">›</span></button>
      <button class="sr" data-rules><span class="k">自動判斷「轉帳」的規則</span><span class="v">${(S.meta.pendRules || W.PEND_RULES).length} 條</span><span class="gt">›</span></button></div>`;
}
function bindCmp(app) {
  app.querySelectorAll('[data-cm]').forEach(b => b.onclick = () => { PV.mk = W.shiftKey(PV.mk, +b.dataset.cm); W.transition(() => W.render(), +b.dataset.cm > 0 ? 'left' : 'right'); });
  app.querySelectorAll('[data-amap]').forEach(b => b.onclick = openMap);
  app.querySelector('[data-rules]').onclick = openRules;
}
function openMap() {
  const accts = [...new Set(S.recs.filter(r => !r.t).map(r => r.ac))].filter(Boolean).sort();
  const page = W.page('modal', pg => { const map = S.meta.acctMap || {};
    pg.in.innerHTML = W.head(W.bx('x', I.x, '關閉'), '帳戶對照') + `<div class="note" style="padding:0 20px 8px">每日家計簿 CSV 的「帳戶」要對到哪個支付方式。沒設定的照名稱猜；跟付款無關的帳戶選「不比對」。</div>
      <div class="fc">${accts.map(ac => { const v = W.recPay(ac, map), set = ac in map; return `<label class="fr"><span class="k" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(ac)}</span>
        <select data-ac="${esc(ac)}" style="width:auto;text-align:right;color:${set ? 'var(--ink)' : 'var(--sub)'}"><option value="" ${v == null ? 'selected' : ''}>（還沒設定）</option>${W.PAYS.map(m => `<option ${v === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}<option value="-" ${v === '-' ? 'selected' : ''}>不比對</option></select></label>`; }).join('') || '<div class="fr"><span class="k sub">還沒有家計簿紀錄</span></div>'}</div>`;
    pg.in.querySelector('[data-x]').onclick = () => pg.close();
    pg.in.querySelectorAll('[data-ac]').forEach(s => s.onchange = () => { const m = S.meta.acctMap = Object.assign({}, S.meta.acctMap || {});
      if (s.value) m[s.dataset.ac] = s.value; else delete m[s.dataset.ac]; s.style.color = 'var(--ink)'; W.saveMeta(); });
  });
  page.onclose = () => { if (W.U.tab === 'pend') W.render({patch: true}); };   // 關掉後重算比對結果
}
function openRules() {
  W.page('modal', pg => { const L = S.meta.pendRules || W.PEND_RULES;
    pg.in.innerHTML = W.head(W.bx('x', I.x, '取消'), '轉帳規則') + `<div class="note" style="padding:0 20px 8px">捷徑送來的付款，店名、原始文字、支付方式裡符合任何一條，就自動標成「轉帳」。一行一條；空白分開的每個詞都要出現，詞裡用 | 分開＝其中一個就好（不分大小寫、全半形）。只影響之後收到的付款。</div>
      <div class="fc" style="padding:12px 16px"><textarea id="rl" rows="7" style="text-align:left">${esc(L.join('\n'))}</textarea></div>
      <div class="bb"><button class="pb" data-def>還原預設</button><button class="pb big" data-go>儲存</button></div>`;
    const g = q => pg.in.querySelector(q);
    g('[data-x]').onclick = () => pg.close();
    g('[data-def]').onclick = () => { g('#rl').value = W.PEND_RULES.join('\n'); };
    g('[data-go]').onclick = () => { const v = g('#rl').value.split('\n').map(s => s.trim()).filter(Boolean);
      S.meta.pendRules = v.length && v.join('\n') !== W.PEND_RULES.join('\n') ? v : undefined; if (!S.meta.pendRules) delete S.meta.pendRules; W.saveMeta(); pg.close(); W.render({patch: true}); W.toast('已儲存轉帳規則'); };
  });
}
}
