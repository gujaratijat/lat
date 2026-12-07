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
    ov.innerHTML = `<div class="bk-bar"><b></b><span id="bk-n"></span><button class="ib bk-t" onclick="Book.zoom(1/1.3)" aria-label="Zoom out">−</button><button class="ib bk-t" onclick="Book.zoom(1.3)" aria-label="Zoom in">+</button><button class="ib bk-t" id="bk-sel" onclick="Book.selMode()" title="Select / copy text">Aa</button><button class="ib bk-t bk-pen" id="bk-hl" title="Highlighter" aria-label="Highlighter" onclick="Book.hlMode()"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M3 21l1.6-5.4L15.2 5l3.8 3.8L8.4 19.4 3 21zM16.6 3.6l1.5-1.5a1.6 1.6 0 012.3 0l1.5 1.5a1.6 1.6 0 010 2.3l-1.5 1.5-3.8-3.8z"/></svg></button><button class="bk-x" onclick="Book.close()" aria-label="Close">✕</button></div>
      <div class="bk-stage" id="bk-st"><div id="bk-zw"><div id="bk-book"></div></div></div><div id="bk-pal" class="pm hidden">${[['yellow', '#ffe23c'], ['green', '#6edc6e'], ['pink', '#ff82b4'], ['blue', '#6ec8ff']].map(([k, c]) => `<button data-c="${k}" style="background:${c}" onclick="Book.pen('${k}')" aria-label="${k}"></button>`).join('')}<button data-c="erase" onclick="Book.pen('erase')" aria-label="Eraser">⌫</button><button onclick="Book.undoInk()" aria-label="Undo">↶</button></div>
      <div class="bk-foot"><button class="btn" onclick="Book.go(-1)">‹</button><input type="range" id="bk-r" min="1" value="1" oninput="Book.pf?.turnToPage(+this.value-1)"><button class="btn" onclick="Book.go(1)">›</button><button class="btn bk-tick" id="bk-tk" onclick="Book.tick()" aria-label="Mark page as read">✓</button><button class="btn bk-cp hidden" id="bk-cp" onclick="Book.copy()" aria-label="Copy">⧉</button></div>`;
    ov.querySelector('b').textContent = o.title; ov.insertAdjacentHTML('beforeend', '<div id="bk-ld"><div class="bk-sp"></div><b id="bk-pc">0%</b><div class="bk-pb"><i id="bk-pbi"></i></div><small id="bk-pt"></small></div>'); document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    const S = this.S = { name, key:o.key, pages:[], cur:0, read:new Set(), hl:[], hlOn:false, sel:false, zoom:1, timer:null, sv:null };
    this.ld = Loader.run(n => { const a = $('#bk-pc'); if(a){ a.textContent = n + '%'; $('#bk-pbi').style.width = n + '%'; } }); this.prog(3, 'Opening…'); const pfP = loadJS(this.CDN.pf); pfP.catch(() => {}); const userP = this.userData(name, o.key); userP.catch(() => {});
    try{
      let pdfLoaded = false; const npdf = o.items.filter(x => x.type === 'pdf').length || 1; let pi = 0;
      for(const it of o.items){
        if(it.type === 'text') this.paginate(it.content).forEach((c, i) => S.pages.push({ t:'html', html:this.md(c), mat:it.id, title:i ? '' : it.title }));
        else if(it.type === 'image') S.pages.push({ t:'img', src:it.url });
        else if(it.type === 'pdf'){ if(!pdfLoaded){ await loadJS(this.CDN.pdf); pdfjsLib.GlobalWorkerOptions.workerSrc = this.CDN.wk; pdfLoaded = true; this.prog(12, 'Loading book…'); }
          const k0 = pi++, task = pdfjsLib.getDocument({ url:it.url, disableAutoFetch:true, rangeChunkSize:262144 }); task.onProgress = q => { if(q.total) this.prog(12 + 60 * ((k0 + q.loaded / q.total) / npdf), 'Loading book…'); }; const doc = await task.promise; this.prog(12 + 60 * ((k0 + 1) / npdf), 'Loading book…'); for(let n = 1; n <= doc.numPages; n++) S.pages.push({ t:'pdf', doc, n }); }
      }
      this.prog(75, 'Almost ready…'); await pfP;
    }catch(e){ toast('Could not open the booklet: ' + e.message, 'err'); this.close(); return; }
    if(!S.pages.length){ toast('Nothing to read here yet', 'warn'); this.close(); return; } $('#bk-r').max = S.pages.length;
    const ud = await userP; const sv = ud.sv; S.read = new Set(String(sv.read_pages || '').split(',').filter(Boolean).map(Number)); S.cur = Math.min(sv.page || 0, S.pages.length - 1);
    S.hl = ud.hl; this.prog(88, 'Preparing page…');
    this.gestures(); this.inkInit(); this.build(S.cur);
  },
  prog(pc, txt){ if(!this.ld) return; this.ld.real = Math.max(this.ld.real, pc); if(txt){ const e = $('#bk-pt'); if(e) e.textContent = t(txt); } },
  async userData(name, key){ const out = { sv:null, hl:[] }; const lz = (async () => { out.sv = await this.load(name, key); })(); const hh = (async () => { if(Cloud.sb) try{ const r = await Cloud.sb.from('material_highlights').select('*').eq('student_name', name).eq('material_key', key); out.hl = r.data || []; }catch(e){} })(); await Promise.all([lz, hh]); return out; },
  warm(){ try{ loadJS(this.CDN.pf).catch(() => {}); loadJS(this.CDN.pdf).then(() => { try{ pdfjsLib.GlobalWorkerOptions.workerSrc = this.CDN.wk; }catch(_){} }).catch(() => {}); }catch(_){} },
  async load(name, key){ name = name || this.S.name; key = key || this.S.key; const loc = LS.get('bk_' + name + '_' + key, null); let best = loc || {};
    if(Cloud.sb) try{ const { data } = await Cloud.sb.from('reading_progress').select('*').eq('student_name', name).eq('material_key', key).maybeSingle(); if(data && (!loc || new Date(data.updated_at) > new Date(loc.t || 0))) best = data; }catch(e){}
    return best; },
  build(start){
    const S = this.S; if(this.pf){ try{ this.pf.destroy(); }catch(e){} this.pf = null; }
    const box = $('#bk-book'); if(!box) return; box.innerHTML = ''; S.done = new Set();
    const st = $('#bk-st'), W = st.clientWidth, H = st.clientHeight, R = 1.414, por = W < 720 || W < H, pw = por ? Math.min(W, H / R) : Math.min(W / 2, H / R), ph = pw * R;
    box.style.width = (por ? pw : pw * 2) + 'px'; box.style.height = ph + 'px'; S.bw = por ? pw : pw * 2; S.bh = ph; this.applyZoom(); box.style.setProperty('--fs', Math.max(11, pw / 28) + 'px');
    S.pages.forEach((p, i) => { const d = document.createElement('div'); d.className = 'bk-pg'; d.dataset.i = i; d.dataset.density = 'soft'; this.fill(d, p, i); box.appendChild(d); });
    const pf = new St.PageFlip(box, { width:pw, height:ph, size:'stretch', minWidth:por ? Math.floor(pw * .8) : 150, maxWidth:2400, disableFlipByClick:true, minHeight:200, maxHeight:2000, showCover:false, usePortrait:por, startPage:start, mobileScrollSupport:false, maxShadowOpacity:.4, flippingTime:600, useMouseEvents:false });
    pf.loadFromHTML(box.querySelectorAll('.bk-pg')); pf.on('flip', e => this.mark(e.data)); this.pf = pf; const first = this.render(start); setTimeout(() => this.mark(start), 0); Promise.race([first, new Promise(r => setTimeout(r, 6000))]).then(() => { const r = this.ld; this.ld = null; if(r) r.finish(() => { const l = $('#bk-ld'); if(l){ l.classList.add('out'); setTimeout(() => l.remove(), 350); } }); });
  },
  fill(d, p, i){
    if(p.t === 'cover') d.innerHTML = `<div class="bk-txt center" style="display:grid;place-content:center;height:100%;background:linear-gradient(160deg,#1f3a73,#2c4d92);color:#fff"><div style="font-size:1.8em;font-weight:700">${esc(p.title)}</div><div style="margin-top:10px;opacity:.8">${esc(p.sub)}</div><div style="margin-top:24px;color:#c8962e">${esc(CFG.ORG)}</div></div>`;
    else if(p.t === 'end') d.innerHTML = `<div class="bk-txt center" style="display:grid;place-content:center;height:100%"><div style="font-size:1.6em">✔</div><div>End of booklet</div></div>`;
    else if(p.t === 'html'){ setTimeout(() => this.decor(d, i), 0); d.innerHTML = `<div class="bk-txt" data-i="${i}">${p.title ? `<div class="mut" style="margin-bottom:6px">${esc(p.title)}</div>` : ''}${p.html}</div>`; this.apply(d.firstChild, i); }
  },
  async render(k){ const S = this.S, p = S.pages[k]; if(!p || S.done.has(k)) return; S.done.add(k); const d = document.querySelector(`#bk-book .bk-pg[data-i="${k}"]`); if(!d) return;
    try{ if(p.t === 'img') d.innerHTML = `<img src="${esc(p.src)}" alt="">`; else if(p.t === 'pdf'){ const pg = await p.doc.getPage(p.n), b = pg.getViewport({ scale:1 }), sc = Math.min(4, Math.max(1, (d.clientWidth || 400) * (devicePixelRatio || 1) * 1.6 / b.width)), v = pg.getViewport({ scale:sc }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await pg.render({ canvasContext:c.getContext('2d'), viewport:v }).promise; d.appendChild(c); try{ const k0 = Math.min(d.clientWidth / b.width, d.clientHeight / b.height), vw = b.width * k0, vh = b.height * k0, tl = document.createElement('div'); tl.className = 'bk-tl'; tl.style.cssText = 'width:' + vw + 'px;height:' + vh + 'px;left:' + (d.clientWidth - vw) / 2 + 'px;top:' + (d.clientHeight - vh) / 2 + 'px;'; d.appendChild(tl); const tc = await pg.getTextContent(); await pdfjsLib.renderTextLayer({ textContentSource:tc, container:tl, viewport:pg.getViewport({ scale:k0 }), textDivs:[] }).promise; }catch(e2){} this.drawRects(d, k); } this.decor(d, k); }catch(e){ S.done.delete(k); } },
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
  zoom(f, cx, cy){ const S = this.S, st = $('#bk-st'); if(!S || !st || S.hold || S.nz || S.th) return; const z0 = S.zoom, z = Math.max(1, Math.min(4, z0 * f)); if(Math.abs(z - z0) < 0.001) return;
    const r = st.getBoundingClientRect(), px = cx == null ? r.width / 2 : cx - r.left, py = cy == null ? r.height / 2 : cy - r.top, ox = (st.scrollLeft + px) / z0, oy = (st.scrollTop + py) / z0;
    S.zoom = z; this.applyZoom(); st.scrollLeft = ox * z - px; st.scrollTop = oy * z - py; if(z <= 1.001){ st.scrollLeft = 0; st.scrollTop = 0; } },
  focus(on){ const o = $('#bk'); if(o) o.classList.toggle('bk-focus', on === undefined ? !o.classList.contains('bk-focus') : on); },
  selMode(){ const S = this.S; S.sel = !S.sel; if(S.sel) S.hlOn = false; this.uiSel(); toast(S.sel ? 'Select text, then tap ⧉ to copy. Turn off to flip pages by swiping.' : 'Select mode off', 'info'); },
  uiSel(){ const S = this.S; $('#bk').classList.toggle('bk-seln', !!S.sel); $('#bk').classList.toggle('bk-inking', !!S.hlOn); $('#bk-sel').classList.toggle('on', !!S.sel); $('#bk-hl').classList.toggle('on', !!S.hlOn); $('#bk-cp').classList.toggle('hidden', !S.sel); $('#bk-pal').classList.toggle('hidden', !S.hlOn); },
  async copy(){ const S = this.S; let txt = String(getSelection()).trim(); if(!txt){ const d = document.createElement('div'); const pg = S.pages[S.cur]; d.innerHTML = pg && pg.html || ''; txt = d.innerText.trim(); }
    if(!txt) return toast('Nothing to copy on this page', 'warn'); try{ await navigator.clipboard.writeText(txt); toast('Copied', 'ok'); }catch(e){ const a = document.createElement('textarea'); a.value = txt; document.body.appendChild(a); a.select(); try{ document.execCommand('copy'); toast('Copied', 'ok'); }catch(_){ toast('Could not copy', 'err'); } a.remove(); } },
  /* ---- page turn like a real book: the old page is cut into strips that bend around the spine while the next page waits underneath ---- */
  snapImg(c){ try{ const k = Math.min(1, (this.S.cw * 2) / c.width), t = document.createElement('canvas'); t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k)); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', .85); }catch(_){ return ''; } },
  clone(pg, w, h){ const sc = w / (pg.offsetWidth || w), src = pg.cloneNode(true); src.querySelectorAll('.bk-tl,.bk-tx,.bk-ed').forEach(x => x.remove()); const oc = pg.querySelectorAll('canvas');
    src.querySelectorAll('canvas').forEach((c, i) => { const u = this.S.snaps && this.S.snaps[i]; if(!u){ c.remove(); return; } const im = document.createElement('img'); im.src = u; im.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%'; c.replaceWith(im); });
    Object.assign(src.style, { position:'absolute', left:'0', top:'0', width:(pg.offsetWidth || w) + 'px', height:(pg.offsetHeight || h) + 'px', transform:sc !== 1 ? `scale(${sc})` : 'none', margin:'0', transformOrigin:'0 0', display:'block', visibility:'visible' }); return src; },
  curlStart(dir, sy){ const S = this.S, st = $('#bk-st'), pg = this.pageEl(S.cur), to = S.cur + dir; if(!pg || S.cv) return false;
    const r = pg.getBoundingClientRect(), sr = st.getBoundingClientRect(), w = r.width, h = r.height; S.cw = w;
    const yy = sy == null ? .88 : Math.min(1, Math.max(0, (sy - r.top) / h)), corner = yy < .33 || yy > .67, cy = yy < .33 ? 0 : yy > .67 ? h : yy * h;
    S.snaps = [...pg.querySelectorAll('canvas')].map(c => this.snapImg(c));
    const ov = document.createElement('div'); ov.className = 'bk-curl'; ov.style.cssText = `left:${r.left - sr.left}px;top:${r.top - sr.top}px;width:${w}px;height:${h}px`;
    const shd = document.createElement('div'), stay = document.createElement('div'), fw = document.createElement('div'), fl = document.createElement('div'), fs = document.createElement('div');
    shd.className = 'bk-csh'; stay.className = 'bk-cl'; fw.className = 'bk-fw'; fl.className = 'bk-fl'; fs.className = 'bk-fs'; stay.appendChild(this.clone(pg, w, h)); fl.appendChild(fs); fw.appendChild(fl); ov.append(shd, stay, fw);
    st.appendChild(ov); S.cv = { ov, shd, stay, fw, fl, fs, dir, w, h, cy, corner, to, base:S.cur, p:0, dy:0 };
    try{ this.pf.turnToPage(to); }catch(_){} if(S.cur !== to) this.mark(to); this.setCurl(0); return true; },
  setCurl(p, dy){ const v = this.S.cv; if(!v) return; v.p = p; if(dy != null) v.dy = dy; const { w, h, cy, dir } = v, mx = x => dir > 0 ? x : w - x, hid = 'polygon(0 0,0 0,0 0)';
    if(p < .004){ v.stay.style.clipPath = 'none'; v.fw.style.display = 'none'; v.shd.style.display = 'none'; return; } v.fw.style.display = ''; v.shd.style.display = '';
    const Cx = w, Cy = cy, Px = w - 2 * w * Math.min(1.02, p), Py = Math.max(-.3 * h, Math.min(1.3 * h, cy + v.dy * 1.3 + (h / 2 - cy) * Math.min(1, p * 2.2) * (v.corner ? .45 : 0)));
    let nx = Px - Cx, ny = Py - Cy; const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len; const Mx = (Cx + Px) / 2, My = (Cy + Py) / 2, f = (x, y) => (x - Mx) * nx + (y - My) * ny;
    const clip = (poly, sg) => { const out = []; for(let i = 0; i < poly.length; i++){ const a = poly[i], b = poly[(i + 1) % poly.length], fa = sg * f(a[0], a[1]), fb = sg * f(b[0], b[1]); if(fa >= 0) out.push(a); if((fa >= 0) !== (fb >= 0)){ const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
    const rect = [[0, 0], [w, 0], [w, h], [0, h]], str = poly => poly.length < 3 ? hid : 'polygon(' + poly.map(q => mx(q[0]).toFixed(1) + 'px ' + q[1].toFixed(1) + 'px').join(',') + ')';
    v.stay.style.clipPath = str(clip(rect, 1)); const fp = clip(rect, -1), fps = str(fp);
    /* the lifted flap is the free-edge side of the fold, mirrored across the crease */
    const rnx = dir > 0 ? nx : -nx, rMx = mx(Mx), R00 = 1 - 2 * rnx * rnx, R01 = -2 * rnx * ny, R11 = 1 - 2 * ny * ny, k = 2 * (rMx * rnx + My * ny);
    v.fl.style.clipPath = fps; v.fl.style.transform = `matrix(${R00.toFixed(5)},${R01.toFixed(5)},${R01.toFixed(5)},${R11.toFixed(5)},${(k * rnx).toFixed(2)},${(k * ny).toFixed(2)})`;
    /* shading: gradient measured from the crease into the flap (paper back) and onto the page underneath */
    const dx = -rnx, dy2 = -ny, ang = Math.atan2(dx, -dy2), L = Math.abs(w * Math.sin(ang)) + Math.abs(h * Math.cos(ang)), tm = ((rMx - w / 2) * dx + (My - h / 2) * dy2 + L / 2) / L * 100, px = n => (n / L * 100).toFixed(2), d = (ang * 180 / Math.PI).toFixed(2);
    const fade = Math.min(1, p * 5);
    v.fs.style.background = `linear-gradient(${d}deg,rgba(0,0,0,${(.5 * fade).toFixed(2)}) ${tm.toFixed(2)}%,rgba(255,255,255,${(.5 * fade).toFixed(2)}) ${(tm + +px(26)).toFixed(2)}%,rgba(0,0,0,${(.1 * fade).toFixed(2)}) ${(tm + +px(90)).toFixed(2)}%,rgba(0,0,0,${(.2 * fade).toFixed(2)}) 100%)`;
    v.shd.style.clipPath = fps; v.shd.style.background = `linear-gradient(${d}deg,rgba(0,0,0,${(.3 * fade).toFixed(2)}) ${tm.toFixed(2)}%,rgba(0,0,0,0) ${(tm + +px(46)).toFixed(2)}%)`; },
  animP(to, ms, done){ const v = this.S.cv; if(!v) return done && done(); const p0 = v.p, t0 = performance.now(), d = Math.max(60, ms * Math.abs(to - p0)); const step = t => { const k = Math.min(1, (t - t0) / d), e = k < .5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k); this.setCurl(p0 + (to - p0) * e); if(k < 1) requestAnimationFrame(step); else done && done(); }; requestAnimationFrame(step); },
  curlEnd(commit){ const S = this.S, v = S.cv; if(!v) return; if(!commit){ try{ this.pf.turnToPage(v.base); }catch(_){} if(S.cur !== v.base) this.mark(v.base); } v.ov.remove(); S.cv = null; },
  drag(dx, reset, dy, sy){ const S = this.S, zw = $('#bk-zw'), st = $('#bk-st'); if(!zw || !st) return;
    if(reset){ if(S.cv && !S.busyAnim){ S.busyAnim = true; this.animP(0, 260, () => { S.busyAnim = false; this.curlEnd(false); }); } else if(!S.cv) this.snap(); return; }
    if(S.busyAnim) return;
    if(!S.cv){ const dir = dx < 0 ? 1 : -1, to = S.cur + dir, ok = to >= 0 && to < S.pages.length;
      if(!ok){ const a = Math.min(1, Math.abs(dx) / (st.clientWidth * .85)) * 8; S.ang = a; S.dir = dir; zw.style.transformOrigin = dir > 0 ? '0 50%' : '100% 50%'; zw.style.transform = `perspective(1100px) rotateY(${-dir * a}deg)`; return; }
      if(!this.curlStart(dir, sy)) return; S.t0 = performance.now(); }
    const v = S.cv, w = st.clientWidth * .9, mv = v.dir > 0 ? -dx : dx; this.setCurl(Math.max(0, Math.min(1, mv / w)), dy || 0); },
  snap(){ const S = this.S, zw = $('#bk-zw'); if(!zw) return; const ang = S.ang || 0, sgn = -(S.dir || 1); zw.style.transform = ''; if(ang > .5 && zw.animate) zw.animate([{ transform:`perspective(1100px) rotateY(${sgn * ang}deg)` }, { transform:`perspective(1100px) rotateY(0deg)` }], { duration:180, easing:'ease-out' }); S.ang = 0; },
  release(dx){ const S = this.S, v = S.cv; if(!v){ this.snap(); return; } const fast = performance.now() - (S.t0 || 0) < 260 && Math.abs(dx) > 40; S.busyAnim = true;
    if(v.p > .25 || fast) this.animP(1.02, 420, () => { S.busyAnim = false; this.curlEnd(true); }); else this.animP(0, 320, () => { S.busyAnim = false; this.curlEnd(false); }); },
  go(dir){ const S = this.S, to = S.cur + dir; if(!this.pf || S.busyAnim || S.cv || to < 0 || to >= S.pages.length) return; if(!this.curlStart(dir)) return; S.busyAnim = true; this.animP(1.02, 650, () => { S.busyAnim = false; this.curlEnd(true); }); },
  gestures(){ const st = $('#bk-st'), S = this.S; if(!st) return; let d0 = 0, z0 = 1, pan = null; const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    st.addEventListener('touchstart', e => { const tc = e.touches;
      if(tc.length === 1){ const n = e.target.closest && e.target.closest('.bk-tx:not(.bk-ed)'); S.th = n && n._n ? { el:n, at:Date.now(), x:tc[0].clientX, y:tc[0].clientY, mv:false } : null; pan = S.zoom > 1.001 && !S.th ? { x:tc[0].clientX, y:tc[0].clientY } : null; }
      if(tc.length === 2){ pan = null; const H = S.th; if(H && !S.nz){ const q = H.el._n, a0 = q.h.anchor || {}; S.nz = { t:H.el, h:q.h, d:q.d, i:q.i, fs:q.fs, id:tc[0].identifier, d0:dist(tc) || 1, s0:a0.s || 1, s:a0.s || 1, fx:tc[0].clientX, fy:tc[0].clientY, ox:parseFloat(H.el.style.left) / 100, oy:parseFloat(H.el.style.top) / 100, nx:parseFloat(H.el.style.left) / 100, ny:parseFloat(H.el.style.top) / 100 }; S.nzAt = Date.now(); d0 = 0; H.el.classList.add('mv'); }
        else if(H || S.hold || S.nz){ d0 = 0; }   /* a note is being held: the page zoom stays locked */ else { d0 = dist(tc); z0 = S.zoom; } } }, { passive:true, capture:true });
    st.addEventListener('touchmove', e => { const q1 = e.touches[0]; if(e.touches.length === 1 && S.th && Math.hypot(q1.clientX - S.th.x, q1.clientY - S.th.y) > 8) S.th.mv = true;
      if(e.touches.length === 1 && pan && S.zoom > 1.001 && !S.hlOn && !S.sel && !S.ne && !S.nz){ e.preventDefault(); st.scrollLeft -= q1.clientX - pan.x; st.scrollTop -= q1.clientY - pan.y; pan.x = q1.clientX; pan.y = q1.clientY; S.swiped = Date.now(); return; }
      if(S.nz && e.touches.length >= 2){ e.preventDefault(); const z = S.nz; z.s = Math.min(5, Math.max(.5, z.s0 * dist(e.touches) / z.d0)); z.t.style.fontSize = z.fs * z.s + 'px';
        const f1 = [...e.touches].find(q => q.identifier === z.id) || e.touches[0], r = z.d.getBoundingClientRect(); z.nx = Math.min(.96, Math.max(0, z.ox + (f1.clientX - z.fx) / r.width)); z.ny = Math.min(.97, Math.max(0, z.oy + (f1.clientY - z.fy) / r.height)); z.t.style.left = z.nx * 100 + '%'; z.t.style.top = z.ny * 100 + '%'; S.nzAt = Date.now(); return; } if(e.touches.length === 2 && d0){ e.preventDefault(); const t = e.touches; this.zoom(((dist(t) / d0) * z0) / S.zoom, (t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2); } }, { passive:false, capture:true });
    st.addEventListener('touchend', async e => { if(e.touches.length < 2) d0 = 0; if(e.touches.length === 0){ pan = null; if(!S.nz){ S.hold = null; S.th = null; } } const z = S.nz; if(z && e.touches.length < 2){ S.nz = null; S.hold = null; S.th = null; S.nzAt = Date.now(); S.swiped = Date.now(); z.t.classList.remove('mv'); z.h.anchor = { ...z.h.anchor, s:+z.s.toFixed(3), x:+z.nx.toFixed(4), y:+z.ny.toFixed(4) }; if(Cloud.sb && z.h.id && !String(z.h.id).startsWith('l')) try{ await Cloud.sb.from('material_highlights').update({ anchor:z.h.anchor }).eq('id', z.h.id); }catch(_){} this.drawPins(z.d, z.i); } }, { passive:true, capture:true });
    st.addEventListener('click', e => { if(Date.now() - (S.swiped || 0) < 500 || Date.now() - (S.lpAt || 0) < 700 || e.target.closest('.bk-tx')) return; if(S.zoom > 1.001 || S.sel || S.hlOn || e.target.closest('.bk-rc')) return; const r = st.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
      this.focus(); });   /* tap only shows / hides the bars; pages change by swipe (or the ‹ › buttons) */
    S.ft = setTimeout(() => this.focus(true), 3500);
    /* swipe left = next page, swipe right = previous page (own handler, works in both directions) */
    let sx = 0, sy = 0, multi = false, down = false, drag = false;
    const off = () => S.busyAnim || S.zoom > 1.001 || S.sel || S.hlOn || S.ne;
    const sw0 = (x, y) => { sx = x; sy = y; down = true; drag = false; };
    const swm = (x, y, e) => { if(!down || multi || off()) return; const dx = x - sx, dy = y - sy; if(!drag){ if(Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) drag = true; else return; }
      S.swiped = Date.now(); if(e && e.cancelable) e.preventDefault(); this.drag(dx, false, dy, sy); };
    const sw1 = (x, y) => { if(!down) return; down = false; if(!drag) return; drag = false; if(multi || off()) return this.drag(0, true); this.release(x - sx); };
    st.addEventListener('touchstart', e => { if(e.target.closest && e.target.closest('.bk-tx')){ down = false; return; } if(e.touches.length > 1){ multi = true; if(drag){ drag = false; this.drag(0, true); } } else { multi = false; sw0(e.touches[0].clientX, e.touches[0].clientY); } }, { passive:true, capture:true });
    st.addEventListener('touchmove', e => { if(e.touches.length === 1) swm(e.touches[0].clientX, e.touches[0].clientY, e); }, { passive:false, capture:true });
    st.addEventListener('touchend', e => { if(e.touches.length === 0 && e.changedTouches.length) sw1(e.changedTouches[0].clientX, e.changedTouches[0].clientY); }, { passive:true, capture:true });
    st.addEventListener('touchcancel', () => { if(drag){ drag = false; down = false; this.drag(0, true); } }, { passive:true, capture:true });
    st.addEventListener('mousedown', e => { if(e.target.closest && e.target.closest('.bk-tx')){ down = false; return; } multi = false; sw0(e.clientX, e.clientY); }, true);
    let mp = null; st.addEventListener('mousedown', e => { mp = S.zoom > 1.001 && !S.hlOn && !S.sel && !e.target.closest('.bk-tx') ? { x:e.clientX, y:e.clientY } : null; }, true);
    st.addEventListener('mousemove', e => { if(mp && e.buttons){ st.scrollLeft -= e.clientX - mp.x; st.scrollTop -= e.clientY - mp.y; mp.x = e.clientX; mp.y = e.clientY; S.swiped = Date.now(); return; } if(e.buttons) swm(e.clientX, e.clientY, e); }, true);
    st.addEventListener('mouseup', e => sw1(e.clientX, e.clientY), true);
    st.addEventListener('wheel', e => { if(e.ctrlKey && !S.hold && !S.th){ e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY); } }, { passive:false });
    /* while zoomed or selecting, the page-flip library must not see swipes (they scroll / select instead) */
    ['mousedown', 'mousemove', 'mouseup', 'touchstart', 'touchmove', 'touchend'].forEach(ev => st.addEventListener(ev, e => { if(S.zoom > 1.001 || S.sel || S.hlOn || (e.touches && e.touches.length > 1)) e.stopPropagation(); }, true)); },

  /* ---- highlighter pen: pick a colour, drag anywhere on the page (text, photo or scan) ---- */
  pen(k){ const S = this.S; S.pen = k || 'yellow'; document.querySelectorAll('#bk-pal button[data-c]').forEach(b => b.classList.toggle('on', b.dataset.c === S.pen)); },
  inkSvg(d){ let v = d.querySelector(':scope > .bk-ink'); if(!v){ v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); v.setAttribute('class', 'bk-ink'); v.setAttribute('viewBox', '0 0 1000 1414'); v.setAttribute('preserveAspectRatio', 'none'); d.appendChild(v); } return v; },
  poly(h){ const e = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); e.setAttribute('points', (h.anchor.pts || []).map(q => (q[0] * 1000).toFixed(1) + ',' + (q[1] * 1414).toFixed(1)).join(' ')); e.setAttribute('class', 'bk-st-' + (h.color || 'yellow')); return e; },
  drawInk(d, i){ if(!d) return; const v = this.inkSvg(d); v.innerHTML = ''; (this.S.hl || []).filter(h => h.page === i && h.kind === 'ink').forEach(h => v.appendChild(this.poly(h))); },
  /* notes = plain text written straight on the page (tap and hold to start, tap the text to edit, empty it to delete) */
  drawPins(d, i){ if(!d) return; const S = this.S; d.querySelectorAll(':scope > .bk-tx').forEach(x => x.remove()); const fs = Math.max(9, d.clientWidth * .034);
    this.notes(i).forEach((h, n) => { if(S.ne && S.ne.h === h) return; const a = h.anchor || {}, x = a.x != null ? a.x : .06, y = a.y != null ? a.y : Math.min(.9, .03 + n * .05);
      const t = document.createElement('div'); t.className = 'bk-tx'; t.textContent = a.text || ''; t.style.cssText = `left:${x * 100}%;top:${y * 100}%;max-width:${Math.max(20, 96 - x * 100)}%;font-size:${fs * (a.s || 1)}px`;
      let g = null, ht = null; t.style.touchAction = 'none'; t._n = { h, d, i, fs };
      t.onpointerdown = e => { e.stopPropagation(); try{ t.setPointerCapture(e.pointerId); }catch(_){} g = { cx:e.clientX, cy:e.clientY, ox:x, oy:y, nx:x, ny:y, mv:false };
        S.hold = { t, h, d, i, fs, at:Date.now(), mv:false }; clearTimeout(ht); ht = setTimeout(() => { if(g && !g.mv && S.hold && S.hold.t === t){ t.classList.add('mv'); try{ navigator.vibrate && navigator.vibrate(12); }catch(_){} } }, 250); };
      t.onpointermove = e => { if(S.nz || !g) return; const r = d.getBoundingClientRect(); if(!g.mv && Math.hypot(e.clientX - g.cx, e.clientY - g.cy) < 6) return; g.mv = true; if(S.hold) S.hold.mv = true; e.preventDefault();
        g.nx = Math.min(.96, Math.max(0, g.ox + (e.clientX - g.cx) / r.width)); g.ny = Math.min(.97, Math.max(0, g.oy + (e.clientY - g.cy) / r.height)); t.style.left = g.nx * 100 + '%'; t.style.top = g.ny * 100 + '%'; t.classList.add('mv'); };
      t.onpointerup = async e => { e.stopPropagation(); clearTimeout(ht); if(S.hold && S.hold.t === t) S.hold = null; const q = g; g = null; t.classList.remove('mv'); if(!q || Date.now() - (S.nzAt || 0) < 700) return; if(!q.mv){ this.noteOpen(d, i, x, y, h); return; }
        S.swiped = Date.now(); h.anchor = { ...h.anchor, x:+q.nx.toFixed(4), y:+q.ny.toFixed(4) }; if(Cloud.sb && h.id && !String(h.id).startsWith('l')) try{ await Cloud.sb.from('material_highlights').update({ anchor:h.anchor }).eq('id', h.id); }catch(_){} this.drawPins(d, i); };
      t.onpointercancel = () => { clearTimeout(ht); if(S.hold && S.hold.t === t && !S.nz) S.hold = null; g = null; t.classList.remove('mv'); }; d.appendChild(t); }); },
  decor(d, i){ this.drawRects(d, i); this.drawInk(d, i); this.drawPins(d, i); },
  pageEl(i){ return document.querySelector(`#bk-book .bk-pg[data-i="${i}"]`); },
  async undoInk(){ const S = this.S, h = (S.undo || []).pop(); if(!h){ toast('Nothing to undo', 'info'); return; } await this.rmHl(h); },
  async rmHl(h){ const S = this.S; if(Cloud.sb && h.id && !String(h.id).startsWith('l')) try{ await Cloud.sb.from('material_highlights').delete().eq('id', h.id); }catch(e){} S.hl = S.hl.filter(z => z !== h); this.drawInk(this.pageEl(h.page), h.page); },
  inkInit(){ const st = $('#bk-st'), S = this.S, NS = 'http://www.w3.org/2000/svg'; let pg = null, pts = [], tmp = null, lp = null, lx = 0, ly = 0, ids = new Set(), erasing = false, drawing = false;
    const pageAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('.bk-pg') : null; };
    const frac = (d, x, y) => { const r = d.getBoundingClientRect(); return [Math.min(1, Math.max(0, (x - r.left) / r.width)), Math.min(1, Math.max(0, (y - r.top) / r.height))]; };
    const near = (pts, f) => { const k = 1.414; for (let j = 0; j < pts.length; j++) { const a = pts[j], b = pts[j + 1] || a, ax = a[0], ay = a[1] * k, bx = b[0], by = b[1] * k, px = f[0], py = f[1] * k, dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0; if (Math.hypot(px - ax - t * dx, py - ay - t * dy) < .035) return true; } return false; };
    const erase = (d, x, y) => { const i = +d.dataset.i, f = frac(d, x, y), hit = (S.hl || []).filter(h => h.page === i && h.kind === 'ink' && near(h.anchor.pts || [], f)); hit.forEach(h => this.rmHl(h)); };
    const cancel = () => { clearTimeout(lp); lp = null; if(tmp){ tmp.remove(); tmp = null; } drawing = false; erasing = false; pts = []; };
    st.addEventListener('pointerdown', e => { ids.add(e.pointerId); if(ids.size > 1){ cancel(); return; } if(e.target.closest('.bk-tx')) return;
      pg = pageAt(e.clientX, e.clientY); if(!pg) return;
      if(S.hlOn){ e.preventDefault(); try{ st.setPointerCapture(e.pointerId); }catch(_){}
        if(S.pen === 'erase'){ erasing = true; erase(pg, e.clientX, e.clientY); return; }
        drawing = true; pts = [frac(pg, e.clientX, e.clientY)]; tmp = document.createElementNS(NS, 'polyline'); tmp.setAttribute('class', 'bk-st-' + S.pen); this.inkSvg(pg).appendChild(tmp); return; }
      if(S.sel) return;
      lx = e.clientX; ly = e.clientY;                                           /* tap and hold = write a note here */
      lp = setTimeout(() => { lp = null; S.lpAt = Date.now(); const d = pageAt(lx, ly); if(!d) return; try{ navigator.vibrate && navigator.vibrate(18); }catch(_){} const f = frac(d, lx, ly); this.noteOpen(d, +d.dataset.i, f[0], f[1], null); }, 520); });
    st.addEventListener('pointermove', e => { if(lp && Math.hypot(e.clientX - lx, e.clientY - ly) > 10){ clearTimeout(lp); lp = null; }
      if(drawing && pg){ const f = frac(pg, e.clientX, e.clientY), l = pts[pts.length - 1]; if(Math.hypot(f[0] - l[0], (f[1] - l[1]) * 1.414) > .004){ pts.push(f); tmp.setAttribute('points', pts.map(q => (q[0] * 1000).toFixed(1) + ',' + (q[1] * 1414).toFixed(1)).join(' ')); } }
      else if(erasing && pg) erase(pg, e.clientX, e.clientY); });
    const end = async e => { ids.delete(e.pointerId); clearTimeout(lp); lp = null; if(S.ne && S.ne.ta && Date.now() - (S.lpAt || 0) < 1500){ try{ S.ne.ta.focus(); }catch(_){} } if(!drawing || !pg){ erasing = false; return; } drawing = false; const d = pg, mine = pts.slice(); if(tmp){ tmp.remove(); tmp = null; } if(mine.length < 2) return;
      const xs = mine.map(q => q[0]), ys = mine.map(q => q[1]), w = Math.max(...xs) - Math.min(...xs), h = (Math.max(...ys) - Math.min(...ys)) * 1.414; let out = mine;
      if(w > .06 && h < w * .35){ const y = ys.reduce((a, b) => a + b, 0) / ys.length; out = [[Math.min(...xs), y], [Math.max(...xs), y]]; }       /* a sideways drag becomes a neat straight marker line */
      else if(out.length > 160){ const k = Math.ceil(out.length / 160); out = out.filter((_, i) => i % k === 0 || i === out.length - 1); }
      out = out.map(q => [+q[0].toFixed(4), +q[1].toFixed(4)]);
      const row = { student_name:S.name, material_key:S.key, page:+d.dataset.i, kind:'ink', anchor:{ pts:out }, color:S.pen }; let saved = { ...row, id:'l' + Date.now() };
      S.hl.push(saved); (S.undo = S.undo || []).push(saved); this.drawInk(d, row.page);
      if(Cloud.sb) try{ const x = await Cloud.sb.from('material_highlights').insert([row]).select(); if(!x.error && x.data && x.data[0]){ Object.assign(saved, x.data[0]); } }catch(_){} };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', e => { ids.delete(e.pointerId); cancel(); }); },
  /* ---- notes: tap and hold on the page; a 📝 pin stays where you pressed ---- */
  noteOpen(d, i, x, y, h){ const S = this.S; if(S.ne) this.noteClose(); S.ne = { d, i, x, y, h, s:(h && h.anchor.s) || 1 }; this.drawPins(d, i);
    const w = document.createElement('div'); w.className = 'bk-tx bk-ed'; w.style.cssText = `left:${x * 100}%;top:${y * 100}%;max-width:${Math.max(30, 96 - x * 100)}%`;
    const ta = document.createElement('textarea'); ta.rows = 1; ta.value = h ? h.anchor.text : ''; ta.placeholder = t('Write here...'); const base = d.clientWidth * .034, sz = () => { ta.style.fontSize = Math.max(16, base * S.ne.s) + 'px'; }; sz();
    const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; ta.style.width = Math.min(d.clientWidth * (Math.max(30, 96 - x * 100) / 100), Math.max(120, (ta.value.length + 2) * 9)) + 'px'; }; ta.oninput = fit;
    ta.onkeydown = e => { e.stopPropagation(); if(e.key === 'Escape'){ ta.value = h ? h.anchor.text : ''; ta.blur(); } };
    ta.onblur = () => setTimeout(() => { if(S.ne && S.ne.el === w) this.noteSave(); }, 120);
    const dl = document.createElement('button'); dl.className = 'bk-xd'; dl.textContent = '\u2715'; dl.setAttribute('aria-label', 'Delete'); dl.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); }; dl.onclick = e => { e.stopPropagation(); ta.value = ''; this.noteSave(); };
    const mk = (txt, f, lab) => { const b = document.createElement('button'); b.className = 'bk-xd bk-zs'; b.textContent = txt; b.setAttribute('aria-label', lab); b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); }; b.onclick = e => { e.stopPropagation(); if(!S.ne) return; S.ne.s = Math.min(5, Math.max(.5, S.ne.s * f)); sz(); fit(); }; return b; };
    w.append(ta, mk('A\u2212', 1 / 1.2, 'Smaller'), mk('A+', 1.2, 'Bigger'), dl); ['pointerdown', 'click'].forEach(k => w.addEventListener(k, e => e.stopPropagation())); d.appendChild(w); S.ne.el = w; S.ne.ta = ta; fit(); S.neFocus = Date.now(); ta.focus(); },
  noteClose(){ const n = this.S && this.S.ne; if(!n) return; this.S.ne = null; if(n.el) n.el.remove(); this.drawPins(n.d, n.i); },
  async noteSave(){ const S = this.S, n = S.ne; if(!n) return; const txt = n.ta.value.trim(); S.ne = null; n.el.remove();
    if(!txt){ if(n.h) await this.delNote(n.h.id); this.drawPins(n.d, n.i); return; }
    if(n.h){ n.h.anchor = { ...n.h.anchor, text:txt.slice(0, 1000), x:n.x, y:n.y, s:+n.s.toFixed(3) }; if(Cloud.sb && n.h.id && !String(n.h.id).startsWith('l')) try{ await Cloud.sb.from('material_highlights').update({ anchor:n.h.anchor }).eq('id', n.h.id); }catch(e){} }
    else { const row = { student_name:S.name, material_key:S.key, page:n.i, kind:'note', anchor:{ text:txt.slice(0, 1000), x:+n.x.toFixed(4), y:+n.y.toFixed(4), s:+n.s.toFixed(3) }, color:'yellow' }; let saved = { ...row, id:'l' + Date.now() }; S.hl.push(saved); this.drawPins(n.d, n.i);
      if(Cloud.sb) try{ const x = await Cloud.sb.from('material_highlights').insert([row]).select(); if(!x.error && x.data && x.data[0]) Object.assign(saved, x.data[0]); }catch(e){} }
    this.drawPins(n.d, n.i); },
  notes(i){ return (this.S.hl || []).filter(h => h.kind === 'note' && h.page === (i == null ? this.S.cur : i)); },
  noteUI(){},
  async delNote(id){ if(Cloud.sb && !String(id).startsWith('l')) try{ await Cloud.sb.from('material_highlights').delete().eq('id', id); }catch(e){} this.S.hl = this.S.hl.filter(h => !same(h.id, id)); },
  /* ---- highlights (notes pages): turn on the pencil, select text, pick a colour ---- */
  hlMode(){ const S = this.S; S.hlOn = !S.hlOn; if(S.hlOn){ S.sel = false; S.pen = S.pen || 'yellow'; this.noteClose(); } this.uiSel(); this.pen(S.pen); if(S.hlOn) toast('Pick a colour, then drag on the page to highlight', 'info'); },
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
addEventListener('keydown', e => { if(!$('#bk')) return; if(e.key === 'ArrowRight') Book.go(1); if(e.key === 'ArrowLeft') Book.go(-1); if(e.key === 'Escape') Book.close(); });
window.addEventListener('load', () => setTimeout(() => Book.warm(), 3500));
