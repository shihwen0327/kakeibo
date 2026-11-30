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

console.log(`\n${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
