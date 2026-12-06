/* pdf.js - Student progress report (weekly / monthly) as a REAL A4 PDF, downloaded directly on every device.
   No print dialog and no library: every page is drawn on a canvas by the browser (so Gujarati text is shaped correctly),
   saved as JPEG and wrapped in a tiny hand-written PDF file.  Data comes from Supabase; every optional value is read defensively. */
const Pdf = (() => {
  const PW = 794, PH = 1123, M = 36, SC = 2, CW = PW - 2 * M;                 /* A4 at 96 dpi, margins, canvas scale */
  const NAVY = '#1f3a73', GOLD = '#c8962e', OK = '#2e7d32', ER = '#c62828', WARN = '#8a5a00', MUT = '#5b6478', LINE = '#d9e1f3', SOFT = '#f4f7fd';
  const FF = '"Anek Gujarati", Roboto, "Noto Sans Gujarati", Arial, sans-serif';
  const font = (w, s) => `${w} ${s}px ${FF}`;
  const dmy = s => s ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4) : '--';
  const dayNum = s => String(s).slice(8, 10);

  /* ---------------- PDF file writer (JPEG pages) ---------------- */
  const enc = new TextEncoder();
  function buildPdf(pages){                                                    /* pages: [{ w, h, bytes:Uint8Array }] */
    const parts = [], offs = []; let len = 0;
    const push = b => { if(typeof b === 'string') b = enc.encode(b); parts.push(b); len += b.length; };
    const A4W = 595.28, A4H = 841.89, n = pages.length, total = 2 + 3 * n;
    push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34, 0x0A, 0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));   /* %PDF-1.4 + binary marker */
    const o = (id, body) => { offs[id] = len; push(id + ' 0 obj\n' + body + '\nendobj\n'); };
    o(1, '<< /Type /Catalog /Pages 2 0 R >>');
    o(2, '<< /Type /Pages /Count ' + n + ' /Kids [' + pages.map((_, i) => (3 + 3 * i) + ' 0 R').join(' ') + '] >>');
    pages.forEach((p, i) => {
      const pg = 3 + 3 * i, ct = pg + 1, im = pg + 2, cs = `q ${A4W} 0 0 ${A4H} 0 0 cm /Im0 Do Q`;
      o(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4W} ${A4H}] /Resources << /XObject << /Im0 ${im} 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ${ct} 0 R >>`);
      o(ct, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
      offs[im] = len; push(`${im} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);
      push(p.bytes); push('\nendstream\nendobj\n');
    });
    const xr = len; let x = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
    for(let i = 1; i <= total; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    push(x + `trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF\n`);
    return new Blob(parts, { type:'application/pdf' });
  }
  const jpegOf = c => new Promise((res, rej) => c.toBlob(async b => { try{ res(new Uint8Array(await b.arrayBuffer())); }catch(e){ rej(e); } }, 'image/jpeg', .92));
  async function save(blob, name){
    if(window.AndroidBridge && AndroidBridge.saveFile){                         /* inside the Android app: a blob link cannot be downloaded, so hand the bytes to the app */
      const b64 = await new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(blob); });
      AndroidBridge.saveFile(name, 'application/pdf', b64); return;
    }
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 60000);
  }

  /* ---------------- canvas page drawing ---------------- */
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  async function logoImg(){                                                    /* SVG without width/height is sized by its viewBox, so give it a size */
    try{
      const src = CFG.LOGO, txt = await (await fetch(src, { cache:'force-cache' })).text();
      if(/<svg/i.test(txt)){
        const vb = (txt.match(/viewBox="([^"]+)"/) || [])[1], w = vb ? +vb.split(/[ ,]+/)[2] : 2504, h = vb ? +vb.split(/[ ,]+/)[3] : 1201;
        const sized = txt.replace(/<svg\b([^>]*)>/i, (m, a) => '<svg' + a.replace(/\s(width|height)="[^"]*"/g, '') + ` width="${w}" height="${h}">`);
        return await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized));
      }
      return await loadImg(src);
    }catch(e){ return null; }
  }

  class Doc {
    constructor(meta, logo){ this.meta = meta; this.logo = logo; this.pages = []; this.newPage(true); }
    newPage(first){
      const c = document.createElement('canvas'); c.width = PW * SC; c.height = PH * SC; const x = c.getContext('2d'); x.scale(SC, SC);
      x.fillStyle = '#fff'; x.fillRect(0, 0, PW, PH); x.textBaseline = 'alphabetic'; this.pages.push(c); this.x = x; this.y = M;
      if(!first) this.runHead();
    }
    ensure(h){ if(this.y + h > PH - M - 26){ this.newPage(); return true; } return false; }
    /* ---- text ---- */
    wrap(text, w, f){
      const x = this.x; x.font = f; const out = [];
      String(text ?? '').split('\n').forEach(par => {
        let line = '';
        par.split(/\s+/).filter(Boolean).forEach(word => {
          const tryL = line ? line + ' ' + word : word;
          if(x.measureText(tryL).width <= w) { line = tryL; return; }
          if(line){ out.push(line); line = ''; }
          if(x.measureText(word).width <= w){ line = word; return; }
          let piece = '';                                                      /* a very long word: cut it */
          for(const ch of word){ if(x.measureText(piece + ch).width > w){ out.push(piece); piece = ch; } else piece += ch; }
          line = piece;
        });
        out.push(line);
      });
      return out.length ? out : [''];
    }
    text(s, x, y, o = {}){                                                      /* y = top of the text line box */
      const c = this.x, size = o.size || 12; c.font = font(o.w || 400, size); c.fillStyle = o.color || '#1b2437'; c.textAlign = o.align || 'left';
      c.fillText(String(s ?? ''), x, y + size * 1.1); c.textAlign = 'left';
    }
    box(x, y, w, h, o = {}){
      const c = this.x, r = o.r ?? 8; c.beginPath();
      c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
      if(o.fill){ c.fillStyle = o.fill; c.fill(); } if(o.stroke){ c.strokeStyle = o.stroke; c.lineWidth = o.lw || 1; c.stroke(); }
    }
    hline(y, color = LINE, x1 = M, x2 = PW - M){ const c = this.x; c.strokeStyle = color; c.lineWidth = 1; c.beginPath(); c.moveTo(x1, y + .5); c.lineTo(x2, y + .5); c.stroke(); }
    /* ---- page parts ---- */
    drawLogo(x, y, h){ if(!this.logo) return 0; const w = h * (this.logo.naturalWidth || 2504) / (this.logo.naturalHeight || 1201); this.x.drawImage(this.logo, x, y, w, h); return w; }
    head(m){                                                                    /* first page banner */
      const c = this.x, h = 92, g = c.createLinearGradient(0, 0, PW, 0); g.addColorStop(0, '#152a57'); g.addColorStop(.65, NAVY); g.addColorStop(1, '#2c4d92');
      c.fillStyle = g; c.fillRect(0, 0, PW, h); c.fillStyle = GOLD; c.fillRect(0, h, PW, 4);
      const lw = this.drawLogo(M, 16, 60);
      this.text(CFG.ORG.toUpperCase(), M + lw + 16, 22, { size:21, w:700, color:'#fff' });
      this.text(`${t('Teacher')}: ${CFG.TEACHER}`, M + lw + 16, 52, { size:12, color:'rgba(255,255,255,.85)' });
      this.text(m.kind === 'week' ? t('WEEKLY PROGRESS REPORT') : t('MONTHLY PROGRESS REPORT'), PW - M, 28, { size:13, w:700, color:'#fff', align:'right' });
      this.text(`${dmy(m.from)} - ${dmy(m.to)}`, PW - M, 50, { size:12, color:'rgba(255,255,255,.9)', align:'right' });
      this.y = h + 20;
    }
    runHead(){                                                                  /* slim header on the next pages */
      this.drawLogo(M, 14, 26); this.text(this.meta.name, PW - M, 16, { size:12, w:700, color:NAVY, align:'right' });
      this.text(`${dmy(this.meta.from)} - ${dmy(this.meta.to)}`, PW - M, 33, { size:10, color:MUT, align:'right' }); this.hline(48, GOLD, M, PW - M); this.y = 62;
    }
    section(title, need = 60){ this.ensure(34 + need); this.text(title, M, this.y, { size:14, w:700, color:NAVY }); this.hline(this.y + 22, LINE); this.x.fillStyle = GOLD; this.x.fillRect(M, this.y + 21, 44, 3); this.y += 34; }
    kv(rows, cols = 2){                                                         /* label / value box */
      const colW = CW / cols, rh = 26, nrows = Math.ceil(rows.length / cols), h = nrows * rh + 8; this.ensure(h);
      this.box(M, this.y, CW, h, { fill:SOFT, stroke:LINE });
      rows.forEach((r, i) => { const cx = M + 14 + (i % cols) * colW, cy = this.y + 8 + Math.floor(i / cols) * rh;
        this.text(r[0], cx, cy, { size:10.5, color:MUT }); this.text(r[1], cx + 78, cy - 1, { size:12.5, w:700, color:'#1b2437' }); });
      this.y += h + 16;
    }
    tiles(list){
      const n = list.length, gap = 10, w = (CW - gap * (n - 1)) / n, h = 74; this.ensure(h);
      list.forEach((k, i) => { const x = M + i * (w + gap);
        this.box(x, this.y, w, h, { fill:'#fff', stroke:LINE }); this.x.fillStyle = k.color; this.x.fillRect(x + 12, this.y, w - 24, 3);
        this.text(k.label, x + w / 2, this.y + 12, { size:9.5, w:700, color:'#7d879c', align:'center' });
        this.text(k.value, x + w / 2, this.y + 28, { size:22, w:800, color:k.color, align:'center' });
        if(k.sub) this.text(k.sub, x + w / 2, this.y + 56, { size:9.5, color:MUT, align:'center' }); });
      this.y += h + 18;
    }
    para(s, o = {}){ const f = font(o.w || 400, o.size || 12), ls = this.wrap(s, CW - 2 * (o.pad ?? 0), f), lh = (o.size || 12) * 1.5;
      ls.forEach(l => { this.ensure(lh); this.text(l, M + (o.pad ?? 0), this.y, { size:o.size || 12, w:o.w || 400, color:o.color }); this.y += lh; }); this.y += 6; }
    /* table that never splits inside a row; header repeats on the next page */
    table(cols, rows, o = {}){
      const size = 11, pad = 8, lh = size * 1.5, total = cols.reduce((a, c) => a + c.w, 0), sc = CW / total, ws = cols.map(c => c.w * sc);
      const drawHead = () => { this.ensure(30); this.box(M, this.y, CW, 26, { fill:NAVY, r:6 }); let x = M;
        cols.forEach((c, i) => { this.text(c.h, c.a === 'r' ? x + ws[i] - pad : c.a === 'c' ? x + ws[i] / 2 : x + pad, this.y + 6, { size:10.5, w:700, color:'#fff', align:c.a === 'r' ? 'right' : c.a === 'c' ? 'center' : 'left' }); x += ws[i]; }); this.y += 26; };
      drawHead();
      rows.forEach((r, ri) => {
        const cells = r.map((cell, i) => ({ v:typeof cell === 'object' && cell ? cell.v : cell, col:typeof cell === 'object' && cell ? cell.c : null, b:typeof cell === 'object' && cell ? cell.b : false }));
        const lines = cells.map((c, i) => this.wrap(c.v, ws[i] - 2 * pad, font(c.b ? 700 : 400, size))), rh = Math.max(...lines.map(l => l.length)) * lh + 12;
        if(this.y + rh > PH - M - 26){ this.newPage(); drawHead(); }
        if(ri % 2) { this.x.fillStyle = SOFT; this.x.fillRect(M, this.y, CW, rh); }
        let x = M;
        cells.forEach((c, i) => { lines[i].forEach((ln, li) => this.text(ln, cols[i].a === 'r' ? x + ws[i] - pad : cols[i].a === 'c' ? x + ws[i] / 2 : x + pad, this.y + 6 + li * lh, { size, w:c.b ? 700 : 400, color:c.col || '#1b2437', align:cols[i].a === 'r' ? 'right' : cols[i].a === 'c' ? 'center' : 'left' })); x += ws[i]; });
        this.hline(this.y + rh - 1, '#e9eef8'); this.y += rh;
      });
      this.y += 14;
    }
    bars(items, color){                                                         /* label + count bar */
      const mx = Math.max(1, ...items.map(i => i.n)), lw = 230, bw = CW - lw - 60;
      items.forEach(it => { const ls = this.wrap(it.label, lw - 10, font(600, 11.5)), rh = Math.max(24, ls.length * 17 + 8); this.ensure(rh);
        ls.forEach((l, i) => this.text(l, M, this.y + 3 + i * 17, { size:11.5, w:600 }));
        this.box(M + lw, this.y + 5, bw, 12, { fill:'#edf1fa', r:6 }); this.box(M + lw, this.y + 5, Math.max(10, bw * it.n / mx), 12, { fill:color, r:6 });
        this.text(String(it.n), M + lw + bw + 10, this.y + 3, { size:12, w:700, color }); this.y += rh; });
      this.y += 8;
    }
    chips(list){                                                                /* attendance day cells */
      const w = 44, h = 40, gap = 6, per = Math.floor((CW + gap) / (w + gap)); let i = 0;
      while(i < list.length){ this.ensure(h + 6); list.slice(i, i + per).forEach((d, k) => { const x = M + k * (w + gap), col = { P:OK, A:ER, T:WARN, L:NAVY, H:'#6b7280' }[d.m] || MUT;
          this.box(x, this.y, w, h, { fill:col + '14', stroke:col + '66', r:7 }); this.text(dayNum(d.d) + '/' + d.d.slice(5, 7), x + w / 2, this.y + 5, { size:9.5, color:MUT, align:'center' }); this.text(d.m, x + w / 2, this.y + 18, { size:15, w:800, color:col, align:'center' }); });
        i += per; this.y += h + 6; }
      this.y += 6;
    }
    legend(){ this.para(`P = ${t('Present')}   T = ${t('Late')}   A = ${t('Absent')}   L = ${t('Leave')}   H = ${t('Holiday')}`, { size:10, color:MUT }); }
    footers(){
      const n = this.pages.length, d = fmtDate(new Date());
      this.pages.forEach((c, i) => { this.x = c.getContext('2d'); this.hline(PH - 34, LINE);
        this.text(`${CFG.ORG} • ${CFG.TEACHER}`, M, PH - 28, { size:9.5, color:MUT }); this.text(`${t('Generated')}: ${d}`, PW / 2, PH - 28, { size:9.5, color:MUT, align:'center' });
        this.text(`${t('Page')} ${i + 1} / ${n}`, PW - M, PH - 28, { size:9.5, w:700, color:NAVY, align:'right' }); });
    }
  }

  /* ---------------- data ---------------- */
  const addD = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  function range(kind, anchor){
    if(kind === 'month'){ const ym = (anchor && anchor.length >= 7 ? anchor : ymd()).slice(0, 7), y = +ym.slice(0, 4), m = +ym.slice(5, 7), last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return { from:ym + '-01', to:ym + '-' + String(last).padStart(2, '0') }; }
    const a = anchor && anchor.length >= 10 ? anchor : ymd(), dow = new Date(a + 'T00:00:00Z').getUTCDay(), mon = addD(a, -((dow + 6) % 7)); return { from:mon, to:addD(mon, 6) };
  }
  const q = async (table, cols, f) => { try{ let b = Cloud.sb.from(table).select(cols); if(f) b = f(b); const { data, error } = await b.limit(5000); if(error) throw error; return data || []; }catch(e){ return []; } };
  function streaks(days){
    const set = new Set(days.filter(x => x.goal_done).map(x => String(x.on_date).slice(0, 10))), arr = [...set].sort();
    let best = 0, run = 0, prev = null; arr.forEach(d => { run = prev && addD(prev, 1) === d ? run + 1 : 1; if(run > best) best = run; prev = d; });
    let k = ymd(); if(!set.has(k)) k = addD(k, -1); let cur = 0; while(set.has(k)){ cur++; k = addD(k, -1); }
    return { cur, best };
  }
  async function collect(name, kind, anchor){
    const { from, to } = range(kind, anchor), t0 = from + 'T00:00:00+05:30', t1 = to + 'T23:59:59+05:30', sb = Cloud.sb; if(!sb) throw new Error('Offline: not connected to the server');
    const stu = (await q('students', '*', b => b.eq('name', name).is('deleted_at', null)))[0] || {};
    const sess = await q('attendance_sessions', 'id,on_date,batch', b => b.gte('on_date', from).lte('on_date', to).order('on_date'));
    const ids = sess.map(s => s.id); let recs = [];
    for(let i = 0; i < ids.length; i += 150) recs = recs.concat(await q('attendance_records', 'session_id,present,status', b => b.eq('student_name', name).in('session_id', ids.slice(i, i + 150))));
    const bySes = {}; recs.forEach(r => bySes[r.session_id] = (r.status || (r.present === false ? 'A' : 'P')).toUpperCase().slice(0, 1));
    const att = {}; sess.forEach(s => { const m = bySes[s.id]; if(!m) return; const old = att[s.on_date]; if(!old || m === 'P' || (m === 'T' && old !== 'P')) att[s.on_date] = m; });      /* one mark per day */
    const days = Object.keys(att).sort().map(d => ({ d, m:att[d] })), cnt = { P:0, T:0, A:0, L:0 }; days.forEach(d => { if(cnt[d.m] !== undefined) cnt[d.m]++; });
    const base = cnt.P + cnt.T + cnt.A, attPct = base ? Math.round((cnt.P + cnt.T) / base * 100) : null;
    const leaves = await q('student_leaves', 'from_date,to_date,status', b => b.eq('student_name', name).eq('status', 'approved').lte('from_date', to));
    const leaveDays = leaves.filter(l => (l.to_date || l.from_date) >= from).length;
    const res = (await q('results', 'test_name,score,percentage,grade,status,created_at', b => b.eq('student_name', name).gte('created_at', t0).lte('created_at', t1).order('created_at'))).filter(r => !isPractice(r.test_name));
    const avg = res.length ? Math.round(res.reduce((a, r) => a + (+r.percentage || 0), 0) / res.length) : null, best = res.length ? Math.max(...res.map(r => +r.percentage || 0)) : null, pass = res.filter(r => r.status === 'PASS').length;
    const ld = await q('learn_day', 'on_date,goal_done', b => b.eq('student_name', name)), sk = streaks(ld), goalDays = ld.filter(x => x.goal_done && x.on_date >= from && x.on_date <= to).length;
    const pts = await q('student_points', 'points,created_at', b => b.eq('student_name', name)), ptAll = pts.reduce((a, p) => a + (+p.points || 0), 0), ptPeriod = pts.filter(p => p.created_at >= t0 && p.created_at <= t1 || (p.created_at && ymd(new Date(p.created_at)) >= from && ymd(new Date(p.created_at)) <= to)).reduce((a, p) => a + (+p.points || 0), 0);
    let words = 0; try{ const r = await sb.from('word_progress').select('word_id', { count:'exact', head:true }).eq('student_name', name).eq('state', 'completed').gte('completed_at', t0).lte('completed_at', t1); words = r.count || 0; }catch(e){}
    const wrong = await q('attempt_details', 'topic', b => b.eq('student_name', name).gte('created_at', t0).lte('created_at', t1)), wt = {};
    wrong.forEach(w => { const k = String(w.topic || '').trim(); if(!k || /^general$/i.test(k)) return; wt[k] = (wt[k] || 0) + 1; });
    const weak = Object.entries(wt).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, n]) => ({ label, n }));
    const lvl = stu.level_no ?? stu.level ?? null, bestStreak = Math.max(sk.best, +stu.best_streak || 0);
    return { name, kind, from, to, stu, days, cnt, attPct, leaveDays, res, avg, best, pass, streak:sk.cur, bestStreak, goalDays, ptAll, ptPeriod, words, weak, level:lvl };
  }

  /* ---------------- build ---------------- */
  async function render(d, remark){
    try{ await Promise.all([[400, 'Aa ગુજરાતી'], [600, 'Aa ગુજરાતી'], [700, 'Aa ગુજરાતી'], [800, 'Aa']].map(([w, s]) => document.fonts.load(font(w, 14), s))); }catch(e){}
    const doc = new Doc({ name:d.name, from:d.from, to:d.to }, await logoImg()); doc.head(d);
    const gray = '#7d879c', pc = v => v == null ? '--' : v + '%', lv = d.level == null || d.level === '' ? '--' : (/^\d+$/.test(String(d.level)) ? t('Level') + ' ' + d.level : String(d.level));
    doc.kv([[t('Student'), d.name], [t('Student ID'), d.stu.student_code || '--'], [t('Batch'), d.stu.batch || 'General'], [t('Level'), lv],
      [t('Period'), `${dmy(d.from)} - ${dmy(d.to)}`], [t('Type'), d.kind === 'week' ? t('Weekly') : t('Monthly')]]);
    doc.tiles([{ label:t('ATTENDANCE'), value:pc(d.attPct), color:d.attPct == null ? gray : d.attPct >= 75 ? OK : ER, sub:`${d.cnt.P + d.cnt.T} / ${d.cnt.P + d.cnt.T + d.cnt.A} ${t('classes')}` },
      { label:t('AVG TEST'), value:pc(d.avg), color:d.avg == null ? gray : d.avg >= 50 ? NAVY : ER, sub:`${d.res.length} ${t('tests')}` },
      { label:t('STREAK'), value:d.streak + 'd', color:GOLD, sub:`${t('Best')}: ${d.bestStreak}d` },
      { label:t('POINTS'), value:(d.ptPeriod >= 0 ? '+' : '') + d.ptPeriod, color:d.ptPeriod >= 0 ? OK : ER, sub:`${t('Total')}: ${d.ptAll}` },
      { label:t('WORDS'), value:String(d.words), color:'#5b3a9e', sub:`${t('Goal met')}: ${d.goalDays}d` }]);
    const sum = [];
    sum.push(d.attPct == null ? t('No attendance was recorded in this period.') : t('Attendance was {n}% in this period.', { n:d.attPct }));
    if(d.res.length) sum.push(t('{k} test(s) taken, average {n}%, best {b}%.', { k:d.res.length, n:d.avg, b:d.best })); else sum.push(t('No test was taken in this period.'));
    if(d.weak.length) sum.push(t('Needs practice in: {x}.', { x:d.weak.slice(0, 3).map(w => w.label).join(', ') }));
    doc.para(sum.join(' '), { size:12, color:'#1b2437' });

    doc.section(t('Attendance'), 90);
    if(d.days.length){ doc.chips(d.days); doc.legend(); } else doc.para(t('No attendance was recorded in this period.'), { color:MUT });
    doc.para(`${t('Present')}: ${d.cnt.P}   •   ${t('Late')}: ${d.cnt.T}   •   ${t('Absent')}: ${d.cnt.A}   •   ${t('Leave')}: ${Math.max(d.cnt.L, d.leaveDays)}`, { w:700, size:11.5, color:NAVY });

    doc.section(t('Tests'), 80);
    if(d.res.length) doc.table([{ h:t('Date'), w:12 }, { h:t('Test'), w:40 }, { h:t('Score'), w:14, a:'c' }, { h:'%', w:10, a:'c' }, { h:t('Grade'), w:10, a:'c' }, { h:t('Status'), w:12, a:'c' }],
      d.res.map(r => [dmy(ymd(new Date(r.created_at))), { v:r.test_name, b:true }, String(r.score || '').replace(/\s/g, ''), { v:(r.percentage ?? 0) + '%', b:true }, r.grade || '', { v:r.status, c:r.status === 'PASS' ? OK : ER, b:true }]));
    else doc.para(t('No test was taken in this period.'), { color:MUT });

    doc.section(t('Weak topics'), 60);
    if(d.weak.length){ doc.para(t('Questions answered wrongly or skipped, by topic.'), { size:10.5, color:MUT }); doc.bars(d.weak, ER); } else doc.para(t('No weak topics. Well done!'), { color:OK, w:700 });

    doc.section(t("Teacher's remark"), 110);
    const rm = String(remark || '').trim(), lines = doc.wrap(rm || ' ', CW - 28, font(400, 12)), bh = Math.max(70, lines.length * 18 + 24); doc.ensure(bh + 60);
    doc.box(M, doc.y, CW, bh, { fill:'#fffdf6', stroke:'#ecd9a8' }); lines.forEach((l, i) => doc.text(l, M + 14, doc.y + 12 + i * 18, { size:12 })); doc.y += bh + 36;
    doc.hline(doc.y, '#9aa5bd', PW - M - 190, PW - M); doc.text(CFG.TEACHER, PW - M - 95, doc.y + 6, { size:11, w:700, color:NAVY, align:'center' }); doc.text(t('Teacher'), PW - M - 95, doc.y + 22, { size:9.5, color:MUT, align:'center' }); doc.y += 40;
    doc.footers(); return doc;
  }
  async function toPdf(doc){ const pages = []; for(const c of doc.pages) pages.push({ w:c.width, h:c.height, bytes:await jpegOf(c) }); return buildPdf(pages); }

  /* ---------------- public ---------------- */
  const api = {
    buildPdf, range, collect, streaks,
    async make({ name, kind, anchor, remark }){
      toast(t('Creating the PDF...'), 'info');
      try{
        const d = await collect(name, kind, anchor), doc = await render(d, remark), blob = await toPdf(doc);
        await save(blob, `Report-${name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${kind === 'week' ? 'weekly' : 'monthly'}-${d.from}.pdf`);
        toast(t('PDF downloaded'), 'ok'); return { blob, pages:doc.pages.length, d };
      }catch(e){ toast(t('Could not create the PDF') + ': ' + (e.message || e), 'err'); return null; }
    },
    /* the small window: week/month picker + remark (teacher only) */
    ask(kind, name, teacher){
      const w = kind === 'week';
      Sheet.open(`<h3>${w ? t('Weekly report') : t('Monthly report')}</h3><p class="mut"><b>${esc(name)}</b></p>
        <div class="gridf"><label class="fld"><span>${w ? t('Any date in the week') : t('Month')}</span><input id="pdf-a" type="${w ? 'date' : 'month'}" value="${w ? ymd() : ymd().slice(0, 7)}"></label></div>
        ${teacher ? `<label class="fld" style="margin-top:10px"><span>${t("Teacher's remark")}</span><textarea id="pdf-r" rows="3" class="inp" placeholder="${esc(t('Optional'))}"></textarea></label>` : ''}
        <div class="row-btns" style="margin-top:14px"><button class="btn" onclick="Sheet.close()">${t('Cancel')}</button><button class="btn f" id="pdf-go" onclick="Pdf.go('${kind}',${esc(JSON.stringify(name)).replace(/'/g, '&#39;')})">${t('Download PDF')}</button></div>`);
    },
    async go(kind, name){ const b = $('#pdf-go'); if(b){ b.disabled = true; b.textContent = t('Creating the PDF...'); }
      const r = await this.make({ name, kind, anchor:val('pdf-a') || undefined, remark:$('#pdf-r')?.value || '' }); if(r) Sheet.close(); else if(b){ b.disabled = false; b.textContent = t('Download PDF'); } },
    /* teacher: card on the Reports page */
    panel(students){
      const names = uniq((students || []).filter(s => s.approved !== false).map(s => s.name)).sort();
      return `<b>${t('Student progress report (PDF)')}</b><p class="mut">${t('Choose a student, then download the weekly or monthly A4 report.')}</p>
        <div class="gridf"><label class="fld"><span>${t('Student')}</span><select id="pdf-st"><option value="">${t('Select student')}</option>${opts(names, '')}</select></label>
        <div class="fld"><span>&nbsp;</span><div class="acts2"><button class="btn sm" onclick="Pdf.pick('week')">${t('Weekly PDF')}</button><button class="btn sm f" onclick="Pdf.pick('month')">${t('Monthly PDF')}</button></div></div></div>`;
    },
    pick(kind){ const n = val('pdf-st'); if(!n) return toast(t('Select student'), 'err'); this.ask(kind, n, true); },
    /* student: own report */
    mine(){ return `<div class="card"><b>${t('My progress report (PDF)')}</b><p class="mut">${t('Download your weekly or monthly A4 report.')}</p><div class="acts2"><button class="btn sm" onclick="Pdf.ask('week',App.student.name,false)">${t('Weekly PDF')}</button><button class="btn sm f" onclick="Pdf.ask('month',App.student.name,false)">${t('Monthly PDF')}</button></div></div>`; }
  };
  return api;
})();

