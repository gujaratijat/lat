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
    ov.innerHTML = `<div class="bk-bar"><b></b><span id="bk-n"></span><button class="ib bk-t" onclick="Book.zoom(1/1.3)" aria-label="Zoom out">−</button><button class="ib bk-t" onclick="Book.zoom(1.3)" aria-label="Zoom in">+</button><button class="ib bk-t" id="bk-sel" onclick="Book.selMode()" title="Select / copy text">Aa</button><button class="ib bk-t" id="bk-nt" onclick="Book.noteBox()" aria-label="Notes">📝</button><button class="ib" style="color:#fff" id="bk-hl" title="Highlight mode" onclick="Book.hlMode()">✎</button><button class="bk-x" onclick="Book.close()" aria-label="Close">✕</button></div>
      <div class="bk-stage" id="bk-st"><div id="bk-zw"><div id="bk-book"></div></div></div><div id="bk-pal" class="pm hidden" style="margin:0 14px 6px">${[['y', '#fff3a0'], ['g', '#c8f0c8'], ['p', '#ffd3e6']].map(([k, c]) => `<button style="background:${c}" onclick="Book.hl('${k}')"></button>`).join('')}<button style="background:#fff" onclick="Book.unhl()">✕</button></div>
      <div id="bk-np" class="hidden"><div class="bk-nl"></div><div class="bk-nr"><textarea id="bk-ni" rows="2" placeholder="Write a note for this page (only you can see it)"></textarea><button class="btn f" onclick="Book.addNote()">Save</button></div></div>
      <div class="bk-foot"><button class="btn" onclick="Book.pf?.flipPrev()">‹</button><input type="range" id="bk-r" min="1" value="1" oninput="Book.pf?.turnToPage(+this.value-1)"><button class="btn" onclick="Book.pf?.flipNext()">›</button><button class="btn bk-tick" id="bk-tk" onclick="Book.tick()" aria-label="Mark page as read">✓</button><button class="btn bk-cp hidden" id="bk-cp" onclick="Book.copy()" aria-label="Copy">⧉</button></div>`;
    ov.querySelector('b').textContent = o.title; document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    const S = this.S = { name, key:o.key, pages:[], cur:0, read:new Set(), hl:[], hlOn:false, sel:false, zoom:1, timer:null, sv:null };
    try{
      let pdfLoaded = false;
      for(const it of o.items){
        if(it.type === 'text') this.paginate(it.content).forEach((c, i) => S.pages.push({ t:'html', html:this.md(c), mat:it.id, title:i ? '' : it.title }));
        else if(it.type === 'image') S.pages.push({ t:'img', src:it.url });
        else if(it.type === 'pdf'){ if(!pdfLoaded){ await loadJS(this.CDN.pdf); pdfjsLib.GlobalWorkerOptions.workerSrc = this.CDN.wk; pdfLoaded = true; }
          const doc = await pdfjsLib.getDocument({ url:it.url }).promise; for(let n = 1; n <= doc.numPages; n++) S.pages.push({ t:'pdf', doc, n }); }
      }
      await loadJS(this.CDN.pf);
    }catch(e){ toast('Could not open the booklet: ' + e.message, 'err'); this.close(); return; }
    if(!S.pages.length){ toast('Nothing to read here yet', 'warn'); this.close(); return; } $('#bk-r').max = S.pages.length;
    const sv = await this.load(); S.read = new Set(String(sv.read_pages || '').split(',').filter(Boolean).map(Number)); S.cur = Math.min(sv.page || 0, S.pages.length - 1);
    if(Cloud.sb) try{ const r = await Cloud.sb.from('material_highlights').select('*').eq('student_name', name).eq('material_key', o.key); S.hl = r.data || []; }catch(e){}
    this.gestures(); this.build(S.cur);
  },
  async load(){ const loc = LS.get('bk_' + this.S.name + '_' + this.S.key, null); let best = loc || {};
    if(Cloud.sb) try{ const { data } = await Cloud.sb.from('reading_progress').select('*').eq('student_name', this.S.name).eq('material_key', this.S.key).maybeSingle(); if(data && (!loc || new Date(data.updated_at) > new Date(loc.t || 0))) best = data; }catch(e){}
    return best; },
  build(start){
    const S = this.S; if(this.pf){ try{ this.pf.destroy(); }catch(e){} this.pf = null; }
    const box = $('#bk-book'); if(!box) return; box.innerHTML = ''; S.done = new Set();
    const st = $('#bk-st'), W = st.clientWidth, H = st.clientHeight, R = 1.414, por = W < 720 || W < H, pw = por ? Math.min(W, H / R) : Math.min(W / 2, H / R), ph = pw * R;
    box.style.width = (por ? pw : pw * 2) + 'px'; box.style.height = ph + 'px'; S.bw = por ? pw : pw * 2; S.bh = ph; this.applyZoom(); box.style.setProperty('--fs', Math.max(11, pw / 28) + 'px');
    S.pages.forEach((p, i) => { const d = document.createElement('div'); d.className = 'bk-pg'; d.dataset.i = i; d.dataset.density = 'soft'; this.fill(d, p, i); box.appendChild(d); });
    const pf = new St.PageFlip(box, { width:pw, height:ph, size:'stretch', minWidth:por ? Math.floor(pw * .8) : 150, maxWidth:2400, disableFlipByClick:true, minHeight:200, maxHeight:2000, showCover:false, usePortrait:por, startPage:start, mobileScrollSupport:false, maxShadowOpacity:.4, flippingTime:600, useMouseEvents:false });
    pf.loadFromHTML(box.querySelectorAll('.bk-pg')); pf.on('flip', e => this.mark(e.data)); this.pf = pf; setTimeout(() => this.mark(start), 0);
  },
  fill(d, p, i){
    if(p.t === 'cover') d.innerHTML = `<div class="bk-txt center" style="display:grid;place-content:center;height:100%;background:linear-gradient(160deg,#1f3a73,#2c4d92);color:#fff"><div style="font-size:1.8em;font-weight:700">${esc(p.title)}</div><div style="margin-top:10px;opacity:.8">${esc(p.sub)}</div><div style="margin-top:24px;color:#c8962e">${esc(CFG.ORG)}</div></div>`;
    else if(p.t === 'end') d.innerHTML = `<div class="bk-txt center" style="display:grid;place-content:center;height:100%"><div style="font-size:1.6em">✔</div><div>End of booklet</div></div>`;
    else if(p.t === 'html'){ d.innerHTML = `<div class="bk-txt" data-i="${i}">${p.title ? `<div class="mut" style="margin-bottom:6px">${esc(p.title)}</div>` : ''}${p.html}</div>`; this.apply(d.firstChild, i); }
  },
  async render(k){ const S = this.S, p = S.pages[k]; if(!p || S.done.has(k)) return; S.done.add(k); const d = document.querySelector(`#bk-book .bk-pg[data-i="${k}"]`); if(!d) return;
    try{ if(p.t === 'img') d.innerHTML = `<img src="${esc(p.src)}" alt="">`; else if(p.t === 'pdf'){ const pg = await p.doc.getPage(p.n), b = pg.getViewport({ scale:1 }), sc = Math.min(4, Math.max(1, (d.clientWidth || 400) * (devicePixelRatio || 1) * 1.6 / b.width)), v = pg.getViewport({ scale:sc }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await pg.render({ canvasContext:c.getContext('2d'), viewport:v }).promise; d.appendChild(c); try{ const k0 = Math.min(d.clientWidth / b.width, d.clientHeight / b.height), vw = b.width * k0, vh = b.height * k0, tl = document.createElement('div'); tl.className = 'bk-tl'; tl.style.cssText = 'width:' + vw + 'px;height:' + vh + 'px;left:' + (d.clientWidth - vw) / 2 + 'px;top:' + (d.clientHeight - vh) / 2 + 'px;'; d.appendChild(tl); const tc = await pg.getTextContent(); await pdfjsLib.renderTextLayer({ textContentSource:tc, container:tl, viewport:pg.getViewport({ scale:k0 }), textDivs:[] }).promise; }catch(e2){} this.drawRects(d, k); } }catch(e){ S.done.delete(k); } },
  mark(p){
    const S = this.S; S.cur = p; $('#bk-r').value = p + 1; this.stat(); this.noteUI(); for(let k = p - 1; k <= p + 3; k++) this.render(k);
    this.save(true);
  },
  /* the tick: the student marks a page as read (or un-ticks it); the counter shows how many are ticked */
  stat(){ const S = this.S, on = S.read.has(S.cur); $('#bk-n').textContent = (S.cur + 1) + ' / ' + S.pages.length + ' • ✓ ' + S.read.size; const b = $('#bk-tk'); if(b){ b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } },
  tick(){ const S = this.S; if(S.read.has(S.cur)) S.read.delete(S.cur); else S.read.add(S.cur); this.stat(); this.save(true); toast(S.read.has(S.cur) ? 'Page marked as read' : 'Tick removed', 'ok'); },
  save(soon){ const S = this.S; clearTimeout(S.sv); S.sv = setTimeout(() => {
    const row = { student_name:S.name, material_key:S.key, page:S.cur, max_page:Math.max(S.cur, 0, ...S.read), pages_total:S.pages.length, read_pages:[...S.read].join(','), completed:S.read.size >= Math.ceil(S.pages.length * .9), updated_at:new Date().toISOString() };
    LS.set('bk_' + S.name + '_' + S.key, { ...row, t:row.updated_at }); if(Cloud.sb && S.name !== 'guest') Cloud.sb.from('reading_progress').upsert(row, { onConflict:'student_name,material_key' }).then(() => {}, () => {}); }, soon ? 1200 : 200); },
  /* ---- zoom (own zoom inside the reader; the app screens themselves cannot be pinch-zoomed) ---- */
  applyZoom(){ const S = this.S, box = $('#bk-book'), zw = $('#bk-zw'), st = $('#bk-st'); if(!S || !box || !zw) return; const z = S.zoom || 1;
    zw.style.width = (S.bw * z) + 'px'; zw.style.height = (S.bh * z) + 'px'; box.style.transformOrigin = '0 0'; box.style.transform = z > 1.001 ? 'scale(' + z + ')' : ''; st.classList.toggle('zm', z > 1.001); },
  zoom(f, cx, cy){ const S = this.S, st = $('#bk-st'); if(!S || !st) return; const z0 = S.zoom, z = Math.max(1, Math.min(4, z0 * f)); if(Math.abs(z - z0) < 0.001) return;
    const r = st.getBoundingClientRect(), px = cx == null ? r.width / 2 : cx - r.left, py = cy == null ? r.height / 2 : cy - r.top, ox = (st.scrollLeft + px) / z0, oy = (st.scrollTop + py) / z0;
    S.zoom = z; this.applyZoom(); st.scrollLeft = ox * z - px; st.scrollTop = oy * z - py; if(z <= 1.001){ st.scrollLeft = 0; st.scrollTop = 0; } },
  focus(on){ const o = $('#bk'); if(o) o.classList.toggle('bk-focus', on === undefined ? !o.classList.contains('bk-focus') : on); },
  selMode(){ const S = this.S; S.sel = !S.sel; this.uiSel(); toast(S.sel ? 'Select text, then tap ⧉ to copy. Turn off to flip pages by swiping.' : 'Select mode off', 'info'); },
  uiSel(){ const S = this.S, on = S.sel || S.hlOn; $('#bk').classList.toggle('bk-seln', on); $('#bk-sel').classList.toggle('on', S.sel); $('#bk-cp').classList.toggle('hidden', !on); },
  async copy(){ const S = this.S; let txt = String(getSelection()).trim(); if(!txt){ const d = document.createElement('div'); const pg = S.pages[S.cur]; d.innerHTML = pg && pg.html || ''; txt = d.innerText.trim(); }
    if(!txt) return toast('Nothing to copy on this page', 'warn'); try{ await navigator.clipboard.writeText(txt); toast('Copied', 'ok'); }catch(e){ const a = document.createElement('textarea'); a.value = txt; document.body.appendChild(a); a.select(); try{ document.execCommand('copy'); toast('Copied', 'ok'); }catch(_){ toast('Could not copy', 'err'); } a.remove(); } },
  gestures(){ const st = $('#bk-st'), S = this.S; if(!st) return; let d0 = 0, z0 = 1; const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    /* while zoomed or selecting, the page-flip library must not see swipes (they scroll / select instead) */
    ['mousedown', 'mousemove', 'mouseup', 'touchstart', 'touchmove', 'touchend'].forEach(ev => st.addEventListener(ev, e => { if(S.zoom > 1.001 || S.sel || S.hlOn || (e.touches && e.touches.length > 1)) e.stopPropagation(); }, true));
    st.addEventListener('touchstart', e => { if(e.touches.length === 2){ d0 = dist(e.touches); z0 = S.zoom; } }, { passive:true });
    st.addEventListener('touchmove', e => { if(e.touches.length === 2 && d0){ e.preventDefault(); const t = e.touches; this.zoom(((dist(t) / d0) * z0) / S.zoom, (t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2); } }, { passive:false });
    st.addEventListener('touchend', e => { if(e.touches.length < 2) d0 = 0; }, { passive:true });
    st.addEventListener('click', e => { if(Date.now() - (S.swiped || 0) < 500) return; if(S.zoom > 1.001 || S.sel || S.hlOn || e.target.closest('.bk-rc')) return; const r = st.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
      if(x < .28) this.pf?.flipPrev(); else if(x > .72) this.pf?.flipNext(); else this.focus(); });
    S.ft = setTimeout(() => this.focus(true), 3500);
    /* swipe left = next page, swipe right = previous page (own handler, works in both directions) */
    let sx = 0, sy = 0, multi = false, down = false;
    const sw0 = (x, y) => { sx = x; sy = y; down = true; }, sw1 = (x, y) => { if(!down) return; down = false; if(multi || S.zoom > 1.001 || S.sel || S.hlOn) return; const dx = x - sx, dy = y - sy;
      if(Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4){ S.swiped = Date.now(); if(dx < 0) this.pf?.flipNext(); else this.pf?.flipPrev(); } };
    st.addEventListener('touchstart', e => { if(e.touches.length > 1) multi = true; else { multi = false; sw0(e.touches[0].clientX, e.touches[0].clientY); } }, { passive:true });
    st.addEventListener('touchend', e => { if(e.touches.length === 0 && e.changedTouches.length) sw1(e.changedTouches[0].clientX, e.changedTouches[0].clientY); }, { passive:true });
    st.addEventListener('mousedown', e => { multi = false; sw0(e.clientX, e.clientY); });
    st.addEventListener('mouseup', e => sw1(e.clientX, e.clientY));
    st.addEventListener('wheel', e => { if(e.ctrlKey){ e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY); } }, { passive:false }); },
  /* ---- notes: private to the student, one list per page ---- */
  notes(i){ return (this.S.hl || []).filter(h => h.kind === 'note' && h.page === (i == null ? this.S.cur : i)); },
  noteUI(){ const S = this.S, b = $('#bk-nt'); if(b){ const n = this.notes().length; b.dataset.n = n || ''; b.classList.toggle('has', !!n); } const p = $('#bk-np'); if(!p || p.classList.contains('hidden')) return;
    p.querySelector('.bk-nl').innerHTML = this.notes().map(h => `<div class="bk-n"><span>${esc(h.anchor.text)}</span><button onclick="Book.delNote('${h.id}')" aria-label="Delete">✕</button></div>`).join('') || `<div class="bk-n mut">${t('No notes on this page yet.')}</div>`; },
  noteBox(){ const p = $('#bk-np'); p.classList.toggle('hidden'); if(!p.classList.contains('hidden')){ this.noteUI(); setTimeout(() => $('#bk-ni')?.focus(), 50); } },
  async addNote(){ const inp = $('#bk-ni'), txt = (inp.value || '').trim(); if(!txt) return; const S = this.S, row = { student_name:S.name, material_key:S.key, page:S.cur, kind:'note', anchor:{ text:txt.slice(0, 1000) }, color:'yellow' };
    let saved = { ...row, id:'l' + Date.now() }; if(Cloud.sb) try{ const x = await Cloud.sb.from('material_highlights').insert([row]).select(); if(!x.error) saved = x.data[0]; }catch(e){} S.hl.push(saved); inp.value = ''; this.noteUI(); toast('Note saved', 'ok'); },
  async delNote(id){ if(Cloud.sb && !String(id).startsWith('l')) try{ await Cloud.sb.from('material_highlights').delete().eq('id', id); }catch(e){} this.S.hl = this.S.hl.filter(h => !same(h.id, id)); this.noteUI(); },
  /* ---- highlights (notes pages): turn on the pencil, select text, pick a colour ---- */
  hlMode(){ const S = this.S; S.hlOn = !S.hlOn; $('#bk-hl').style.background = S.hlOn ? 'rgba(255,255,255,.3)' : ''; $('#bk-pal').classList.toggle('hidden', !S.hlOn); toast(S.hlOn ? 'Select some text, then pick a colour' : 'Highlight mode off', 'info'); this.uiSel(); this.build(S.cur); },
  apply(el, i){ (this.S.hl || []).filter(h => h.page === i && (!h.kind || h.kind === 'text')).forEach(h => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while((n = w.nextNode())){ const at = n.nodeValue.indexOf(h.anchor.text); if(at < 0) continue; const r = document.createRange(); r.setStart(n, at); r.setEnd(n, at + h.anchor.text.length); const m = document.createElement('mark'); m.className = 'mk ' + (h.color === 'green' ? 'g' : h.color === 'pink' ? 'p' : ''); m.dataset.id = h.id; try{ r.surroundContents(m); }catch(e){} break; } }); },
  /* highlights on PDF pages: remember the selected boxes as fractions of the page, draw them again on top */
  drawRects(d, i){ if(!d) return; d.querySelectorAll('.bk-rc').forEach(x => x.remove()); (this.S.hl || []).filter(h => h.page === i && h.kind === 'rect').forEach(h => (h.anchor.rects || []).forEach(q => { const b = document.createElement('i'); b.className = 'bk-rc ' + (h.color || 'yellow'); b.dataset.id = h.id || ''; b.style.cssText = `left:${q[0] * 100}%;top:${q[1] * 100}%;width:${q[2] * 100}%;height:${q[3] * 100}%`;
      b.onclick = async () => { if(!this.S.hlOn) return; if(Cloud.sb && h.id) try{ await Cloud.sb.from('material_highlights').delete().eq('id', h.id); }catch(e){} this.S.hl = this.S.hl.filter(z => z !== h); this.drawRects(d, i); toast('Highlight removed', 'info'); }; d.appendChild(b); })); },
  async hl(c){
    const sel = getSelection(), txt = sel.toString().trim(); if(!txt || sel.rangeCount === 0) return toast('Select some text first', 'warn');
    { const rg = sel.getRangeAt(0), an = rg.commonAncestorContainer, el = an.nodeType === 1 ? an : an.parentElement, tl = el && el.closest('.bk-tl'); if(tl){ const d = tl.closest('.bk-pg'), pb = d.getBoundingClientRect(), rects = Array.from(rg.getClientRects()).filter(q => q.width > 2 && q.height > 2).map(q => [(q.left - pb.left) / pb.width, (q.top - pb.top) / pb.height, q.width / pb.width, q.height / pb.height]);
        if(!rects.length) return toast('Select some text first', 'warn'); const row = { student_name:this.S.name, material_key:this.S.key, page:+d.dataset.i, kind:'rect', anchor:{ text:txt.slice(0, 200), rects }, color:{ y:'yellow', g:'green', p:'pink' }[c] };
        let saved = row; if(Cloud.sb) try{ const x = await Cloud.sb.from('material_highlights').insert([row]).select(); if(!x.error) saved = x.data[0]; }catch(e){} this.S.hl.push(saved); sel.removeAllRanges(); this.drawRects(d, +d.dataset.i); return; } }
    const r = sel.getRangeAt(0), pg = r.startContainer.parentElement?.closest('.bk-txt'); if(!pg || r.startContainer !== r.endContainer) return toast('Select within a single line or paragraph', 'warn');
    const row = { student_name:this.S.name, material_key:this.S.key, page:+pg.dataset.i, kind:'text', anchor:{ text:txt.slice(0, 200) }, color:{ y:'yellow', g:'green', p:'pink' }[c] };
    let saved = row; if(Cloud.sb) try{ const x = await Cloud.sb.from('material_highlights').insert([row]).select(); if(!x.error) saved = x.data[0]; }catch(e){}
    this.S.hl.push(saved); sel.removeAllRanges(); this.apply(pg, +pg.dataset.i);
  },
  async unhl(){ const sel = getSelection(), m = sel.anchorNode?.parentElement?.closest('mark'); if(!m) return toast('Tap on a highlight', 'warn'); const id = m.dataset.id; if(Cloud.sb && id) try{ await Cloud.sb.from('material_highlights').delete().eq('id', id); }catch(e){} this.S.hl = this.S.hl.filter(h => !same(h.id, id)); m.replaceWith(...m.childNodes); },
  close(){ const S = this.S; if(S){ clearTimeout(S.timer); clearTimeout(S.ft); this.save(); } if(this.pf){ try{ this.pf.destroy(); }catch(e){} this.pf = null; } $('#bk')?.remove(); document.body.style.overflow = ''; }
};
let _bkrz; addEventListener('resize', () => { if(!$('#bk') || !Book.S) return; clearTimeout(_bkrz); _bkrz = setTimeout(() => Book.build(Book.S.cur), 250); });
addEventListener('keydown', e => { if(!$('#bk')) return; if(e.key === 'ArrowRight') Book.pf?.flipNext(); if(e.key === 'ArrowLeft') Book.pf?.flipPrev(); if(e.key === 'Escape') Book.close(); });
