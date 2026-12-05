/* t-students.js - Teacher > Students: requests, add, list, edit, delete, progress */
const TS = {
  q:'', b:'', c:'', g:false, rows:[], res:[],
  code: r => r.student_code || (r.student_no ? 'BEC-' + String(r.student_no).padStart(4, '0') : '—'),
  async render(){
    if(App.params && App.params.q !== undefined){ this.q = App.params.q; App.params = {}; }
    await Course.load(); [this.rows, this.res] = await Promise.all([DB.get('students', { f:q => q.is('deleted_at', null), order:'created_at', asc:false }), DB.get('results', { cols:'student_name,percentage,status,test_name', limit:5000 })]);
    const act = this.rows.filter(r => r.approved !== false), pend = this.rows.filter(r => r.approved === false), bs = batchesOf(act);
    return `<div class="card"><div class="ph-row"><div><h2>Students</h2><p>${act.length} students • ${bs.length} batches</p></div>
        <div class="bar-row"><label class="btn sm" id="ts-xl">${ic('plus', 's')} Import Excel<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="TS.xl(this)"></label><button class="btn sm" onclick="TS.tpl()">Excel template</button><button class="btn sm" onclick="Course.sheet()">${t('Courses')}</button><button class="btn sm" onclick="Undo.bin()">${t('Recently deleted')}</button></div></div>
      <div class="addrow">
        <label class="fld"><span>Full Name *</span><input id="sa-name" placeholder="Example: Vikram M Chaudhary"></label>
        <label class="fld"><span>Gender *</span><select id="sa-g"><option value="">Select</option><option>Male</option><option>Female</option></select></label>
        <label class="fld"><span>Batch *</span><input id="sa-b" list="bl" placeholder="e.g. 09 AM to 10:30 AM"></label>
        <button class="btn f" onclick="TS.add()">${ic('plus', 's')} Add</button></div>
      <datalist id="bl">${bs.map(b => `<option value="${esc(b)}">`).join('')}</datalist></div>` +
      `<div class="card"><h3 style="margin:0 0 6px;font-size:15px">New student requests (${pend.length})</h3>${pend.map(p => `<div class="li"><div class="lead">${esc(p.name[0] || '?')}</div><div class="t"><b>${esc(p.name)}</b><small style="color:var(--onv)">${esc(p.gender || '—')}</small></div><button class="btn sm ok" onclick="TS.approveSheet(${p.id})">Approve</button><button class="btn sm" onclick="TS.reject(${p.id})">Reject</button></div>`).join('') || empty('No new requests.')}</div>` +
      `<div class="card"><div class="gridf" style="margin-bottom:8px"><label class="fld"><span>Search</span><input id="sf-q" value="${esc(this.q)}" oninput="TS.q=this.value;TS.draw()" placeholder="Student name"></label>
        <label class="fld"><span>Batch</span><select id="sf-b" onchange="TS.b=this.value;TS.draw()"><option value="">All batches</option>${opts(bs, this.b)}</select></label>
        <label class="fld"><span>${t('Course')}</span><select id="sf-c" onchange="TS.c=this.value;TS.draw()"><option value="">${t('All courses')}</option>${Course.list.map(c => `<option value="${c.id}" ${same(c.id, this.c) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label class="fld"><span>&nbsp;</span><label class="chip"><span class="sw"><input type="checkbox" ${this.g ? 'checked' : ''} onchange="TS.g=this.checked;TS.draw()"><i></i></span> ${t('Group by course')}</label></label></div><div class="tw" id="ts-list">${this.list()}</div></div>`;
  },
  draw(){ $('#ts-list').innerHTML = this.list(); },
  stats(name){ const r = this.res.filter(x => keyName(x.student_name) === keyName(name) && !isPractice(x.test_name)); return { n:r.length, avg:r.length ? Math.round(r.reduce((a, x) => a + (+x.percentage || 0), 0) / r.length) : 0, pass:r.filter(x => x.status === 'PASS').length, best:r.length ? Math.max(...r.map(x => +x.percentage || 0)) : 0 }; },
  list(){
    const q = keyName(this.q), def = Course.def(), cid = r => r.course_id || def.id, rows = this.rows.filter(r => r.approved !== false && (!this.b || (r.batch || 'General') === this.b) && (!this.c || same(cid(r), this.c)) && (!q || keyName(r.name).includes(q))).sort((a, b) => a.name.localeCompare(b.name));
    if(!rows.length) return empty('No students found.');
    if(!this.g) return this.tbl(rows);
    return Course.list.map(c => ({ c, r:rows.filter(x => same(cid(x), c.id)) })).filter(x => x.r.length).map(x => `<div class="crs-grp"><span>${esc(x.c.name)}</span><span class="badge">${x.r.length}</span></div>${this.tbl(x.r)}`).join('');
  },
  tbl(rows){
    return `<table class="tbl"><thead><tr><th>Student</th><th>ID</th><th>Batch</th><th>${t('Course')}</th><th class="num">Attempts</th><th class="num">Avg %</th><th class="r">Actions</th></tr></thead><tbody>${rows.map(r => { const s = this.stats(r.name);
      return `<tr><td><div class="strip"><div class="avl">${esc(r.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase())}</div><div class="t"><b>${esc(r.name)}</b><small>${esc(r.gender || '')}</small></div></div></td><td>${this.code(r)}</td><td><span class="badge">${esc(r.batch || 'General')}</span></td><td>${Course.badge(r)}${r.paused ? ` <span class="badge b-er">${t('Paused')}</span>` : ''}</td><td class="num">${s.n}</td><td class="num"><b>${s.n ? s.avg + '%' : '—'}</b></td>
      <td class="r"><div class="acts2"><button class="btn sm" onclick="TS.view(${r.id})">View</button><button class="btn sm ic-only" title="Set / reset password" onclick="TS.resetPw(${r.id})">🔑</button><button class="btn sm ic-only" title="${r.paused ? t('Resume access') : t('Pause access')}" onclick="TS.pause(${r.id})">${r.paused ? '▶' : '⏸'}</button><button class="btn sm ic-only" title="Edit" onclick="TS.edit(${r.id})">✎</button><button class="btn sm er ic-only" title="Delete" onclick="TS.del(${r.id})">✕</button></div></td></tr>`; }).join('')}</tbody></table>`;
  },
  /* Excel columns: name | gender | batch  (first row may be a heading) */
  async tpl(){ await loadJS(XLSX_URL); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['name', 'gender', 'batch'], ['Vikram M Chaudhary', 'Male', 'Morning']]), 'Students'); XLSX.writeFile(wb, 'students-template.xlsx'); },
  async xl(inp){
    const f = inp.files[0]; if(!f) return; inp.value = '';
    try{
      const have = new Set(this.rows.map(r => keyName(r.name))), add = []; let dup = 0, bad = 0;
      (await readSheet(f)).forEach((c, i) => {
        if(i === 0 && /^(full\s*)?name/i.test(c[0])) return;
        const name = String(c[0] || '').trim(), g = /^f/i.test(c[1]) ? 'Female' : /^m/i.test(c[1]) ? 'Male' : '', b = String(c[2] || '').trim();
        if(!name && !g && !b) return;
        if(!name || !g || !b){ bad++; return; }
        if(have.has(keyName(name))){ dup++; return; }
        have.add(keyName(name)); add.push({ name, gender:g, batch:b, approved:true });
      });
      if(!add.length) return toast(`Nothing imported (${dup} already exist, ${bad} incomplete rows)`, 'warn');
      if(await safe(() => DB.ins('students', add), `${add.length} students imported` + (dup ? `, ${dup} already existed` : '') + (bad ? `, ${bad} rows skipped` : ''))) App.render();
    }catch(e){ toast(e.message, 'err'); }
  },
  async add(){
    const name = val('sa-name'), g = val('sa-g'), b = val('sa-b');
    if(!name || !g || !b) return toast('Name, Gender and Batch are required', 'err');
    if(this.rows.some(r => keyName(r.name) === keyName(name))) return toast('This name already exists', 'warn');
    if(await safe(() => DB.ins('students', [{ name, gender:g, batch:b, approved:true }]), 'Student added')){ App.render(); }
  },
  approveSheet(id){
    const p = this.rows.find(r => same(r.id, id)); if(!p) return;
    Sheet.open(`<h3>Approve student</h3><p class="center"><b>${esc(p.name)}</b> • ${esc(p.gender || '—')}</p><label class="fld"><span>Assign Batch *</span><input id="ap-b" list="bl" placeholder="Batch"></label><label class="fld"><span>${t('Course')}</span>${Course.select('ap-c', '')}</label>
      <p class="mut">${tr('The ID (BEC-0001...) is created automatically. There is no separate roll number.')}</p><button class="btn ok w" onclick="TS.approve(${id})">Approve</button>`);
  },
  async approve(id){
    const b = val('ap-b'); if(!b) return toast('Enter a batch', 'err');
    const p = this.rows.find(r => same(r.id, id));
    if(await safe(async () => { await DB.upd('students', { approved:true, batch:b, ...(val('ap-c') ? { course_id:+val('ap-c') } : {}) }, 'id', id); await DB.ins('student_batch_history', [{ student_name:p.name, to_batch:b, reason:'approved' }]); }, 'Approved')){ Sheet.close(); App.render(); }
  },
  /* teacher sets (or resets) a student's login password; the student then logs in with ID + this password */
  resetPw(id){
    const r = this.rows.find(x => same(x.id, id)); if(!r) return;
    Sheet.open(`<h3>${esc(r.name)} • ${this.code(r)}</h3><p class="mut">${tr('The student will log in with this ID and password. Tell the student the password.')}</p>${Auth.pwField('rp-pw', 'New password (min 6)')}<button class="btn f w" onclick="TS.doReset(${id})">Set password</button>`); Auth.wire();
  },
  async doReset(id){ const pw = $('#rp-pw').value; if(pw.length < 6) return toast('Password min 6 akshar', 'warn'); if(await safe(() => Cloud.fn('teacher_set_password', { student_id:id, password:pw }), 'Password set thayo')) Sheet.close(); },
  async reject(id){ if(await dlg('Aa request reject karvi?', [{ t:'Cancel', v:false }, { t:'Reject', v:true, c:'er' }]) && await safe(() => DB.upd('students', { deleted_at:new Date().toISOString() }, 'id', id), 'Rejected')){ App.render(); Undo.snack('Request rejected', () => DB.upd('students', { deleted_at:null }, 'id', id)); } },
  edit(id){
    const r = this.rows.find(x => same(x.id, id)); if(!r) return;
    Sheet.open(`<h3>Edit student</h3><label class="fld"><span>Full Name</span><input id="se-n" value="${esc(r.name)}"></label><label class="fld"><span>Gender</span><select id="se-g">${opts(['Male', 'Female'], r.gender)}</select></label>
      <label class="fld"><span>Batch</span><input id="se-b" list="bl" value="${esc(r.batch || '')}"></label><label class="fld"><span>${t('Course')}</span>${Course.select('se-c', r.course_id)}</label><label class="fld"><span>Reason for batch change (optional)</span><input id="se-r"></label><button class="btn f w" onclick="TS.save(${id})">Save</button>`);
  },
  async save(id){
    const r = this.rows.find(x => same(x.id, id)), name = val('se-n'), b = val('se-b'); if(!name || !b) return toast('Name and Batch are required', 'err');
    if(await safe(async () => { await DB.upd('students', { name, gender:val('se-g'), batch:b, course_id:val('se-c') ? +val('se-c') : null }, 'id', id); if((r.batch || '') !== b) await DB.ins('student_batch_history', [{ student_name:name, from_batch:r.batch || null, to_batch:b, reason:val('se-r') || 'edited' }]); }, 'Saved')){ Sheet.close(); App.render(); }
  },
  async del(id){ const r = this.rows.find(x => same(x.id, id)); if(await dlg(tr('Remove {name} from the list? (History is kept)', { name:r.name }), [{ t:'Cancel', v:false }, { t:'Remove', v:true, c:'er' }]) && await safe(() => DB.upd('students', { deleted_at:new Date().toISOString() }, 'id', id), 'Removed')){ App.render(); Undo.snack(tr('{n} removed', { n:r.name }), () => DB.upd('students', { deleted_at:null }, 'id', id)); } },
  /* pause / resume a student's access (the student sees "Your access is paused") */
  async pause(id){ const r = this.rows.find(x => same(x.id, id)); if(!r) return; const to = !r.paused; if(await safe(() => DB.upd('students', { paused:to }, 'id', id), to ? 'Access paused' : 'Access resumed')) App.render(); },
  view(id){ const r = this.rows.find(x => same(x.id, id)); if(r) this.viewByName(r.name); },
  async viewByName(name){
    if(!this.res.length) this.res = await DB.get('results', { cols:'student_name,percentage,status,test_name', limit:5000 });
    const st = this.stats(name), mine = this.res.filter(x => keyName(x.student_name) === keyName(name) && !isPractice(x.test_name));
    const weak = await DB.get('v_weak_students', { f:q => q.ilike('student_name', name), order:'wrong', asc:false, limit:8, key:'ws_' + name });
    Sheet.open(`<h3>${esc(name)}</h3><div class="gridf" style="grid-template-columns:repeat(4,1fr);gap:8px">${stat('Attempts', st.n)}${stat('Avg', st.avg + '%', '#059669')}${stat('Best', st.best + '%', '#4f46e5')}${stat('Passed', st.pass, '#d97706')}</div>
      <h4 style="margin:14px 0 4px">Weak chapters / topics</h4>${weak.map(w => bar(`${w.chapter} › ${w.topic}`, w.wrong + ' wrong', Math.min(100, w.wrong * 10), 'var(--er)')).join('') || empty('No wrong-answer data yet.')}
      <button class="btn w" style="margin-top:12px" onclick="TS.copyMsg(${arg(name)})">Copy parent message</button>`, true, 'wide');
  },
  copyMsg(name){
    const s = this.stats(name);
    navigator.clipboard.writeText(`Dear Parent,\n\n${name} has attended ${s.n} online test(s) at ${CFG.ORG}.\nAverage: ${s.avg}%\nBest: ${s.best}%\nPassed: ${s.pass}\n\n— ${CFG.TEACHER}\n${CFG.ORG}\n${CFG.PHONE}`).then(() => toast('Message copied', 'ok'), () => toast('Copy failed', 'warn'));
  }
};
App.reg('teacher', 'students', () => TS.render());