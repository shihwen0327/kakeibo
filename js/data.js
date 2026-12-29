/* Wen 記帳 v3 — 資料：每月匯入 CSV、匯入紀錄、匯出、設定 */
'use strict';
{
const {S, I, esc, yen} = W;
W.renderData = () => {
  const n = S.recs.length; const byCur = {}; for (const r of S.recs) byCur[r.cur] = (byCur[r.cur] || 0) + 1;
  const lo = S.recs.at(-1)?.d, hi = S.recs[0]?.d; const last = S.meta.imports.filter(x => !x.manual).at(-1);
  const lastM = W.shiftKey(W.today().slice(0, 6), -1);
  let h = `<div class="top"><span class="t">資料</span></div>${S.offline ? `<div class="banner">${esc(S.offline)}</div>` : ''}
    ${W.remindCard()}<div class="card"><div class="ch"><b>匯入每日家計簿 CSV</b></div><div class="note" style="margin:0 0 12px">每月初在每日家計簿匯出 CSV（例如 ${lastM.slice(0, 4)} 年 ${+lastM.slice(4)} 月分），選這裡上傳。用 UUID 判斷：新紀錄加入、改過的更新、相同的略過，重複上傳也不會重複。</div>
    <button class="pb big" data-imp>${I.up}<span>選擇 CSV 檔案</span></button><button class="sr delr" data-delr><span class="k red">刪除區間紀錄</span><span class="gt">›</span></button>${last ? `<div class="note" style="margin-top:10px">上次匯入：${new Date(last.at).toLocaleDateString('ja-JP')}・${esc(last.file)}</div>` : ''}</div>
    <div class="sec">留存資料</div><div class="sl">
      <div class="sr"><span class="k">收支紀錄</span><span class="v">${n.toLocaleString()} 筆</span></div>
      <div class="sr"><span class="k">幣別</span><span class="v">${Object.entries(byCur).map(([c, k]) => `${c} ${k.toLocaleString()}`).join('・')}</span></div>
      <div class="sr"><span class="k">日期範圍</span><span class="v">${lo ? `${W.ymd(lo)}〜${W.ymd(hi)}` : '—'}</span></div>
      <div class="sr"><span class="k">薪資單</span><span class="v">${W.slips().length} 份・源泉徴収票 ${W.gensen().length} 張</span></div>
      <button class="sr" data-conn><span class="k">儲存位置</span><span class="v">${esc(W.Store.label())}</span>${W.Store.inClaude ? '' : '<span class="gt">›</span>'}</button></div>
    <div class="sec">匯入紀錄</div><div class="sl">${S.meta.imports.slice().reverse().map(x => `<div class="sr" style="align-items:flex-start;padding-top:10px;padding-bottom:10px"><span class="k" style="white-space:normal"><span style="font-size:15px">${new Date(x.at).toLocaleString('ja-JP', {dateStyle: 'short', timeStyle: 'short'})}</span><br><span class="sub" style="font-size:13px">${esc(x.file)}${x.note ? '・' + esc(x.note) : ''}</span><br><span style="font-size:13px">共 ${x.total} 筆：新增 <b class="green">${x.add}</b>・更新 <b>${x.upd}</b>・刪除 <b class="red">${x.del}</b></span></span>${W.fileReady(x.csv) ? `<a class="lk" href="${esc(W.fileUrl(x.csv))}" target="_blank" rel="noopener">原檔</a>` : ''}</div>`).join('') || '<div class="sr"><span class="k sub">還沒有</span></div>'}</div>
    <div class="sec">設定與匯出</div><div class="sl">
      <button class="sr" data-crewst><span class="k">小幫手的狀態（等級、心情）</span><span class="gt">›</span></button>
      <label class="sr"><span class="k">小幫手（住在分頁裡的小か、小お、小ち、小ね）</span><span class="sw"><input type="checkbox" data-crew ${W.crew && W.crew.enabled() ? 'checked' : ''} aria-label="顯示小幫手"><i></i></span></label>
      <button class="sr" data-ms><span class="k">彙總的月份起算日</span><span class="v">${S.meta.settings.monthStart === 1 ? '每月 1 日（日曆月）' : `每月 ${S.meta.settings.monthStart} 日`}</span><span class="gt">›</span></button>
      <button class="sr" data-exr><span class="k">匯出全部收支紀錄（CSV）</span><span class="gt">›</span></button>
      <button class="sr" data-exp><span class="k">匯出薪資明細（CSV）</span><span class="gt">›</span></button>
      <button class="sr" data-bak><span class="k">下載完整備份（JSON）</span><span class="gt">›</span></button>
      ${W.Store.mode === 'gas' ? '<button class="sr" data-gbak><span class="k">立即備份到 Drive</span><span class="v">每月 1 日自動</span><span class="gt">›</span></button>' : ''}
      <button class="sr" data-rst><span class="k">從備份檔還原</span><span class="gt">›</span></button></div><div style="height:20px"></div>`;
  const app = W.$('#app'); W.setApp(app, h);
  app.querySelector('[data-imp]').onclick = pickCsv; const cst = app.querySelector('[data-crewst]'); if (cst) cst.onclick = () => W.crew && W.crew.openStatus(); const cw = app.querySelector('[data-crew]'); if (cw) cw.onchange = () => W.crew && W.crew.show(cw.checked); W.bindRemind(app);
  app.querySelector('[data-ms]').onclick = e => W.popover(e.currentTarget, [1, 10].map(v => ({t: v === 1 ? '每月 1 日（日曆月）' : '每月 10 日（10 日到下月 9 日）', f: () => { S.meta.settings.monthStart = v; W.saveMeta(); W.R.mk = null; W.R.sy = null; W.transition(() => W.render(), 'fade', {quiet: true}); }})));
  app.querySelector('[data-bak]').onclick = () => { W.exportBackup(); W.toast('已下載備份檔'); };
  const gb = app.querySelector('[data-gbak]'); if (gb) gb.onclick = async () => { if (gb.disabled) return; gb.disabled = true; const v = gb.querySelector('.v'), v0 = v.textContent; v.textContent = '備份中…';
    try { const j = await W.Store.be.call('backupNow'); W.toast(`已備份到 Drive「Wen 記帳／備份」：${j.name}`); }
    catch (e) { W.toast(/不支援的動作/.test(e.message) ? 'Apps Script 還是舊版：請照 README 更新 Code.gs 並重新部署' : '備份失敗：' + e.message); }
    finally { gb.disabled = false; v.textContent = v0; } };
  app.querySelector('[data-rst]').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = async () => { const f = i.files[0]; if (!f) return; let o; try { o = await W.readBackup(f); } catch (e) { return W.toast(e.message || '讀不到這個檔案'); }
      W.confirm('從備份檔還原？', `薪資單等 ${o.slips.length} 筆、收支 ${o.recs.length} 筆（${(o.at || '').slice(0, 10)} 匯出）。同一筆會被備份蓋過，目前多出來的資料保留。`, '還原', async () => {
        const merged = {app: 'wen-kakeibo', at: o.at, meta: Object.assign({}, S.meta, {settings: (o.meta || {}).settings || S.meta.settings}), slips: [...Object.values(S.ps).filter(p => !o.slips.some(x => x.id === p.id)), ...o.slips], recs: [...S.recs.filter(r => !o.recs.some(x => x[0] === r.id)).map(r => [r.id, r.d, r.t, r.c, r.p, r.a, r.cur, r.m, r.ac, (r.tg || []).join('|'), r.memo, r.upd]), ...o.recs],
          pends: [...Object.values(S.pend).filter(p => !(o.pends || []).some(x => x.id === p.id)), ...(o.pends || [])]};   // 待記：同一筆用備份的，目前多出來的保留
        W.toast('還原中…'); try { await W.importBackup(merged, () => {}); W.transition(() => { W.resetFx(); W.render(); }, 'fade', {long: true}); W.toast('已還原'); } catch (e) { W.toast('還原失敗：' + (e.message || '')); } }); };
    i.click(); };
  app.querySelector('[data-delr]').onclick = openDelRange;
  app.querySelector('[data-exr]').onclick = exportRecs; const cn = app.querySelector('[data-conn]'); if (cn && !W.Store.inClaude) cn.onclick = () => W.openConnect(true); app.querySelector('[data-exp]').onclick = exportPay;
};
/* 刪除區間紀錄：選日期（含頭尾）、快速選擇、篩選收支／幣別，下方即時預覽；確認後先下載這些紀錄的備份，再刪除（走待送清單），toast 5 秒內可復原 */
const iso = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, unIso = v => String(v || '').replace(/-/g, '');
function openDelRange() {
  const cur = W.monthKey(W.today()), allCurs = [...new Set(S.recs.map(r => r.cur))].sort((a, b) => a === 'JPY' ? -1 : b === 'JPY' ? 1 : a < b ? -1 : 1);
  const QUICK = {this: () => W.monthRange(cur), prev: () => W.monthRange(W.shiftKey(cur, -1)), after10: () => { const [a, b] = W.monthRange(cur); return [a.slice(0, 6) + '10' < a ? a : a.slice(0, 6) + '10', b]; }};
  const [f0, t0] = QUICK.this();
  const st = {from: f0, to: t0, quick: 'this', kinds: {0: true, 1: true}, curs: Object.fromEntries(allCurs.map(c => [c, true]))};
  const filt = () => { const k = [st.kinds[0] && '支出', st.kinds[1] && '收入'].filter(Boolean), c = allCurs.filter(x => st.curs[x]);
    return k.length === 2 && c.length === allCurs.length ? '全部' : `${k.length === 2 ? '支出・收入' : k.join('') || '—'}／${c.length === allCurs.length ? '全部幣別' : c.join('・') || '—'}`; };
  W.page('modal', pg => {
    pg.in.innerHTML = W.head(W.bx('x', I.x, '取消'), '刪除區間紀錄') + `
      <div class="segc sm qk">${[['this', '本月'], ['prev', '上個月'], ['after10', '本月 10 日以後'], ['custom', '自訂']].map(([k, t]) => `<button data-q="${k}">${t}</button>`).join('')}</div>
      <div class="fc"><label class="fr"><span class="k">開始日期</span><input type="date" id="df"></label><label class="fr"><span class="k">結束日期</span><input type="date" id="dt"></label></div>
      <div class="sec">篩選</div><div class="fc chks">
        <div class="fr"><span class="k">收支</span><span class="ck">${[[0, '支出'], [1, '收入']].map(([k, t]) => `<label><input type="checkbox" data-kd="${k}" checked> ${t}</label>`).join('')}</span></div>
        <div class="fr"><span class="k">幣別</span><span class="ck">${allCurs.map(c => `<label><input type="checkbox" data-cu="${esc(c)}" checked> ${esc(c)}</label>`).join('')}</span></div></div>
      <div class="sec">預覽</div><div class="card" id="pv"></div>
      <div class="note" style="padding:0 16px">之後再匯入涵蓋這段期間的每日家計簿 CSV，這些紀錄會依 UUID 重新加回來（例如這個月還沒過完，先刪掉，月底再匯入完整的）。</div>
      <div class="bb"><button class="pb big dang" data-go disabled>刪除</button></div><div style="height:24px"></div>`;
    const g = q => pg.in.querySelector(q), df = g('#df'), dt = g('#dt');
    const draw = () => {
      df.value = iso(st.from); dt.value = iso(st.to);
      pg.in.querySelectorAll('[data-q]').forEach(b => b.classList.toggle('on', b.dataset.q === st.quick)); W.segFx(pg.in);
      const L = st.from <= st.to ? W.rangeRecs(st.from, st.to, st.kinds, st.curs) : [], A = L.slice().sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0), by = {};
      for (const r of L) { const x = by[r.cur] || (by[r.cur] = {e: 0, i: 0}); if (r.t) x.i += r.a; else x.e += r.a; }
      g('#pv').innerHTML = st.from > st.to ? '<div class="red">結束日期要在開始日期之後</div>' : `<div class="pvn"><b class="num">${L.length}</b> 筆符合</div>
        ${L.length ? `<table class="tbl sm">${Object.entries(by).map(([c, x]) => `<tr><td>${esc(c)}</td><td class="n">支出 ${W.amt(x.e, c)}</td><td class="n green">收入 ${W.amt(x.i, c)}</td></tr>`).join('')}
        <tr><td>日期</td><td class="n" colspan="2">${W.ymd(A[0].d)}〜${W.ymd(A.at(-1).d)}</td></tr></table>
        <div class="sub" style="font-size:13px;margin:10px 0 4px">前 ${Math.min(5, A.length)} 筆</div><table class="tbl sm">${A.slice(0, 5).map(r => `<tr><td>${W.ymd(r.d)}</td><td>${esc(r.c)}</td><td class="n ${r.t ? 'green' : ''}">${r.cur !== 'JPY' ? esc(r.cur) + ' ' : ''}${W.amt(r.a, r.cur)}</td></tr>`).join('')}</table>` : ''}`;
      const go = g('[data-go]'); go.disabled = !L.length; go.textContent = `刪除 ${L.length} 筆`; go._L = L;
    };
    pg.in.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { st.quick = b.dataset.q; if (QUICK[st.quick]) [st.from, st.to] = QUICK[st.quick](); draw(); });
    df.onchange = () => { if (df.value) { st.from = unIso(df.value); st.quick = 'custom'; } draw(); };
    dt.onchange = () => { if (dt.value) { st.to = unIso(dt.value); st.quick = 'custom'; } draw(); };
    pg.in.querySelectorAll('[data-kd]').forEach(c => c.onchange = () => { st.kinds[c.dataset.kd] = c.checked; draw(); });
    pg.in.querySelectorAll('[data-cu]').forEach(c => c.onchange = () => { st.curs[c.dataset.cu] = c.checked; draw(); });
    g('[data-x]').onclick = () => pg.close();
    g('[data-go]').onclick = () => { const L = g('[data-go]')._L || []; if (!L.length) return;
      W.confirm(`刪除 ${W.ymd(st.from)}〜${W.ymd(st.to)} 的 ${L.length} 筆紀錄？`, '刪除前會先下載一份這些紀錄的備份。', '刪除', async () => {
        const now = new Date(), stamp = `${W.today()}-${W.pad(now.getHours())}${W.pad(now.getMinutes())}`;
        await W.download(`wen-kakeibo-deleted-${stamp}.json`, JSON.stringify({app: 'wen-kakeibo', v: 1, at: now.toISOString(), meta: {settings: S.meta.settings}, slips: [], recs: L.map(W.packRec)}), 'application/json');
        const undo = W.deleteRecs(L, `刪除 ${W.ymd(st.from)}〜${W.ymd(st.to)} 的紀錄（${filt()}）`);
        pg.close(); W.render({patch: true});
        W.toast(`已刪除 ${L.length} 筆`, {act: '復原', ms: 5000, f: () => { undo(); W.render({patch: true}); W.toast(`已復原 ${L.length} 筆`); }}); });
    };
    draw();
  });
}
W.pickCsv = () => pickCsv();
function pickCsv() { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.csv,text/csv'; inp.onchange = () => inp.files[0] && readCsv(inp.files[0]); inp.click(); }
async function readCsv(file) {
  const buf = await file.arrayBuffer(); let text; let utf8 = true;
  try { text = new TextDecoder('utf-8', {fatal: true}).decode(buf); } catch (e) { utf8 = false; text = new TextDecoder('shift_jis').decode(buf); }
  let parsed; try { parsed = W.csvToRecords(text); } catch (e) { return W.alert('無法匯入', e.message, [{t: '好'}]); }
  if (!parsed.recs.length) return W.alert('無法匯入', '這個檔案裡沒有紀錄。', [{t: '好'}]);
  const plan = W.planImport(parsed.recs); let delGone = false;
  W.page('modal', pg => {
    const curC = {}; for (const r of parsed.recs) curC[r.cur] = (curC[r.cur] || 0) + 1;
    const li = (r, cls) => `<div class="row"><div class="mid"><div class="t1" style="font-size:16px">${esc(r.c)}<span class="sub" style="font-size:13px"> ${esc(r.ac)}</span></div><div class="t2">${W.ymd(r.d)}${r.memo ? '・' + esc(r.memo) : ''}</div></div><div class="r"><b class="${cls || ''}" style="font-size:16px">${r.cur !== 'JPY' ? r.cur + ' ' : ''}${W.amt(r.a, r.cur)}</b></div></div>`;
    const diff = x => { const ch = ['d', 'c', 'a', 'ac', 'memo', 'tg', 'm', 'cur', 't', 'p'].filter(k => JSON.stringify(x.old[k]) !== JSON.stringify(x.rec[k])); return ch.map(k => ({d: '日期', c: '類別', a: '金額', ac: '帳戶', memo: '備註', tg: '標籤', m: '成員', cur: '幣別', t: '收支', p: '大類別'}[k])).join('、') || '更新時間'; };
    pg.in.innerHTML = W.head(W.bx('x', I.x, '取消'), '確認匯入', `<button class="pb" data-ok ${plan.add.length + plan.upd.length || delGone ? '' : ''}>匯入</button>`) +
      `<div class="card"><div class="sub" style="font-size:13px;word-break:break-all">${esc(file.name)}</div><div style="margin-top:6px">${parsed.recs.length} 筆・${W.ymd(plan.lo)}〜${W.ymd(plan.hi)}</div><div class="sub" style="font-size:13px">${Object.entries(curC).map(([c, k]) => `${c} ${k}`).join('・')}${parsed.bad.length ? `・格式不對略過 ${parsed.bad.length} 列（第 ${parsed.bad.slice(0, 5).join('、')} 列）` : ''}${utf8 ? '' : '・以 Shift_JIS 讀取'}</div></div>
      <div class="g3"><div><small>新增</small><b class="green">${plan.add.length}</b></div><div><small>更新</small><b>${plan.upd.length}</b></div><div><small>相同略過</small><b class="sub">${plan.keep.length}</b></div></div>
      ${plan.gone.length ? `<div class="card"><label style="display:flex;gap:12px;align-items:center"><span style="flex:1"><b>同步刪除 ${plan.gone.length} 筆</b><br><span class="note">這段日期內留存資料有、但這次 CSV 沒有的紀錄（通常是在每日家計簿刪掉的）。如果這次匯出的只是部分帳本或部分幣別，請不要勾。</span></span><span class="sw"><input type="checkbox" data-del aria-label="同步刪除"><i></i></span></label></div>` : ''}
      ${plan.add.length ? `<div class="sec">新增（${plan.add.length}）</div><div class="list">${plan.add.slice(0, 60).map(r => li(r, r.t ? 'green' : '')).join('')}</div>${plan.add.length > 60 ? `<div class="gh">…還有 ${plan.add.length - 60} 筆</div>` : ''}` : ''}
      ${plan.upd.length ? `<div class="sec">更新（${plan.upd.length}）</div><div class="list">${plan.upd.slice(0, 60).map(x => li(x.rec) .replace('</div></div><div class="r">', `・改了${esc(diff(x))}</div></div><div class="r">`)).join('')}</div>` : ''}
      ${plan.gone.length ? `<div class="sec">CSV 裡沒有的（${plan.gone.length}）</div><div class="list">${plan.gone.slice(0, 60).map(r => li(r, 'red')).join('')}</div>` : ''}
      ${!plan.add.length && !plan.upd.length && !plan.gone.length ? '<div class="empty" style="padding:40px">全部都已經存過了，沒有要更新的</div>' : ''}<div style="height:30px"></div>`;
    pg.in.querySelector('[data-x]').onclick = () => pg.close();
    const dc = pg.in.querySelector('[data-del]'); if (dc) dc.onchange = () => delGone = dc.checked;
    pg.in.querySelector('[data-ok]').onclick = async () => {
      const btn = pg.in.querySelector('[data-ok]'); btn.disabled = true; btn.textContent = '匯入中…';
      W.applyImport(plan, delGone);
      let csv = null; if (W.canFiles() && utf8) { try { csv = await W.uploadFile(new Blob([buf], {type: 'text/csv'}), file.name, 'CSV'); } catch (e) {} }
      S.meta.imports.push({at: new Date().toISOString(), file: file.name, total: parsed.recs.length, add: plan.add.length, upd: plan.upd.length, del: delGone ? plan.gone.length : 0, csv});
      W.saveMeta(); await W.flush(); pg.close(); W.transition(() => W.render(), 'fade', {quiet: true});
      W.toast(`已匯入：新增 ${plan.add.length}、更新 ${plan.upd.length}${delGone ? `、刪除 ${plan.gone.length}` : ''}`);
    };
  });
}
const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const save = (name, text) => W.download(name, '\ufeff' + text);
function exportRecs() {
  const L = ['日期,類別,大類別,金額,幣別,成員,帳戶,標籤,備註,收支區分,上次更新,UUID'];
  for (const r of S.recs.slice().reverse()) L.push([r.d, r.c, r.p, r.a, r.cur, r.m, r.ac, r.tg.join('|'), r.memo, r.t ? '收' : '支', r.upd, r.id].map(q).join(','));
  save(`Wen記帳_收支留存_${W.today()}.csv`, L.join('\n'));
}
function exportPay() {
  const P = W.slips(); const pk = [...new Set(P.flatMap(p => Object.keys(p.pay)))], dk = [...new Set(P.flatMap(p => Object.keys(p.deduct)))];
  const L = [['支払日', '勤務月', '種類', '公司', '總支給', '控除合計', '實領', ...pk.map(k => '支給:' + k), ...dk.map(k => '控除:' + k)].map(q).join(',')];
  for (const p of P) L.push([p.payDate, p.workMonth, p.kind, p.company, p.gross, p.deduction, p.net, ...pk.map(k => p.pay[k] ?? ''), ...dk.map(k => p.deduct[k] ?? '')].map(q).join(','));
  save(`Wen記帳_薪資明細_${W.today()}.csv`, L.join('\n'));
}
}
