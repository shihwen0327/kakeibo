/* 測試：node test/run.js（不需要安裝套件）
 * 資料全部是合成的（座標、公司名稱都是假的）。 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const P = require('../js/parse.js');
let pass = 0, fail = 0;
const ok = (c, m, extra) => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${m}${!c && extra ? '\n    ' + extra : ''}`); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* pdf.js 的文字項目：transform = [字高,0,0,字高,x,y]；寬度用字數估（數字約半形） */
const cw = (s, h) => [...s].reduce((w, c) => w + (/[\x20-\x7e]/.test(c) ? 0.55 : 1) * h, 0);
const item = (s, x, y, h = 11, w) => ({str: s, transform: [h, 0, 0, h, x, y], width: w ?? cw(s, h), height: h});
/* 「615.4 基本給@68 住宅手当@127」這種一行一列的寫法 → items */
const lines = txt => txt.trim().split('\n').flatMap(l => { const [y, ...ts] = l.trim().split(/\s+/); return ts.map(t => { const i = t.lastIndexOf('@'); return item(t.slice(0, i), +t.slice(i + 1), +y); }); });

/* ---- 1. 直排「控／除」標題比項目名稱低一點，控除項目仍要歸到控除 ---- */
{
  const items = lines(`
    615.4 基本給@68 住宅手当@127 食事手当@191 役職手当@254 残業手当計@377 課税額計@509
    609.8 支@38
    596.5 給@38 220,000@74 9,000@149 11,000@207 30,000@271 41,081@398 311,081@520
    581.6 項@38 支給総額@509
    566.6 目@38
    562.8 311,081@520
    547.9 健康保険@63 介護保険@127 子供支援金@186 厚生年金@254 雇用保険@318 社会保険計@441 課税対象額@504
    542.3 控@38
    528.2 除@38 11,308@80 0@168 253@220 20,130@271 1,555@340 33,246@462 277,835@520
    513.4 項@38 所得税@68 地方税@132 寮費@264 控除総額@509
    499.0 目@38
    494.5 7,080@85 0@168 20,000@271 60,326@526
    473.2 差引支給額@501
    456.2 250,755@510`);
  const r = P.parsePayslip([items]), d = r.data || {};
  console.log('\n1. 直排控除標題');
  ok(r.ok && d.profile === '通用（依版面判讀）', '用通用讀法讀出', JSON.stringify(r.reason));
  const expPay = {'基本給': 220000, '住宅手当': 9000, '食事手当': 11000, '役職手当': 30000, '残業手当計': 41081};
  const expDed = {'健康保険': 11308, '介護保険': 0, '子供支援金': 253, '厚生年金': 20130, '雇用保険': 1555, '所得税': 7080, '地方税': 0, '寮費': 20000};
  for (const [k, v] of Object.entries(expPay)) ok(d.pay && d.pay[k] === v && !(k in (d.deduct || {})), `支給 ${k} ${v.toLocaleString()}`, `pay=${JSON.stringify(d.pay)}`);
  for (const [k, v] of Object.entries(expDed)) ok(d.deduct && d.deduct[k] === v && !(k in (d.pay || {})), `控除 ${k} ${v.toLocaleString()}`, `deduct=${JSON.stringify(d.deduct)}`);
  ok(eq(Object.keys(d.pay || {}).sort(), Object.keys(expPay).sort()), '支給沒有多餘項目（小計已排除）', JSON.stringify(d.pay));
  ok(eq(Object.keys(d.deduct || {}).sort(), Object.keys(expDed).sort()), '控除沒有多餘項目（社会保険計、課税対象額已排除）', JSON.stringify(d.deduct));
  ok(d.gross === 311081, 'gross 311,081', d.gross);
  ok(d.deduction === 60326, 'deduction 60,326', d.deduction);
  ok(d.net === 250755, 'net 250,755', d.net);
  ok(eq(d.warn, []), 'warn 為空', JSON.stringify(d.warn));
}

