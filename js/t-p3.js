/* t-p3.js - Teacher (Phase 3): Courses, Placement tests (list + detail + topics-to-cover checklist), "Today's work" card.
   SQL: sql/011_courses.sql */
const Course = {
  list:[],
  async load(){ this.list = await DB.get('courses', { order:'sort_order', key:'courses' }); return this.list; },
  def(){ return this.list.find(c => c.is_default) || { id:null, name:'Demo course' }; },
  name(s){ const c = this.list.find(x => same(x.id, s.course_id)); return c ? c.name : this.def().name; },
  badge(s){ return `<span class="badge ${s.course_id ? 'b-gd' : ''}">${esc(this.name(s))}</span>`; },
  count(c){ return (TS.rows || []).filter(s => s.approved !== false && (c.is_default ? !s.course_id || same(s.course_id, c.id) : same(s.course_id, c.id))).length; },
  sheet(){
    Sheet.open(`<h3>${t('Courses')}</h3><p class="mut">${t('A student without a course stays in the Demo course.')}</p>
      ${this.list.map(c => `<div class="li"><div class="t"><input class="inp" id="cr-${c.id}" value="${esc(c.name)}" ${c.is_default ? 'disabled' : ''}><small>${this.count(c)} ${t('students')}</small></div>${c.is_default ? `<span class="badge">${t('Default')}</span>` : `<button class="btn sm" onclick="Course.ren(${c.id})">${t('Save')}</button><button class="btn sm er ic-only" onclick="Course.del(${c.id})">✕</button>`}</div>`).join('')}
      <div class="gridf" style="margin-top:12px"><label class="fld wide"><span>${t('New course name')}</span><input id="cr-new" placeholder="e.g. Spoken English Level 1"></label></div><button class="btn f w" onclick="Course.add()">${t('Add course')}</button>`);
  },
  async add(){ const n = val('cr-new'); if(!n) return toast('Enter a course name', 'err'); if(await safe(() => DB.ins('courses', [{ name:n }]), 'Course added')){ await this.load(); this.sheet(); App.render(); } },
  async ren(id){ const n = val('cr-' + id); if(!n) return toast('Enter a course name', 'err'); if(await safe(() => DB.upd('courses', { name:n }, 'id', id), 'Saved')){ await this.load(); App.render(); } },
  async del(id){
    const c = this.list.find(x => same(x.id, id)); if(!c) return;
    if(await dlg(tr('Delete the course "{n}"? Its students move to the Demo course.', { n:c.name }), [{ t:'Cancel', v:false }, { t:'Delete', v:true, c:'er' }]) && await safe(() => DB.del('courses', 'id', id), 'Deleted')){ await this.load(); this.sheet(); App.render(); }
  },
  select(id, sel){ return `<select id="${id}"><option value="">${esc(this.def().name)}</option>${this.list.filter(c => !c.is_default).map(c => `<option value="${c.id}" ${same(c.id, sel) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`; }
};

const TP = {
  LV:[0, 20, 35, 50, 65, 80], tests:[], res:[], stu:[],
  /* ---- fields inside the test builder ---- */
  bf(x){
    const on = x.is_placement === true, b = Array.isArray(x.level_bands) && x.level_bands.length === 6 ? x.level_bands : this.LV;
    return `<div class="card" style="margin-top:12px"><label class="chip"><span class="sw"><input id="b-plc" type="checkbox" ${on ? 'checked' : ''} onchange="$('#plc-b').classList.toggle('hidden',!this.checked)"><i></i></span> ${t('Placement test (sets the student level)')}</label>
      <div id="plc-b" class="${on ? '' : 'hidden'}"><p class="mut">${t('Minimum % for each level. Example: 65 or more = Level 5.')}</p><div class="bands">${b.map((v, i) => `<label class="fld"><span>${t('Level')} ${i + 1}</span><input id="pb${i}" type="number" min="0" max="100" value="${v}" ${i ? '' : 'disabled'}></label>`).join('')}</div></div></div>`;
  },
  rowFields(prev){
    const on = !!$('#b-plc')?.checked; if(!on && !(prev && prev.is_placement)) return {};
    if(!on) return { is_placement:false };
    const v = [0, ...[1, 2, 3, 4, 5].map(i => Math.max(0, Math.min(100, +val('pb' + i) || 0)))].map((x, i, a) => i && x < a[i - 1] ? a[i - 1] : x);
    return { is_placement:true, level_bands:v };
  },
  lv(n){ n = +n || 1; return `<span class="lvl l${n}">${t('Level')} ${n}</span>`; },
  /* ---- Tests > Placement ---- */
  async page(){
    this.tests = await DB.get('tests', { cols:'id,title,subject,is_placement,level_bands,questions_json', f:q => q.eq('is_placement', true), nocache:true });
    this.stu = await DB.get('students', { cols:'id,name,batch,approved,level,placement_done', f:q => q.is('deleted_at', null), nocache:true });
    const ids = this.tests.map(x => String(x.id));
    this.res = ids.length ? await DB.get('results', { f:q => q.in('test_id', ids), order:'created_at', asc:false, limit:2000, nocache:true }) : [];
    const act = this.stu.filter(s => s.approved !== false), sOf = r => act.find(s => (r.student_id && same(s.id, r.student_id)) || keyName(s.name) === keyName(r.student_name)), taken = new Set(this.res.map(r => keyName(r.student_name)));
    const todo = act.filter(s => !s.placement_done && !taken.has(keyName(s.name)));
    if(!this.tests.length) return `<div class="card">${empty('No placement test yet. Press "+ New Test" and switch on "Placement test".')}${DB.err.tests ? `<p class="mut">${t('If this is the first time, run sql/011_courses.sql in Supabase.')}</p>` : ''}</div>`;
    return `<div class="card"><b>${t('Placement tests')}</b>${this.tests.map(x => `<div class="li"><div class="t"><b>${esc(x.title)}</b><small>${(x.questions_json || []).length} Q • ${(x.level_bands || this.LV).map((v, i) => 'L' + (i + 1) + ':' + v + '%').join('  ')}</small></div></div>`).join('')}
        <p class="mut">${t('New approved students see this test automatically. Their score sets the level.')}</p></div>
      <div class="card"><div class="ph-row"><b>${t('Results')}</b><span class="badge">${this.res.length}</span></div><div class="tw-x">${this.res.map(r => { const s = sOf(r);
        return `<div class="li" style="cursor:pointer" onclick="TP.detail(${r.id})"><div class="t"><b>${esc(r.student_name)}</b><small>${esc(r.test_name)} • ${fmtShort(r.created_at)}</small></div><span class="badge ${r.status === 'PASS' ? 'b-ok' : 'b-er'}">${esc(String(r.score).replace(/\s/g, ''))} • ${r.percentage}%</span>${this.lv(s?.level)}<button class="btn sm">${t('Detail')}</button></div>`; }).join('') || empty('No results yet.')}</div></div>
      <div class="card"><div class="ph-row"><b>${t('Not taken yet')}</b><span class="badge b-wr">${todo.length}</span></div>${todo.map(s => `<div class="li"><div class="t"><b>${esc(s.name)}</b><small>${esc(s.batch || 'General')}</small></div></div>`).join('') || empty('Everyone has taken it.')}</div>`;
  },
  async detail(id){
    const r = this.res.find(x => same(x.id, id)); if(!r) return; const test = this.tests.find(x => same(x.id, r.test_id)), s = this.stu.find(x => (r.student_id && same(x.id, r.student_id)) || keyName(x.name) === keyName(r.student_name));
    const [wrong, chk] = await Promise.all([Report.wrongFor(r), DB.get('cover_checklist', { f:q => q.eq('student_name', r.student_name), nocache:true })]);
    const qs = test ? TT.qs(test) : [], bad = new Map((wrong || []).map(w => [norm(w.q), w]));
    const weak = {}; (wrong || []).forEach(w => { const k = String(w.topic || 'General').trim() || 'General'; weak[k] = (weak[k] || 0) + 1; });
    const wt = Object.entries(weak).sort((a, b) => b[1] - a[1]), done = new Set(chk.filter(c => c.done).map(c => c.topic));
    this._cur = r;
    Sheet.open(`<h3>${esc(r.student_name)}</h3><p class="mut" style="text-align:center">${esc(r.test_name)} • ${esc(String(r.score).replace(/\s/g, ''))} • ${r.percentage}% • ${esc(r.grade || '')}</p>
      <div class="gridf" style="grid-template-columns:1fr auto;align-items:end"><label class="fld"><span>${t('Level')}</span><select id="pl-lv">${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${+s?.level === n ? 'selected' : ''}>${t('Level')} ${n}</option>`).join('')}</select></label><button class="btn f" onclick="TP.setLevel(${s ? s.id : 0})">${t('Save level')}</button></div>
      <h4 style="margin:14px 0 4px">${t('Topics to cover')}</h4>${wt.map(([k, n]) => `<label class="chk"><input type="checkbox" ${done.has(k) ? 'checked' : ''} onchange="TP.chk(${arg(r.student_name)},${arg(k)},this.checked)"> <b>${esc(k)}</b> <span class="mut">${n} ${t('wrong')}</span></label>`).join('') || empty(wrong ? 'No weak topics. Well done!' : 'The list of wrong answers is available only on the test device / in the cloud.')}
      <h4 style="margin:14px 0 4px">${t('Question by question')}</h4><div class="plc-list">${qs.map((q, i) => { const w = bad.get(norm(q.q)); return `<div class="plc-q"><span class="mk ${w ? 'no' : 'ok'}">${w ? '✕' : '✓'}</span><div><b>Q${i + 1}. ${esc(q.q)}</b>${w ? `<div style="color:var(--er)">${t('Your Answer')}: ${w.chosen == null ? t('Not attempted') : esc(w.chosen)}</div>` : ''}<div style="color:#1b7a2e">${t('Correct Answer')}: ${esc(q.opts[q.ans || 0])}</div></div></div>`; }).join('') || empty('No questions.')}</div>`, true, 'wide');
  },
  async setLevel(sid){ if(!sid) return toast('Student not found', 'err'); const n = +val('pl-lv'), st = this.stu.find(x => String(x.id) === String(sid)); if(await safe(async () => { await DB.upd('students', { level:n, placement_done:true }, 'id', sid); if(st) await DB.ups('student_levels', [{ student_name:st.name, level:n, set_by:'teacher', updated_at:new Date().toISOString() }], 'student_name'); }, 'Level saved')){ Sheet.close(); App.render(); } },
  chk(name, topic, on){ safe(() => DB.ups('cover_checklist', [{ student_name:name, topic, done:on, updated_at:new Date().toISOString() }], 'student_name,topic')); }
};

/* ---- Today's work: what needs the teacher today, one tap each ---- */
const TW = {
  item(label, sub, btn, fn){ return `<div class="li"><div class="t"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><button class="btn sm ${fn.startsWith('Dash.take') ? 'n' : ''}" onclick="${fn}">${btn}</button></div>`; },
  async card(d, tal){
    try{
      const d0 = App.workDate, today = d0 === ymd(), wd = new Date(d0 + 'T00:00:00Z').getUTCDay(), IST = x => new Date(x).toLocaleDateString('en-CA', { timeZone:'Asia/Kolkata' });
      const [ses, sched, tests, notices, stu, plc] = await Promise.all([
        DB.get('attendance_sessions', { cols:'batch', f:q => q.eq('on_date', d0), nocache:true }), DB.get('batch_schedule', { key:'d_bs' }),
        DB.get('tests', { cols:'id,title,deadline', f:q => q.not('deadline', 'is', null), key:'tw_tests' }), DB.get('class_notices', { cols:'id', f:q => q.gte('to_date', d0).lte('from_date', d0), nocache:true }),
        DB.get('students', { cols:'name,approved,placement_done', f:q => q.is('deleted_at', null), nocache:true }), DB.get('tests', { cols:'id', f:q => q.eq('is_placement', true), nocache:true })]);
      const rows = [];
      if(today){ const done = new Set(ses.map(x => x.batch)); sched.filter(x => (x.weekdays || []).includes(wd) && !done.has(x.batch)).forEach(x => rows.push(this.item(`${esc(x.batch)} • ${t('Attendance pending')}`, Dash.tm(x.start_time) + ' – ' + Dash.tm(x.end_time), t('Take attendance'), `Dash.take(${arg(x.batch)})`))); }
      const due = tests.filter(x => IST(x.deadline) === d0); if(due.length) rows.push(this.item(`${due.length} ${t('tests end today')}`, due.slice(0, 2).map(x => esc(x.title)).join(', '), t('Open'), "App.open('teacher','tests')"));
      const np = stu.filter(s => s.approved !== false && s.placement_done === false).length; if(np && plc.length) rows.push(this.item(`${np} ${t('students have no level yet')}`, t('Placement test not taken'), t('Open'), "TT.tab='placement';App.open('teacher','tests')"));
      const weak = Object.entries(tal || {}).filter(([, v]) => v < 40).map(([k]) => k).slice(0, 3); const wk = d.students.filter(s => weak.includes(keyName(s.name))).map(s => s.name);
      if(wk.length) rows.push(this.item(`${wk.length} ${t('students need help')}`, wk.map(esc).join(', '), t('Open'), `TS.viewByName(${arg(wk[0])})`));
      if(notices.length) rows.push(this.item(`${notices.length} ${t('active notices')}`, '', t('Open'), "TA.tab='notice';App.attendance()"));
      return `<div class="card tw"><div class="ph-row"><h3 style="margin:0">${t("Today's work")}</h3><span class="badge ${rows.length ? 'b-wr' : 'b-ok'}">${rows.length}</span></div>${rows.join('') || `<p class="tw-ok">${ic('check', 's')} ${t('All clear. Nothing is waiting.')}</p>`}</div>`;
    }catch(e){ return ''; }
  }
};
