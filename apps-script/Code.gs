/**
 * Wen 記帳 — Google Apps Script 後端
 * 資料存在你自己的 Google 試算表「Wen 記帳 薪資與收支」；薪資單 PDF、匯入的 CSV 存在 Google Drive「Wen 記帳」資料夾。
 *
 * 第一次設定：
 *  1. 到 script.google.com 新增專案，把這個檔案的內容貼進 Code.gs。
 *  2. 上方選「setup」→ 執行 → 允許權限。執行紀錄會列出試算表網址和「密碼」。
 *  3. 部署 → 新增部署作業 → 類型「網頁應用程式」→ 執行身分「我」、存取權「所有人」→ 部署，複製網址。
 *  4. 在 App 輸入網址和密碼。
 * 沒有密碼的人打不開資料；密碼只存在你的裝置上。
 *
 * 自動備份（每月 1 日凌晨 3 點，存到 Drive「Wen 記帳／備份」，只留最新 12 份）：
 *  更新這個檔案後，上方選「setupBackup」→ 執行一次（會要求「管理觸發條件」的權限）。重複執行不會建出第二個。
 *
 * iPhone 捷徑送付款到「待記」（README「待記：iPhone 捷徑」）：
 *  上方選「setupShortcut」→ 執行一次，執行紀錄會印出「捷徑密鑰」（跟 App 的密碼分開，只放在捷徑裡）。
 *  捷徑用「取得 URL 的內容」POST JSON 到同一個網址：{key, action:'addPayment', amount, currency, store, method, source, raw, time}；
 *  每天提醒用 {key, action:'pendCount'}。
 */
const SHEETS = {
  rec: {name: '收支紀錄', head: ['UUID', '日期', '收支', '類別', '大類別', '金額', '幣別', '成員', '帳戶', '標籤', '備註', '每日家計簿最後更新']},
  slip: {name: '薪資單', head: ['ID', '種類', '公司', '勤務月', '支払日', '總支給', '社會保險', '所得税', '住民税', '其他扣除', '控除合計', '實領', 'PDF', '明細(JSON)']},
  meta: {name: '設定', head: ['key', 'value']},
  pend: {name: '待記', head: ['id', '時間', '金額', '幣別', '店名', '支付方式', '來源', '類型', '狀態', '原始文字']}
};

function setup() {
  const P = PropertiesService.getScriptProperties();
  let id = P.getProperty('SHEET_ID'), ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else { ss = SpreadsheetApp.create('Wen 記帳 薪資與收支'); P.setProperty('SHEET_ID', ss.getId()); }
  for (const k in SHEETS) sheet_(ss, k);
  const first = ss.getSheets()[0]; if (first.getName() === 'Sheet1' || first.getName() === '工作表1') { if (ss.getSheets().length > 1) ss.deleteSheet(first); }
  if (!P.getProperty('FOLDER_ID')) P.setProperty('FOLDER_ID', DriveApp.createFolder('Wen 記帳').getId());
  if (!P.getProperty('TOKEN')) P.setProperty('TOKEN', Utilities.getUuid().replace(/-/g, ''));
  Logger.log('試算表：' + ss.getUrl());
  Logger.log('密碼：' + P.getProperty('TOKEN'));
}

function doGet() { return out_({ok: true, app: 'Wen 記帳'}); }
function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const P = PropertiesService.getScriptProperties();
    if (SC_ACTIONS[req.action]) {   // iPhone 捷徑：只能用捷徑密鑰，而且只能做這兩件事
      if (!P.getProperty('SHORTCUT_KEY') || req.key !== P.getProperty('SHORTCUT_KEY')) return out_({ok: false, error: '捷徑密鑰不對'});
      const lock = LockService.getScriptLock(); lock.waitLock(30000);
      try { return out_(Object.assign({ok: true}, SC_ACTIONS[req.action](req))); }
      finally { lock.releaseLock(); }
    }
    if (!P.getProperty('TOKEN') || req.token !== P.getProperty('TOKEN')) return out_({ok: false, error: '密碼不對'});
    const lock = LockService.getScriptLock(); lock.waitLock(30000);
    try { return out_(Object.assign({ok: true}, ACTIONS[req.action] ? ACTIONS[req.action](req) : {ok: false, error: '不支援的動作 ' + req.action})); }
    finally { lock.releaseLock(); }
  } catch (err) { return out_({ok: false, error: String(err && err.message || err)}); }
}