/* ---- 1'. FREEE profile 的讀法不受影響（合成的 freee 版面） ---- */
{
  const items = [item('給与明細 (山田 太郎) 2026年11月支払分', 40, 800), item('株式会社 サンプル', 40, 780), item('差引総支給額', 300, 760), item('200,000', 420, 760),
    item('支給', 60, 720), item('控除', 300, 720),
    item('基本給', 60, 700), item('230,000', 200, 700), item('健康保険料', 300, 700), item('12,000', 440, 700),
    item('通勤手当', 60, 685), item('5,000', 200, 685), item('所得税', 300, 685), item('23,000', 440, 685),
    item('計', 60, 660), item('235,000', 200, 660), item('計', 300, 660), item('35,000', 440, 660)];
  const r = P.parsePayslip([items]), d = r.data || {};
  console.log("\n1'. FREEE");
  ok(r.ok && d.profile === 'freee 給与明細', 'freee 格式仍走 FREEE profile', d.profile);
  ok(eq(d.pay, {'基本給': 230000, '通勤手当': 5000}) && eq(d.deduct, {'健康保険料': 12000, '所得税': 23000}) && d.gross === 235000 && d.deduction === 35000 && d.net === 200000 && d.payDate === '2026-11-10',
    'freee 讀出的項目、合計、支払日不變', JSON.stringify(d));
}

/* ---- 2. 源泉徴収票：支払金額靠右，空格的隔壁欄不能搶走它 ---- */
{
  console.log('\n2. 源泉徴収票');
  const title = item('令和 8 年分 給与所得の源泉徴収票', 150, 560, 12);
  const span = (s, a, b, y) => item(s, a, y, 9, b - a);
  const chars = (s, a, b, y) => { const n = s.length, w = (b - a) / n; return [...s].map((c, i) => item(c, a + i * w, y, 9, w)); };   // 拆成單字
  const cases = {
    A: {row: [['支払金額', 119, 172], ['給与所得控除後の金額', 184, 246], ['所得控除の額の合計額', 254, 316], ['源泉徴収税額', 328, 381]], y: 475.9,
      nums: [['1,086,605', 134, 172], ['22,910', 353, 378]], ny: 457.8, exp: {'支払金額': 1086605, '源泉徴収税額': 22910}},
    B: {row: [['支払金額', 91, 150], ['給与所得控除後の金額', 163, 240], ['所得控除の額の合計額', 244, 321], ['源泉徴収税額', 330, 398]], y: 502.8,
      nums: [['1,004,999', 100, 150], ['367,425', 352, 393]], ny: 488.0, exp: {'支払金額': 1004999, '源泉徴収税額': 367425}},
  };
  for (const [name, c] of Object.entries(cases)) for (const split of [false, true]) {
    const items = [title, ...c.row.flatMap(([s, a, b]) => split ? chars(s, a, b, c.y) : [span(s, a, b, c.y)]), ...c.nums.map(([s, a, b]) => span(s, a, b, c.ny))];
    const r = P.parseGensen([items]), f = (r.data || {}).fields || {}, tag = `${name}${split ? '（欄位名稱拆成單字）' : ''}`;
    for (const [k, v] of Object.entries(c.exp)) ok(f[k] === v, `${tag} ${k} ${v.toLocaleString()}`, JSON.stringify(f));
    ok(f['給与所得控除後の金額'] == null, `${tag} 給与所得控除後の金額 沒有值`, JSON.stringify(f));
  }
}

