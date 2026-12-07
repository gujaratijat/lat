/* data.js - shared helpers used by every page file: database access, formatting, small UI builders */
const DB = {
  err:{}, _m:new Map(),   /* short memory cache: opening tabs again within 20 s is instant; any write clears it */
  _fresh(k, fn){ const h = this._m.get(k); if(h && Date.now() - h.t < 45000) return h.p; const p = fn().catch(e => { this._m.delete(k); throw e; }); this._m.set(k, { t:Date.now(), p }); return p; },
  _bust(){ this._m.clear(); },
  /* read a table (falls back to the last copy saved on this device when offline) */
  get(table, o = {}){ if(!Cloud.sb || o.nocache || (o.f && !o.key)) return this._get(table, o); return this._fresh('g|' + table + '|' + (o.key || '') + '|' + (o.cols || '') + '|' + (o.order || '') + '|' + (o.limit || '') + '|' + (o.f ? o.f.toString() : ''), () => this._get(table, o)); },
  async _get(table, o = {}){
    const ck = 'c_' + (o.key || table);
    if(!Cloud.sb) return LS.get(ck, []);
    try{
      let q = Cloud.sb.from(table).select(o.cols || '*'); if(o.f) q = o.f(q);
      if(o.order) q = q.order(o.order, { ascending:o.asc !== false });
      const { data, error } = await q.range(0, (o.limit || 1000) - 1); if(error) throw error;
      if(!o.nocache) LS.set(ck, data); return data;
    }catch(e){ DB.err[table] = e.message; return LS.get(ck, []); }
  },
  /* read a big table in pages of 1000 */
  async page(table, o = {}){
    if(!Cloud.sb) return LS.get('c_' + (o.key || table), []);
    try{
      let out = [], from = 0;
      for(;;){
        let q = Cloud.sb.from(table).select(o.cols || '*'); if(o.f) q = o.f(q); if(o.order) q = q.order(o.order);
        const { data, error } = await q.range(from, from + 999); if(error) throw error;
        out = out.concat(data); if(data.length < 1000) break; from += 1000;
      }
      LS.set('c_' + (o.key || table), out); return out;
    }catch(e){ DB.err[table] = e.message; return LS.get('c_' + (o.key || table), []); }
  },
  async ins(table, rows){ DB._bust(); const { data, error } = await Cloud.sb.from(table).insert(rows).select(); if(error) throw error; return data; },
  async upd(table, patch, col, v){ DB._bust(); const { error } = await Cloud.sb.from(table).update(patch).eq(col, v); if(error) throw error; },
  async del(table, col, v){ DB._bust(); const { error } = await Cloud.sb.from(table).delete().eq(col, v); if(error) throw error; },
  async ups(table, rows, conflict, ignore){ DB._bust(); const { error } = await Cloud.sb.from(table).upsert(rows, conflict ? { onConflict:conflict, ignoreDuplicates:!!ignore } : undefined); if(error) throw error; },
  async rpc(fn, args){ DB._bust(); const { data, error } = await Cloud.sb.rpc(fn, args); if(error) throw error; return data; }
};
/* run a write; shows an error toast instead of breaking the page. returns null on failure */
async function safe(fn, ok){
  try{ if(!Cloud.sb) throw new Error('Offline: not connected to the server'); const r = await fn(); if(ok) toast(ok, 'ok'); return r === undefined ? true : r; }
  catch(e){ toast(e.message || String(e), 'err'); return null; }
}
const same = (a, b) => String(a) === String(b), keyName = n => String(n || '').trim().toLowerCase();
const val = id => ($('#' + id)?.value || '').trim();
const arg = s => `decodeURIComponent('${encodeURIComponent(String(s ?? '')).replace(/'/g, '%27')}')`;
const fmtDate = d => { const x = new Date(d); return isNaN(x) ? '--' : x.toLocaleString('en-IN', { dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Kolkata' }); };
const fmtShort = d => { const x = new Date(d); return isNaN(x) ? '--' : x.toLocaleDateString('en-IN', { day:'2-digit', month:'2-digit', year:'numeric', timeZone:'Asia/Kolkata' }); };
const round = n => Math.round(n * 10) / 10, uniq = a => [...new Set(a)];
const shuffle = a => { const b = [...a]; for(let i = b.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const isPractice = n => /^practice\s*•/i.test(String(n || ''));
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const norm = s => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
function download(name, blob){ const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); }
const _js = {}; const loadJS = src => _js[src] || (_js[src] = new Promise((ok, no) => { if(document.querySelector(`script[src="${src}"]`) && window.__jsdone && window.__jsdone[src]) return ok(); const s = document.createElement('script'); s.src = src; s.onload = () => { (window.__jsdone = window.__jsdone || {})[src] = 1; ok(); }; s.onerror = () => { delete _js[src]; s.remove(); no(new Error('load failed: ' + src)); }; document.head.appendChild(s); }));
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
/* read first sheet of an uploaded .xlsx/.csv as rows of strings */
async function readSheet(file){ await loadJS(XLSX_URL); const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type:'array' }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header:1, defval:'' }).map(r => r.map(x => String(x).trim())); }
/* small UI builders */
const head = (title, sub, actions = '') => `<div class="card ph-row"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><div class="bar-row">${actions}</div></div>`;
const empty = m => `<p class="mut" style="padding:12px 4px;margin:0">${t(m)}</p>`;
const subtabs = (items, cur, fn) => `<div class="subtabs">${items.map(([k, l]) => `<button class="${k === cur ? 'on' : ''}" onclick="${fn}('${k}')">${l}</button>`).join('')}</div>`;
const opts = (list, sel) => list.map(x => { const [v, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
const batchesOf = rows => uniq(rows.filter(r => r.approved !== false).map(r => r.batch || 'General')).sort();
const bar = (label, right, pct, col) => `<div style="margin:8px 0"><div class="ph-row" style="font-size:13px"><span>${esc(label)}</span><span class="mut">${right}</span></div><div class="bar"><i style="width:${Math.min(100, pct)}%;${col ? 'background:' + col : ''}"></i></div></div>`;
const stat = (l, v, c = 'var(--primary)') => `<div class="card" style="text-align:center;padding:12px"><div class="mut" style="font-weight:700;text-transform:uppercase;font-size:10px">${l}</div><div class="big" style="color:${c}">${v}</div></div>`;
/* tests grouped Chapter > Topic (accordions). row(t) = html of one test, badge(list) = small badge for a group */
/* tests tree: Subject > Chapter > Topic > tests. subjOf(chapterName) -> subject name (looked up from the chapter's subject) */
const subjMap = async () => { const [tp, sb] = await Promise.all([DB.get('word_topics', { cols:'id,name,parent_id,subject_id', key:'tp_subj' }), DB.get('subjects', { key:'sb_subj' })]), sn = new Map(sb.map(x => [String(x.id), x.name])), m = new Map();
  tp.filter(t => !t.parent_id).forEach(t => { const n = sn.get(String(t.subject_id)); if(n) m.set(String(t.name).trim().toLowerCase(), n); }); return c => m.get(String(c || '').trim().toLowerCase()) || ''; };
const testTree = (list, row, badge, subjOf) => {
  const S = new Map(); list.forEach(t => { const c = String(t.subject || '').trim() || 'General', p = String(t.topic || '').trim(), s = (subjOf && subjOf(c)) || '';
    if(!S.has(s)) S.set(s, new Map()); const g = S.get(s); if(!g.has(c)) g.set(c, new Map()); const m = g.get(c); if(!m.has(p)) m.set(p, []); m.get(p).push(t); });
  const srt = (a, b) => !a[0] - !b[0] || a[0].localeCompare(b[0]);
  const chap = (g, open) => [...g].sort(srt).map(([c, m], i) => { const all = [...m.values()].flat(), ks = [...m].sort(srt);
    return `<details class="acc ${subjOf ? 'sub' : ''}" ${open && i === 0 ? 'open' : ''}><summary><b>${esc(c)}</b>${badge(all)}</summary><div class="in">${ks.map(([p, ts]) => p ? `<details class="acc sub"><summary><span>${esc(p)}</span>${badge(ts)}</summary><div class="in">${ts.map(row).join('')}</div></details>` : ts.map(row).join('')).join('')}</div></details>`; }).join('');
  if(!subjOf) return chap(S.get('') || [...S.values()][0], true);
  const subs = [...S].sort(srt);
  return subs.map(([s, g], i) => { const all = [...g.values()].flatMap(m => [...m.values()].flat()); return `<details class="acc" ${i === 0 ? 'open' : ''}><summary><b>${esc(s || tr('General'))}</b>${badge(all)}</summary><div class="in">${chap(g, false)}</div></details>`; }).join('');
};

/* the blue-card art is a CSS background (pages.css .hero::before); nothing to insert any more */
const DECO = '';
