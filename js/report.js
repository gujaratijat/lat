/* report.js - shared: result report card, A4 print sheet, A4 Excel export, JPG share (canvas) */
const Report = {
  grade: p => p >= 90 ? 'A+' : p >= 80 ? 'A' : p >= 70 ? 'B+' : p >= 60 ? 'B' : p >= 50 ? 'C' : p >= 35 ? 'D' : 'F',
  /* wrong answers of one attempt (saved in attempt_details); null = unknown, [] = none */
  async wrongFor(rec){
    if(!Cloud.sb) return null;
    try{
      const cols = 'question,topic,chosen,correct,created_at', pick = r => ({ q:r.question, topic:r.topic, chosen:r.chosen, correct:r.correct });
      if(rec.id != null){ const x = await Cloud.sb.from('attempt_details').select(cols).eq('result_id', rec.id).order('id'); if(!x.error && x.data.length) return x.data.map(pick); }
      if(rec.wrong_n === 0 && !rec.skipped_n) return [];                    /* nothing was wrong in this attempt */
      const { data, error } = await Cloud.sb.from('attempt_details').select(cols).is('result_id', null).eq('student_name', rec.student_name).eq('test_name', rec.test_name).order('created_at', { ascending:false }).limit(300);
      if(error) throw error; const t0 = new Date(rec.created_at).getTime();
      return data.filter(r => !r.created_at || Math.abs(new Date(r.created_at) - t0) < 180000).map(pick);
    }catch(e){ return null; }
  },
  card(rec, wrong){
    this._cur = { rec, wrong };
    const pass = rec.status === 'PASS', col = pass ? '#2e7d32' : '#c62828', m = String(rec.score || '').match(/(-?[\d.]+)\s*\/\s*(\d+)/), total = m ? +m[2] : 0;
    const exact = rec.total_n != null, T = exact ? rec.total_n : total, wr = exact ? rec.wrong_n : wrong ? wrong.filter(w => w.chosen != null).length : null, sk = exact ? rec.skipped_n : wrong ? wrong.length - wr : null, correct = exact ? rec.correct_n : wrong ? total - wrong.length : null;
    const row = (k, v) => `<div class="rc-row"><span>${k}</span><b>${v}</b></div>`, tile = (l, v, c) => `<div class="rc-tile" style="border-top-color:${c}"><small>${l}</small><b style="color:${c}">${v}</b></div>`, cnt = (l, v, c) => `<div><small>${l}</small><b style="color:${c}">${v ?? '—'}</b></div>`;
    const main = !wrong ? `<div class="rc-note" data-html2canvas-ignore="true">${tr('The list of wrong answers is available only on the test device / in the cloud.')}</div>`
      : !wrong.length ? `<div class="rc-note" style="color:#2e7d32;font-weight:700">All answers are correct. Excellent work!</div>`
      : `<div class="rc-lh"><span>Incorrect / Unattempted</span><span>${wrong.length}</span></div><div class="rc-list">${wrong.map((w, i) => `<div class="rc-q"><div class="qt">Q${i + 1}. ${esc(w.q)} <span class="badge" style="margin-left:6px">${esc(w.topic || 'General')}</span></div><div class="no">Your Answer: <b>${w.chosen == null ? 'Not attempted' : esc(w.chosen)}</b></div><div class="ok">Correct Answer: <b>${esc(w.correct)}</b></div></div>`).join('')}</div>`;
    return `<div class="rc-wrap"><div class="rc-head"><img src="${CFG.LOGO}" crossorigin="anonymous" alt=""><div><div class="rc-name">${CFG.ORG.toUpperCase()}</div><div class="rc-sub">Teacher: ${CFG.TEACHER} • ${CFG.PHONE}</div></div><div class="rc-tag">TEST REPORT CARD</div></div>
      <div class="rc-body"><div class="rc-side"><div class="rc-box">${row('Student', esc(rec.student_name) + (rec.roll_no ? ` (${esc(rec.roll_no)})` : ''))}${row('Test', esc(rec.test_name))}${row('Date', fmtDate(rec.created_at))}${row('Attempt', '#' + (rec.attempt || 1))}</div>
      <div class="rc-tiles">${tile('SCORE', esc(String(rec.score || '').replace(/\s/g, '')), '#1f3a73')}${tile('PERCENT', (rec.percentage ?? 0) + '%', col)}${tile('GRADE', esc(rec.grade || ''), '#5b3a9e')}${tile('STATUS', esc(rec.status || ''), col)}</div>
      <div class="rc-counts">${cnt('TOTAL', T, '#1f3a73')}${cnt('ATTEMPT', sk != null ? T - sk : null, '#5b3a9e')}${cnt('CORRECT', correct, '#2e7d32')}${cnt('WRONG', wr, '#c62828')}${cnt('SKIPPED', sk, '#8a5a00')}</div></div><div>${main}</div></div></div>`;
  },
  async show(rec, extra = ''){
    const w = await this.wrongFor(rec);
    Sheet.open(this.card(rec, w) + `<div class="row-btns" style="margin-top:12px">${extra}<button class="btn" onclick="Report.share()">Share JPG</button><button class="btn f" onclick="Sheet.close()">Close</button></div>`, true, 'wide');
  },
  /* ---- JPG: drawn straight on a canvas (no internet library); the whole wrong-answers list is included ---- */
  async logoImg(){                                    /* data-URL image => the canvas stays exportable on every browser */
    if(this._logo !== undefined) return this._logo;
    try{
      const r = await fetch(CFG.LOGO); if(!r.ok) throw 0; const b = await r.blob(), url = await new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); });
      this._logo = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
    }catch(e){ this._logo = null; }
    return this._logo;
  },
  async draw(rec, wrong){
    const W = 800, P = 28, F = '"Anek Gujarati",Arial,sans-serif', pass = rec.status === 'PASS', col = pass ? '#2e7d32' : '#c62828';
    const m = String(rec.score || '').match(/(-?[\d.]+)\s*\/\s*(\d+)/), exact = rec.total_n != null, T = exact ? rec.total_n : (m ? +m[2] : 0);
    const sk = exact ? rec.skipped_n : wrong ? wrong.filter(w => w.chosen == null).length : null, wr = exact ? rec.wrong_n : wrong ? wrong.length - sk : null, ok = exact ? rec.correct_n : wrong ? T - wrong.length : null;
    const cv = document.createElement('canvas'), probe = cv.getContext('2d'); let y = 0;
    const lines = (txt, w, font) => { probe.font = font; const out = []; String(txt ?? '').split('\n').forEach(par => { let cur = ''; par.split(' ').forEach(wd => { const t = cur ? cur + ' ' + wd : wd; if(probe.measureText(t).width > w && cur){ out.push(cur); cur = wd; } else cur = t; }); out.push(cur); }); return out; };
    const wl = wrong && wrong.length ? wrong.map((w, i) => ({ q:lines(`Q${i + 1}. ${w.q}`, W - 2 * P - 40, `700 15px ${F}`), a:lines('Your answer: ' + (w.chosen == null ? 'Not attempted' : w.chosen), W - 2 * P - 40, `15px ${F}`), c:lines('Correct answer: ' + w.correct, W - 2 * P - 40, `15px ${F}`), t:w.topic || 'General' })) : [];
    const listH = wl.reduce((a, w) => a + (w.q.length + w.a.length + w.c.length) * 21 + 34, 0), H = 330 + (wrong ? 52 + (wl.length ? listH + 10 : 26) : 40);
    cv.width = W * 2; cv.height = H * 2; const c = cv.getContext('2d'); c.scale(2, 2); c.textBaseline = 'top';
    const txt = (t, x, yy, font, color, al = 'left') => { c.font = font; c.fillStyle = color; c.textAlign = al; c.fillText(t, x, yy); };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#152a57'); g.addColorStop(.65, '#1f3a73'); g.addColorStop(1, '#2c4d92'); c.fillStyle = g; c.fillRect(0, 0, W, 78); c.fillStyle = '#c8962e'; c.fillRect(0, 78, W, 3);
    const lg = await this.logoImg(); if(lg){ const h = 52, w = h * lg.width / lg.height; c.drawImage(lg, P, 13, w, h); txt(CFG.ORG.toUpperCase(), P + w + 14, 18, `700 20px Cambria,Georgia,serif`, '#fff'); txt(`Teacher: ${CFG.TEACHER} • ${CFG.PHONE}`, P + w + 14, 46, `12px ${F}`, 'rgba(255,255,255,.85)'); }
    else{ txt(CFG.ORG.toUpperCase(), P, 18, `700 20px Cambria,Georgia,serif`, '#fff'); txt(`Teacher: ${CFG.TEACHER} • ${CFG.PHONE}`, P, 46, `12px ${F}`, 'rgba(255,255,255,.85)'); }
    txt('TEST REPORT CARD', W - P, 30, `700 12px ${F}`, '#fff', 'right');
    y = 98; const info = [['Student', rec.student_name + (rec.roll_no ? ` (${rec.roll_no})` : '')], ['Test', rec.test_name], ['Date', fmtDate(rec.created_at)], ['Attempt', '#' + (rec.attempt || 1)]];
    info.forEach((r, i) => { txt(r[0], P, y + i * 22, `13px ${F}`, '#6b7280'); txt(String(r[1]), P + 80, y + i * 22, `600 14px ${F}`, '#1f2937'); }); y += 100;
    const tiles = [['SCORE', String(rec.score || '').replace(/\s/g, ''), '#1f3a73'], ['PERCENT', (rec.percentage ?? 0) + '%', col], ['GRADE', rec.grade || '', '#5b3a9e'], ['STATUS', rec.status || '', col]], tw = (W - 2 * P - 3 * 10) / 4;
    tiles.forEach((t, i) => { const x = P + i * (tw + 10); c.strokeStyle = '#d9e1f3'; c.lineWidth = 1; c.strokeRect(x + .5, y + .5, tw, 62); c.fillStyle = t[2]; c.fillRect(x, y, tw + 1, 3); txt(t[0], x + tw / 2, y + 12, `700 11px ${F}`, '#8a94ab', 'center'); txt(t[1], x + tw / 2, y + 30, `700 22px ${F}`, t[2], 'center'); }); y += 80;
    const cn = [['TOTAL', T, '#1f3a73'], ['ATTEMPTED', sk != null ? T - sk : '—', '#5b3a9e'], ['CORRECT', ok ?? '—', '#2e7d32'], ['WRONG', wr ?? '—', '#c62828'], ['SKIPPED', sk ?? '—', '#8a5a00']], cw = (W - 2 * P) / 5;
    c.strokeStyle = '#d9e1f3'; c.strokeRect(P + .5, y + .5, W - 2 * P, 52); cn.forEach((t, i) => { const x = P + i * cw; if(i) { c.beginPath(); c.moveTo(x + .5, y); c.lineTo(x + .5, y + 52); c.stroke(); } txt(t[0], x + cw / 2, y + 9, `700 10px ${F}`, '#8a94ab', 'center'); txt(String(t[1]), x + cw / 2, y + 25, `700 20px ${F}`, t[2], 'center'); }); y += 70;
    if(!wrong) txt('The list of wrong answers is available only on the test device / in the cloud.', W / 2, y + 6, `italic 13px ${F}`, '#6b7280', 'center');
    else if(!wl.length) txt('All answers are correct. Excellent work!', W / 2, y + 6, `700 15px ${F}`, '#2e7d32', 'center');
    else{
      c.fillStyle = '#fdecec'; c.fillRect(P, y, W - 2 * P, 34); txt('Incorrect / Unattempted', P + 14, y + 9, `800 14px ${F}`, '#b71c1c'); txt(String(wl.length), W - P - 14, y + 9, `800 14px ${F}`, '#b71c1c', 'right'); y += 40;
      wl.forEach(w => { const h = (w.q.length + w.a.length + w.c.length) * 21 + 24; c.fillStyle = '#fffafa'; c.fillRect(P, y, W - 2 * P, h); c.fillStyle = '#e11d48'; c.fillRect(P, y, 4, h); let yy = y + 10;
        w.q.forEach(l => { txt(l, P + 16, yy, `700 15px ${F}`, '#1f2937'); yy += 21; }); w.a.forEach(l => { txt(l, P + 16, yy, `15px ${F}`, '#c62828'); yy += 21; }); w.c.forEach(l => { txt(l, P + 16, yy, `15px ${F}`, '#1b7a2e'); yy += 21; });
        txt(w.t, W - P - 10, y + 8, `600 11px ${F}`, '#6b7280', 'right'); y += h + 10; });
    }
    return cv;
  },
  async share(){
    const cur = this._cur; if(!cur) return;
    try{
      if(document.fonts && document.fonts.ready) await document.fonts.ready;
      const cv = await this.draw(cur.rec, cur.wrong), name = 'report-' + String(cur.rec.student_name || 'student').replace(/[^\w]+/g, '-') + '.jpg';
      cv.toBlob(b => { if(!b) return toast('Could not create the image', 'err'); const f = new File([b], name, { type:'image/jpeg' }); if(navigator.canShare && navigator.canShare({ files:[f] })) navigator.share({ files:[f], title:'Report Card' }).catch(() => {}); else { download(name, b); toast('Image downloaded', 'ok'); } }, 'image/jpeg', .92);
    }catch(e){ toast('Could not create the image: ' + e.message, 'err'); }
  },
  /* A4 print: o = { title, filters:'text', stats:[[label,value]], head:[..], rows:[[..]], landscape } */
  printTable(o){
    if(!o.rows.length){ toast('No data to print', 'err'); return; }
    const inner = `<div class="ps-head"><img src="${CFG.LOGO}" alt=""><div><h1>${CFG.ORG}</h1><p class="ps-phone">Teacher: ${CFG.TEACHER} • ${CFG.PHONE}</p></div></div>
      <div class="ps-title"><h2>${esc(o.title)}</h2></div><div class="ps-filterbar"><div class="ps-filter">${o.filters || 'All records'}</div><div class="ps-date">Date: ${fmtShort(new Date())}</div></div>
      ${o.stats ? `<div class="ps-stats">${o.stats.map(([l, v]) => `<div class="ps-stat"><b>${v}</b><small>${l}</small></div>`).join('')}</div>` : ''}
      <table class="pst"><thead><tr>${o.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${o.rows.map(r => `<tr>${r.map(c => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <div class="ps-sign-row"><div class="ps-sign">Teacher Signature</div></div>`;
    /* top / bottom 1 cm on EVERY page come from the repeating thead / tfoot spacers, left / right 0.5 cm from the sheet padding;
       the footer line is fixed to the bottom of every page. @page margin stays 0 so the browser prints no date / website line. */
    $('#print-sheet').innerHTML = `<div class="ps"><table class="ps-wrap"><thead><tr><td><div class="ps-sp"></div></td></tr></thead><tfoot><tr><td><div class="ps-sp b"></div></td></tr></tfoot><tbody><tr><td>${inner}</td></tr></tbody></table><div class="ps-brand">${CFG.ORG} • Smart Learning Portal</div></div>`;
    const st = document.createElement('style'); st.textContent = `@page{size:A4 ${o.landscape ? 'landscape' : 'portrait'};margin:0}`; document.head.appendChild(st);
    const img = $('#print-sheet img'), run = () => setTimeout(() => { window.print(); st.remove(); }, 200);
    img && !img.complete ? (img.onload = run, img.onerror = run) : run();
  },
  /* A4 Excel with styling (ExcelJS): o = { file, title, sub, headers, rows, widths, landscape } */
  async xlsx(o){
    if(!o.rows.length){ toast('No data to export', 'err'); return; }
    await loadJS('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js');
    const n = o.headers.length, land = o.landscape ?? n > 6, wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(o.sheet || 'Report', { pageSetup:{ paperSize:9, orientation:land ? 'landscape' : 'portrait', fitToPage:true, fitToWidth:1, fitToHeight:0, horizontalCentered:true, margins:{ left:.4, right:.4, top:.6, bottom:.7, header:.3, footer:.3 } }, views:[{ state:'frozen', ySplit:4, showGridLines:false }] });
    ws.columns = o.headers.map((h, i) => ({ width:(o.widths || [])[i] || (i ? 14 : 26) }));
    const fill = c => ({ type:'pattern', pattern:'solid', fgColor:{ argb:'FF' + c } }), bd = { style:'thin', color:{ argb:'FFE3E8F3' } }, border = { top:bd, bottom:bd, left:bd, right:bd };
    ws.mergeCells(1, 1, 1, n); Object.assign(ws.getCell(1, 1), { value:o.title }); ws.getCell(1, 1).font = { name:'Cambria', size:16, bold:true, color:{ argb:'FFFFFFFF' } }; ws.getCell(1, 1).fill = fill('1F3A73'); ws.getCell(1, 1).alignment = { horizontal:'center', vertical:'middle' }; ws.getRow(1).height = 32;
    ws.mergeCells(2, 1, 2, n); ws.getCell(2, 1).value = (o.sub ? o.sub + '   |   ' : '') + new Date().toLocaleDateString('en-IN', { timeZone:'Asia/Kolkata' }); ws.getCell(2, 1).font = { size:10, italic:true, color:{ argb:'FF1F3A73' } }; ws.getCell(2, 1).fill = fill('F6ECD2'); ws.getCell(2, 1).alignment = { horizontal:'center' }; ws.getRow(3).height = 6;
    const h = ws.getRow(4); h.height = 26; o.headers.forEach((x, i) => { const c = h.getCell(i + 1); c.value = x; c.font = { bold:true, color:{ argb:'FFFFFFFF' } }; c.fill = fill('1F3A73'); c.border = border; c.alignment = { horizontal:i ? 'center' : 'left', vertical:'middle', wrapText:true }; });
    o.rows.forEach((r, ri) => { const row = ws.getRow(5 + ri); row.height = 21; r.forEach((v, i) => { const c = row.getCell(i + 1); c.value = v; c.border = border; c.font = { size:10.5 }; c.alignment = { horizontal:i ? 'center' : 'left', vertical:'middle', wrapText:true }; if(ri % 2) c.fill = fill('F5F7FC'); const s = String(v ?? '');
      if(/^(pass|present|done|p)$/i.test(s)){ c.fill = fill('DCF1DD'); c.font = { size:10.5, bold:true, color:{ argb:'FF1B5E20' } }; } else if(/^(fail|failed|absent|a)$/i.test(s)){ c.fill = fill('FDE2E2'); c.font = { size:10.5, bold:true, color:{ argb:'FFB71C1C' } }; } else if(/^t$/i.test(s)){ c.fill = fill('FFF3D6'); c.font = { size:10.5, bold:true, color:{ argb:'FF8A5A00' } }; } else if(/^l$/i.test(s)){ c.fill = fill('FDF0D2'); } else if(/^h$/i.test(s)){ c.fill = fill('E6E9F0'); } }); });
    ws.pageSetup.printTitlesRow = '4:4'; ws.headerFooter = { oddFooter:'&L&8' + new Date().toLocaleDateString('en-IN', { timeZone:'Asia/Kolkata' }) + '&C&8Page &P of &N' };
    download((o.file || 'report') + '.xlsx', new Blob([await wb.xlsx.writeBuffer()], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }
};