const ACTIONS = {
  ping: () => ({}),
  load: () => {
    const ss = ss_(); const metaRow = rows_(sheet_(ss, 'meta')).find(r => r[0] === 'meta');
    if (!metaRow) return {meta: null};
    return {meta: JSON.parse(metaRow[1]), slips: rows_(sheet_(ss, 'slip')).map(slipFromRow_), recs: rows_(sheet_(ss, 'rec')).map(recFromRow_), pends: rows_(sheet_(ss, 'pend')).map(pendFromRow_)};
  },
  putPends: req => { upsert_(sheet_(ss_(), 'pend'), req.items.map(pendToRow_)); return {n: req.items.length}; },
  delPends: req => ({n: remove_(sheet_(ss_(), 'pend'), req.ids)}),
  putRecs: req => { upsert_(sheet_(ss_(), 'rec'), req.recs.map(recToRow_)); return {n: req.recs.length}; },
  delRecs: req => ({n: remove_(sheet_(ss_(), 'rec'), req.ids)}),
  putSlip: req => { upsert_(sheet_(ss_(), 'slip'), [slipToRow_(req.slip)]); return {}; },
  putSlips: req => { upsert_(sheet_(ss_(), 'slip'), req.slips.map(slipToRow_)); return {n: req.slips.length}; },
  delSlip: req => ({n: remove_(sheet_(ss_(), 'slip'), [req.id])}),
  putMeta: req => { upsert_(sheet_(ss_(), 'meta'), [['meta', JSON.stringify(req.meta)]]); return {}; },
  saveFile: req => {
    const P = PropertiesService.getScriptProperties(); const root = DriveApp.getFolderById(P.getProperty('FOLDER_ID'));
    const name = String(req.folder || '其他'); const it = root.getFoldersByName(name); const folder = it.hasNext() ? it.next() : root.createFolder(name);
    const blob = Utilities.newBlob(Utilities.base64Decode(req.base64), req.mime || 'application/octet-stream', req.name || 'file');
    const f = folder.createFile(blob); return {id: f.getId(), url: f.getUrl()};
  },
  backupNow: () => backup_()   // App「資料」頁的「立即備份到 Drive」
};

/* ---- 自動備份：跟 App「下載完整備份」同格式（app:'wen-kakeibo', v:1, meta, slips, recs＝packRec 陣列） ---- */
const BACKUP_KEEP = 12;
function backupMonthly() {
  const lock = LockService.getScriptLock(); lock.waitLock(60000);   // 跟 App 的寫入錯開
  try { const r = backup_(); Logger.log('已備份：' + r.name + '（收支 ' + r.recs + ' 筆、薪資單等 ' + r.slips + ' 筆；保留 ' + r.kept + ' 份）'); return r; }
  finally { lock.releaseLock(); }
}
function setupBackup() {
  const has = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'backupMonthly');
  if (has) { Logger.log('已經設定過每月自動備份，不再新增。'); return; }
  ScriptApp.newTrigger('backupMonthly').timeBased().onMonthDay(1).atHour(3).inTimezone('Asia/Tokyo').create();
  Logger.log('已設定：每月 1 日凌晨 3 點自動備份到 Drive「Wen 記帳／備份」。');
}
function backup_() {
  const ss = ss_(); const metaRow = rows_(sheet_(ss, 'meta')).find(r => r[0] === 'meta');
  const o = {app: 'wen-kakeibo', v: 1, at: new Date().toISOString(), meta: metaRow ? JSON.parse(metaRow[1]) : null,
    slips: rows_(sheet_(ss, 'slip')).map(slipFromRow_), recs: rows_(sheet_(ss, 'rec')).map(recFromRow_).map(packRec_), pends: rows_(sheet_(ss, 'pend')).map(pendFromRow_)};
  const folder = backupFolder_(), name = 'wen-kakeibo-backup-' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMdd') + '.json';
  const same = folder.getFilesByName(name); while (same.hasNext()) same.next().setTrashed(true);   // 同一天再備份：換成新的
  const f = folder.createFile(Utilities.newBlob(JSON.stringify(o), 'application/json', name));
  const files = []; const it = folder.getFiles();
  while (it.hasNext()) { const x = it.next(); if (/^wen-kakeibo-backup-\d{8}\.json$/.test(x.getName())) files.push(x); }
  files.sort((a, b) => a.getName() < b.getName() ? 1 : -1);   // 新的在前（檔名含日期）
  files.slice(BACKUP_KEEP).forEach(x => x.setTrashed(true));    // 較舊的移到垃圾桶
  return {name: name, id: f.getId(), kept: Math.min(files.length, BACKUP_KEEP), recs: o.recs.length, slips: o.slips.length};
}
function backupFolder_() {
  const root = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER_ID'));
  const it = root.getFoldersByName('備份'); return it.hasNext() ? it.next() : root.createFolder('備份');
}
function packRec_(r) { return [r.id, r.d, r.t, r.c, r.p, r.a, r.cur, r.m, r.ac, (r.tg || []).join('|'), r.memo, r.upd]; }

