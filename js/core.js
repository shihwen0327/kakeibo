/* Wen 記帳 — 核心：工具、資料、CSV 匯入、儲存（Claude／Google 試算表／這台裝置） */
'use strict';
const W = window.W = {};
{
const pad = n => String(n).padStart(2, '0');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const ds = d => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
const dd = s => new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), 12);
const addD = (s, n) => { const d = dd(s); d.setDate(d.getDate() + n); return ds(d); };
const today = () => ds(new Date());
const wd = s => '日一二三四五六'[dd(s).getDay()];
const md = s => `${+s.slice(4, 6)}月${+s.slice(6, 8)}日`;
const ymd = s => `${s.slice(0, 4)}/${+s.slice(4, 6)}/${+s.slice(6, 8)}`;
const reiwa = y => y >= 2019 ? `令和${y - 2018}年` : `平成${y - 1988}年`;
const yen = n => Math.round(n).toLocaleString('ja-JP');
const amt = (n, cur = 'JPY') => cur === 'USD' ? (+n).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}) : Math.round(n).toLocaleString('ja-JP');
const CURSYM = {JPY: '¥', TWD: 'NT$', USD: 'US$'};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).toUpperCase();
const clone = o => JSON.parse(JSON.stringify(o));
const sleep = ms => new Promise(r => setTimeout(r, ms));
Object.assign(W, {pad, esc, ds, dd, addD, today, wd, md, ymd, reiwa, yen, amt, CURSYM, uid, clone, sleep});

const S = W.S = {meta: null, ps: {}, months: {}, recs: [], pend: {}, offline: ''};   // pend：待記（iPhone 捷徑送來的付款），id → 一筆
const newMeta = () => ({v: 4, seedPs: 3, purge20261110: true, imports: [], settings: {monthStart: 1}});
W.newMeta = newMeta;

/* ================= 儲存後端 =================
 * claude：Claude 的 artifact 資料庫（在 Claude 裡測試用）
 * gas   ：Google Apps Script＋Google 試算表（獨立版，放 GitHub Pages）
 * local ：只存這台裝置的瀏覽器 */
const GASKEY = 'wen_gas', LS = 'wenkakeibo4';
function docBackend(kind, db, uidv) {
  const col = () => db.collection('data/users/' + uidv);
  const write = async (key, body) => {
    if (kind === 'claude') { try { await col().doc(key).set(body); } catch (e) { if (e && e.code === 'unavailable') { await sleep(700); await col().doc(key).set(body); } else throw e; } }
    else { const all = JSON.parse(localStorage.getItem(LS) || '{}'); all[key] = body; localStorage.setItem(LS, JSON.stringify(all)); }
  };
  const Q = {};
  const bodyOf = k => k === 'meta' ? S.meta : k === 'ps' ? {slips: S.ps} : k === 'pd' ? {items: S.pend} : (S.months[k.slice(1)] || {r: {}});
  const persist = k => { const q = Q[k] || (Q[k] = {running: false, dirty: false}); q.dirty = true; if (!q.running) run(k); };
  async function run(k) { const q = Q[k]; q.running = true; while (q.dirty) { q.dirty = false; try { await write(k, clone(bodyOf(k))); } catch (e) { W.toast?.(e && e.code === 'quota_exceeded' ? '空間已滿，無法儲存' : '儲存失敗，請稍後再試'); break; } } q.running = false; }
  return {kind,
    async load() {
      let all = {};
      if (kind === 'claude') { const snap = await Promise.race([col().get(), sleep(15000).then(() => { throw new Error('連不到 Claude 的資料庫'); })]); for (const d of snap.docs) all[d.id] = clone(d.data()); }
      else all = JSON.parse(localStorage.getItem(LS) || '{}');
      if (!all.meta) return null;
      const recs = []; for (const k in all) if (/^r\d{6}$/.test(k)) for (const id in all[k].r) recs.push(all[k].r[id]);
      return {meta: all.meta, slips: Object.values((all.ps && all.ps.slips) || {}), recs, pends: Object.values((all.pd && all.pd.items) || {})};
    },
    putRecs(recs, oldKeys) { const ks = new Set(oldKeys || []); recs.forEach(r => ks.add('r' + r.d.slice(0, 6))); ks.forEach(persist); },
    delRecs(keys) { new Set(keys).forEach(persist); },
    putSlip() { persist('ps'); }, delSlip() { persist('ps'); }, putMeta() { persist('meta'); },
    putPends() { persist('pd'); }, delPends() { persist('pd'); },
    async seedAll(recKeys, prog) { const ks = [...recKeys]; let i = 0; await write('ps', {slips: S.ps}); await write('pd', {items: S.pend}); for (const k of ks) { await write('r' + k, S.months[k]); prog(++i, ks.length); } await write('meta', S.meta); },
    async flush() { for (let i = 0; i < 600; i++) { if (!Object.values(Q).some(q => q.running || q.dirty)) return; await sleep(100); } },
    busy: () => Object.values(Q).some(q => q.running || q.dirty),
    ready: Promise.resolve(), apply: d => d, pending: () => [], sending: () => false, fails: () => 0, lastErr: () => '', nextAt: () => 0, retry() {}, tick() {}
  };
}
/* Google 試算表後端：每個寫入動作先放進「待送清單」（outbox，存在這台裝置的 IndexedDB），送成功才拿掉。
 * 送失敗就留著，之後重送（開 App、恢復網路、回到前景、每 60 秒；失敗後退避 1、2、5、10 分鐘）。
 * 動作都是 upsert／依 id 刪除，重送幾次結果都一樣。背景同步拿到伺服器資料後，會先把還沒送出的動作套上去再顯示（W.refresh）。 */
