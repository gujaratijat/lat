/* t-attendance.js - Teacher > Attendance (opened by the banner button; date = banner date).
   Today = take attendance (P / A / L, guests, Day 1/3/7/21 revisions - future dates only). Past date = VIEW ONLY.
   Tabs: Take / View | Monthly register | Class notices | Timetable */
const TA = {
  tab:'take', sel:{ batch:'', topic:'', sub:'', teacher:CFG.TEACHER }, marks:{}, guests:[], stu:[], topics:[], leaves:[], reg:{ batch:'', month:ymd().slice(0, 7) },
  async render(){
    [this.stu, this.topics] = await Promise.all([DB.get('students', { f:q => q.eq('approved', true).is('deleted_at', null), order:'name' }), DB.get('word_topics', { order:'id', limit:5000 })]);
    const tabs = subtabs([['take', App.workDate === ymd() ? 'Take attendance' : 'View day'], ['reg', 'Monthly register'], ['notice', 'Class notices'], ['time', 'Timetable']], this.tab, 'TA.go');
    return head('Attendance', fmtShort(App.workDate) + (App.workDate === ymd() ? ' • today' : ' • view only')) + tabs + await ({ take:() => this.take(), reg:() => this.register(), notice:() => this.notices(), time:() => this.timetable() })[this.tab]();
  },
  go(t){ this.tab = t; App.render(); },
  bs(){ return batchesOf(this.stu); }, tn(id){ return this.topics.find(t => same(t.id, id))?.name || ''; },
  /* ---------- take (today) / view (past) ---------- */
  async take(){ return App.workDate === ymd() ? this.form() : this.view(); },
  async view(){
    const d = App.workDate, ses = await DB.get('attendance_sessions', { f:q => q.eq('on_date', d), key:'as_' + d }); if(!ses.length) return `<div class="card">${empty('Aa tarikh ni koi class record nathi.')}</div>`;
    const ids = ses.map(s => s.id), rec = await DB.get('attendance_records', { f:q => q.in('session_id', ids), key:'ar_' + d, limit:3000 }), gu = await DB.get('session_guests', { f:q => q.in('session_id', ids), key:'sg_' + d });
    return ses.map(s => { const r = rec.filter(x => same(x.session_id, s.id)), by = k => r.filter(x => (x.status || (x.present ? 'P' : 'A')) === k).map(x => esc(x.student_name)).join(', ') || '—';
      return `<div class="card"><div class="ph-row"><b>${esc(s.batch)}</b><span class="badge b-gd">${esc(this.tn(s.topic_id))}${s.sub_topic_id ? ' › ' + esc(this.tn(s.sub_topic_id)) : ''}</span></div><p class="mut">Teacher: ${esc(s.teacher || s.taken_by || '—')}</p><p><b style="color:var(--ok)">Present:</b> ${by('P')}</p><p><b style="color:var(--er)">Absent:</b> ${by('A')}</p><p><b style="color:var(--wr)">Leave:</b> ${by('L')}</p>${gu.filter(g => same(g.session_id, s.id)).length ? `<p><b>Guests:</b> ${gu.filter(g => same(g.session_id, s.id)).map(g => esc(g.student_name)).join(', ')}</p>` : ''}</div>`; }).join('');
  },
  async form(){
    const S = this.sel, bs = this.bs(); if(!S.batch) S.batch = bs[0] || ''; const roots = this.topics.filter(t => !t.parent_id), d = App.workDate;
    this.leaves = await DB.get('student_leaves', { f:q => q.eq('status', 'approved').lte('from_date', d), key:'lv' }); this.leaves = this.leaves.filter(l => !l.to_date || l.to_date >= d);
    const list = this.stu.filter(s => (s.batch || 'General') === S.batch);
    /* existing session for this batch + topic today -> prefill */
    let old = null; if(S.topic){ const x = await DB.get('attendance_sessions', { f:q => q.eq('batch', S.batch).eq('on_date', d).eq('topic_id', +S.topic), nocache:true }); old = x[0]; }
    const rec = old ? await DB.get('attendance_records', { f:q => q.eq('session_id', old.id), nocache:true }) : [];
    list.forEach(s => { if(!this.marks[s.name] || this._b !== S.batch + S.topic){ const r = rec.find(x => keyName(x.student_name) === keyName(s.name)); this.marks[s.name] = r ? (r.status || (r.present ? 'P' : 'A')) : (this.leaves.some(l => same(l.student_id, s.id)) ? 'L' : 'P'); } }); this._b = S.batch + S.topic;
    const others = this.stu.filter(s => (s.batch || 'General') !== S.batch && !this.guests.includes(s.name));
    return `<div class="card"><div class="gridf"><label class="fld"><span>Batch</span><select onchange="TA.sel.batch=this.value;TA.guests=[];App.render()">${opts(bs, S.batch)}</select></label>
      <label class="fld"><span>Today's topic *</span><select onchange="TA.sel.topic=this.value;TA.sel.sub='';App.render()"><option value="">Select</option>${opts(roots.map(t => [t.id, t.name]), S.topic)}</select></label>
      <label class="fld"><span>Sub topic</span><select onchange="TA.sel.sub=this.value"><option value="">—</option>${opts(this.topics.filter(t => same(t.parent_id, S.topic)).map(t => [t.id, t.name]), S.sub)}</select></label>
      <label class="fld"><span>Teacher</span><input value="${esc(S.teacher)}" oninput="TA.sel.teacher=this.value"></label></div></div>
      <div class="card"><div class="ph-row"><b>Students (${list.length})</b><div class="acts2"><button class="btn sm" onclick="TA.all('P')">All P</button><button class="btn sm" onclick="TA.all('A')">All A</button></div></div><p class="mut">Tap = P → A → L</p>
        ${list.map(s => `<div class="li"><div class="t"><b>${esc(s.name)}</b></div><button class="btn sm ${this.cls(this.marks[s.name])}" style="min-width:64px" onclick="TA.cycle(${arg(s.name)},this)">${this.marks[s.name]}</button></div>`).join('') || empty('Aa batch ma students nathi.')}
        ${this.guests.length ? `<h4 style="margin:12px 0 2px">Guests</h4>${this.guests.map(g => `<div class="li"><div class="t"><b>${esc(g)}</b> <span class="badge b-gd">guest</span></div><button class="btn sm er ic-only" onclick="TA.guests=TA.guests.filter(x=>x!==${arg(g)});App.render()">✕</button></div>`).join('')}` : ''}
        <div class="acts2" style="margin-top:10px"><select id="ta-g" class="inp" style="max-width:260px"><option value="">+ Add guest (other batch)</option>${opts(others.map(s => [s.name, s.name + ' (' + (s.batch || 'General') + ')']))}</select><button class="btn sm" onclick="TA.addGuest()">Add</button></div></div>
      <button class="btn ok w" onclick="TA.save()">Save attendance + create Day 1/3/7/21 revisions</button>`;
  },
  cls(m){ return m === 'P' ? 'ok' : m === 'A' ? 'er' : 'warn'; },
  cycle(n, b){ const m = this.marks[n] === 'P' ? 'A' : this.marks[n] === 'A' ? 'L' : 'P'; this.marks[n] = m; b.textContent = m; b.className = 'btn sm ' + this.cls(m); },
  all(m){ this.stu.filter(s => (s.batch || 'General') === this.sel.batch).forEach(s => this.marks[s.name] = m); App.render(); },
  addGuest(){ const g = val('ta-g'); if(g){ this.guests.push(g); App.render(); } },
  async save(){
    const S = this.sel, d = App.workDate; if(!S.batch || !S.topic) return toast('Batch ane Topic select karo', 'err'); if(d !== ymd()) return toast('Pichhli date edit nahi thay', 'err');
    const list = this.stu.filter(s => (s.batch || 'General') === S.batch), people = list.map(s => ({ s, m:this.marks[s.name] || 'P' })).concat(this.guests.map(g => ({ s:this.stu.find(x => x.name === g), m:'P', guest:true })));
    const ok = await safe(async () => {
      const ses = await Cloud.sb.from('attendance_sessions').upsert({ batch:S.batch, on_date:d, topic_id:+S.topic, sub_topic_id:+S.sub || null, taken_by:'teacher', teacher:S.teacher || CFG.TEACHER }, { onConflict:'batch,on_date,topic_id' }).select(); if(ses.error) throw ses.error; const sid = ses.data[0].id;
      await DB.del('attendance_records', 'session_id', sid); await DB.del('session_guests', 'session_id', sid);
      await DB.ins('attendance_records', people.map(p => ({ session_id:sid, student_name:p.s.name, student_id:p.s.id, present:p.m === 'P', status:p.m })));
      if(this.guests.length) await DB.ins('session_guests', people.filter(p => p.guest).map(p => ({ session_id:sid, student_name:p.s.name, student_id:p.s.id, reason:'guest' })));
      const rows = []; people.filter(p => p.m === 'P').forEach(p => [1, 3, 7, 21].forEach(o => { const due = addDays(d, o); if(due >= ymd()) rows.push({ student_name:p.s.name, student_id:p.s.id, topic_id:+S.topic, sub_topic_id:+S.sub || null, session_id:sid, day_offset:o, due_date:due }); }));   /* only future dates */
      for(let i = 0; i < rows.length; i += 500) await DB.ups('revision_schedule', rows.slice(i, i + 500), 'student_name,session_id,day_offset', true);
      const gone = people.filter(p => p.m !== 'P').map(p => p.s.name); if(gone.length) await Cloud.sb.from('revision_schedule').delete().eq('session_id', sid).eq('status', 'pending').in('student_name', gone);
      return rows.length; });
    if(ok !== null) toast(`Saved • ${people.filter(p => p.m === 'P').length} present • ${ok === true ? 0 : ok} revisions`, 'ok');
  },
  /* ---------- monthly register ---------- */
  async register(){
    const R = this.reg, bs = this.bs(); if(!R.batch) R.batch = bs[0] || ''; let rows = [];
    if(R.batch) try{ rows = await DB.rpc('attendance_register', { p_batch:R.batch, p_month:R.month + '-01' }); }catch(e){ return `<div class="card">${empty('Register load na thayu: ' + esc(e.message) + ' (master.sql run karyu?)')}</div>`; }
    const days = uniq(rows.map(r => r.on_date)).sort(), names = uniq(rows.map(r => r.student_name)), by = {}; rows.forEach(r => by[r.student_name + '|' + r.on_date] = r.mark); this._reg = { days, names, by };
    const tot = n => { const m = days.map(d => by[n + '|' + d]), P = m.filter(x => x === 'P').length, A = m.filter(x => x === 'A').length, L = m.filter(x => x === 'L').length; return { P, A, L, pc:P + A ? Math.round(P / (P + A) * 100) : 0 }; };
    const wd = d => 'SMTWTFS'[new Date(d + 'T00:00:00').getDay()];
    return `<div class="card"><div class="gridf"><label class="fld"><span>Batch</span><select onchange="TA.reg.batch=this.value;App.render()">${opts(bs, R.batch)}</select></label><label class="fld"><span>Month</span><input type="month" value="${R.month}" onchange="TA.reg.month=this.value;App.render()"></label></div>
      <div class="acts2" style="margin-top:10px"><button class="btn sm ok" onclick="TA.regX()">Export Excel (A4)</button><button class="btn sm f" onclick="TA.regP()">Print A4</button></div></div>
      <div class="reg"><table><thead><tr><th class="n" style="text-align:left">Student</th>${days.map(d => `<th>${+d.slice(8)}<br><small>${wd(d)}</small></th>`).join('')}<th>P</th><th>A</th><th>L</th><th>%</th></tr></thead><tbody>${names.map(n => { const t = tot(n); return `<tr><td class="n">${esc(n)}</td>${days.map(d => { const m = by[n + '|' + d]; return `<td class="${m || ''}">${m || ''}</td>`; }).join('')}<td><b>${t.P}</b></td><td>${t.A}</td><td>${t.L}</td><td><b>${t.pc}%</b></td></tr>`; }).join('')}</tbody></table></div><p class="mut">P present • A absent • L leave • H holiday • khali = class nathi</p>`;
  },
  regData(){ const { days, names, by } = this._reg; return { head:['Student', ...days.map(d => String(+d.slice(8))), 'P', 'A', 'L', '%'], rows:names.map(n => { const m = days.map(d => by[n + '|' + d] || ''), P = m.filter(x => x === 'P').length, A = m.filter(x => x === 'A').length; return [n, ...m, P, A, m.filter(x => x === 'L').length, (P + A ? Math.round(P / (P + A) * 100) : 0) + '%']; }) }; },
  regP(){ const d = this.regData(); Report.printTable({ title:'Monthly Attendance Register', filters:`Batch: <b>${esc(this.reg.batch)}</b> • Month: <b>${this.reg.month}</b>`, head:d.head, rows:d.rows.map(r => r.map((c, i) => i && ['P', 'A', 'L', 'H'].includes(c) ? `<b style="color:${{ P:'#1b5e20', A:'#b71c1c', L:'#8a5a00', H:'#555' }[c]}">${c}</b>` : esc(c))), landscape:true }); },
  regX(){ const d = this.regData(); Report.xlsx({ file:`attendance-${this.reg.batch}-${this.reg.month}`, title:'Monthly Attendance Register', sub:`Batch: ${this.reg.batch} | Month: ${this.reg.month}`, headers:d.head, rows:d.rows, widths:[24, ...d.head.slice(1).map(() => 4.5)], landscape:true }); },
  /* ---------- class notices ---------- */
  async notices(){
    const n = await DB.get('class_notices', { order:'id', asc:false, limit:40, key:'cn_all' }), bs = ['*', ...this.bs()], today = ymd();
    return `<div class="card"><div class="gridf"><label class="fld"><span>Type</span><select id="n-k"><option value="cancel">Class cancelled</option><option value="late">Class late</option><option value="holiday">Holiday</option><option value="info">General message</option></select></label>
      <label class="fld"><span>Batch</span><select id="n-b">${bs.map(b => `<option value="${esc(b)}">${b === '*' ? 'All batches' : esc(b)}</option>`).join('')}</select></label><label class="fld"><span>From</span><input id="n-f" type="date" value="${today}"></label><label class="fld"><span>To</span><input id="n-t" type="date" value="${today}"></label><label class="fld"><span>New time (late)</span><input id="n-nt" type="time"></label><label class="fld wide"><span>Message</span><input id="n-m" placeholder="e.g. Aaje class 5:30 PM thi shuru thase"></label></div><button class="btn f" style="margin-top:12px" onclick="TA.addNotice()">Send notice</button></div>
      <div class="card"><b>Notices</b>${n.map(x => `<div class="li"><div class="t"><b>${{ cancel:'Cancelled', late:'Late', holiday:'Holiday', info:'Info' }[x.kind]}</b> • ${x.batch === '*' ? 'All' : esc(x.batch)}<small style="color:var(--onv)">${x.from_date}${x.to_date !== x.from_date ? ' → ' + x.to_date : ''}${x.new_time ? ' • ' + x.new_time.slice(0, 5) : ''} • ${esc(x.message || '')}</small></div><span class="badge ${x.to_date >= today ? 'b-ok' : ''}">${x.to_date >= today ? 'active' : 'old'}</span><button class="btn sm ic-only" title="Copy for WhatsApp" onclick="TA.wa(${x.id})">⧉</button><button class="btn sm er ic-only" onclick="TA.delNotice(${x.id})">✕</button></div>`).join('') || empty('No notices.')}</div>`;
  },
  async addNotice(){ if(await safe(() => DB.ins('class_notices', [{ kind:val('n-k'), batch:val('n-b'), message:val('n-m') || null, from_date:val('n-f'), to_date:val('n-t') || val('n-f'), new_time:val('n-nt') || null }]), 'Notice moklyu')) App.render(); },
  async delNotice(id){ if(await safe(() => DB.del('class_notices', 'id', id))) App.render(); },
  async wa(id){ const x = (await DB.get('class_notices', { f:q => q.eq('id', id), nocache:true }))[0]; navigator.clipboard.writeText(`📢 ${CFG.ORG}\n${{ cancel:'Class cancelled', late:'Class late', holiday:'Holiday', info:'Notice' }[x.kind]}${x.batch !== '*' ? ' (' + x.batch + ')' : ''}\n${x.from_date}${x.to_date !== x.from_date ? ' to ' + x.to_date : ''}${x.new_time ? ' • New time ' + x.new_time.slice(0, 5) : ''}\n${x.message || ''}`).then(() => toast('Copied', 'ok')); },
  /* ---------- timetable ---------- */
  async timetable(){
    const t = await DB.get('batch_schedule', { order:'start_time', key:'bsch' }), D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return `<div class="card"><div class="gridf"><label class="fld"><span>Batch</span><select id="ts-b">${opts(this.bs())}</select></label><label class="fld"><span>Start</span><input id="ts-s" type="time"></label><label class="fld"><span>End</span><input id="ts-e" type="time"></label><label class="fld"><span>Teacher</span><input id="ts-t" value="${esc(CFG.TEACHER)}"></label></div>
      <div class="bar-row" style="margin:10px 0">${D.map((d, i) => `<label class="chip"><input type="checkbox" class="ts-d" value="${i}" ${i ? 'checked' : ''}> ${d}</label>`).join('')}</div><button class="btn f" onclick="TA.addSch()">Add to timetable</button></div>
      <div class="card"><b>Timetable</b>${t.map(x => `<div class="li"><div class="t"><b>${esc(x.batch)}</b> ${x.start_time.slice(0, 5)} - ${x.end_time.slice(0, 5)}<small style="color:var(--onv)">${(x.weekdays || []).map(i => D[i]).join(', ')} • ${esc(x.teacher || '')}</small></div><button class="btn sm er ic-only" onclick="TA.delSch(${x.id})">✕</button></div>`).join('') || empty('Timetable khali chhe.')}</div>`;
  },
  async addSch(){ const wd = $$('.ts-d:checked').map(c => +c.value); if(!val('ts-s') || !val('ts-e') || !wd.length) return toast('Time ane divas select karo', 'err'); if(await safe(() => DB.ins('batch_schedule', [{ batch:val('ts-b'), weekdays:wd, start_time:val('ts-s'), end_time:val('ts-e'), teacher:val('ts-t') || null }]), 'Added')) App.render(); },
  async delSch(id){ if(await safe(() => DB.del('batch_schedule', 'id', id))) App.render(); }
};
App.reg('teacher', 'attendance', () => TA.render());
