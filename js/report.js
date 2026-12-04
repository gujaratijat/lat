/* report.js - shared: result report card, A4 print sheet, A4 Excel export, JPG share */
const Report = {
  grade: p => p >= 90 ? 'A+' : p >= 80 ? 'A' : p >= 70 ? 'B+' : p >= 60 ? 'B' : p >= 50 ? 'C' : p >= 35 ? 'D' : 'F',
  /* wrong answers of one attempt (saved in attempt_details); null = unknown, [] = none */
  async wrongFor(rec){
    if(!Cloud.sb) return null;
    try{
      const { data, error } = await Cloud.sb.from('attempt_details').select('question,topic,chosen,correct,created_at').eq('student_name', rec.student_name).eq('test_name', rec.test_name).order('created_at', { ascending:false }).limit(300);
      if(error) throw error; const t0 = new Date(rec.created_at).getTime();
      return data.filter(r => !r.created_at || Math.abs(new Date(r.created_at) - t0) < 180000).map(r => ({ q:r.question, topic:r.topic, chosen:r.chosen, correct:r.correct }));
    }catch(e){ return null; }
  },
  card(rec, wrong){
    const pass = rec.status === 'PASS', col = pass ? '#2e7d32' : '#c62828', m = String(rec.score || '').match(/(-?[\d.]+)\s*\/\s*(\d+)/), total = m ? +m[2] : 0;
    const wr = wrong ? wrong.filter(w => w.chosen != null).length : null, sk = wrong ? wrong.length - wr : null, correct = wrong ? total - wrong.length : (m ? Math.round(+m[1]) : 0);
    const row = (k, v) => `<div class="rc-row"><span>${k}</span><b>${v}</b></div>`, tile = (l, v, c) => `<div class="rc-tile" style="border-top-color:${c}"><small>${l}</small><b style="color:${c}">${v}</b></div>`, cnt = (l, v, c) => `<div><small>${l}</small><b style="color:${c}">${v ?? '—'}</b></div>`;
    const main = !wrong ? `<div class="rc-note" data-html2canvas-ignore="true">${tr('The list of wrong answers is available only on the test device / in the cloud.')}</div>`
      : !wrong.length ? `<div class="rc-note" style="color:#2e7d32;font-weight:700">All answers are correct. Excellent work!</div>`
      : `<div class="rc-lh"><span>Incorrect / Unattempted</span><span>${wrong.length}</span></div><div class="rc-list">${wrong.map((w, i) => `<div class="rc-q"><div class="qt">Q${i + 1}. ${esc(w.q)} <span class="badge" style="margin-left:6px">${esc(w.topic || 'General')}</span></div><div class="no">Your Answer: <b>${w.chosen == null ? 'Not attempted' : esc(w.chosen)}</b></div><div class="ok">Correct Answer: <b>${esc(w.correct)}</b></div></div>`).join('')}</div>`;
    return `<div class="rc-wrap"><div class="rc-head"><img src="${CFG.LOGO}" crossorigin="anonymous" alt=""><div><div class="rc-name">${CFG.ORG.toUpperCase()}</div><div class="rc-sub">Teacher: ${CFG.TEACHER} • ${CFG.PHONE}</div></div><div class="rc-tag">TEST REPORT CARD</div></div>
      <div class="rc-body"><div class="rc-side"><div class="rc-box">${row('Student', esc(rec.student_name) + (rec.roll_no ? ` (${esc(rec.roll_no)})` : ''))}${row('Test', esc(rec.test_name))}${row('Date', fmtDate(rec.created_at))}${row('Attempt', '#' + (rec.attempt || 1))}</div>
      <div class="rc-tiles">${tile('SCORE', esc(String(rec.score || '').replace(/\s/g, '')), '#1f3a73')}${tile('PERCENT', (rec.percentage ?? 0) + '%', col)}${tile('GRADE', esc(rec.grade || ''), '#5b3a9e')}${tile('STATUS', esc(rec.status || ''), col)}</div>
      <div class="rc-counts">${cnt('TOTAL', total, '#1f3a73')}${cnt('ATTEMPT', wrong ? total - sk : null, '#5b3a9e')}${cnt('CORRECT', correct, '#2e7d32')}${cnt('WRONG', wr, '#c62828')}${cnt('SKIPPED', sk, '#8a5a00')}</div></div><div>${main}</div></div></div>`;
  },
  async show(rec, extra = ''){
    const w = await this.wrongFor(rec);
    Sheet.open(this.card(rec, w) + `<div class="row-btns" style="margin-top:12px">${extra}<button class="btn" onclick="Report.share()">Share JPG</button><button class="btn f" onclick="Sheet.close()">Close</button></div>`, true, 'wide');
  },
  async share(){
    const el = $('#sheet .rc-wrap'); if(!el) return;
    try{
      await loadJS('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-10000px;top:0;width:520px;background:#fff'; const c = el.cloneNode(true); c.style.width = '520px'; host.appendChild(c); document.body.appendChild(host);
      const cv = await html2canvas(c, { backgroundColor:'#fff', scale:2, useCORS:true, windowWidth:520 }); host.remove();
      cv.toBlob(b => { const f = new File([b], 'report.jpg', { type:'image/jpeg' }); if(navigator.canShare && navigator.canShare({ files:[f] })) navigator.share({ files:[f], title:'Report Card' }).catch(() => {}); else { download('report.jpg', b); toast('Image downloaded', 'ok'); } }, 'image/jpeg', .93);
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