const BACKOFF = [1, 2, 5, 10];
function gasBackend(cfg) {
  const okey = 'outbox:' + cfg.url; let box = [], sending = false, fails = 0, nextAt = 0, muts = 0, lastErr = '', idbOk = true, saving = Promise.resolve();
  const waiters = new Map();   // saveFile 的呼叫端在等檔案 id
  const call = async (action, payload = {}) => {
    const res = await fetch(cfg.url, {method: 'POST', body: JSON.stringify({token: cfg.token, action, ...payload})});
    if (!res.ok) throw new Error('伺服器回應 ' + res.status); const j = await res.json(); if (!j.ok) throw new Error(j.error || '伺服器錯誤'); return j;
  };
  const persist = () => { const v = box.slice(); saving = W.Snap.set(okey, v).then(() => { idbOk = true; }, () => { idbOk = false; }); return saving; };
  const changed = () => { try { W.outboxChanged && W.outboxChanged(); } catch (e) {} };
  const add = (action, payload, extra = {}) => {
    muts++; const it = {id: uid(), action, payload: clone(payload), at: Date.now(), ...extra};
    if (action === 'putMeta') box = box.filter((x, i) => x.action !== 'putMeta' || (sending && i === 0));   // 設定是整份覆蓋：只留最新一份
    box.push(it); persist(); W.snapSave(); changed(); pump(); return it;
  };
  // 檔案送出後拿到真正的 id：把資料裡暫用的 pending: 參照換掉，再存一次
  const fileSaved = (it, j) => { const ref = 'pending:' + it.id, real = 'gd:' + j.id;
    for (const x of box) if (x.action === 'putSlip' && x.payload.slip && x.payload.slip.pdf === ref) x.payload.slip.pdf = real;
    for (const p of Object.values(S.ps)) if (p.pdf === ref) { p.pdf = real; add('putSlip', {slip: p}); }
    if (S.meta && (S.meta.imports || []).some(x => x.csv === ref)) { S.meta.imports.forEach(x => { if (x.csv === ref) x.csv = real; }); add('putMeta', {meta: S.meta}); }
    const w = waiters.get(it.id); if (w) { waiters.delete(it.id); w(real); } };
  async function pump(force) {
    if (sending || !box.length || (!force && Date.now() < nextAt)) return;
    sending = true; changed();
    try {
      while (box.length) { const it = box[0]; let j;
        try { j = await call(it.action, it.payload); }
        catch (e) { fails++; lastErr = e.message || String(e); nextAt = Date.now() + BACKOFF[Math.min(fails, BACKOFF.length) - 1] * 60e3; break; }
        fails = 0; nextAt = 0; lastErr = '';
        if (box[0] === it) box.shift(); else box = box.filter(x => x !== it);
        if (it.action === 'saveFile') fileSaved(it, j);
        await persist(); changed(); }
    } finally { sending = false;
      for (const [id, w] of waiters) { waiters.delete(id); w('pending:' + id); }   // 這次沒送成：先用暫用參照，送出後會自動換成真正的
      changed(); }
  }
  // 把還沒送出的動作套到伺服器資料上（順序照送出順序）
  const apply = d => { d.recs = d.recs || []; d.slips = d.slips || []; d.pends = d.pends || [];
    for (const it of box) { const P = it.payload;
      if (it.action === 'putPends') { const m = new Map(d.pends.map((p, i) => [p.id, i])); for (const p of P.items) { const i = m.get(p.id); if (i == null) { m.set(p.id, d.pends.length); d.pends.push(clone(p)); } else d.pends[i] = clone(p); } }
      else if (it.action === 'delPends') { const x = new Set(P.ids); d.pends = d.pends.filter(p => !x.has(p.id)); }
      if (it.action === 'putRecs') { const m = new Map(d.recs.map((r, i) => [r.id, i])); for (const r of P.recs) { const i = m.get(r.id); if (i == null) { m.set(r.id, d.recs.length); d.recs.push(clone(r)); } else d.recs[i] = clone(r); } }
      else if (it.action === 'delRecs') { const x = new Set(P.ids); d.recs = d.recs.filter(r => !x.has(r.id)); }
      else if (it.action === 'putSlip') { const i = d.slips.findIndex(p => p.id === P.slip.id); if (i < 0) d.slips.push(clone(P.slip)); else d.slips[i] = clone(P.slip); }
      else if (it.action === 'delSlip') d.slips = d.slips.filter(p => p.id !== P.id);
      else if (it.action === 'putMeta') d.meta = clone(P.meta); }
    return d; };
  const chunks = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
  const ready = W.Snap.get(okey).then(v => { if (Array.isArray(v) && v.length) { const ids = new Set(box.map(x => x.id)); box = v.filter(x => !ids.has(x.id)).concat(box); changed(); } });
  return {kind: 'gas', call, ready, apply,
    async load() { const j = await call('load'); if (!j.meta) return null; return {meta: j.meta, slips: j.slips, recs: j.recs, pends: j.pends || []}; },
    putRecs(recs) { for (const c of chunks(recs, 800)) add('putRecs', {recs: c}); },
    delRecs(keys, ids) { for (const c of chunks(ids, 2000)) add('delRecs', {ids: c}); },
    putSlip(p) { add('putSlip', {slip: p}); }, delSlip(id) { add('delSlip', {id}); }, putMeta() { add('putMeta', {meta: S.meta}); },
    putPends(items) { add('putPends', {items}); }, delPends(ids) { add('delPends', {ids}); },
    async seedAll(recKeys, prog) { const recs = S.recs; const cs = chunks(recs, 800); let i = 0; const n = cs.length + 2;
      await call('putSlips', {slips: Object.values(S.ps)}); prog(++i, n); for (const c of cs) { await call('putRecs', {recs: c}); prog(++i, n); }
      const pd = Object.values(S.pend); if (pd.length) await call('putPends', {items: pd}); await call('putMeta', {meta: S.meta}); prog(++i, n); W.snapSave(); },
    async saveFile(blob, name, folder) { const b64 = await new Promise((ok, ng) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = ng; fr.readAsDataURL(blob); });
      return new Promise(ok => { const it = add('saveFile', {name, folder, mime: blob.type || 'application/octet-stream', base64: b64}, {label: name}); waiters.set(it.id, ok); if (!sending && Date.now() < nextAt) pump(true); }); },
    async flush() { await saving; while (sending) await sleep(100); if (box.length && !fails) { await pump(); while (sending) await sleep(100); } },
    busy: () => !idbOk && box.length > 0,   // 待送清單有存進這台裝置就不怕關掉
    muts: () => muts, key: 'snap:' + cfg.url,
    pending: () => box.slice(), sending: () => sending, fails: () => fails, lastErr: () => lastErr, nextAt: () => nextAt,
    retry() { nextAt = 0; return pump(true); }, tick() { return pump(); }
  };
}
const Store = W.Store = {mode: 'local', be: null, assets: null, dl: null, inClaude: false,
  gasCfg() { try { return JSON.parse(localStorage.getItem(GASKEY) || 'null'); } catch (e) { return null; } },
  setGas(cfg) { if (cfg) { localStorage.setItem(GASKEY, JSON.stringify(cfg)); localStorage.removeItem(LS + ':local'); } else localStorage.removeItem(GASKEY); },
  async init() {
    if (window.claude && claude.use) {
      this.inClaude = true;
      try { const [db, u] = await Promise.all([claude.use('db'), claude.use('user')]); const id = u ? await u.id() : null;
        claude.use('assets').then(a => this.assets = a).catch(() => {}); claude.use('downloads').then(d => this.dl = d).catch(() => {});
        if (db && id) { this.mode = 'claude'; this.be = docBackend('claude', db, id); return; } } catch (e) {}
    }
    const g = this.gasCfg(); if (g && g.url) { this.mode = 'gas'; this.be = gasBackend(g); return; }
    let loc = null; try { loc = localStorage.getItem(LS + ':local') || localStorage.getItem(LS); } catch (e) {}
    this.mode = this.inClaude || loc ? 'local' : 'setup'; this.be = docBackend('local');
  },
  useLocal() { try { localStorage.setItem(LS + ':local', '1'); } catch (e) {} this.mode = 'local'; this.be = docBackend('local'); },
  label() { return {claude: 'Claude（測試用）', gas: 'Google 試算表', local: '這台裝置的瀏覽器'}[this.mode] || ''; }
};

