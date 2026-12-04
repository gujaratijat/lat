/* book.js - flip-book reader for a booklet (notes + PDF + images). Remembers last page, pages read and highlights per student.
   Needs (loaded on demand): pdf.js (for PDFs) and page-flip. Use:  Book.open({ title, key, items:[materials...] }) */
const Book = {
  CDN:{ pdf:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', wk:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js', pf:'https://cdn.jsdelivr.net/npm/page-flip@2.0.7/dist/js/page-flip.browser.js' },
  S:null,
  /* ---- text helpers: tiny markdown + auto pagination (--- = manual page break) ---- */
  md(text){ const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>'); let h = '', ul = false; const cl = () => { if(ul){ h += '</ul>'; ul = false; } };
    String(text || '').replace(/\r/g, '').split('\n').forEach(r => { const t = r.trim(); if(!t) return cl(); if(t.startsWith('### ')){ cl(); h += `<h3>${inl(t.slice(4))}</h3>`; } else if(t.startsWith('## ')){ cl(); h += `<h2>${inl(t.slice(3))}</h2>`; } else if(t.startsWith('# ')){ cl(); h += `<h1>${inl(t.slice(2))}</h1>`; } else if(/^[-*] /.test(t)){ if(!ul){ h += '<ul>'; ul = true; } h += `<li>${inl(t.slice(2))}</li>`; } else { cl(); h += `<p>${inl(t)}</p>`; } }); cl(); return h; },
  paginate(text, MAX = 850){ const man = String(text || '').replace(/\r/g, '').split(/\n\s*---+\s*\n/).map(x => x.trim()).filter(Boolean), out = [];
    man.forEach(ch => { if(ch.length <= MAX * 1.2){ out.push(ch); return; } let cur = ''; const push = () => { if(cur.trim()) out.push(cur.trim()); cur = ''; };
      ch.split('\n').forEach(line => { (line.length > MAX ? (line.match(/[^.!?।]+[.!?।]*\s*/g) || [line]) : [line]).forEach(p => { if(/^#{1,3}\s/.test(p.trim()) && cur.length > 350) push(); if(cur.length + p.length > MAX && cur.trim()) push(); cur += p + '\n'; }); }); push(); });
    return out.length ? out : ['']; },
  async open(o){
    this.close(); const name = (App.student.name || 'guest');
    const ov = document.createElement('div'); ov.id = 'bk';
    ov.innerHTML = `<div class="bk-bar"><b></b><span id="bk-n"></span><button class="ib" style="color:#fff" id="bk-hl" title="Highlight mode" onclick="Book.hlMode()">✎</button><button class="bk-x" onclick="Book.close()" aria-label="Close">✕</button></div>
      <div class="bk-stage"><div id="bk-book"></div></div><div id="bk-pal" class="pm hidden" style="margin:0 14px 6px">${[['y', '#fff3a0'], ['g', '#c8f0c8'], ['p', '#ffd3e6']].map(([k, c]) => `<button style="background:${c}" onclick="Book.hl('${k}')"></button>`).join('')}<button style="background:#fff" onclick="Book.unhl()">✕</button></div>
      <div class="bk-foot"><button class="btn" onclick="Book.pf?.flipPrev()">‹</button><input type="range" id="bk-r" min="1" value="1" oninput="Book.pf?.turnToPage(+this.value-1)"><button class="btn" onclick="Book.pf?.flipNext()">›</button></div>`;
    ov.querySelector('b').textContent = o.title; document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    const S = this.S = { name, key:o.key, pages:[], cur:0, read:new Set(), hl:[], hlOn:false, timer:null, sv:null };
    try{
      S.pages.push({ t:'cover', title:o.title, sub:o.items.length + ' parts' });
      let pdfLoaded = false;
      for(const it of o.items){
        if(it.type === 'text') this.paginate(it.content).forEach((c, i) => S.pages.push({ t:'html', html:this.md(c), mat:it.id, title:i ? '' : it.title }));
        else if(it.type === 'image') S.pages.push({ t:'img', src:it.url });
        else if(it.type === 'pdf'){ if(!pdfLoaded){ await loadJS(this.CDN.pdf); pdfjsLib.GlobalWorkerOptions.workerSrc = this.CDN.wk; pdfLoaded = true; }
          const doc = await pdfjsLib.getDocument({ url:it.url }).promise; for(let n = 1; n <= doc.numPages; n++) S.pages.push({ t:'pdf', doc, n }); }
      }
      await loadJS(this.CDN.pf);
    }catch(e){ toast('Could not open the booklet: ' + e.message, 'err'); this.close(); return; }
    S.pages.push({ t:'end' }); $('#bk-r').max = S.pages.length;
    const sv = await this.load(); S.read = new Set(String(sv.read_pages || '').split(',').filter(Boolean).map(Number)); S.cur = Math.min(sv.page || 0, S.pages.length - 1);
    if(Cloud.sb) try{ const r = await Cloud.sb.from('material_highlights').select('*').eq('student_name', name).eq('material_key', o.key); S.hl = r.data || []; }catch(e){}
    this.build(S.cur);
  },
  async load(){ const loc = LS.get('bk_' + this.S.name + '_' + this.S.key, null); let best = loc || {};
    if(Cloud.sb) try{ const { data } = await Cloud.sb.from('reading_progress').select('*').eq('student_name', this.S.name).eq('material_key', this.S.key).maybeSingle(); if(data && (!loc || new Date(data.updated_at) > new Date(loc.t || 0))) best = data; }catch(e){}
    return best; },
  build(start){
    const S = this.S; if(this.pf){ try{ this.pf.destroy(); }catch(e){} this.pf = null; }
    const box = $('#bk-book'); if(!box) return; box.innerHTML = ''; S.done = new Set();
    const st = box.parentElement, W = st.clientWidth - 12, H = st.clientHeight - 12, R = 1.414, por = W < 720 || W < H, pw = por ? Math.min(W, H / R) : Math.min(W / 2, H / R), ph = pw * R;
    box.style.width = (por ? pw : pw * 2) + 'px'; box.style.height = ph + 'px'; box.style.setProperty('--fs', Math.max(11, pw / 28) + 'px');
    S.pages.forEach((p, i) => { const d = document.createElement('div'); d.className = 'bk-pg'; d.dataset.i = i; d.dataset.density = 'soft'; this.fill(d, p, i); box.appendChild(d); });
    const pf = new St.PageFlip(box, { width:pw, height:ph, size:'stretch', minWidth:150, maxWidth:1400, minHeight:200, maxHeight:2000, showCover:true, usePortrait:por, startPage:start, mobileScrollSupport:false, maxShadowOpacity:.4, flippingTime:600, useMouseEvents:!S.hlOn });
    pf.loadFromHTML(box.querySelectorAll('.bk-pg')); pf.on('flip', e => this.mark(e.data)); this.pf = pf; setTimeout(() => this.mark(start), 0);
  },
  fill(d, p, i){
    if(p.t === 'cover') d.innerHTML = `<div class="bk-txt center" style="display:grid;place-content:center;height:100%;background:linear-gradient(160deg,#1f3a73,#2c4d92);color:#fff"><div style="font-size:1.8em;font-weight:700">${esc(p.title)}</div><div style="margin-top:10px;opacity:.8">${esc(p.sub)}</div><div style="margin-top:24px;color:#c8962e">${esc(CFG.ORG)}</div></div>`;
    else if(p.t === 'end') d.innerHTML = `<div class="bk-txt center" style="display:grid;place-content:center;height:100%"><div style="font-size:1.6em">✔</div><div>End of booklet</div></div>`;
    else if(p.t === 'html'){ d.innerHTML = `<div class="bk-txt" data-i="${i}">${p.title ? `<div class="mut" style="margin-bottom:6px">${esc(p.title)}</div>` : ''}${p.html}</div>`; this.apply(d.firstChild, i); }
  },
  async render(k){ const S = this.S, p = S.pages[k]; if(!p || S.done.has(k)) return; S.done.add(k); const d = document.querySelector(`#bk-book .bk-pg[data-i="${k}"]`); if(!d) return;
    try{ if(p.t === 'img') d.innerHTML = `<img src="${esc(p.src)}" alt="">`; else if(p.t === 'pdf'){ const pg = await p.doc.getPage(p.n), b = pg.getViewport({ scale:1 }), sc = Math.min(3, Math.max(1, (d.clientWidth || 400) * (devicePixelRatio || 1) / b.width)), v = pg.getViewport({ scale:sc }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await pg.render({ canvasContext:c.getContext('2d'), viewport:v }).promise; d.appendChild(c); } }catch(e){ S.done.delete(k); } },
  mark(p){
    const S = this.S; S.cur = p; $('#bk-n').textContent = (p + 1) + ' / ' + S.pages.length; $('#bk-r').value = p + 1; for(let k = p - 1; k <= p + 3; k++) this.render(k);
    clearTimeout(S.timer); S.timer = setTimeout(() => { S.read.add(p); this.save(); }, 3000);   /* a page counts as read after 3 seconds */
    this.save(true);
  },
  save(soon){ const S = this.S; clearTimeout(S.sv); S.sv = setTimeout(() => {
    const row = { student_name:S.name, material_key:S.key, page:S.cur, max_page:Math.max(S.cur, ...S.read), pages_total:S.pages.length, read_pages:[...S.read].join(','), completed:S.read.size >= Math.ceil(S.pages.length * .9), updated_at:new Date().toISOString() };
    LS.set('bk_' + S.name + '_' + S.key, { ...row, t:row.updated_at }); if(Cloud.sb && S.name !== 'guest') Cloud.sb.from('reading_progress').upsert(row, { onConflict:'student_name,material_key' }).then(() => {}, () => {}); }, soon ? 1200 : 200); },
  /* ---- highlights (notes pages): turn on the pencil, select text, pick a colour ---- */
  hlMode(){ const S = this.S; S.hlOn = !S.hlOn; $('#bk-hl').style.background = S.hlOn ? 'rgba(255,255,255,.3)' : ''; $('#bk-pal').classList.toggle('hidden', !S.hlOn); toast(S.hlOn ? 'Select some text, then pick a colour' : 'Highlight mode off', 'info'); this.build(S.cur); },
  apply(el, i){ (this.S.hl || []).filter(h => h.page === i).forEach(h => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while((n = w.nextNode())){ const at = n.nodeValue.indexOf(h.anchor.text); if(at < 0) continue; const r = document.createRange(); r.setStart(n, at); r.setEnd(n, at + h.anchor.text.length); const m = document.createElement('mark'); m.className = 'mk ' + (h.color === 'green' ? 'g' : h.color === 'pink' ? 'p' : ''); m.dataset.id = h.id; try{ r.surroundContents(m); }catch(e){} break; } }); },
  async hl(c){
    const sel = getSelection(), txt = sel.toString().trim(); if(!txt || sel.rangeCount === 0) return toast('Select some text first', 'warn');
    const r = sel.getRangeAt(0), pg = r.startContainer.parentElement?.closest('.bk-txt'); if(!pg || r.startContainer !== r.endContainer) return toast('Select within a single line or paragraph', 'warn');
    const row = { student_name:this.S.name, material_key:this.S.key, page:+pg.dataset.i, kind:'text', anchor:{ text:txt.slice(0, 200) }, color:{ y:'yellow', g:'green', p:'pink' }[c] };
    let saved = row; if(Cloud.sb) try{ const x = await Cloud.sb.from('material_highlights').insert([row]).select(); if(!x.error) saved = x.data[0]; }catch(e){}
    this.S.hl.push(saved); sel.removeAllRanges(); this.apply(pg, +pg.dataset.i);
  },
  async unhl(){ const sel = getSelection(), m = sel.anchorNode?.parentElement?.closest('mark'); if(!m) return toast('Tap on a highlight', 'warn'); const id = m.dataset.id; if(Cloud.sb && id) try{ await Cloud.sb.from('material_highlights').delete().eq('id', id); }catch(e){} this.S.hl = this.S.hl.filter(h => !same(h.id, id)); m.replaceWith(...m.childNodes); },
  close(){ const S = this.S; if(S){ clearTimeout(S.timer); this.save(); } if(this.pf){ try{ this.pf.destroy(); }catch(e){} this.pf = null; } $('#bk')?.remove(); document.body.style.overflow = ''; }
};
let _bkrz; addEventListener('resize', () => { if(!$('#bk') || !Book.S) return; clearTimeout(_bkrz); _bkrz = setTimeout(() => Book.build(Book.S.cur), 250); });
addEventListener('keydown', e => { if(!$('#bk')) return; if(e.key === 'ArrowRight') Book.pf?.flipNext(); if(e.key === 'ArrowLeft') Book.pf?.flipPrev(); if(e.key === 'Escape') Book.close(); });
