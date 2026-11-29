/* Wen 記帳 — 薪資單 PDF 判讀（不靠 Claude：讀 PDF 裡的文字，照各公司格式的規則抓數字）
 * 有文字的 PDF 都交給通用讀法（依版面判讀）；某家格式讀不準時，再在 PROFILES 前面加一組專用的 {name, detect(text), parse(rows, text)}。
 * 沒有文字的 PDF（掃描檔、Print to PDF 轉成線條）讀不了，要手動填。 */
'use strict';
(function (root) {
const pad = n => String(n).padStart(2, '0');
/* PDF 常用「部首」字形（例：⺠、⽉），先換回一般漢字 */
const RAD = {'⺠': '民', '⻑': '長', '⻄': '西', '⻝': '食', '⻘': '青', '⺟': '母', '⻭': '歯', '⻤': '鬼', '⺤': '爪', '⺩': '王', '⻆': '角', '⻌': '辶', '⻏': '阝'};
const norm = s => String(s).normalize('NFKC').replace(/[⺀-⻿]/g, c => RAD[c] || c).replace(/\u0000/g, '→').replace(/\s+/g, ' ').trim();
const isNum = s => /^[-−▲△]?\s?[\d,]+$/.test(s);
const num = s => { const neg = /^[-−▲△]/.test(s); const n = +String(s).replace(/[^\d]/g, ''); return neg ? -n : n; };

/* pdf.js 的文字項目 → 依 y 分列（由上到下），每列依 x 排序 */
function toRows(items) {
  const its = items.map(it => ({s: norm(it.str), x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) || 10})).filter(it => it.s);
  its.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const it of its) { const r = rows.find(r => Math.abs(r.y - it.y) < 3); if (r) r.items.push(it); else rows.push({y: it.y, items: [it]}); }
  rows.forEach(r => r.items.sort((a, b) => a.x - b.x)); rows.sort((a, b) => b.y - a.y);
  return rows;
}

/* ---- 日本假日（算支払日用） ---- */
const dsOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDay = (s, n) => { const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) + n, 12); return dsOf(d); };
const dow = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12).getDay();
const HC = {};
function holidays(y) {
  if (HC[y]) return HC[y];
  const H = new Set(), a = (m, d) => H.add(`${y}-${pad(m)}-${pad(d)}`); const nth = (m, n) => { const f = new Date(y, m - 1, 1).getDay(); return 1 + ((8 - f) % 7) + (n - 1) * 7; };
  a(1, 1); a(1, nth(1, 2)); a(2, 11); a(2, 23); a(3, Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4))); a(4, 29); a(5, 3); a(5, 4); a(5, 5);
  a(7, nth(7, 3)); a(8, 11); a(9, nth(9, 3)); a(9, Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4))); a(10, nth(10, 2)); a(11, 3); a(11, 23);
  for (const s of [...H].sort()) if (dow(s) === 0) { let t = addDay(s, 1); while (H.has(t)) t = addDay(t, 1); H.add(t); }
  for (const s of [...H]) { const b = addDay(s, 1), c = addDay(s, 2); if (H.has(c) && !H.has(b) && dow(b) !== 0) H.add(b); }
  return HC[y] = H;
}
const isOff = s => dow(s) === 0 || dow(s) === 6 || holidays(+s.slice(0, 4)).has(s);
/* 每月 day 日發薪，遇週末／假日提前 */
function payDay(y, m, day = 10) { let s = `${y}-${pad(m)}-${pad(day)}`; while (isOff(s)) s = addDay(s, -1); return s; }