/* ---- 載入瀏覽器端的 core.js / ui.js（只用到純函式） ---- */
const ctx = {console, Intl, Date, Math, JSON, Promise, setTimeout, ResizeObserver: class { observe() {} }};
ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['core.js', 'ui.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, {filename: f});
const W = ctx.W;

/* ---- 3. barChart：null 不畫柱、折線斷開、刻度忽略 null ---- */
{
  console.log('\n3. barChart null');
  const el = {clientWidth: 600, clientHeight: 200, innerHTML: ''};
  W.barChart(el, ['1', '2', '3', '4', '5'], [{name: 'A', color: '#888', vals: [100, null, 300, null, 200]}], {line: {color: '#f2a33a', vals: [10, null, 30, null, 20]}});
  const svg = el.innerHTML;
  ok((svg.match(/<rect /g) || []).length === 3, '只畫 3 根柱（null 不畫）');
  ok((svg.match(/<polyline /g) || []).length === 3, '折線在 null 處斷成 3 段');
  ok((svg.match(/<circle /g) || []).length === 3, '圓點只畫在有值的月份');
  ok(!/NaN/.test(svg), '沒有 NaN 座標');
  const el2 = {clientWidth: 600, clientHeight: 200, innerHTML: ''};
  W.barChart(el2, ['1', '2', '3'], [{name: 'A', color: '#888', vals: [10, 0, 30]}], {line: {color: '#f2a33a', vals: [1, 0, 3]}});
  ok((el2.innerHTML.match(/<polyline /g) || []).length === 1 && (el2.innerHTML.match(/<circle /g) || []).length === 3, '0 仍是一個點（只有 null 才斷開）');
}

/* ---- 4b. 公司名稱寬鬆比對 ---- */
{
  console.log('\n4b. W.sameCo');
  const C = [['甲園', '甲園（乙ホテルズワールド）', true], ['株式会社 A商事', 'A商事', true], ['A商事', 'B商事', false],
    ['A商事(本店)', 'Ａ商事', true], ['有限会社 丙', '丙', true], ['', 'A商事', false]];
  for (const [a, b, e] of C) ok(W.sameCo(a, b) === e && W.sameCo(b, a) === e, `「${a}」vs「${b}」→ ${e ? '同一家' : '不同'}`);

  // taxYear：公司名稱寫法不同也認得出已有源泉徴収票 → 未払い賃金、薪資單都不重複算
  const slip = (id, co, pd, g, kind = '給与') => ({id, kind, company: co, workMonth: '', payDate: pd, pay: {'基本給': g}, deduct: {}, gross: g, deduction: 0, net: g});
  W.S.ps = Object.fromEntries([
    slip('s1', '甲園（乙ホテルズワールド）', '2025-02-10', 200000), slip('s2', '甲園（乙ホテルズワールド）', '2025-03-10', 200000),
    slip('u1', '甲園（乙ホテルズワールド）', '2025-08-14', 900000, '未払い賃金'),
    {id: 'g1', kind: '源泉徴収票', company: '甲園', year: '2025', fields: {'支払金額': 400000}},
    {id: 'g2', kind: '源泉徴収票', company: '甲園', year: '2025', sep: true, fields: {'支払金額': 900000}},
    slip('s3', '株式会社 A商事', '2025-09-10', 250000),
  ].map(p => [p.id, p]));
  const t = W.taxYear(2025, {});
  ok(t.rows.filter(r => r.src === '薪資單').map(r => r.company).join() === '株式会社 A商事', 'taxYear：「甲園（…）」的薪資單由「甲園」源泉徴収票代表，不重複算', JSON.stringify(t.rows));
  ok(t.inc === 400000 + 900000 + 250000, `taxYear 收入 ${(400000 + 900000 + 250000).toLocaleString()}（未払い賃金不重複）`, t.inc);
}

/* ---- 6. 每月結餘（W.monthBalance） ---- */
{
  console.log('\n6. 每月結餘');
  const W = ctx.W; W.S.meta = {settings: {monthStart: 1}, imports: []};
  const sl = (id, pd, net, kind = '給与') => ({id, kind, company: 'A商事', payDate: pd, pay: {}, deduct: {}, gross: net, deduction: 0, net});
  W.S.ps = Object.fromEntries([sl('a', '2026-01-10', 200000), sl('b', '2026-02-10', 210000), sl('c', '2026-02-27', 50000, '賞与'), sl('d', '2026-04-10', 200000)].map(p => [p.id, p]));
  const r = (id, d, t, c, a, cur = 'JPY') => ({id, d, t, c, p: '', a, cur, m: '', ac: '', tg: [], memo: '', upd: ''});
  W.S.months = {}; for (const x of [r('1', '20260110', 1, '薪水', 200000), r('2', '20260115', 0, '房租', 80000), r('3', '20260120', 1, '紅包', 10000),
    r('4', '20260210', 1, '薪資', 200000), r('5', '20260212', 0, '餐費', 300000), r('6', '20260305', 0, '餐費', 40000), r('7', '20260306', 0, '旅費', 999, 'USD')]) (W.S.months[x.d.slice(0, 6)] ||= {r: {}}).r[x.id] = x;
  W.rebuild();
  const B = W.monthBalance(2026), m = k => B.rows.find(o => o.k === k);
  ok(m('202601').inc === 210000 && m('202601').bal === 130000, '1 月：收入＝實領 200,000＋紅包 10,000（「薪水」不算）、結餘 130,000', JSON.stringify(m('202601')));
  ok(Math.abs(m('202601').rate - 130000 / 210000) < 1e-9, '1 月儲蓄率＝結餘÷收入');
  ok(m('202602').inc === 260000 && m('202602').bal === -40000, '2 月：給与＋賞与 260,000、支出 300,000 → 結餘 −40,000', JSON.stringify(m('202602')));
  ok(m('202603').rate === null && m('202603').bal === -40000, '3 月沒有薪資單 → 無薪資、不算儲蓄率（USD 不算）', JSON.stringify(m('202603')));
  ok(B.total === 130000 - 40000 - 40000 + 200000, '全年結餘', B.total);
  ok(Math.abs(B.avg - (130000 - 40000 + 200000) / (210000 + 260000 + 200000)) < 1e-9, '平均儲蓄率＝有薪資月份的結餘合計÷收入合計', B.avg);
  ok(B.recon.map(o => o.k).join() === '202602,202604', '對帳：2 月（家計簿 200,000 vs 實領 260,000）、4 月（家計簿沒記）', JSON.stringify(B.recon.map(o => [o.k, o.sal, o.slip])));
}

/* ---- 7. 待記：待補、可能重複、每月比對（資料全部是假的） ---- */
{
  console.log('\n7. 待記');
  const W = ctx.W; W.S.meta = {settings: {monthStart: 1}, imports: [], acctMap: {'錢包': '現金', '台灣帳戶': '-'}};
  let n = 0; const pd = (at, a, pm, o = {}) => ({id: 'p' + (++n), at, a, cur: 'JPY', shop: '假店', pm, src: '捷徑', ty: '支出', st: '待記', raw: '', ...o});
  ok(W.pendNeedFill(pd('2026-11-01 10:00:00', null, 'Epos')) && W.pendNeedFill(pd('2026-11-01 10:00:00', 100, 'Epos', {shop: ''})), '待補：沒金額、或捷徑送來沒店名');
  ok(!W.pendNeedFill(pd('2026-11-01 10:00:00', 100, '現金', {shop: '', src: '手動'})), '手動補的只有金額＋支付方式，不算待補');
  const D = [pd('2026-11-03 12:00:00', 500, 'PayPay'), pd('2026-11-03 12:02:30', 500, 'PayPay'), pd('2026-11-03 12:04:00', 500, 'Epos'), pd('2026-11-03 12:06:00', 500, 'PayPay'), pd('2026-11-03 12:01:00', 500, 'PayPay', {st: '不用記'})];
  const dups = W.pendDups(D);
  ok(dups.has('p4') && dups.has('p5') && !dups.has('p6') && !dups.has('p7') && !dups.has('p8') && dups.size === 2, '可能重複：同支付方式同金額 3 分鐘內（2 分半 ✓、別的支付方式 ✗、隔 6 分鐘 ✗、不用記 ✗）', JSON.stringify([...dups]));
  ok(D.length === 5, '可能重複只標示，不刪任何一筆');

  n = 100; const P = [
    pd('2026-11-05 09:00:00', 1200, 'Epos'),            // 對上（家計簿隔天記）
    pd('2026-11-06 19:00:00', 800, 'PayPay'),           // 漏記
    pd('2026-11-10 12:00:00', 3000, 'Revolut'),         // 金額不符（家計簿記 3300）
    pd('2026-11-12 08:00:00', 450, 'ゆうちょデビット'),  // 家計簿記了兩次 → 可能重複記
    pd('2026-11-15 10:00:00', 5000, 'SU-PAY', {ty: '轉帳'}),  // 轉帳不比
    pd('2026-11-16 10:00:00', 999, 'Epos', {st: '不用記'}),   // 不用記不比
    pd('2026-11-20 10:00:00', null, 'Epos'),            // 金額待補：不比，另外提示
    pd('2026-11-30 23:50:00', 640, '現金'),             // 月底，家計簿記在 12/1 → 對上
    pd('2026-11-22 10:00:00', 700, 'Epos', {st: '已記'}),     // 已記也要比：家計簿差 2 天 → 漏記
  ];
  W.S.pend = Object.fromEntries(P.map(p => [p.id, p]));
  const r = (id, d, a, ac, t = 0) => ({id, d, t, c: '假類別', p: '', a, cur: 'JPY', m: '', ac, tg: [], memo: '', upd: ''});
  W.S.months = {}; for (const x of [r('r1', '20261106', 1200, 'エポスカード'), r('r2', '20261110', 3300, 'Revolut'), r('r3', '20261112', 450, 'ゆうちょ'), r('r4', '20261113', 450, 'ゆうちょ'),
    r('r5', '20261201', 640, '錢包'), r('r6', '20261118', 2000, 'PayPay'), r('r7', '20261119', 9999, '台灣帳戶'), r('r8', '20261119', 300000, '公司', 1), r('r9', '20261121', 50, '神秘帳戶'), r('r10', '20261124', 700, 'エポスカード')]) (W.S.months[x.d.slice(0, 6)] ||= {r: {}}).r[x.id] = x;
  W.rebuild();
  const before = JSON.stringify(W.S.recs);
  const M = W.pendMatch('202611'), ids = L => L.map(x => x.id).join();
  ok(ids(M.miss) === 'p102,p109', '漏記：PayPay 800、Epos 700（差 2 天不算）', ids(M.miss));
  ok(M.diff.length === 1 && M.diff[0].p.id === 'p103' && M.diff[0].r.id === 'r2', '金額不符：Revolut 付 3,000、家計簿 3,300', JSON.stringify(M.diff.map(x => [x.p.id, x.r.id])));
  ok(M.dup.length === 1 && M.dup[0].p.id === 'p104' && [M.dup[0].r.id, M.dup[0].extra.id].sort().join() === 'r3,r4', '可能重複記：ゆうちょ 450 家計簿記了兩次', JSON.stringify(M.dup.map(x => [x.p.id, x.r.id, x.extra.id])));
  ok(ids(M.csvOnly) === 'r10,r6' || ids(M.csvOnly) === 'r6,r10', '只有 CSV 有：PayPay 2,000、Epos 700（12/1 的現金不列在 11 月；不比對的帳戶、收入不列）', ids(M.csvOnly));
  ok(M.ok === 3, '對上 3 筆（Epos 隔天記、ゆうちょ 450、月底現金記在 12/1）', M.ok);
  ok(M.fill.length === 1 && M.fill[0].id === 'p107', '金額待補的另外提示', ids(M.fill));
  ok(eq(M.unmapped, ['神秘帳戶']), '還沒設定對照的帳戶列出來（猜得到的エポス、ゆうちょ、Revolut、PayPay 不用設）', JSON.stringify(M.unmapped));
  ok(JSON.stringify(W.S.recs) === before, '比對不修改 CSV 匯入的資料');
  const M12 = W.pendMatch('202612');
  ok(!M12.csvOnly.some(x => x.id === 'r5') && M12.ok === 0, '12 月：12/1 的現金已跟 11/30 的付款對上，不算只有 CSV 有', ids(M12.csvOnly));
}

/* ---- 8. Apps Script：捷徑送付款（用假的 Google 環境跑 apps-script/Code.gs） ---- */
{
  console.log('\n8. Apps Script 待記');
  const props = {SHEET_ID: 'S1', TOKEN: 'app-token', SHORTCUT_KEY: 'sc-key'};
  const fakeSheet = () => { const g = []; const sh = {
    getLastRow: () => g.length, getLastColumn: () => Math.max(0, ...g.map(r => r.length)),
    getRange: (r, c, nr, nc) => ({setValues: v => { for (let i = 0; i < nr; i++) { g[r - 1 + i] = g[r - 1 + i] || []; for (let j = 0; j < nc; j++) g[r - 1 + i][c - 1 + j] = v[i][j]; } return sh.getRange(r, c, nr, nc); },
      getValues: () => g.slice(r - 1, r - 1 + nr).map(x => Array.from({length: nc}, (_, j) => x[c - 1 + j] ?? '')), clearContent: () => { for (let i = 0; i < nr; i++) if (g[r - 1 + i]) for (let j = 0; j < nc; j++) g[r - 1 + i][c - 1 + j] = ''; }, setFontWeight: () => {}}),
    setFrozenRows: () => {}, appendRow: row => { g.push(row.slice()); }, _g: g}; return sh; };
  const sheets = {}; const ss = {getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = fakeSheet()), getSheets: () => Object.values(sheets)};
  const fmt = (d, tz, f) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'}).formatToParts(d).map(x => [x.type, x.value]));
    return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second); };
  const G = {console, JSON, Math, Date, Intl, String, Number, Array, Object, isNaN, isFinite,
    PropertiesService: {getScriptProperties: () => ({getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; }})},
    SpreadsheetApp: {openById: () => ss}, LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
    ContentService: {MimeType: {JSON: 'json'}, createTextOutput: s => ({setMimeType: () => ({s})})},
    Utilities: {getUuid: () => require('crypto').randomUUID(), formatDate: fmt}, Logger: {log() {}}};
  vm.createContext(G); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8'), G, {filename: 'Code.gs'});
  const post = o => JSON.parse(G.doPost({postData: {contents: JSON.stringify(o)}}).s);
  const pends = () => post({token: 'app-token', action: 'load'}).pends;
  // 先有一份 meta（App 第一次連線時會寫）
  post({token: 'app-token', action: 'putMeta', meta: {v: 4, imports: [], settings: {monthStart: 1}}});

  ok(post({key: 'wrong', action: 'addPayment', amount: 100}).ok === false, '捷徑密鑰錯：拒絕');
  ok(post({action: 'addPayment', amount: 100}).ok === false, '沒有密鑰：拒絕');
  ok(post({token: 'app-token', action: 'addPayment', amount: 100}).ok === false, 'App 密碼不能代替捷徑密鑰');
  ok(post({key: 'sc-key', action: 'load'}).ok === false, '捷徑密鑰不能讀全部資料');
  ok(!(pends() || []).length, '被拒絕的都沒有存進去');

  const a = post({key: 'sc-key', action: 'addPayment', amount: '¥1,234', store: 'セブン-イレブン', method: 'エポスカード', source: '錢包', time: '2026-12-29 12:34:56'});
  ok(a.ok && a.type === '支出' && !a.fill, '收下一筆支出', JSON.stringify(a));
  const b = post({key: 'sc-key', action: 'addPayment', amount: '', store: '', method: 'PayPay', source: '分享文字', raw: 'PayPay 支払い完了 ¥880', time: '2026/12/29 13:05'});
  const c = post({key: 'sc-key', action: 'addPayment', amount: '', store: '', method: '現金', raw: 'なにもない'});
  ok(b.ok && c.ok && c.fill, '金額或店名空白也收下，標示待補', JSON.stringify([b, c]));
  const t1 = post({key: 'sc-key', action: 'addPayment', amount: 3000, store: 'SU-PAY', method: 'SU-PAY', raw: 'SU-PAY チャージ 3,000円'});
  const t2 = post({key: 'sc-key', action: 'addPayment', amount: 5000, store: 'PayPay', method: 'ゆうちょ', raw: 'PayPayにチャージしました'});
  const t3 = post({key: 'sc-key', action: 'addPayment', amount: 45000, store: 'ｴﾎﾟｽｶｰﾄﾞ 口座振替', method: 'ゆうちょ'});
  ok([t1, t2, t3].every(x => x.type === '轉帳'), 'SU-PAY 儲值、ゆうちょ→PayPay、Epos 每月扣款 → 轉帳', JSON.stringify([t1, t2, t3].map(x => x.type)));
  const L = pends(), by = s => L.find(p => p.shop === s);
  ok(L.length === 6, '存進「待記」分頁 6 筆', L.length);
  const p1 = by('セブン-イレブン');
  ok(p1 && p1.a === 1234 && p1.pm === 'Epos' && p1.at === '2026-12-29 12:34:56' && p1.st === '待記' && p1.cur === 'JPY' && p1.src === '錢包', '金額「¥1,234」→ 1234、卡片名稱 → Epos、時間照送來的', JSON.stringify(p1));
  const pb = L.find(p => p.raw.startsWith('PayPay 支払'));
  ok(pb && pb.a === 880 && pb.at === '2026-12-29 13:05:00', '金額空白：從原始文字找到 ¥880；「2026/12/29 13:05」也讀得懂', JSON.stringify(pb));
  const pc = L.find(p => p.raw === 'なにもない');
  ok(pc && pc.a === null && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(pc.at), '找不到金額 → 空白（待補）；沒給時間 → 用收到的時間', JSON.stringify(pc));
  ok(sheets['待記']._g[0].join() === 'id,時間,金額,幣別,店名,支付方式,來源,類型,狀態,原始文字', '「待記」分頁的欄位', sheets['待記']._g[0].join());

  // App 改狀態（已記／不用記／復原）＝putPends；load 拿回來
  post({token: 'app-token', action: 'putPends', items: [Object.assign({}, p1, {st: '已記'})]});
  ok(pends().find(p => p.id === p1.id).st === '已記' && pends().length === 6, 'App 標成已記（只改那一筆）');
  const cnt = post({key: 'sc-key', action: 'pendCount'});
  ok(cnt.ok && cnt.n === 5 && /還有 5 筆待記/.test(cnt.msg), '21:30 提醒：查還有幾筆待記', JSON.stringify(cnt));

  // 自訂轉帳規則（App 存在 meta.pendRules）
  post({token: 'app-token', action: 'putMeta', meta: {v: 4, imports: [], settings: {monthStart: 1}, pendRules: ['家賃']}});
  ok(post({key: 'sc-key', action: 'addPayment', amount: 70000, store: '家賃 振込', method: 'ゆうちょ'}).type === '轉帳' && post({key: 'sc-key', action: 'addPayment', amount: 3000, store: 'SU-PAY', raw: 'SU-PAY チャージ'}).type === '支出', 'App 改過的轉帳規則會用新的');

  // 原本的功能不受影響
  post({token: 'app-token', action: 'putRecs', recs: [{id: 'R1', d: '20261229', t: 0, c: '餐費', p: '', a: 500, cur: 'JPY', m: '', ac: '錢包', tg: [], memo: '', upd: ''}]});
  const ld = post({token: 'app-token', action: 'load'});
  ok(ld.recs.length === 1 && ld.recs[0].a === 500 && ld.pends.length === 8 && Array.isArray(ld.slips), '收支紀錄、薪資單照舊讀寫');
}

console.log(`\n${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
