/* t-attendance.js - Teacher > Attendance (opened by the banner button; date = banner date).
   Today = take attendance (P Present / A Absent / T Late / L Leave, guests, Day 1/3/7/21 revisions). Past date = VIEW ONLY.
   Tabs: Take / View | Today's class | Monthly register | Class notices | Timetable
   Holiday (H) in the register comes from a "Holiday" class notice, not from marking students.
   Dates are always India time (ymd / addDays in core.js + data.js). */
const TA = {
  started:null, tab:'take', sel:{ batch:'', topic:'', sub:'', teacher:CFG.TEACHER, mode:'', slot:'', st:'', en:'' }, marks:{}, guests:[], stu:[], topics:[], leaves:[],
  reg:{ batch:'', month:ymd().slice(0, 7) }, plan:{ batch:'', date:'', topic:'', sub:'', note:'' },
  REV:[1, 3, 7, 21],            /* revision days after the class */
  ORDER:['P', 'A', 'T', 'L'],   /* tap order */
  ATT:['P', 'T'],               /* counted as attended: revisions + percentage */
  async render(){
    [this.stu, this.topics, this.slots] = await Promise.all([DB.get('students', { f:q => q.eq('approved', true).is('deleted_at', null), order:'name' }), DB.get('word_topics', { order:'id', limit:5000 }), DB.get('batch_slots', { order:'start_time', key:'bslots', nocache:true })]);
    const isToday = App.workDate === ymd();
    const tabs = subtabs([['take', isToday ? 'Take attendance' : 'View day'], ['plan', "Today's class"], ['slots', 'Batch slots'], ['reg', 'Monthly register'], ['notice', 'Class notices'], ['time', 'Timetable']], this.tab, 'TA.go');
    return tabs + await ({ take:() => this.take(), plan:() => this.planTab(), slots:() => this.slotsTab(), reg:() => this.register(), notice:() => this.notices(), time:() => this.timetable() })[this.tab]();
  },
  go(t){ this.tab = t; App.render(); },
  /* ---- class time (India time). A class = date + start + end; tests are released to Present/Late students when it ends ---- */
  hm(iso){ return iso ? new Date(iso).toLocaleTimeString('en-GB', { hour:'2-digit', minute:'2-digit', timeZone:'Asia/Kolkata' }) : ''; },
  h12(t){ if(!t) return ''; const [h, m] = t.slice(0, 5).split(':').map(Number); return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM'); },
  rng(a, b){ return this.h12(a) + ' – ' + this.h12(b); },
  at(d, t){ return new Date(d + 'T' + t.slice(0, 5) + ':00+05:30').toISOString(); },
  nowHM(add = 0){ const m = (+this.hm(new Date().toISOString()).slice(0, 2) * 60 + +this.hm(new Date().toISOString()).slice(3, 5) + add) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); },
  slotsFor(batch){ const wd = new Date(App.workDate + 'T12:00:00+05:30').getUTCDay(); return (this.slots || []).filter(x => x.active !== false && (!x.batch || x.batch === batch) && (x.weekdays || []).includes(wd)); },
  timeOf(){ const S = this.sel; if(S.mode === 'slot'){ const x = (this.slots || []).find(y => same(y.id, S.slot)); return x ? { st:x.start_time.slice(0, 5), en:x.end_time.slice(0, 5), slot:x.id } : null; } return S.st && S.en ? { st:S.st, en:S.en, slot:null } : null; },
  bs(){ return batchesOf(this.stu); }, tn(id){ return this.topics.find(t => same(t.id, id))?.name || ''; },
  code(r){ return r.status || (r.present ? 'P' : 'A'); },
  newClass(){ this.sel.topic = ''; this.sel.sub = ''; this.sel.mode = ''; this.sel.slot = ''; this.started = null; this.guests = []; this._b = ''; },
  startedView(){
    const x = this.started, tp = this.tn(x.topic) + (x.sub ? ' › ' + this.tn(x.sub) : '');
    return `<div class="card ok-card"><div class="row-h" style="margin:0"><span class="okc">${ic('check')}</span><div><b>${tr('Attendance saved')}</b><div class="mut">${esc(x.batch)} • ${x.tm}</div></div></div></div>
      <div class="card"><div class="li"><div class="t"><b>${tr('Class time')}: ${this.rng(x.st, x.en)}</b><small>${tr('When this class ends at {t}, its tests go to the Present and Late students.', { t:this.h12(x.en) })}</small></div><span class="badge b-ok">${tr('Auto')}</span></div></div>
      <div class="thero"><small>${tr('Class started')}</small><h2>${esc(tp)}</h2><div class="bar-row"><span class="chip">${tr('Present')} ${x.P}</span><span class="chip">${tr('Absent')} ${x.A}</span><span class="chip">${tr('Late')} ${x.T}</span><span class="chip">${tr('Leave')} ${x.L}</span></div></div>
      <div class="card"><h3>${tr('Created for students')}</h3><div class="li"><div class="t"><b>${tr("Today's words")}: ${x.words}</b><small>${tr('from this topic, shown on their Home')}</small></div></div><div class="li"><div class="t"><b>${tr('Revision dates')}</b><small>${tr('Day')} ${this.REV.join(' · ')}</small></div><span class="badge b-ok">${x.revs} ${tr('set')}</span></div></div>
      <div class="card"><h3>${tr('While teaching')}</h3><button class="qk" onclick="App.open('teacher','material',{topic:${x.topic}})"><span class="ti">${ic('book')}</span><span class="tx"><b>${tr('Open topic material')}</b><small>${tr('Notes, words and sentences of this topic')}</small></span></button>
        <button class="qk" onclick="App.open('teacher','tests')"><span class="ti">${ic('quiz')}</span><span class="tx"><b>${tr('Tests')}</b><small>${tr('Create or assign a test for this topic')}</small></span></button></div>
      <div class="gridf" style="grid-template-columns:1fr 1fr"><button class="btn f" onclick="TA.newClass();App.render()">+ ${tr('Start another class')}</button><button class="btn" onclick="TA.started=null;App.render()">${tr('Edit attendance')}</button></div>`;
  },
  /* ---------- take (today) / view (past) ---------- */
  async take(){ return App.workDate === ymd() ? (this.started ? this.startedView() : this.form()) : this.view(); },
  async view(){
    const d = App.workDate, ses = await DB.get('attendance_sessions', { f:q => q.eq('on_date', d), key:'as_' + d }); if(!ses.length) return `<div class="card">${empty('No class record for this date.')}</div>`;
    const ids = ses.map(s => s.id), rec = await DB.get('attendance_records', { f:q => q.in('session_id', ids), key:'ar_' + d, limit:3000 }), gu = await DB.get('session_guests', { f:q => q.in('session_id', ids), key:'sg_' + d });
    const col = { P:'var(--ok)', A:'var(--er)', T:'var(--wr)', L:'var(--primary)' }, name = { P:'Present', A:'Absent', T:'Late', L:'Leave' };
    return ses.map(s => { const r = rec.filter(x => same(x.session_id, s.id)), by = k => r.filter(x => this.code(x) === k).map(x => esc(x.student_name)).join(', ') || '—', g = gu.filter(x => same(x.session_id, s.id));
      return `<div class="card"><div class="ph-row"><b>${esc(s.batch)}</b><span class="badge b-gd">${esc(this.tn(s.topic_id))}${s.sub_topic_id ? ' › ' + esc(this.tn(s.sub_topic_id)) : ''}</span></div><p class="mut">${s.start_at ? this.rng(this.hm(s.start_at), this.hm(s.end_at)) + ' • ' : ''}Teacher: ${esc(s.teacher || s.taken_by || '—')}</p>${this.ORDER.map(k => `<p><b style="color:${col[k]}">${name[k]}:</b> ${by(k)}</p>`).join('')}${g.length ? `<p><b>Guests:</b> ${g.map(x => esc(x.student_name)).join(', ')}</p>` : ''}</div>`; }).join('');
  },
  async form(){
    const S = this.sel, bs = this.bs(); if(!S.batch) S.batch = bs[0] || ''; const roots = this.topics.filter(t => !t.parent_id), d = App.workDate;
    /* topic planned in "Today's class" is pre-selected */
    if(!S.topic && S.batch){ try{ const pl = (await DB.get('class_plan', { f:q => q.eq('batch', S.batch).eq('on_date', d), nocache:true }))[0]; if(pl && pl.topic_id){ S.topic = String(pl.topic_id); S.sub = pl.sub_topic_id ? String(pl.sub_topic_id) : ''; } }catch(e){} }
    try{ this.leaves = (await DB.get('student_leaves', { f:q => q.eq('status', 'approved').lte('from_date', d), key:'lv' })).filter(l => !l.to_date || l.to_date >= d); }catch(e){ this.leaves = []; }
    const list = this.stu.filter(s => (s.batch || 'General') === S.batch);
    /* existing session for this batch + topic today -> prefill */
    let old = null; if(S.topic){ const x = await DB.get('attendance_sessions', { f:q => q.eq('batch', S.batch).eq('on_date', d).eq('topic_id', +S.topic), nocache:true }); old = x[0]; }
    const rec = old ? await DB.get('attendance_records', { f:q => q.eq('session_id', old.id), nocache:true }) : [], tag = S.batch + '|' + S.topic + '|' + d;
    if(old && old.start_at && this._b !== tag){ S.mode = 'custom'; S.st = this.hm(old.start_at); S.en = this.hm(old.end_at); S.slot = ''; }
    const sl = this.slotsFor(S.batch);
    if(!S.mode){ const nw = this.nowHM(), hit = sl.find(x => x.start_time.slice(0, 5) <= nw && nw < x.end_time.slice(0, 5)) || sl[0]; if(hit){ S.mode = 'slot'; S.slot = String(hit.id); } else { S.mode = 'custom'; S.st = nw; S.en = this.nowHM(90); } }
    if(S.mode === 'slot' && !S.want && !sl.some(x => same(x.id, S.slot))){ if(sl[0]) S.slot = String(sl[0].id); else { S.mode = 'custom'; S.st = S.st || this.nowHM(); S.en = S.en || this.nowHM(90); } }
    const tm = this.timeOf();
    list.forEach(s => { if(!this.marks[s.name] || this._b !== tag){ const r = rec.find(x => keyName(x.student_name) === keyName(s.name)); this.marks[s.name] = r ? this.code(r) : (this.leaves.some(l => same(l.student_id, s.id)) ? 'L' : 'P'); } }); this._b = tag;
    const others = this.stu.filter(s => (s.batch || 'General') !== S.batch && !this.guests.includes(s.name));
    return `<div class="card"><div class="gridf"><label class="fld"><span>Batch</span><select onchange="TA.sel.batch=this.value;TA.sel.topic='';TA.sel.sub='';TA.guests=[];App.render()">${opts(bs, S.batch)}</select></label>
      <label class="fld"><span>${tr('Chapter')} *</span><select onchange="TA.sel.topic=this.value;TA.sel.sub='';App.render()"><option value="">Select</option>${opts(roots.map(t => [t.id, t.name]), S.topic)}</select></label>
      <label class="fld"><span>${tr('Topic')}</span><select onchange="TA.sel.sub=this.value"><option value="">—</option>${opts(this.topics.filter(t => same(t.parent_id, S.topic)).map(t => [t.id, t.name]), S.sub)}</select></label>
      <label class="fld"><span>Teacher</span><input value="${esc(S.teacher)}" oninput="TA.sel.teacher=this.value"></label></div>
      <div class="ta-time"><div class="two" style="margin-bottom:10px"><label class="chip big ${S.mode === 'slot' ? 'on' : ''}"><input type="radio" name="ta-m" ${S.mode === 'slot' ? 'checked' : ''} onchange="TA.sel.mode='slot';TA.sel.want=true;App.render()"> ${tr('Batch slot')}</label><label class="chip big ${S.mode === 'custom' ? 'on' : ''}"><input type="radio" name="ta-m" ${S.mode === 'custom' ? 'checked' : ''} onchange="TA.sel.mode='custom';TA.sel.want=false;App.render()"> ${tr('Custom time')}</label></div>
        ${S.mode === 'slot' && !sl.length ? `<div class="mut" style="padding:6px 2px">${tr('No batch slot for this batch today.')} <button class="btn sm n" onclick="TA.tab='slots';App.render()">${tr('Create batch slot')}</button></div>` : S.mode === 'slot' ? `<label class="fld"><span>${tr('Batch slot')}</span><select onchange="TA.pickSlot(this.value)">${sl.map(x => `<option value="${x.id}" ${same(x.id, S.slot) ? 'selected' : ''}>${esc(x.name)} • ${this.rng(x.start_time, x.end_time)}</option>`).join('')}</select></label>`
        : `<div class="gridf" style="grid-template-columns:1fr 1fr"><label class="fld"><span>${tr('Start')}</span><input type="time" value="${S.st}" onchange="TA.sel.st=this.value;App.render()"></label><label class="fld"><span>${tr('End')}</span><input type="time" value="${S.en}" onchange="TA.sel.en=this.value;App.render()"></label></div>`}
        <p class="mut ta-note">${tm ? tr('When this class ends at {t}, its tests go to the Present and Late students.', { t:this.h12(tm.en) }) : tr('Select the class time.')}</p></div>
      <div class="ph-row" style="margin:14px 0 8px"><div><b>Students (${list.length})</b> <span class="mut">• P Present • A Absent • T Late • L Leave</span><div id="ta-sum" style="margin-top:4px">${this.sumText(list)}</div></div><div class="acts2"><button class="btn sm" onclick="TA.all('P')">All P</button><button class="btn sm" onclick="TA.all('A')">All A</button></div></div>
      <div class="tagrid">${list.map(s => `<div class="li"><div class="t"><b>${esc(s.name)}</b></div>${this.seg(s.name)}</div>`).join('') || empty('There are no students in this batch.')}
        ${this.guests.map(g => `<div class="li"><div class="t"><b>${esc(g)}</b> <span class="badge b-gd">guest</span></div><button class="btn sm er ic-only" onclick="TA.guests=TA.guests.filter(x=>x!==${arg(g)});App.render()">✕</button></div>`).join('')}</div>
      <div class="acts2" style="margin-top:12px"><select id="ta-g" class="inp" style="max-width:280px"><option value="">+ Add guest (other batch)</option>${opts(others.map(s => [s.name, s.name + ' (' + (s.batch || 'General') + ')']))}</select><button class="btn sm" onclick="TA.addGuest()">Add</button></div></div>
      <button class="btn y w" style="min-height:50px;font-size:15px" onclick="TA.save()">${tr('Save attendance and start class')}</button>`;
  },
  pickSlot(id){ const S = this.sel, x = (this.slots || []).find(y => same(y.id, id)); S.slot = String(id); if(x && x.batch && x.batch !== S.batch){ S.batch = x.batch; S.topic = ''; S.sub = ''; this.guests = []; } App.render(); },
  seg(n){ const m = this.marks[n]; return `<div class="sg" data-n="${esc(n)}">${this.ORDER.map(k => `<button type="button" class="${m === k ? k : ''}" onclick="TA.set(${arg(n)},'${k}')">${k}</button>`).join('')}</div>`; },
  set(n, k){ this.marks[n] = k; $$('.sg').forEach(g => { if(g.dataset.n === n) g.querySelectorAll('button').forEach(b => b.className = b.textContent === k ? k : ''); }); this.refreshSum(); },
  cls(m){ return m === 'P' ? 'ok' : m === 'A' ? 'er' : m === 'T' ? 'warn' : ''; },
  sumText(list){ const c = k => list.filter(s => this.marks[s.name] === k).length; return `<b style="color:var(--ok)">P ${c('P')}</b> • <b style="color:var(--er)">A ${c('A')}</b> • <b style="color:var(--wr)">T ${c('T')}</b> • <b>L ${c('L')}</b>`; },
  refreshSum(){ const e = $('#ta-sum'); if(e) e.innerHTML = this.sumText(this.stu.filter(s => (s.batch || 'General') === this.sel.batch)); },
  cycle(n, b){ const m = this.ORDER[(this.ORDER.indexOf(this.marks[n]) + 1) % this.ORDER.length]; this.marks[n] = m; b.textContent = m; b.className = 'btn sm ' + this.cls(m); this.refreshSum(); },
  all(m){ this.stu.filter(s => (s.batch || 'General') === this.sel.batch).forEach(s => this.marks[s.name] = m); App.render(); },
  addGuest(){ const g = val('ta-g'); if(g){ this.guests.push(g); App.render(); } },
  async save(){
    const S = this.sel, d = App.workDate; if(!S.batch || !S.topic) return toast('Select batch and topic', 'err'); if(d !== ymd()) return toast('Past dates cannot be edited', 'err');
    const tm0 = this.timeOf(); if(!tm0) return toast('Select the class time', 'err'); if(tm0.en <= tm0.st) return toast('End time must be after the start time', 'err');
    const list = this.stu.filter(s => (s.batch || 'General') === S.batch);
    const people = list.map(s => ({ s, m:this.marks[s.name] || 'P' })).concat(this.guests.map(g => ({ s:this.stu.find(x => x.name === g), m:'P', guest:true })).filter(p => p.s));
    const ok = await safe(async () => {
      const sb = Cloud.sb, bad = r => { if(r.error) throw r.error; return r; };
      const ses = bad(await sb.from('attendance_sessions').upsert({ batch:S.batch, on_date:d, topic_id:+S.topic, sub_topic_id:+S.sub || null, taken_by:'teacher', teacher:S.teacher || CFG.TEACHER, start_at:this.at(d, tm0.st), end_at:this.at(d, tm0.en), slot_id:tm0.slot }, { onConflict:'batch,on_date,topic_id' }).select()), sid = ses.data[0].id;
      /* new rows first, old rows removed after -> a failed save never leaves the day empty */
      const oldR = bad(await sb.from('attendance_records').select('id').eq('session_id', sid)).data.map(x => x.id);
      bad(await sb.from('attendance_records').insert(people.map(p => ({ session_id:sid, student_name:p.s.name, student_id:p.s.id, present:this.ATT.includes(p.m), status:p.m }))));
      if(oldR.length) bad(await sb.from('attendance_records').delete().in('id', oldR));
      bad(await sb.from('session_guests').delete().eq('session_id', sid));
      const gs = people.filter(p => p.guest); if(gs.length) bad(await sb.from('session_guests').insert(gs.map(p => ({ session_id:sid, student_name:p.s.name, student_id:p.s.id, reason:'guest' }))));
      /* Day 1/3/7/21 revisions for everyone who attended (Present or Late) */
      const rows = []; people.filter(p => this.ATT.includes(p.m)).forEach(p => this.REV.forEach(o => rows.push({ student_name:p.s.name, student_id:p.s.id, topic_id:+S.topic, sub_topic_id:+S.sub || null, session_id:sid, day_offset:o, due_date:addDays(d, o) })));
      for(let i = 0; i < rows.length; i += 500) await DB.ups('revision_schedule', rows.slice(i, i + 500), 'student_name,session_id,day_offset', true);
      const gone = people.filter(p => !this.ATT.includes(p.m)).map(p => p.s.name); if(gone.length) bad(await sb.from('revision_schedule').delete().eq('session_id', sid).eq('status', 'pending').in('student_name', gone));
      return rows.length; });
    if(ok !== null){
      const c = k => people.filter(p => p.m === k).length, tm = new Date().toLocaleTimeString('en-IN', { hour:'numeric', minute:'2-digit', hour12:true, timeZone:'Asia/Kolkata' });
      let wc = 0; try{ const r = await Cloud.sb.from('words').select('id', { count:'exact', head:true }).eq('topic_id', +S.topic); wc = r.count || 0; }catch(e){}
      this.started = { st:tm0.st, en:tm0.en, batch:S.batch, topic:+S.topic, sub:+S.sub || null, P:c('P'), A:c('A'), T:c('T'), L:c('L'), tm, words:wc, revs:ok === true ? 0 : ok };
      this._b = ''; if(typeof P4 !== 'undefined') P4.release(true); App.render(); scrollTo({ top:0, behavior:'smooth' });
    }
  },
  /* ---------- today's class (students see this before class) ---------- */
  async planTab(){
    const P = this.plan, bs = this.bs(); if(!P.batch) P.batch = bs[0] || ''; if(!P.date) P.date = App.workDate; const roots = this.topics.filter(t => !t.parent_id);
    let rows = []; try{ rows = await DB.get('class_plan', { f:q => q.gte('on_date', ymd()), order:'on_date', limit:30, nocache:true }); }catch(e){ return `<div class="card">${empty('The class_plan table is missing. Run the master SQL first.')}</div>`; }
    return `<div class="card"><div class="gridf"><label class="fld"><span>Batch</span><select onchange="TA.plan.batch=this.value">${opts(bs, P.batch)}</select></label><label class="fld"><span>Date</span><input type="date" value="${P.date}" onchange="TA.plan.date=this.value"></label>
      <label class="fld"><span>Topic *</span><select onchange="TA.plan.topic=this.value;TA.plan.sub='';App.render()"><option value="">Select</option>${opts(roots.map(t => [t.id, t.name]), P.topic)}</select></label>
      <label class="fld"><span>Sub topic</span><select onchange="TA.plan.sub=this.value"><option value="">—</option>${opts(this.topics.filter(t => same(t.parent_id, P.topic)).map(t => [t.id, t.name]), P.sub)}</select></label>
      <label class="fld wide"><span>Note for students</span><input value="${esc(P.note)}" oninput="TA.plan.note=this.value" placeholder="e.g. Notebook sathe lavjo"></label></div><button class="btn f" style="margin-top:12px" onclick="TA.savePlan()">Save - students ne dekhashe</button></div>
      <div class="card"><b>Aavti classes</b>${rows.map(r => `<div class="li"><div class="t"><b>${esc(r.batch)}</b> • ${fmtShort(r.on_date)}<small style="color:var(--onv)">${esc(this.tn(r.topic_id))}${r.sub_topic_id ? ' › ' + esc(this.tn(r.sub_topic_id)) : ''}${r.note ? ' • ' + esc(r.note) : ''}</small></div><button class="btn sm er ic-only" onclick="TA.delPlan(${r.id})">✕</button></div>`).join('') || empty('No plan yet.')}</div>`;
  },
  async savePlan(){
    const P = this.plan; if(!P.batch || !P.date || !P.topic) return toast('Select batch, date and topic', 'err');
    if(await safe(async () => { const r = await Cloud.sb.from('class_plan').upsert({ batch:P.batch, on_date:P.date, topic_id:+P.topic, sub_topic_id:+P.sub || null, note:P.note || null }, { onConflict:'batch,on_date' }); if(r.error) throw r.error; }, 'Saved')){ P.note = ''; App.render(); }
  },
  async delPlan(id){ if(await safe(() => DB.del('class_plan', 'id', id))) App.render(); },
  /* ---------- monthly register ---------- */
  async register(){
    const R = this.reg, bs = this.bs(); if(!R.batch) R.batch = bs[0] || ''; let rows = [];
    if(R.batch) try{ rows = await DB.rpc('attendance_register', { p_batch:R.batch, p_month:R.month + '-01' }); }catch(e){ return `<div class="card">${empty(tr('Could not load the register') + ': ' + esc(e.message) + ' (' + t('did you run 000_master.sql?') + ')')}</div>`; }
    const days = uniq(rows.map(r => r.on_date)).sort(), names = uniq(rows.map(r => r.student_name)), by = {}; rows.forEach(r => by[r.student_name + '|' + r.on_date] = r.mark); this._reg = { days, names, by };
    const tot = n => { const m = days.map(d => by[n + '|' + d]), c = k => m.filter(x => x === k).length, P = c('P'), A = c('A'), T = c('T'), L = c('L'); return { P, A, T, L, pc:P + T + A ? Math.round((P + T) / (P + T + A) * 100) : 0 }; };
    return `<div class="card"><div class="gridf"><label class="fld"><span>Batch</span><select onchange="TA.reg.batch=this.value;App.render()">${opts(bs, R.batch)}</select></label><label class="fld"><span>Month</span><input type="month" value="${R.month}" onchange="TA.reg.month=this.value;App.render()"></label></div>
      <div class="acts2" style="margin-top:10px"><button class="btn sm ok" onclick="TA.regX()">Export Excel (A4)</button><button class="btn sm f" onclick="TA.regP()">Print A4</button></div></div>
      <div class="reg"><table><thead><tr><th class="n" style="text-align:left">Student</th>${days.map(d => `<th>${+d.slice(8)}<br><small>${this.wd(d)}</small></th>`).join('')}<th>P</th><th>A</th><th>T</th><th>L</th><th>%</th></tr></thead><tbody>${names.map(n => { const t = tot(n); return `<tr><td class="n">${esc(n)}</td>${days.map(d => { const m = by[n + '|' + d]; return `<td class="${m || ''}">${m || ''}</td>`; }).join('')}<td><b>${t.P}</b></td><td>${t.A}</td><td>${t.T}</td><td>${t.L}</td><td><b>${t.pc}%</b></td></tr>`; }).join('')}</tbody></table></div><p class="mut">P present • A absent • T late • L leave • H holiday • ${tr('blank = no class.')} % = (P+T) / (P+T+A)</p>`;
  },
  wd(d){ return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T00:00:00Z').getUTCDay()]; },
  regData(){ const { days, names, by } = this._reg; return { head:['Student', ...days.map(d => +d.slice(8) + ' ' + this.wd(d)), 'P', 'A', 'T', 'L', '%'], rows:names.map(n => { const m = days.map(d => by[n + '|' + d] || ''), c = k => m.filter(x => x === k).length, P = c('P'), A = c('A'), T = c('T'); return [n, ...m, P, A, T, c('L'), (P + T + A ? Math.round((P + T) / (P + T + A) * 100) : 0) + '%']; }) }; },
  regP(){ const d = this.regData(); Report.printTable({ title:'Monthly Attendance Register', filters:`Batch: <b>${esc(this.reg.batch)}</b> • Month: <b>${this.reg.month}</b>`, head:d.head, rows:d.rows.map(r => r.map((c, i) => i && ['P', 'A', 'T', 'L', 'H'].includes(c) ? `<b style="color:${{ P:'#1b5e20', A:'#b71c1c', T:'#8a5a00', L:'#1f3a73', H:'#555' }[c]}">${c}</b>` : esc(c))), landscape:true }); },
  regX(){ const d = this.regData(); Report.xlsx({ file:`attendance-${this.reg.batch}-${this.reg.month}`, title:'Monthly Attendance Register', sub:`Batch: ${this.reg.batch} | Month: ${this.reg.month}`, headers:d.head, rows:d.rows, widths:[24, ...d.head.slice(1).map(() => 6)], landscape:true }); },
  /* ---------- class notices ---------- */
  async notices(){
    const n = await DB.get('class_notices', { order:'id', asc:false, limit:40, key:'cn_all' }), bs = ['*', ...this.bs()], today = ymd();
    return `<div class="card"><div class="gridf"><label class="fld"><span>Type</span><select id="n-k"><option value="cancel">Class cancelled</option><option value="late">Class late</option><option value="holiday">Holiday</option><option value="info">General message</option></select></label>
      <label class="fld"><span>Batch</span><select id="n-b">${bs.map(b => `<option value="${esc(b)}">${b === '*' ? 'All batches' : esc(b)}</option>`).join('')}</select></label><label class="fld"><span>From</span><input id="n-f" type="date" value="${today}"></label><label class="fld"><span>To</span><input id="n-t" type="date" value="${today}"></label><label class="fld"><span>New time (late)</span><input id="n-nt" type="time"></label><label class="fld wide"><span>Message</span><input id="n-m" placeholder="e.g. Aaje class 5:30 PM thi shuru thase"></label></div><button class="btn f" style="margin-top:12px" onclick="TA.addNotice()">Send notice</button></div>
      <div class="card"><b>Notices</b>${n.map(x => `<div class="li"><div class="t"><b>${{ cancel:'Cancelled', late:'Late', holiday:'Holiday', info:'Info' }[x.kind]}</b> • ${x.batch === '*' ? 'All' : esc(x.batch)}<small style="color:var(--onv)">${x.from_date}${x.to_date !== x.from_date ? ' → ' + x.to_date : ''}${x.new_time ? ' • ' + x.new_time.slice(0, 5) : ''} • ${esc(x.message || '')}</small></div><span class="badge ${x.to_date >= today ? 'b-ok' : ''}">${x.to_date >= today ? 'active' : 'old'}</span><button class="btn sm ic-only" title="Copy for WhatsApp" onclick="TA.wa(${x.id})">⧉</button><button class="btn sm er ic-only" onclick="TA.delNotice(${x.id})">✕</button></div>`).join('') || empty('No notices.')}</div>`;
  },
  async addNotice(){
    const k = val('n-k'), f = val('n-f'), t = val('n-t') || f; if(!f) return toast('Select the From date', 'err'); if(t < f) return toast('The To date cannot be before the From date', 'err'); if(k === 'late' && !val('n-nt')) return toast('Enter the new time', 'err'); if(k === 'info' && !val('n-m')) return toast('Enter a message', 'err');
    if(await safe(() => DB.ins('class_notices', [{ kind:k, batch:val('n-b'), message:val('n-m') || null, from_date:f, to_date:t, new_time:k === 'late' ? val('n-nt') : null }]), 'Notice sent')) App.render();
  },
  async delNotice(id){ if(await safe(() => DB.del('class_notices', 'id', id))) App.render(); },
  async wa(id){ const x = (await DB.get('class_notices', { f:q => q.eq('id', id), nocache:true }))[0]; if(!x) return; navigator.clipboard.writeText(`📢 ${CFG.ORG}\n${{ cancel:'Class cancelled', late:'Class late', holiday:'Holiday', info:'Notice' }[x.kind]}${x.batch !== '*' ? ' (' + x.batch + ')' : ''}\n${x.from_date}${x.to_date !== x.from_date ? ' to ' + x.to_date : ''}${x.new_time ? ' • New time ' + x.new_time.slice(0, 5) : ''}\n${x.message || ''}`).then(() => toast('Copied', 'ok')); },
  /* ---------- batch slots: named time windows, any number (e.g. 09:00-10:30, 11:00-12:30) ---------- */
  slotsTab(){
    const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], t = this.slots || [];
    if(DB.err.batch_slots && !t.length) return `<div class="card">${empty(tr('The batch_slots table is missing. Run sql/012_slots.sql first.'))}</div>`;
    return `<div class="card"><b>${tr('New batch slot')}</b><p class="mut">${tr('A slot is a named class time. In Attendance you pick a slot and a topic to start the class.')}</p>
      <div class="gridf"><label class="fld"><span>${tr('Name')} *</span><input id="sl-n" placeholder="Morning batch"></label><label class="fld"><span>Batch</span><select id="sl-b"><option value="">${tr('Any batch')}</option>${opts(this.bs())}</select></label>
      <label class="fld"><span>${tr('Start')} *</span><input id="sl-s" type="time" value="09:00"></label><label class="fld"><span>${tr('End')} *</span><input id="sl-e" type="time" value="10:30"></label><label class="fld"><span>Teacher</span><input id="sl-t" value="${esc(CFG.TEACHER)}"></label></div>
      <div class="bar-row" style="margin:10px 0">${D.map((d, i) => `<label class="chip"><input type="checkbox" class="sl-d" value="${i}" checked> ${d}</label>`).join('')}</div><button class="btn f" onclick="TA.addSlot()">${tr('Add slot')}</button></div>
      <div class="card"><b>${tr('Batch slots')}</b>${t.map(x => `<div class="li"><div class="t"><b>${esc(x.name)}</b> • ${this.rng(x.start_time, x.end_time)}<small style="color:var(--onv)">${x.batch ? esc(x.batch) : tr('Any batch')} • ${(x.weekdays || []).map(i => D[i]).join(', ')}${x.teacher ? ' • ' + esc(x.teacher) : ''}</small></div><button class="btn sm er ic-only" onclick="TA.delSlot(${x.id})">✕</button></div>`).join('') || empty(tr('No batch slots yet.'))}</div>`;
  },
  async addSlot(){ const wd = $$('.sl-d:checked').map(c => +c.value), st = val('sl-s'), en = val('sl-e'); if(!val('sl-n') || !st || !en || !wd.length) return toast('Enter name, time and days', 'err'); if(en <= st) return toast('End time must be after the start time', 'err');
    if(await safe(() => DB.ins('batch_slots', [{ name:val('sl-n'), batch:val('sl-b') || null, start_time:st, end_time:en, weekdays:wd, teacher:val('sl-t') || null }]), 'Added')) App.render(); },
  async delSlot(id){ if(await dlg(tr('Delete this batch slot?'), [{ t:'Cancel', v:false }, { t:'Delete', v:true, c:'er' }]) && await safe(() => DB.del('batch_slots', 'id', id), 'Deleted')) App.render(); },
  /* ---------- timetable ---------- */
  async timetable(){
    const t = await DB.get('batch_schedule', { order:'start_time', key:'bsch' }), D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return `<div class="card"><div class="gridf"><label class="fld"><span>Batch</span><select id="ts-b">${opts(this.bs())}</select></label><label class="fld"><span>Start</span><input id="ts-s" type="time"></label><label class="fld"><span>End</span><input id="ts-e" type="time"></label><label class="fld"><span>Teacher</span><input id="ts-t" value="${esc(CFG.TEACHER)}"></label></div>
      <div class="bar-row" style="margin:10px 0">${D.map((d, i) => `<label class="chip"><input type="checkbox" class="ts-d" value="${i}" ${i ? 'checked' : ''}> ${d}</label>`).join('')}</div><button class="btn f" onclick="TA.addSch()">Add to timetable</button></div>
      <div class="card"><b>Timetable</b>${t.map(x => `<div class="li"><div class="t"><b>${esc(x.batch)}</b> ${x.start_time.slice(0, 5)} - ${x.end_time.slice(0, 5)}<small style="color:var(--onv)">${(x.weekdays || []).map(i => D[i]).join(', ')} • ${esc(x.teacher || '')}</small></div><button class="btn sm er ic-only" onclick="TA.delSch(${x.id})">✕</button></div>`).join('') || empty('The timetable is empty.')}</div>`;
  },
  async addSch(){ const wd = $$('.ts-d:checked').map(c => +c.value); if(!val('ts-s') || !val('ts-e') || !wd.length) return toast('Select time and days', 'err'); if(val('ts-e') <= val('ts-s')) return toast('End time must be after the start time', 'err'); if(await safe(() => DB.ins('batch_schedule', [{ batch:val('ts-b'), weekdays:wd, start_time:val('ts-s'), end_time:val('ts-e'), teacher:val('ts-t') || null }]), 'Added')) App.render(); },
  async delSch(id){ if(await safe(() => DB.del('batch_schedule', 'id', id))) App.render(); }
};
App.reg('teacher', 'attendance', () => TA.render());