/* ---- 格式：freee 人事労務的給与明細／賞与明細 ---- */
const FREEE = {
  name: 'freee 給与明細',
  detect: t => /差引総支給額|差引支給額/.test(t) && /支払分/.test(t) && /支給/.test(t) && /控除/.test(t),
  parse(rows, text) {
    const all = rows.flatMap(r => r.items); const find = re => all.find(i => re.test(i.s));
    const out = {kind: /賞与/.test(text) ? '賞与' : '給与', company: '', workMonth: '', payDate: '', title: '', pay: {}, deduct: {}, attendance: {}, gross: 0, deduction: 0, net: 0, note: '', warn: []};
    const pm = text.match(/(\d{4})年\s?(\d{1,2})月\s?支払分/); if (pm) out.payMonth = `${pm[1]}-${pad(pm[2])}`;
    const co = find(/(株式会社|有限会社|合同会社)/); if (co) out.company = co.s.replace(/\s*[(（].*$/, '');
    const hP = all.find(i => i.s === '支給'), hD = all.find(i => i.s === '控除');
    if (!hP || !hD) { out.warn.push('找不到「支給」「控除」標題'); return out; }
    const split = (hP.x + hD.x) / 2;
    const end = rows.find(r => r.y < hP.y && r.items.some(i => i.s === '計'));
    for (const r of rows) {
      if (r.y >= hP.y - 1 || (end && r.y < end.y - 1)) continue;
      let cur = null; const pairs = [];
      for (const it of r.items) { if (isNum(it.s)) { if (cur) { pairs.push([cur, num(it.s), it.x]); cur = null; } } else cur = it; }
      for (const [lb, v] of pairs) { const left = lb.x < split;
        if (lb.s === '計') { if (left) out.gross = v; else out.deduction = v; }
        else (left ? out.pay : out.deduct)[lb.s] = v; }
    }
    const nl = find(/^差引(総)?支給額$/);
    if (nl) { const cand = all.filter(i => isNum(i.s) && i.y <= nl.y + 2 && i.y >= nl.y - 40 && i.x > nl.x).sort((a, b) => b.y - a.y); if (cand[0]) out.net = num(cand[0].s); }
    const at = find(/^勤怠\s*[(（]/);
    if (at) { const m = at.s.match(/(\d{4})年(\d{1,2})月\d{1,2}日\s*〜\s*(\d{4})年(\d{1,2})月\d{1,2}日/); if (m) out.workMonth = `${m[3]}-${pad(m[4])}`;
      const bk = find(/^備考$/); const lo = bk ? bk.y : -1e9;
      for (const r of rows) { if (r.y >= at.y - 1 || r.y <= lo + 1) continue; let cur = null;
        for (const it of r.items) { if (/^[\d.:]/.test(it.s)) { if (cur) out.attendance[cur] = (out.attendance[cur] ? out.attendance[cur] + ' ' : '') + it.s; } else cur = it.s; } } }
    const bk = find(/^備考$/);
    if (bk) out.note = rows.filter(r => r.y < bk.y - 1).map(r => r.items.map(i => i.s).join(' ')).filter(s => !/^\(?単位/.test(s)).join('\n').replace(/^- /gm, '');
    if (out.kind === '賞与') { out.title = pm ? `${pm[1]}年${+pm[2]}月 賞与` : '賞与'; out.workMonth = out.workMonth || ''; }
    if (!out.workMonth && out.payMonth && out.kind === '給与') { const [y, m] = out.payMonth.split('-').map(Number); out.workMonth = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; }
    if (out.payMonth) { const [y, m] = out.payMonth.split('-').map(Number); out.payDate = payDay(y, m, 10); out.payDateGuess = true; }
    return out;
  }
};
/* ---- 通用讀法：任何「有文字」的薪資單 ----
 * 不認公司格式，只看版面：
 *  1. 把文字切成 token（含位置），數字和後面的單位（円、日、時間）黏回去
 *  2. 每個數字找它的項目名稱：同一列左邊緊鄰的（橫式），或正上方同一格的（表格式）
 *  3. 用「支給／控除／勤怠」標題（橫寫、直寫、拆字都認）決定每個項目屬於哪一區；沒有標題就看項目名稱
 *  4. 總支給額、控除合計、差引支給額另外抓；小計（課税額計、社会保険計…）丟掉 */
const UNIT = /^(円|日|時間|回|人|h|H)$/;
const NUMTOK = /^[-−▲△]?[¥￥]?\d[\d,]*(\.\d+)?円?$/;
const ATTV = /^\d+(\.\d+)?(日|時間|回|h|H)?(\/\d+)?$|^\d{1,3}:\d{2}(\/[\d:]+)?$/;
const isMoneyStr = s => /^[-−▲△]?[¥￥]?(\d{1,3}(,\d{3})+|\d+)円?$/.test(s);
const JP = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}A-Za-z]/u;
function tokens(rows) {
  return rows.map(r => {
    const row = [];
    for (const it of r.items) {
      const s = it.s.replace(/^([^\d\s\-−▲△¥￥])(?=[\-−▲△¥￥]?\d)/, '$1 ');   // 「目315,524」→「目」「315,524」
      const cw = it.w / Math.max(1, s.length); let pos = 0;
      for (const p of s.split(/\s+/).filter(Boolean)) { const i = s.indexOf(p, pos); pos = i + p.length; row.push({s: p, x: it.x + i * cw, w: p.length * cw, y: r.y, h: it.h || 10}); }
    }
    const out = [];
    for (const t of row) { const prev = out.at(-1);
      const near = prev && t.x - (prev.x + prev.w) < 2.5 * t.h;
      if (near && ((UNIT.test(t.s) && /\d$/.test(prev.s)) || t.s === '/' || prev.s.endsWith('/'))) { prev.s += t.s; prev.w = t.x + t.w - prev.x; continue; }
      out.push(t); }
    return {y: r.y, h: Math.max(10, ...out.map(t => t.h)), toks: out};
  });
}
const HDR = [['pay', /^(支給|支給項目|支給明細|支給内訳|支給の部)$/], ['ded', /^(控除|控除項目|控除明細|控除内訳|控除の部)$/], ['att', /^(勤怠|勤怠項目|勤務|勤務実績|勤怠実績|勤怠明細|勤務明細|勤怠の部)$/]];
const HDR2 = {'支': [/^給$/, 'pay'], '控': [/^除$/, 'ded'], '勤': [/^(怠|務)$/, 'att']};
const clean = s => s.replace(/[【】\[\]()（）〔〕<>＜＞■◆●□:：「」|｜]/g, '');
function headers(T) {
  const all = T.flatMap(r => r.toks), hs = [];
  for (const t of all) {
    const s = clean(t.s);
    for (const [k, re] of HDR) if (re.test(s)) { hs.push({k, x: t.x, y: t.y + t.h}); t.hdr = true; }
    const m = s.match(/^勤怠(.{2,})$/); if (m && !t.hdr) { hs.push({k: 'att', x: t.x, y: t.y + t.h}); const cut = t.w * (t.s.length - m[1].length) / t.s.length; t.s = m[1]; t.x += cut; t.w -= cut; }
  }
  for (const t of all) { const pr = HDR2[t.s]; if (!pr) continue;
    const mate = all.find(u => pr[0].test(u.s) && ((Math.abs(u.y - t.y) < 2 && u.x > t.x && u.x - t.x < 4 * t.h) || (Math.abs(u.x - t.x) < t.h && t.y > u.y && t.y - u.y < 6 * t.h)));
    if (mate) { hs.push({k: pr[1], x: t.x, y: t.y + t.h}); t.hdr = mate.hdr = true; } }   // 標題位置用字的上緣（直排用最上面的字），項目名稱稍高一點也算在標題下面
  return hs;
}
const isVal = t => !t.hdr && (NUMTOK.test(t.s) || ATTV.test(t.s));
const isLabel = t => !t.hdr && !isVal(t) && (t.s.length >= 2 || t.s === '計') && JP.test(t.s);
const META = /対象月|対象期間|支給月日|支給日|支払日|振込日|年月日|氏名|扶養|従業員|社員|番号|所属|部署|部門|等級|コード|電話|住所|殿|様|御中|受領|ID$|No\.?$/;
const GROSS = /^(総支給額|総支給金額|支給総額|支給合計|支給合計額|支給額合計|総支給|支給計|支給額計)$/;
const DEDT = /^(控除総額|控除合計|控除合計額|控除額合計|控除計|総控除額|控除額計)$/;
const NETL = /^(差引支給額|差引総支給額|差引支給合計額|差引額|手取額|手取り額|手取|振込額|振込支給額|銀行振込額|実支給額|現金支給額|支給額差引)$/;
const SUBT = /課税|対象額|小計|社会保険計|社会保険料計|保険料計|社保計|税計$|^税額計$|累計/;
const PAYK = /手当|給$|給与|賞与|報酬|精勤|皆勤|通勤|残業|時間外|深夜|休日出勤|割増|インセンティブ|歩合|^基本/;
const DEDK = /保険|年金|所得税|住民税|地方税|市民税|県民税|町民税|源泉|寮費|社宅|家賃|組合費|会費|食事代|食券|食費|弁当|積立|貯蓄|返済|貸付|互助|親睦|天引|控除|支援金|年末調整|還付|立替/;
const ATTK = /日数|時間$|回数|出勤|欠勤|有給|有休|休暇|公休|遅刻|早退|残業数/;
function dateish(toks, i) { const n = toks[i + 1], p = toks[i - 1]; return (n && /^(年|月|月分|年分)/.test(n.s)) || (p && /(月|年)$/.test(p.s) && p.s.length <= 3); }
// 一列數字對到上面一列的項目名稱：保持左右順序（不會跳格），數字通常靠右對齊所以在名稱中心左邊的加倍計距離
const acost = (v, l) => { const d = (v.x + v.w / 2) - (l.x + l.w / 2); return d >= 0 ? d : -2 * d; };
function align(vals, labs) {
  const n = vals.length, m = labs.length, SK = 1e6, dp = [], bk = [];
  for (let i = 0; i <= n; i++) { dp.push(new Array(m + 1).fill(0)); bk.push(new Array(m + 1).fill(0)); }
  for (let i = 1; i <= n; i++) { dp[i][0] = i * SK; bk[i][0] = 1; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const o = [[dp[i][j - 1], 0], [dp[i - 1][j] + SK, 1], [dp[i - 1][j - 1] + acost(vals[i - 1], labs[j - 1]), 2]].sort((a, b) => a[0] - b[0])[0];
    dp[i][j] = o[0]; bk[i][j] = o[1]; }
  const out = []; for (let i = n, j = m; i > 0 && j >= 0;) { const k = bk[i][j]; if (k === 2) { out.push([vals[i - 1], labs[j - 1]]); i--; j--; } else if (k === 1) i--; else j--; }
  return out;
}
function pairUp(T) {
  const pairs = [], taken = new Set(), vrows = new Map();
  T.forEach((r, ri) => r.toks.forEach((t, i) => { t.ri = ri; t.i = i; }));
  T.forEach((r, ri) => {
    const rowHasLabel = r.toks.some(isLabel);
    r.toks.forEach((v, i) => { if (!isVal(v) || dateish(r.toks, i)) return;
      if (rowHasLabel) {   // 橫式：同一列左邊最近的名稱，中間沒有別的數字
        let hz = null; for (let k = i - 1; k >= 0; k--) { const t = r.toks[k]; if (isVal(t)) break; if (isLabel(t)) { hz = t; break; } }
        if (hz && !taken.has(hz)) { taken.add(hz); pairs.push({lb: hz, v}); return; }
      }
      if (!vrows.has(ri)) vrows.set(ri, []); vrows.get(ri).push(v); });
  });
  for (const [ri, vals] of vrows) {   // 表格式：整列數字對到正上方那一列的名稱
    const r = T[ri], lo = Math.min(...vals.map(v => v.x)), hi = Math.max(...vals.map(v => v.x + v.w));
    for (let k = ri - 1; k >= 0 && T[k].y - r.y <= 4 * r.h; k--) {
      const labs = T[k].toks.filter(t => isLabel(t) && !taken.has(t));
      if (!labs.length || labs.every(l => l.x > hi + 4 * r.h || l.x + l.w < lo - 8 * r.h)) { if (T[k].toks.some(isVal)) break; continue; }
      for (const [v, lb] of align(vals, labs)) { taken.add(lb); pairs.push({lb, v}); }
      break;
    }
  }
  return pairs;
}
function section(lb, hs) {
  let best = null, bs = 1e9;
  for (const h of hs) { if (h.y < lb.y - 3 || h.x > lb.x + 3) continue; const sc = (h.y - lb.y) + (lb.x - h.x); if (sc < bs) { bs = sc; best = h.k; } }
  return best;
}
function companyOf(rows) {
  for (const r of rows) for (const it of r.items) { const m = it.s.match(/(\S*(?:株式会社|有限会社|合同会社|㈱|\(株\))\S*)(?:\s+(\S+))?/); if (!m) continue;
    let c = /^(株式会社|有限会社|合同会社|㈱|\(株\))$/.test(m[1]) && m[2] ? `${m[1]} ${m[2]}` : m[1];
    c = c.replace(/(給与|賞与|明細|支給|殿).*$/, '').trim(); if (c.replace(/株式会社|有限会社|合同会社|㈱|\(株\)/, '').length >= 2) return c; }
  return '';
}
function datesOf(text) {
  const T = text.replace(/\s+/g, ''), o = {workMonth: '', payDate: '', payMonth: ''};
  const y4 = (e, y) => { y = +y; return e === '平成' ? 1988 + y : y < 100 ? 2018 + y : y; };
  let m = T.match(/(令和|平成|R|H)?(\d{1,4})年(\d{1,2})月分/); if (m && !/支[払給]分/.test(T.slice(m.index, m.index + m[0].length + 2))) o.workMonth = `${y4(m[1] === 'H' ? '平成' : m[1], m[2])}-${pad(m[3])}`;
  m = T.match(/(\d{4})年(\d{1,2})月支[払給]分/); if (m) o.payMonth = `${m[1]}-${pad(m[2])}`;
  if (!o.workMonth) { m = T.match(/(\d{4})[年\/.](\d{1,2})[月\/.]\d{1,2}日?[〜~～\-－](\d{4})[年\/.](\d{1,2})[月\/.]\d{1,2}/); if (m) o.workMonth = `${m[3]}-${pad(m[4])}`; }
  m = T.match(/(?:支給日|支払日|支給年月日|振込日|支払年月日)[:：]?(?:(令和|平成|R)?(\d{1,4})[年\/.\-])?(\d{1,2})[月\/.\-](\d{1,2})/);
  if (!m) m = T.replace(/(\d{1,4})年(\d{1,2})月分/g, '').replace(/\d{4}[年\/.]\d{1,2}[月\/.]\d{1,2}日?[〜~～\-－]\d{4}[年\/.]\d{1,2}[月\/.]\d{1,2}日?/g, '').match(/(?:(令和|平成|R)?(\d{1,4})年)?(\d{1,2})月(\d{1,2})日/);
  if (m) { const mo = +m[3], d = +m[4];
    let y = m[2] ? y4(m[1], m[2]) : null;
    if (!y) { const base = o.workMonth || o.payMonth; if (base) { y = +base.slice(0, 4); if (o.workMonth && mo < +base.slice(5)) y++; } }
    if (y && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) o.payDate = `${y}-${pad(mo)}-${pad(d)}`; }
  if (!o.workMonth && o.payMonth) { const [y, mo] = o.payMonth.split('-').map(Number); o.workMonth = mo === 1 ? `${y - 1}-12` : `${y}-${pad(mo - 1)}`; }
  if (!o.workMonth && o.payDate) { const [y, mo] = o.payDate.split('-').map(Number); o.workMonth = mo === 1 ? `${y - 1}-12` : `${y}-${pad(mo - 1)}`; o.workGuess = true; }
  return o;
}
const GENERIC = {
  name: '通用（依版面判讀）',
  detect: t => /支給|控除|給与|賞与|給料/.test(t.replace(/\s+/g, '')),
  parse(rows, text) {
    const T = tokens(rows), hs = headers(T), pairs = pairUp(T);
    const out = {kind: /賞与/.test(text.replace(/\s+/g, '')) ? '賞与' : '給与', company: companyOf(rows), workMonth: '', payDate: '', title: '', pay: {}, deduct: {}, attendance: {}, gross: 0, deduction: 0, net: 0, note: '', warn: []};
    Object.assign(out, datesOf(text));
    const hasHdr = hs.some(h => h.k === 'pay') && hs.some(h => h.k === 'ded');
    let n = 0;
    for (const {lb, v} of pairs) {
      const name = clean(lb.s); if (!name || META.test(name)) continue;
      const money = isMoneyStr(v.s), val = money ? num(v.s.replace(/[¥￥円]/g, '')) : v.s;
      if (GROSS.test(name) && money) { out.gross = val; continue; }
      if (DEDT.test(name) && money) { out.deduction = val; continue; }
      if (NETL.test(name) && money) { out.net = val; continue; }
      if (SUBT.test(name)) continue;
      let sec = section(lb, hs);
      if (!hasHdr || !sec) sec = ATTK.test(name) && !/手当/.test(name) ? 'att' : PAYK.test(name) && !/控除$/.test(name) ? 'pay' : DEDK.test(name) ? 'ded' : sec;
      if (!sec) continue;
      if (name === '計' || name === '合計') { if (money && sec === 'pay') out.gross = val; else if (money && sec === 'ded') out.deduction = val; continue; }
      if (sec === 'att' || !money) out.attendance[name] = String(v.s);
      else { (sec === 'pay' ? out.pay : out.deduct)[name] = val; n++; }
    }
    // 名稱沒被認出來的小計：拿掉它之後加總剛好等於合計 → 是小計
    for (const [obj, tot] of [[out.pay, out.gross], [out.deduct, out.deduction]]) {
      if (!tot) continue; const s = Object.values(obj).reduce((a, b) => a + b, 0); if (s === tot) continue;
      const k = Object.keys(obj).find(k => /計|額/.test(k) && s - obj[k] === tot); if (k) delete obj[k];
    }
    if (out.kind === '賞与') out.title = out.payDate ? `${out.payDate.slice(0, 4)}年${+out.payDate.slice(5, 7)}月 賞与` : '賞与';
    if (n < 2) out.fail = true;
    return out;
  }
};

/* ---- 源泉徴収票：國稅廳標準格式，照欄位名稱找正下方同一格的金額 ---- */
const GS_T = ['支払金額', '給与所得控除後の金額', '所得控除の額の合計額', '源泉徴収税額', '社会保険料等の金額', '生命保険料の控除額', '地震保険料の控除額', '住宅借入金等特別控除の額', '基礎控除の額'];
const GS_B = ['種別', '特定親族特別控除の額', '配偶者(特別)控除の額', '控除対象扶養親族の数', '所得金額調整控除額', '国民年金保険料等の金額', '旧長期損害保険料の金額', '配偶者の合計所得', '新生命保険料の金額', '旧生命保険料の金額', '介護医療保険料の金額', '新個人年金保険料の金額', '旧個人年金保険料の金額'];
function parseGensen(pagesItems) {
  const rows = toRows(pagesItems[0] || []); const text = rows.map(r => r.items.map(i => i.s).join(' ')).join('\n'); const TT = text.replace(/\s+/g, '');
  if (!TT) return {ok: false, reason: 'scan', text};
  if (!/源泉徴収票/.test(TT)) return {ok: false, reason: 'unknown', text};
  const found = [];
  for (const r of rows) {
    let str = ''; const map = [];
    for (const it of r.items) { const cw = it.w / Math.max(1, it.s.length); for (let i = 0; i < it.s.length; i++) { if (/\s/.test(it.s[i])) continue; str += it.s[i]; map.push({x: it.x + i * cw, w: cw, h: it.h || 10}); } }
    const fs = str.replace(/（/g, '(').replace(/）/g, ')');
    for (const lab of [...GS_T, ...GS_B]) { let k = -1; while ((k = fs.indexOf(lab, k + 1)) >= 0) { const a = map[k], b = map[k + lab.length - 1]; found.push({lab, y: r.y, x: a.x, xe: b.x + b.w, h: a.h, t: GS_T.includes(lab)}); } }
  }
  const T = tokens(rows), nums = T.flatMap(r => r.toks.filter(t => isMoneyStr(t.s) && /\d{2,}|,/.test(t.s)));
  const byRow = {}; for (const f of found) (byRow[Math.round(f.y)] = byRow[Math.round(f.y)] || []).push(f);
  const fields = {}, used = new Set();
  for (const L of Object.values(byRow).sort((a, b) => b[0].y - a[0].y)) {
    L.sort((a, b) => a.x - b.x); const y = L[0].y, h = L[0].h, lo = L[0].x - 20 * h, hi = L.at(-1).xe + 20 * h;
    const labs = L.map(f => ({...f, w: f.xe - f.x}));
    const below = [...new Set(nums.filter(t => !used.has(t) && t.y < y - 1 && y - t.y <= 6 * h && t.x >= lo && t.x <= hi).map(t => t.y))].sort((a, b) => b - a);
    if (below.length) { const vals = nums.filter(t => t.y === below[0] && !used.has(t) && t.x >= lo && t.x <= hi).sort((a, b) => a.x - b.x);
      // 每個數字屬於「欄位起點 < 數字右邊緣」的欄位中最右邊那個（金額靠右對齊，空格不會把數字推到隔壁欄）；同一欄只取第一個
      const got = new Set();
      for (const v of vals) { const f = labs.filter(l => l.x < v.x + v.w - 1).at(-1); if (!f || got.has(f)) continue; got.add(f); used.add(v);
        if (f.t && fields[f.lab] == null) fields[f.lab] = num(v.s.replace(/[¥￥円]/g, '')); } }
    for (const f of labs.filter(f => f.t && fields[f.lab] == null)) {   // 同一列右邊的數字（橫式欄位）
      const v = nums.filter(t => !used.has(t) && Math.abs(t.y - f.y) < 2 && t.x > f.xe && t.x - f.xe < 15 * h).sort((a, b) => a.x - b.x)[0];
      if (v) { used.add(v); fields[f.lab] = num(v.s.replace(/[¥￥円]/g, '')); } }
  }
  let year = ''; const m = TT.match(/(令和|平成|R)?(\d{1,4})年分/); if (m) { const y = +m[2]; year = String(m[1] === '平成' ? 1988 + y : y < 100 ? 2018 + y : y); }
  const pi = rows.findIndex(r => r.items.some(i => /支払者|支\s*払\s*者/.test(i.s)));
  const company = companyOf(pi >= 0 ? rows.slice(pi) : rows) || companyOf(rows);
  const warn = []; if (fields['支払金額'] == null) warn.push('沒找到「支払金額」');
  return {ok: Object.keys(fields).length > 0, reason: Object.keys(fields).length ? '' : 'unknown', data: {year, company, fields, warn}, text};
}

const PROFILES = [FREEE, GENERIC];   // 有專用讀法的格式放前面，其他都交給通用讀法

/* 主程式：pages = 各頁的 pdf.js textContent.items */
function parsePayslip(pagesItems) {
  const rows = toRows(pagesItems[0] || []); const text = rows.map(r => r.items.map(i => i.s).join(' ')).join('\n');
  if (!text.trim()) return {ok: false, reason: 'scan', text};
  if (/源泉徴収票/.test(text.replace(/\s+/g, ''))) return {ok: false, reason: 'gensen', text};
  const prof = PROFILES.find(p => p.detect(text));
  if (!prof) return {ok: false, reason: 'unknown', text};
  const d = prof.parse(rows, text); d.profile = prof.name;
  if (d.fail) return {ok: false, reason: 'unknown', text};
  const sp = Object.values(d.pay).reduce((s, v) => s + v, 0), sd = Object.values(d.deduct).reduce((s, v) => s + v, 0);
  if (!d.gross) d.gross = sp; if (!d.deduction) d.deduction = sd;
  if (sp !== d.gross) d.warn.push(`支給項目合計 ${sp.toLocaleString()} 和「計」${d.gross.toLocaleString()} 不同`);
  if (sd !== d.deduction) d.warn.push(`控除項目合計 ${sd.toLocaleString()} 和「計」${d.deduction.toLocaleString()} 不同`);
  if (d.net && d.gross - d.deduction !== d.net) d.warn.push(`總支給 − 控除 = ${(d.gross - d.deduction).toLocaleString()}，和實領 ${d.net.toLocaleString()} 不同`);
  return {ok: true, data: d, text};
}
const api = {parsePayslip, parseGensen, toRows, norm, payDay, holidays, PROFILES};
if (typeof module !== 'undefined') module.exports = api; else root.PayslipParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