/* 檔案（薪資單 PDF、匯入的 CSV）：Claude 版存 artifact，獨立版存 Google Drive */
W.uploadFile = async (blob, name, folder) => {
  if (Store.mode === 'gas') return Store.be.saveFile(blob, name, folder);
  if (Store.mode === 'claude' && Store.assets) { const r = await Store.assets.upload(blob, {type: blob.type || 'application/pdf'}); return r.id; }
  return null;
};
W.fileReady = ref => !!ref && !String(ref).startsWith('pending:');   // pending:＝還在待送清單裡、沒有上傳完的檔案
W.fileUrl = ref => !W.fileReady(ref) ? '' : String(ref).startsWith('gd:') ? 'https://drive.google.com/file/d/' + encodeURIComponent(ref.slice(3)) + '/view' : '/_blob/' + ref;
W.canFiles = () => Store.mode === 'gas' || (Store.mode === 'claude' && !!Store.assets);
/* iPhone App（Capacitor）裡：WebView 不支援 <a download>，改成先寫到 App 的暫存資料夾，再開分享面板（可以「儲存到檔案」、AirDrop、傳訊息） */
W.native = () => !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
let capFS = null, capShare = null;
const nativeSave = async (name, text) => {
  capFS = capFS || Capacitor.registerPlugin('Filesystem'); capShare = capShare || Capacitor.registerPlugin('Share');
  const {uri} = await capFS.writeFile({path: name, data: text, directory: 'CACHE', encoding: 'utf8'});
  try { await capShare.share({title: name, files: [uri]}); } catch (e) { if (!/cancel/i.test(String(e && (e.message || e)))) throw e; }
};
W.download = async (name, text, type = 'text/csv') => {
  if (W.native()) { try { await nativeSave(name, text); } catch (e) { W.toast('沒有存到：' + (e.message || e)); } return; }
  if (Store.dl) { try { await Store.dl.save({filename: name, data: text}); } catch (e) { if (e && e.code !== 'cancelled') W.toast('沒有下載'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
};

/* ================= 資料 ================= */
function setData(d) {
  S.meta = d.meta; S.meta.settings = {monthStart: 1, ...(S.meta.settings || {})}; S.meta.imports = S.meta.imports || [];
  S.ps = {}; for (const p of d.slips || []) S.ps[p.id] = p;
  S.months = {}; for (const r of d.recs || []) { const k = r.d.slice(0, 6); (S.months[k] || (S.months[k] = {r: {}})).r[r.id] = r; }
  S.pend = {}; for (const p of d.pends || []) S.pend[p.id] = p;
  rebuild();
}
function rebuild() { const out = []; for (const k in S.months) for (const id in S.months[k].r) out.push(S.months[k].r[id]); out.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : (a.upd < b.upd ? 1 : -1)); S.recs = out; }
const ms = () => S.meta.settings.monthStart || 1;
function monthKey(d) { let y = +d.slice(0, 4), m = +d.slice(4, 6); if (+d.slice(6, 8) < ms()) { m--; if (!m) { m = 12; y--; } } return `${y}${pad(m)}`; }
function monthRange(k) { const y = +k.slice(0, 4), m = +k.slice(4, 6); const a = `${k}${pad(ms())}`; let ny = y, nm = m + 1; if (nm > 12) { nm = 1; ny++; } return [a, addD(`${ny}${pad(nm)}${pad(ms())}`, -1)]; }
const shiftKey = (k, n) => { const t = +k.slice(0, 4) * 12 + +k.slice(4, 6) - 1 + n; return `${Math.floor(t / 12)}${pad(t % 12 + 1)}`; };
Object.assign(W, {setData, rebuild, monthKey, monthRange, shiftKey});
W.saveMeta = () => Store.be.putMeta();
W.putSlip = p => { S.ps[p.id] = p; Store.be.putSlip(p); };
W.delSlip = id => { delete S.ps[id]; Store.be.delSlip(id); };
W.flush = () => Store.be.flush();

/* ---- 開啟加速：上次的資料在這台裝置留一份（IndexedDB），下次打開先直接顯示，再在背景跟 Google 試算表同步 ---- */
const Snap = W.Snap = (() => {
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((ok, ng) => { const r = indexedDB.open('wen-kakeibo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); }));
  const tx = async (mode, f) => { const d = await db(); return new Promise((ok, ng) => { const t = d.transaction('kv', mode), r = f(t.objectStore('kv'));
    t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => ng(t.error); }); };
  const timeout = (pr, ms) => Promise.race([pr, new Promise(ok => setTimeout(() => ok(null), ms))]);
  return {
    get: key => timeout(tx('readonly', st => st.get(key)).catch(() => null), 1500),   // 讀不到（私密模式、IndexedDB 卡住）就當沒有，照原本從網路載入
    put: (key, v) => tx('readwrite', st => st.put(v, key)).catch(() => {}),
    set: (key, v) => tx('readwrite', st => st.put(v, key)),   // 失敗會丟錯（待送清單要知道有沒有存進去）
    del: key => tx('readwrite', st => st.delete(key)).catch(() => {})
  };
})();
let snapT = 0;
W.snapData = () => ({meta: S.meta, slips: Object.values(S.ps), recs: S.recs, pends: Object.values(S.pend)});
W.snapSave = (now) => { const k = Store.be && Store.be.key; if (!k || !S.meta) return; clearTimeout(snapT);
  const save = () => Snap.put(k, {...W.snapData(), at: Date.now()}); if (now) return save(); snapT = setTimeout(save, 800); };

/* ---- CSV ---- */
function parseCsv(text) {
  text = text.replace(/^﻿/, ''); const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x !== '')) rows.push(row); row = []; } else f += c; }
  row.push(f); if (row.some(x => x !== '')) rows.push(row); return rows;
}
const NEED = ['日期', '類別', '金額', '幣別', '帳戶', '收支區分', 'UUID'];
function csvToRecords(text) {
  const rows = parseCsv(text); if (!rows.length) throw new Error('檔案是空的');
  const h = rows[0].map(x => x.trim()); const miss = NEED.filter(k => !h.includes(k)); if (miss.length) throw new Error('不是每日家計簿匯出的 CSV（缺少欄位：' + miss.join('、') + '）');
  const ix = k => h.indexOf(k); const out = [], bad = [];
  rows.slice(1).forEach((r, i) => { const g = k => ix(k) >= 0 ? String(r[ix(k)] ?? '').trim() : '';
    const d = g('日期').replace(/\D/g, ''), a = parseFloat(g('金額').replace(/,/g, '')), id = g('UUID');
    if (d.length !== 8 || !isFinite(a) || !id) { bad.push(i + 2); return; }
    out.push({id, d, t: g('收支區分') === '收' ? 1 : 0, c: g('類別'), p: g('大類別'), a, cur: g('幣別') || 'JPY', m: g('成員'), ac: g('帳戶'), tg: g('標籤') ? g('標籤').split('|').map(x => x.trim()).filter(Boolean) : [], memo: g('備註'), upd: g('上次更新')}); });
  return {recs: out, bad};
}
const FIELDS = ['d', 't', 'c', 'p', 'a', 'cur', 'm', 'ac', 'tg', 'memo', 'upd'];
const same = (x, y) => FIELDS.every(k => JSON.stringify(x[k]) === JSON.stringify(y[k]));
function findRec(id) { for (const k in S.months) if (S.months[k].r[id]) return [k, S.months[k].r[id]]; return [null, null]; }
function planImport(recs) {
  const ids = new Set(recs.map(r => r.id)); let lo = '99999999', hi = '00000000'; for (const r of recs) { if (r.d < lo) lo = r.d; if (r.d > hi) hi = r.d; }
  const add = [], upd = [], keep = [];
  for (const r of recs) { const [, o] = findRec(r.id); if (!o) add.push(r); else if (!same(o, r)) upd.push({old: o, rec: r}); else keep.push(r); }
  const gone = S.recs.filter(r => r.d >= lo && r.d <= hi && !ids.has(r.id));
  return {add, upd, keep, gone, lo, hi, total: recs.length};
}
function applyImport(plan, delGone) {
  const oldKeys = [], put = [];
  const place = r => { const [k] = findRec(r.id); const nk = r.d.slice(0, 6); if (k && k !== nk) { delete S.months[k].r[r.id]; oldKeys.push('r' + k); } (S.months[nk] || (S.months[nk] = {r: {}})).r[r.id] = r; put.push(r); };
  plan.add.forEach(place); plan.upd.forEach(x => place(x.rec));
  const delKeys = [], delIds = [];
  if (delGone) for (const r of plan.gone) { const [k] = findRec(r.id); if (k) { delete S.months[k].r[r.id]; delKeys.push('r' + k); delIds.push(r.id); } }
  rebuild();
  if (put.length) Store.be.putRecs(put, oldKeys); if (delIds.length) Store.be.delRecs(delKeys, delIds);
}
Object.assign(W, {parseCsv, csvToRecords, planImport, applyImport, findRec});

/* ---- 薪資 ---- */
const SOCIAL = /健康保険|厚生年金|雇用保険|介護保険|子ども|子育て|子供/, ITAX = /所得税|年末調整/, RTAX = /住民税|地方税/;
function split(p) { const o = {social: 0, itax: 0, rtax: 0, other: 0}; for (const [k, v] of Object.entries(p.deduct || {})) { const n = +v || 0; if (SOCIAL.test(k)) o.social += n; else if (ITAX.test(k)) o.itax += n; else if (RTAX.test(k)) o.rtax += n; else o.other += n; } return o; }
const slips = () => Object.values(S.ps).filter(p => p.kind === '給与' || p.kind === '賞与' || p.kind === '未払い賃金').sort((a, b) => a.payDate < b.payDate ? -1 : 1);
const gensen = () => Object.values(S.ps).filter(p => p.kind === '源泉徴収票');
function checkSlip(p) { const w = []; const sp = Object.values(p.pay || {}).reduce((s, v) => s + (+v || 0), 0), sd = Object.values(p.deduct || {}).reduce((s, v) => s + (+v || 0), 0);
  if (sp !== +p.gross) w.push(`支給項目合計 ${yen(sp)} ≠ 總支給 ${yen(p.gross)}`); if (sd !== +p.deduction) w.push(`扣除項目合計 ${yen(sd)} ≠ 扣除合計 ${yen(p.deduction)}`);
  if (+p.gross - +p.deduction !== +p.net) w.push(`總支給 − 扣除 = ${yen(p.gross - p.deduction)}，和實領 ${yen(p.net)} 不同`); return w; }
const SELFSOC = W.SELFSOC = ['国民年金', '国民健康保険'];
// 公司名稱寬鬆比對：去掉括號內文字、株式会社／有限会社／合同会社、空白後相同，或一方包含另一方
const coKey = s => String(s || '').normalize('NFKC').replace(/\([^)]*\)/g, '').replace(/株式会社|有限会社|合同会社/g, '').replace(/\s+/g, '');
const sameCo = W.sameCo = (a, b) => { const x = coKey(a), y = coKey(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };
const jumin = () => Object.values(S.ps).filter(p => p.kind === '住民税').sort((a, b) => a.payDate < b.payDate ? -1 : 1);
const isTax = k => ITAX.test(k) || RTAX.test(k), isSocial = k => SOCIAL.test(k), isHP = k => /健康保険|厚生年金/.test(k);
Object.assign(W, {split, slips, gensen, jumin, checkSlip, isTax, isSocial, isHP});

/* ---- 稅金試算（所得税＝曆年；住民税＝年度 6 月〜翌年 5 月，依前一年收入） ---- */
const NONTAX = /非課税/, SHUKU = /宿直|日直/;
// 課税対象の支給額：扣掉名稱有「非課税」的項目，以及宿日直手当的非課税部分（每晚 4,000 円以內，所得税基本通達 28-1；晚數看勤怠的「宿直」「日直」）
function nontaxOf(p) {
  let n = 0; const pay = p.pay || {}, at = p.attendance || {};
  for (const [k, v] of Object.entries(pay)) if (NONTAX.test(k)) n += +v || 0;
  const sh = Object.entries(pay).filter(([k]) => SHUKU.test(k) && !NONTAX.test(k)).reduce((a, [, v]) => a + (+v || 0), 0);
  const nights = Object.entries(at).filter(([k]) => SHUKU.test(k)).reduce((a, [, v]) => a + (parseFloat(v) || 0), 0);
  if (sh > 0 && nights > 0) n += Math.min(sh, nights * 4000);
  return n;
}
const taxableOf = p => +p.gross - nontaxOf(p);
W.nontaxOf = nontaxOf; W.taxable = taxableOf;
// 給与所得控除後の金額（簡易表的 4,000 円單位）；y＝所得年
function kyuyoShotoku(x, y) {
  const mn = y <= 2024 ? 550000 : y === 2025 ? 650000 : 740000;
  if (x < 1628000 + (y >= 2025 ? 272000 : 0)) return Math.max(0, x - mn);
  if (x < 6600000) { const a = Math.floor(x / 4000) * 4000; return x <= 1800000 ? Math.floor(a * 0.6 + 100000) : x <= 3600000 ? Math.floor(a * 0.7 - 80000) : Math.floor(a * 0.8 - 440000); }
  if (x <= 8500000) return Math.floor(x * 0.9 - 1100000);
  return x - 1950000;
}
function kisoShotoku(y, g) {   // 所得税的基礎控除（國稅廳：令和7年度・令和8年度改正）
  if (y <= 2024) return g <= 24000000 ? 480000 : 0;
  if (y === 2025) return g <= 1320000 ? 950000 : g <= 3360000 ? 880000 : g <= 4890000 ? 680000 : g <= 6550000 ? 630000 : g <= 23500000 ? 580000 : 480000;
  return g <= 4890000 ? 1040000 : g <= 6550000 ? 670000 : g <= 23500000 ? 620000 : 480000;   // 2026 年起（2027 年後如再改要更新）
}
function incomeTax(t) { const B = [[1950000, .05, 0], [3300000, .1, 97500], [6950000, .2, 427500], [9000000, .23, 636000], [18000000, .33, 1536000], [40000000, .4, 2796000], [1e15, .45, 4796000]]; const [, r, d] = B.find(b => t <= b[0]); return Math.max(0, t * r - d); }
// 一年的所得税試算：有源泉徴収票的公司用源泉徴収票，其餘用薪資單；當年還沒發完的月份用最後一張薪資單推估
W.taxYear = (y, opt = {}) => {
  y = +y; const G = gensen().filter(g => +g.year === y);
  // 未払い賃金：該公司當年已有源泉徴収票（含另計）就已算在票上，不再重複算
  const L = slips().filter(p => +p.payDate.slice(0, 4) === y && !(p.kind === '未払い賃金' && G.some(g => sameCo(g.company, p.company))));
  const rows = []; let inc = 0, soc = 0, wh = 0, est = 0;
  const gcos = new Set(G.filter(g => !g.sep).map(g => g.company));
  for (const g of G) { const f = g.fields || {}; const r = {src: g.sep ? '源泉徴収票（另計）' : '源泉徴収票', company: g.company, inc: +f['支払金額'] || 0, soc: +f['社会保険料等の金額'] || 0, wh: +f['源泉徴収税額'] || 0}; rows.push(r); }
  const cos = [...new Set(L.map(p => p.company))].filter(c => ![...gcos].some(g => sameCo(g, c)));
  for (const c of cos) { const Q = L.filter(p => p.company === c); const r = {src: '薪資單', company: c, inc: 0, soc: 0, wh: 0, n: Q.length};
    for (const p of Q) { r.inc += taxableOf(p); const x = split(p); r.soc += x.social; r.wh += x.itax; }
    // 推估：今年、這家是最後一家、最後一張不是 12 月支付 → 用最後一張月薪補到 12 月
    const last = Q.filter(p => p.kind === '給与').at(-1), now = new Date();
    if (last && y === now.getFullYear() && c === L.at(-1).company && last.payDate.slice(0, 4) == y) {
      const m = +last.payDate.slice(5, 7); const k = 12 - m;
      if (k > 0) { const x = split(last); const gi = taxableOf(last);
        r.inc += gi * k; r.soc += x.social * k; r.wh += x.itax * k; r.est = k; est += k; } }
    rows.push(r); }
  // 自繳的国民年金・国民健康保険：依繳納日算進當年的社会保険料控除
  const self = Object.values(S.ps).filter(p => SELFSOC.includes(p.kind) && +p.payDate.slice(0, 4) === y).reduce((a, p) => a + (+p.amount || 0), 0);
  if (self) rows.push({src: '自繳', company: '国民年金・国民健康保険', inc: 0, soc: self, wh: 0});
  for (const r of rows) { inc += r.inc; soc += r.soc; wh += r.wh; }
  const kyu = kyuyoShotoku(inc, y), kiso = kisoShotoku(y, kyu);
  const taxable = Math.max(0, Math.floor((kyu - soc - kiso) / 1000) * 1000);
  let tax = incomeTax(taxable); const teigaku = y === 2024 ? Math.min(30000, tax) : 0; tax -= teigaku;
  const total = Math.floor(tax * 1.021 / 100) * 100;
  return {year: y, rows, inc, kyu, soc, kiso, taxable, teigaku, total, wh, diff: wh - total, est};
};
// 源泉徴収票 vs 同年同公司薪資單（課税分）：rows＝[項目, 票上金額, 薪資單合計]；bad＝有對不上的（另計的票不比）
W.gensenCheck = g => {
  const y = String(g.year), f = g.fields || {};
  const co = slips().filter(p => p.payDate.startsWith(y) && sameCo(p.company, g.company) && p.kind !== '未払い賃金');
  const s2 = co.reduce((a, p) => { const x = split(p); a.gross += taxableOf(p); a.nt += nontaxOf(p); a.social += x.social; a.itax += x.itax; return a; }, {gross: 0, nt: 0, social: 0, itax: 0});
  const rows = [['支払金額', f['支払金額'], s2.gross], ['社会保険料', f['社会保険料等の金額'], s2.social], ['源泉徴収税額', f['源泉徴収税額'], s2.itax]];
  const bad = !g.sep && co.length > 0 && rows.some(([, a, b]) => a != null && a !== '' && +a !== b);
  return {rows, bad, nt: s2.nt, n: co.length};
};
/* 每月提醒（App 打開時檢查）：k＝csv（上個月的家計簿還沒匯入）、slip（這個月的薪資單還沒上傳）、gensen（源泉徴収票對不上）
 * 「這個月先不提醒」存在 meta.remindSkip[k]＝'YYYYMM'，到下個月自動恢復 */
W.reminders = (now = new Date()) => {
  const td = ds(now), ym = td.slice(0, 6), skip = (S.meta && S.meta.remindSkip) || {}, out = [];
  const prevEnd = addD(ym + '01', -1), latest = S.recs[0] ? S.recs[0].d : '';
  if (+td.slice(6) > 3 && latest < prevEnd && skip.csv !== ym)
    out.push({k: 'csv', title: `${+prevEnd.slice(4, 6)} 月的每日家計簿 CSV 還沒匯入`, msg: latest ? `收支紀錄最新是 ${ymd(latest)}，到每日家計簿匯出 ${+prevEnd.slice(4, 6)} 月分的 CSV 再匯入。` : '還沒有收支紀錄。', act: '匯入 CSV'});
  const G = slips().filter(p => p.kind === '給与'), last = G.at(-1), PP = window.PayslipParser;
  if (last && PP && skip.slip !== ym) {
    const co = last.company, D = Math.max(...G.filter(p => p.company === co).slice(-3).map(p => +p.payDate.slice(8, 10)));   // 發薪日：最近幾張裡最晚的日子（遇假日會提前）
    const y = +td.slice(0, 4), m = +td.slice(4, 6), pd = PP.payDay(y, m, D), due = addD(pd.replace(/-/g, ''), 2);
    const has = slips().some(p => sameCo(p.company, co) && (p.kind === '給与' || p.kind === '賞与') && p.payDate.slice(0, 7) === `${y}-${pad(m)}`);
    if (td >= due && !has) out.push({k: 'slip', title: `${m} 月的薪資單還沒上傳`, msg: `${co} 每月 ${D} 日發薪（遇假日提前），這個月是 ${+pd.slice(5, 7)}/${+pd.slice(8, 10)}。`, act: '上傳薪資單'});
  }
  if (skip.gensen !== ym) { const y = +td.slice(0, 4);
    for (const g of gensen().filter(g => +g.year === y || +g.year === y - 1)) { const c = W.gensenCheck(g); if (!c.bad) continue;
      const d = c.rows.filter(([, a, b]) => a != null && a !== '' && +a !== b).map(([k, a, b]) => `${k} 差 ${b - a > 0 ? '+' : '−'}${yen(Math.abs(b - a))}`).join('、');
      out.push({k: 'gensen', year: String(g.year), title: `${g.year} 年 ${g.company} 的源泉徴収票和薪資單對不上`, msg: `薪資單合計比票上：${d}。`, act: '到稅金頁看'}); } }
  return out;
};
/* 每月結餘（每月彙總頁）：月份同彙總（W.monthKey，依 meta.settings.monthStart），只算日圓
 *  收入＝當月支付的薪資單實領（給与、賞与、未払い賃金，依支払日）＋家計簿其他收入；家計簿類別含「薪」的收入不算（用薪資單實領代替，避免重複）
 *  支出＝家計簿支出；結餘＝收入−支出；儲蓄率＝結餘÷收入（那個月沒有薪資單＝無薪資，不算儲蓄率）
 *  對帳：家計簿記的薪資收入（類別含「薪」）跟同月薪資單實領不同的月份 */
W.monthBalance = y => {
  const by = {}; for (let m = 1; m <= 12; m++) by[`${y}${pad(m)}`] = {k: `${y}${pad(m)}`, slip: 0, nSlip: 0, other: 0, sal: 0, exp: 0};
  for (const p of slips()) { const o = by[monthKey(p.payDate.replace(/-/g, ''))]; if (o) { o.slip += +p.net || 0; o.nSlip++; } }
  for (const r of S.recs) { if (r.cur !== 'JPY') continue; const o = by[monthKey(r.d)]; if (!o) continue;
    if (!r.t) o.exp += r.a; else if (/薪/.test(r.c)) o.sal += r.a; else o.other += r.a; }
  const all = Object.values(by).map(o => { const inc = o.slip + o.other, bal = inc - o.exp; return {...o, inc, bal, has: !!(o.nSlip || o.exp || o.other || o.sal), rate: o.nSlip && inc > 0 ? bal / inc : null}; });
  const rows = all.filter(o => o.has), wi = rows.filter(o => o.rate != null), wInc = wi.reduce((a, o) => a + o.inc, 0);
  return {all, rows, total: rows.reduce((a, o) => a + o.bal, 0), avg: wInc ? wi.reduce((a, o) => a + o.bal, 0) / wInc : null,
    recon: rows.filter(o => (o.sal || o.nSlip) && Math.round(o.sal) !== Math.round(o.slip))};
};
// 住民税：fy 年度＝fy/6〜fy+1/5；試算依 fy-1 年收入（所得割 10%＋均等割；調整控除 2,500）
W.JUMIN_KINTO = 5500;   // 均等割：市 3,000＋縣 1,000（部分縣另有森林／環境稅 500）＋森林環境税 1,000
W.juminEst = fy => {
  const t = W.taxYear(fy - 1); if (!t.inc) return null;
  const taxable = Math.max(0, Math.floor((t.kyu - t.soc - 430000) / 1000) * 1000);
  const shotoku = Math.max(0, Math.floor(taxable * 0.1) - (taxable ? 2500 : 0));
  const total = shotoku + (t.kyu > 450000 ? W.JUMIN_KINTO : 0);
  return {fy, base: t, taxable, shotoku, kinto: total - shotoku, total, monthly: Math.round(total / 12), est: t.est};
};
// 某年度實際繳過的住民税：自繳（普通徴収）＋薪資單扣的（特別徴収，支払日在 fy/6〜fy+1/5）
W.juminPaid = fy => {
  const a = `${fy}-06-01`, b = `${fy + 1}-06-01`; const items = [];
  for (const j of jumin()) if ((+j.fiscal || +j.payDate.slice(0, 4)) === fy) items.push({d: j.payDate, kind: '普通徴収', amt: +j.amount || 0, id: j.id, note: j.note});
  for (const p of slips()) if (p.payDate >= a && p.payDate < b) { const r = Object.entries(p.deduct || {}).filter(([k]) => RTAX.test(k)).reduce((s, [, v]) => s + (+v || 0), 0); if (r) items.push({d: p.payDate, kind: '特別徴収', amt: r, id: p.id}); }
  items.sort((x, y) => x.d < y.d ? -1 : 1); return {items, total: items.reduce((s, x) => s + x.amt, 0)};
};

/* ---- 首次建立：搬入 27 份薪資單＋3 張源泉徴収票＋3,414 筆收支（到 2026/11/9） ---- */
W.seed = async prog => {
  const [recs, ps] = await Promise.all([fetch('seed/records.json').then(r => r.json()), fetch('seed/payslips.json').then(r => r.json())]);
  const meta = newMeta(); meta.imports.push({at: new Date().toISOString(), file: '內建資料', total: recs.length, add: recs.length, upd: 0, del: 0, note: '初次匯入（每日家計簿 2026-11-25 匯出，全部幣別；只保留到 2026/11/9）'});
  setData({meta, slips: ps, recs: recs.map(([id, d, t, c, p, a, cur, m, ac, tg, memo, upd]) => ({id, d, t, c, p, a, cur, m, ac, tg: tg ? tg.split('|') : [], memo, upd}))});
  await Store.be.seedAll(Object.keys(S.months), prog);
};

/* 備份檔：整份資料（設定、匯入紀錄、薪資單、收支）存成一個 JSON；換儲存位置或上線時匯入 */
const packRec = W.packRec = r => [r.id, r.d, r.t, r.c, r.p, r.a, r.cur, r.m, r.ac, (r.tg || []).join('|'), r.memo, r.upd];
const unpackRec = ([id, d, t, c, p, a, cur, m, ac, tg, memo, upd]) => ({id, d, t, c, p, a, cur, m, ac, tg: tg ? tg.split('|') : [], memo, upd});
W.exportBackup = () => { const o = {app: 'wen-kakeibo', v: 1, at: new Date().toISOString(), meta: S.meta, slips: Object.values(S.ps), recs: S.recs.map(packRec), pends: Object.values(S.pend)};
  W.download(`wen-kakeibo-backup-${today()}.json`, JSON.stringify(o)); };
W.readBackup = async file => { const o = JSON.parse(await file.text()); if (o.app !== 'wen-kakeibo' || !Array.isArray(o.slips) || !Array.isArray(o.recs)) throw new Error('不是 Wen 記帳的備份檔'); return o; };
W.importBackup = async (o, prog) => {
  const meta = Object.assign(newMeta(), o.meta || {}); meta.imports = (meta.imports || []).concat([{at: new Date().toISOString(), manual: true, file: '備份檔', note: `匯入備份（${(o.at || '').slice(0, 10)} 匯出）：薪資單等 ${o.slips.length} 筆、收支 ${o.recs.length} 筆`, total: o.recs.length, add: o.recs.length, upd: 0, del: 0}]);
  setData({meta, slips: o.slips, recs: o.recs.map(unpackRec), pends: o.pends || []});   // 舊備份沒有 pends：待記是空的
  await Store.be.seedAll(Object.keys(S.months), prog);
};
W.hasSeed = async () => { try { const r = await fetch('seed/payslips.json', {method: 'HEAD'}); return r.ok; } catch (e) { return false; } };

/* 內建薪資資料更新：已建立過資料的，把新版內建的薪資單／源泉徴収票覆蓋進去（依 id） */
const SEED_PS = 3;
W.seedUpdate = async () => {
  if ((S.meta.seedPs || 1) >= SEED_PS) return 0;
  const r = await fetch('seed/payslips.json'); if (!r.ok) { S.meta.seedPs = SEED_PS; return 0; }
  const ps = await r.json();
  for (const p of ps) W.putSlip(p);
  S.meta.seedPs = SEED_PS; await W.saveMeta(); await W.flush(); return ps.length;
};

/* 一次性：刪除 2026/11/10 以後的收支紀錄（11 月還沒過完，之後匯入完整 CSV 再補） */
/* 刪除區間紀錄（資料頁）：from／to＝'YYYYMMDD'（含頭尾），kinds＝{0:支出,1:收入}，curs＝{JPY:true,…} */
W.rangeRecs = (from, to, kinds, curs) => S.recs.filter(r => r.d >= from && r.d <= to && kinds[r.t] && curs[r.cur]);
// 刪掉 L（走待送清單，不會遺失），記一筆匯入紀錄；回傳 undo()：寫回這些紀錄、拿掉那筆匯入紀錄
W.deleteRecs = (L, note) => {
  const keys = new Set(), ids = [];
  for (const r of L) { const k = r.d.slice(0, 6); if (S.months[k] && S.months[k].r[r.id]) { delete S.months[k].r[r.id]; keys.add('r' + k); ids.push(r.id); } }
  rebuild(); if (ids.length) Store.be.delRecs([...keys], ids);
  const log = {at: new Date().toISOString(), manual: true, file: '手動刪除', note, total: ids.length, add: 0, upd: 0, del: ids.length};
  S.meta.imports.push(log); W.saveMeta();
  return () => { for (const r of L) (S.months[r.d.slice(0, 6)] || (S.months[r.d.slice(0, 6)] = {r: {}})).r[r.id] = r; rebuild(); Store.be.putRecs(L);
    S.meta.imports = S.meta.imports.filter(x => x !== log); W.saveMeta(); };
};
W.purgeOnce = () => {
  if (S.meta.purge20261110) return 0;
  const ids = [], keys = new Set();
  for (const k in S.months) for (const id in S.months[k].r) if (S.months[k].r[id].d >= '20261110') { delete S.months[k].r[id]; ids.push(id); keys.add('r' + k); }
  S.meta.purge20261110 = true;
  if (ids.length) { rebuild(); Store.be.delRecs([...keys], ids); S.meta.imports.push({at: new Date().toISOString(), manual: true, file: '手動刪除', note: '2026/11/10 以後的紀錄（11 月還沒過完，之後匯入完整 CSV 再補）', total: ids.length, add: 0, upd: 0, del: ids.length}); }
  W.saveMeta(); return ids.length;
};

/* ================= 待記：iPhone 捷徑送來的付款（只收集、提醒、檢查漏記；記帳仍在每日家計簿） =================
 * 一筆＝{id, at:'yyyy-MM-dd HH:mm:ss', a:金額或 null（待補）, cur, shop, pm:支付方式, src:來源, ty:'支出'|'轉帳', st:'待記'|'已記'|'不用記', raw}
 * 欄位跟 Apps Script「待記」分頁一樣（apps-script/Code.gs 的 pendToRow_） */
W.PAYS = ['Epos', 'Revolut', 'ゆうちょデビット', 'PayPay', 'SU-PAY', '現金'];
W.PEND_RULES = ['SU-PAY チャージ|儲值|入金', 'PayPay チャージ|儲值|入金', 'エポス|EPOS 引落|引き落とし|口座振替|振替|扣款'];   // 跟 Code.gs 的 PEND_RULES 相同（App 裡改過就存在 meta.pendRules）
const PAYRX = [['Epos', /epos|エポス/i], ['Revolut', /revolut/i], ['ゆうちょデビット', /ゆうちょ|郵便貯金|jp ?bank|yucho/i], ['PayPay', /paypay/i], ['SU-PAY', /su-?pay/i], ['現金', /現金|cash/i]];
W.guessPay = s => { const t = String(s || '').normalize('NFKC'); const h = PAYRX.find(([, rx]) => rx.test(t)); return h ? h[0] : null; };
W.pendDate = p => String(p.at || '').slice(0, 10).replace(/-/g, '');
const pendSec = p => { const m = String(p.at || '').match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):?(\d{2})?/); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) / 1000 : NaN; };
// 待補：沒有金額；或捷徑送來的沒有店名（手動補的本來就只填金額和支付方式，不算）
W.pendNeedFill = p => p.a == null || (!p.shop && p.src !== '手動');
// 可能重複：同支付方式、同金額、同幣別、相差 3 分鐘以內（「不用記」的不算）。回傳 Set(id)；只標示，不刪
W.pendDups = (list, sec = 180) => {
  const L = list.filter(p => p.st !== '不用記' && p.a != null).map(p => ({p, t: pendSec(p)})).sort((x, y) => x.t - y.t), out = new Set();
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j].t - L[i].t <= sec; j++) {
    const a = L[i].p, b = L[j].p; if (a.pm === b.pm && a.cur === b.cur && +a.a === +b.a) { out.add(a.id); out.add(b.id); } }
  return out;
};
W.pendNow = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
W.putPends = L => { for (const p of L) S.pend[p.id] = p; Store.be.putPends(L.map(clone)); };
W.delPends = ids => { for (const id of ids) delete S.pend[id]; Store.be.delPends(ids); };
// 家計簿的帳戶 → 支付方式：meta.acctMap[帳戶]＝支付方式／'-'（不比對）；沒設定的用名稱猜，猜不到＝null（列在「還沒設定」）
W.recPay = (ac, map = (S.meta && S.meta.acctMap) || {}) => ac in map ? map[ac] : W.guessPay(ac);
/* 每月比對（只讀，不改 CSV 匯入的資料）：k＝'YYYYMM'（月份依 W.monthRange，跟彙總一樣）
 * 待記：類型「支出」、狀態不是「不用記」、有金額；家計簿：支出、帳戶對得到支付方式
 * 1. 金額相同＋日期前後 1 天＋支付方式（＋幣別）相同 → 對上（日期最近的優先）
 * 2. 對上之後，家計簿還有同金額、前後 1 天、同支付方式的另一筆 → 可能重複記
 * 3. 剩下的：同支付方式、前後 1 天、金額不同，而且雙方都只有這一個候選 → 金額不符
 * 4. 還剩的待記 → 漏記；還剩的家計簿 → 只有 CSV 有
 * 月初月底：前後 1 天會看到隔壁月份，但只列出這個月的 */