/* ---- 待記：iPhone 捷徑送來的付款（只收集，不記帳；記帳仍在每日家計簿） ----
 * 一筆＝{id, at:'yyyy-MM-dd HH:mm:ss', a:金額（空白＝null，App 顯示「待補」）, cur, shop, pm:支付方式, src:來源, ty:'支出'|'轉帳', st:'待記'|'已記'|'不用記', raw:原始文字}
 * 「可能重複」不存，App 每次依資料判斷（同支付方式、同金額、3 分鐘內），由你決定，不自動刪 */
function setupShortcut() {
  const P = PropertiesService.getScriptProperties();
  if (!P.getProperty('SHORTCUT_KEY')) P.setProperty('SHORTCUT_KEY', Utilities.getUuid().replace(/-/g, ''));
  sheet_(ss_(), 'pend');
  Logger.log('捷徑密鑰（只放在 iPhone 捷徑裡，不要貼到別的地方）：' + P.getProperty('SHORTCUT_KEY'));
}
function resetShortcutKey() {   // 捷徑密鑰外流時：換一組新的，舊的立刻失效（App 的密碼不受影響）
  PropertiesService.getScriptProperties().deleteProperty('SHORTCUT_KEY'); setupShortcut();
}
const SC_ACTIONS = {
  addPayment: req => {
    const ss = ss_(), metaRow = rows_(sheet_(ss, 'meta')).find(r => r[0] === 'meta'), meta = metaRow ? JSON.parse(metaRow[1]) : {};
    const p = normPayment_(req, meta.pendRules, new Date());
    sheet_(ss, 'pend').appendRow(pendToRow_(p));
    const miss = [p.a == null && '金額', !p.shop && '店名'].filter(Boolean);
    return {id: p.id, type: p.ty, fill: miss.length > 0,
      msg: (p.a == null ? '金額待補' : (p.cur === 'JPY' ? '¥' : p.cur + ' ') + Number(p.a).toLocaleString('ja-JP')) + ' ' + (p.shop || '') + (p.ty === '轉帳' ? '（轉帳）' : '') + (miss.length ? '｜' + miss.join('、') + '待補' : '')};
  },
  pendCount: () => {
    const L = rows_(sheet_(ss_(), 'pend')).map(pendFromRow_).filter(p => p.st === '待記');
    const today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd'), nToday = L.filter(p => p.at.slice(0, 10) === today).length;
    return {n: L.length, today: nToday, msg: L.length ? `還有 ${L.length} 筆待記（今天 ${nToday} 筆），打開每日家計簿記一下` : ''};
  }
};
// 轉帳規則：一行一條，空白分開的每個詞都要出現（詞裡用 | 分開＝其中一個就好）；比對店名＋原始文字＋支付方式，不分大小寫、全半形
const PEND_RULES = ['SU-PAY チャージ|儲值|入金', 'PayPay チャージ|儲值|入金', 'エポス|EPOS 引落|引き落とし|口座振替|振替|扣款'];
const normTxt_ = s => String(s == null ? '' : s).normalize('NFKC').toLowerCase().replace(/[\s\-‐・]/g, '');
function ruleHit_(rule, text) { const t = normTxt_(text), ws = String(rule || '').trim().split(/\s+/).filter(Boolean); return ws.length > 0 && ws.every(w => w.split('|').some(x => normTxt_(x) && t.includes(normTxt_(x)))); }
const PAYS_ = [['Epos', /epos|エポス/i], ['Revolut', /revolut/i], ['ゆうちょデビット', /ゆうちょ|郵便貯金|jp ?bank|yucho/i], ['PayPay', /paypay/i], ['SU-PAY', /su-?pay/i], ['現金', /現金|cash/i]];
function payMethod_(v) { const s = String(v == null ? '' : v).normalize('NFKC').trim(); const hit = PAYS_.find(([, rx]) => rx.test(s)); return hit ? hit[0] : s; }
// 金額：「¥1,234」「1,234円」「１２３４」都可以；空白時試著從原始文字找；找不到＝null（待補）
function payAmount_(v, raw) {
  const num = s => { const m = String(s).normalize('NFKC').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Math.abs(+m[0]) : null; };
  if (v != null && String(v).trim() !== '') { const n = typeof v === 'number' ? Math.abs(v) : num(v); if (n != null && isFinite(n)) return n; }
  const r = String(raw || '').normalize('NFKC').match(/[¥￥]\s*([\d,]+(\.\d+)?)|([\d,]+(\.\d+)?)\s*円/);
  return r ? num(r[1] || r[3]) : null;
}
function payCur_(cur, amount) {
  const c = String(cur || '').normalize('NFKC').trim().toUpperCase(), a = String(amount == null ? '' : amount);
  if (/^[A-Z]{3}$/.test(c)) return c;
  if (/NT\$/.test(a)) return 'TWD'; if (/US\$|\$/.test(a)) return 'USD'; if (/€/.test(a)) return 'EUR';
  return 'JPY';
}
// 時間：建議捷徑用「yyyy-MM-dd HH:mm:ss」；也接受「2026/12/29 21:05」「2026年12月29日 21:05」、ISO（含時區）；沒有就用收到的時間
function payTime_(v, now) {
  const s = String(v == null ? '' : v).normalize('NFKC').trim(), P = n => ('0' + n).slice(-2);
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s) && !isNaN(new Date(s))) return Utilities.formatDate(new Date(s), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss');
  const m = s.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D+?(?:(午後|PM)\s*)?(\d{1,2}):(\d{2})(?::(\d{2}))?/i);
  if (m) { let h = +m[5]; if (m[4] && h < 12) h += 12; return `${m[1]}-${P(m[2])}-${P(m[3])} ${P(h)}:${m[6]}:${m[7] || '00'}`; }
  return Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss');
}
function normPayment_(req, rules, now) {
  const raw = String(req.raw == null ? '' : req.raw).slice(0, 2000), shop = String(req.store == null ? '' : req.store).trim().slice(0, 200), pm = payMethod_(req.method);
  const text = [shop, raw, pm].join(' '), R = Array.isArray(rules) && rules.length ? rules : PEND_RULES;
  const ty = req.type === '轉帳' || req.type === '支出' ? req.type : (R.some(r => ruleHit_(r, text)) ? '轉帳' : '支出');
  return {id: Utilities.getUuid().toUpperCase(), at: payTime_(req.time, now), a: payAmount_(req.amount, raw), cur: payCur_(req.currency, req.amount), shop, pm,
    src: String(req.source || '捷徑').slice(0, 40), ty, st: '待記', raw};
}
function pendToRow_(p) { return [p.id, txt_(p.at), p.a == null || p.a === '' ? '' : +p.a, p.cur || 'JPY', txt_(p.shop), txt_(p.pm), txt_(p.src), p.ty || '支出', p.st || '待記', txt_(p.raw)]; }
function pendFromRow_(x) { const a = x[2] === '' || x[2] == null ? null : +x[2];
  return {id: str_(x[0]), at: str_(x[1]), a: a == null || isNaN(a) ? null : a, cur: str_(x[3]) || 'JPY', shop: str_(x[4]), pm: str_(x[5]), src: str_(x[6]), ty: str_(x[7]) || '支出', st: str_(x[8]) || '待記', raw: str_(x[9])}; }