W.pendMatch = k => {
  const [a, b] = monthRange(k), A = addD(a, -1), B = addD(b, 1), inM = d => d >= a && d <= b;
  const day = d => dd(d).getTime() / 864e5, gap = (x, y) => Math.abs(Math.round(day(x) - day(y)));
  const P = Object.values(S.pend).filter(p => p.ty === '支出' && p.st !== '不用記' && p.a != null).map(p => ({p, d: W.pendDate(p)})).filter(x => x.d >= A && x.d <= B).sort((x, y) => x.p.at < y.p.at ? -1 : 1);
  const unmapped = new Set(), R = [];
  for (const r of S.recs) { if (r.t || r.d < A || r.d > B) continue; const pm = W.recPay(r.ac); if (!pm) { if (inM(r.d)) unmapped.add(r.ac); continue; } if (pm === '-') continue; R.push({r, pm, d: r.d}); }
  const used = new Set(), done = new Set(), pair = [], dup = [], diff = [];
  const near = (x, y) => y.pm === x.p.pm && y.r.cur === x.p.cur && gap(x.d, y.d) <= 1;
  const best = (x, L) => L.sort((u, v) => gap(x.d, u.d) - gap(x.d, v.d) || (u.d < v.d ? -1 : 1))[0];
  for (const x of P) { const c = R.filter(y => !used.has(y) && near(x, y) && +y.r.a === +x.p.a); if (!c.length) continue; const y = best(x, c); used.add(y); done.add(x); pair.push([x, y]); }
  for (const [x, y] of pair) for (const z of R) if (!used.has(z) && near(x, z) && +z.r.a === +x.p.a && inM(z.d)) { used.add(z); dup.push({p: x.p, r: y.r, extra: z.r}); }
  const Pu = () => P.filter(x => !done.has(x)), Ru = () => R.filter(y => !used.has(y));
  for (const x of Pu()) { const c = Ru().filter(y => near(x, y)); if (c.length !== 1) continue; const y = c[0];
    if (Pu().filter(z => near(z, y)).length !== 1) continue; used.add(y); done.add(x); if (inM(x.d) || inM(y.d)) diff.push({p: x.p, r: y.r}); }
  const fill = Object.values(S.pend).filter(p => p.ty === '支出' && p.st !== '不用記' && p.a == null && inM(W.pendDate(p)));
  return {k, a, b, miss: Pu().filter(x => inM(x.d)).map(x => x.p), diff, dup, csvOnly: Ru().filter(y => inM(y.d)).map(y => y.r), ok: pair.filter(([x]) => inM(x.d)).length, fill, unmapped: [...unmapped].sort()};
};

}