/* ---- 試算表工具 ---- */
function ss_() { const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID'); if (!id) throw new Error('還沒執行 setup'); return SpreadsheetApp.openById(id); }
function sheet_(ss, key) {
  const def = SHEETS[key]; let sh = ss.getSheetByName(def.name);
  if (!sh) { sh = ss.insertSheet(def.name); sh.getRange(1, 1, 1, def.head.length).setValues([def.head]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function rows_(sh) { const n = sh.getLastRow() - 1; if (n < 1) return []; return sh.getRange(2, 1, n, sh.getLastColumn()).getValues().map(r => r.map(v => v instanceof Date ? Utilities.formatDate(v, 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss') : v)); }
/* 依第一欄的 ID 更新或新增；整張表一次寫回（幾千列也只要一兩秒） */
function upsert_(sh, newRows) {
  if (!newRows.length) return;
  const cur = rows_(sh); const idx = {}; cur.forEach((r, i) => idx[String(r[0])] = i);
  for (const r of newRows) { const i = idx[String(r[0])]; if (i == null) { idx[String(r[0])] = cur.length; cur.push(r); } else cur[i] = r; }
  write_(sh, cur);
}
function remove_(sh, ids) { const set = {}; ids.forEach(i => set[String(i)] = 1); const cur = rows_(sh); const keep = cur.filter(r => !set[String(r[0])]); if (keep.length !== cur.length) write_(sh, keep, cur.length); return cur.length - keep.length; }
function write_(sh, rows, oldLen) {
  const w = sh.getLastColumn() || rows[0]?.length || 1; const n = Math.max(oldLen || 0, sh.getLastRow() - 1);
  if (n > 0) sh.getRange(2, 1, n, w).clearContent();
  if (rows.length) { const width = Math.max(...rows.map(r => r.length)); sh.getRange(2, 1, rows.length, width).setValues(rows.map(r => { const a = r.slice(); while (a.length < width) a.push(''); return a; })); }
}
/* 日期、文字一律用文字格式寫入（開頭加 '），避免試算表自動轉成日期或數字 */
const txt_ = v => "'" + String(v == null ? '' : v);
const str_ = v => String(v == null ? '' : v).replace(/^'/, '');
function recToRow_(r) { return [r.id, txt_(r.d), r.t ? '收' : '支', txt_(r.c), txt_(r.p), +r.a, r.cur, txt_(r.m), txt_(r.ac), txt_((r.tg || []).join('|')), txt_(r.memo), txt_(r.upd)]; }
function recFromRow_(x) { return {id: str_(x[0]), d: str_(x[1]), t: x[2] === '收' ? 1 : 0, c: str_(x[3]), p: str_(x[4]), a: +x[5], cur: str_(x[6]) || 'JPY', m: str_(x[7]), ac: str_(x[8]), tg: str_(x[9]) ? str_(x[9]).split('|') : [], memo: str_(x[10]), upd: str_(x[11])}; }
const SOCIAL_ = /健康保険|厚生年金|雇用保険|介護保険|子ども|子育て|子供/, ITAX_ = /所得税|年末調整/, RTAX_ = /住民税|地方税/;
function slipToRow_(p) {
  const o = {s: 0, i: 0, r: 0, x: 0}; Object.keys(p.deduct || {}).forEach(k => { const v = +p.deduct[k] || 0; if (SOCIAL_.test(k)) o.s += v; else if (ITAX_.test(k)) o.i += v; else if (RTAX_.test(k)) o.r += v; else o.x += v; });
  return [p.id, p.kind, txt_(p.company), txt_(p.workMonth || p.year || ''), txt_(p.payDate || ''), +p.gross || 0, o.s, o.i, o.r, o.x, +p.deduction || 0, +p.net || 0, txt_(p.pdf || ''), JSON.stringify(p)];
}
function slipFromRow_(x) { return JSON.parse(str_(x[13])); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
