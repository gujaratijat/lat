/* p2.js - Phase 2: daily goal, streak (+best), missed-day rule, levels 1-6, leave requests, class streak board, teacher panel.
   Learn (s-daily.js) calls P2.load()/settle()/streak()/goal(); pages call the *Card() helpers. Data: sql/010_learning.sql.
   Rules: +15 per learned word, -5 per wrong answer (Learn.C.pts), -20 per missed day. A day with a holiday notice or an approved leave
   is neutral: it neither breaks the streak nor costs points (tests / tasks simply stay open = carried forward). */
const P2 = {
  GMIN:5, GDEF:10, GOALS:[5, 10, 15, 20, 30],
  LV:[[1, 'Level 1', 0], [2, 'Level 2', 60], [3, 'Level 3', 150], [4, 'Level 4', 300], [5, 'Level 5', 500], [6, 'Level 6', 800]],   /* [n, name, words learned needed] */
  G:null, L:null, K:null, leaves:[], hol:[], _st:'',
  /* ---- student data (called at the end of Learn.load) ---- */
  async load(){
    const n = Learn.name(), eq = q => q.eq('student_name', n), soft = p => Promise.resolve(p).catch(() => []);
    const [g, l, k, lv, hol] = await Promise.all([soft(DB.get('student_goal', { f:eq, nocache:true, key:'sg_' + n })), soft(DB.get('student_levels', { f:eq, nocache:true, key:'sl_' + n })), soft(DB.get('student_streak', { f:eq, nocache:true, key:'sk_' + n })),
      soft(DB.get('student_leaves', { f:eq, order:'created_at', asc:false, limit:100, nocache:true, key:'lv_' + n })), soft(DB.get('class_notices', { f:q => q.eq('kind', 'holiday').gte('to_date', addDays(ymd(), -90)), nocache:true, key:'hol' }))]);
    [this.G, this.L, this.K] = [g[0] || null, l[0] || null, k[0] || null]; this.leaves = lv; this.hol = hol;
  },
  /* neutral day: holiday notice for the batch, or an approved leave */
  excused(d){ const b = Learn.batch(); return this.hol.some(n => (n.batch === '*' || n.batch === b) && n.from_date <= d && d <= n.to_date) || this.leaves.some(l => l.status === 'approved' && l.from_date <= d && d <= (l.to_date || l.from_date)); },
  /* ---- daily goal: own goal > batch setting > 10, never below 5 ---- */
  goal(batchWords){ return Math.max(this.GMIN, +this.G?.words || +batchWords || this.GDEF); },
  async setGoal(n){ n = Math.max(this.GMIN, +n || this.GDEF); const row = { student_name:Learn.name(), words:n, set_by:'student', updated_at:new Date().toISOString() };
    if(await safe(() => DB.ups('student_goal', [row], 'student_name'), t('Daily goal saved'))){ this.G = row; LS.del('dx_day_' + Learn.name() + '_' + ymd()); App.render(); } },
  /* ---- streak: days in a row with the daily goal done; neutral days are skipped ---- */
  streak(){ const done = new Set(Learn.days.filter(x => x.goal_done).map(x => String(x.on_date).slice(0, 10))); let k = ymd(); if(!done.has(k)) k = addDays(k, -1); let n = 0;
    for(let i = 0; i < 800; i++){ if(done.has(k)) n++; else if(!this.excused(k)) break; k = addDays(k, -1); } return n; },
  best(){ return Math.max(+this.K?.best || 0, this.streak()); },
  /* write current / best when they changed (cheap; called from Learn.progress) */
  sync(){ const K = this.K; if(!K) return; const c = this.streak(); if(c === K.current && c <= K.best && K.last_day === ymd()) return;
    K.current = c; if(c > K.best){ K.best = c; K.best_on = ymd(); } K.last_day = ymd(); K.updated_at = new Date().toISOString(); safe(() => DB.ups('student_streak', [K], 'student_name')); },
  /* once a day per student: -20 for every missed day since the rule started (max 60 days back); idempotent through student_points */
  async settle(){
    const n = Learn.name(), t0 = ymd(), tag = n + '|' + t0; if(!n || this._st === tag || !Cloud.sb) return; this._st = tag;
    if(!this.K){ this.K = { student_name:n, student_id:App.student.id || null, current:0, best:0, last_day:t0, counting_from:t0 }; await safe(() => DB.ups('student_streak', [this.K], 'student_name')); }
    const floor = addDays(t0, -60), from = this.K.counting_from > floor ? this.K.counting_from : floor, done = new Set(Learn.days.filter(x => x.goal_done).map(x => String(x.on_date).slice(0, 10)));
    let miss = 0; for(let d = from; d < t0; d = addDays(d, 1)){ if(done.has(d) || this.excused(d)) continue; if(await Learn.award('penalty', 'missed_day', +d.replace(/-/g, ''), -Learn.C.pts.missed)) miss++; }
    if(miss) toast(tr('{n} day(s) missed: -{p} points', { n:miss, p:miss * Learn.C.pts.missed }), 'warn'); this.sync();
  },
  /* ---- level 1-6: words learned decide it, the teacher can promote (student_levels) ---- */
  learned(){ return Object.values(Learn.prog).filter(p => p.state === 'completed').length; },
  level(){ const w = this.learned(); let auto = 1; this.LV.forEach(l => { if(w >= l[2]) auto = l[0]; });
    const n = Math.max(auto, +this.L?.level || 1), cur = this.LV[n - 1], nx = this.LV[n] || null;
    return { n, name:cur[1], next:nx ? nx[1] : null, pct:nx ? Math.max(0, Math.min(100, Math.round((w - cur[2]) / (nx[2] - cur[2]) * 100))) : 100, left:nx ? Math.max(0, nx[2] - w) : 0, words:w }; },
  chips(){ const l = this.level(); return ` <span class="badge">${tr('Best streak')} ${this.best()}</span><span class="badge b-gd">${esc(tr(l.name))}</span>`; },
  /* ---- student cards ---- */
  pathCard(){ const l = this.level();
    return `<div class="card lvp"><div class="ph-row"><b>${tr('Level path')}</b><span class="badge b-gd">${esc(tr(l.name))}</span></div>
      <div class="lvp-st">${this.LV.map(x => `<span class="${x[0] < l.n ? 'dn' : x[0] === l.n ? 'on' : ''}"><i>${x[0]}</i></span>`).join('')}</div>
      <div class="bar"><i style="width:${l.pct}%"></i></div>
      <p class="mut" style="margin:6px 0 0">${l.next ? tr('{n} more words to reach {l}', { n:l.left, l:tr(l.next) }) + ' • ' + l.pct + '%' : tr('You are on the top level!')}</p></div>`; },
  goalCard(){ const g = Learn.setting().words, mine = !!this.G;
    return `<div class="card"><div class="ph-row"><b>${tr('Daily goal')}: ${g} ${tr('words')}</b>${mine ? '' : `<small class="mut">${tr('Set by the teacher')}</small>`}</div>
      <div class="seg gl">${this.GOALS.map(n => `<button class="${n === g ? 'on' : ''}" onclick="P2.setGoal(${n})">${n}</button>`).join('')}</div>
      <p class="mut" style="margin:6px 0 0">${tr('Minimum {n} words every day. Miss a day and the streak starts again from 0 (-{p} points).', { n:this.GMIN, p:Learn.C.pts.missed })}</p></div>`; },
  streakCard(){ return `<div class="card">${ic('flame')}<span>${tr('Streak')}</span><b>${this.streak()} <small>/ ${tr('Best')} ${this.best()}</small></b></div>`; },
  leaveCard(){
    const L = this.leaves.slice(0, 4), st = { pending:['Pending', 'b-wr'], approved:['Approved', 'b-ok'], rejected:['Rejected', 'b-er'] };
    return `<div class="row-h"><h3>${tr('Leave')}</h3><button class="btn sm" onclick="P2.leaveForm()">${tr('Request leave')}</button></div>
      <div class="card">${L.map(l => `<div class="li"><div class="t"><b>${fmtShort(l.from_date)}${l.to_date && l.to_date !== l.from_date ? ' → ' + fmtShort(l.to_date) : ''}</b><small>${esc(l.reason || '')}</small></div><span class="badge ${(st[l.status] || st.pending)[1]}">${tr((st[l.status] || st.pending)[0])}</span></div>`).join('') || empty('No leave yet.')}
      <p class="mut" style="margin:6px 0 0">${tr('On an approved leave or a holiday your streak is safe and no points are cut. Pending tests stay open.')}</p></div>`; },
  leaveForm(){ const d = ymd();
    Sheet.open(`<h3>${tr('Request leave')}</h3><div class="gridf"><label class="fld"><span>${tr('From')}</span><input id="lv-f" type="date" value="${d}" min="${d}"></label><label class="fld"><span>${tr('To')}</span><input id="lv-t" type="date" value="${d}" min="${d}"></label><label class="fld wide"><span>${tr('Reason')}</span><input id="lv-r" placeholder="${tr('Short reason')}"></label></div>
      <button class="btn f w" style="margin-top:12px" onclick="P2.sendLeave()">${tr('Send to teacher')}</button>`); },
  async sendLeave(){ const f = val('lv-f'), to = val('lv-t') || f; if(!f) return toast('Select a date', 'err'); if(to < f) return toast('To date is before From date', 'err');
    const row = { student_id:App.student.id || null, student_name:Learn.name(), from_date:f, to_date:to, reason:val('lv-r') || null, status:'pending', kind:'student' };
    if(await safe(() => DB.ins('student_leaves', [row]), t('Leave request sent'))){ Sheet.close(); await Learn.load(true); App.render(); } },
  /* class board of best streaks (Status page) */
  async boardCard(scope){
    let rows = []; try{ rows = await DB.get('v_streak_board', { f:q => scope === 'batch' ? q.eq('batch', Learn.batch()) : q, order:'best_streak', asc:false, limit:10, nocache:true, key:'sb_' + scope }); }catch(e){}
    rows = rows.filter(r => r.best_streak > 0); if(!rows.length) return '';
    const me = keyName(Learn.name()), disp = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : (p[0] || '?'); };
    return `<div class="card"><b>${tr('Best streaks')}</b>${rows.map((r, i) => `<div class="li" ${keyName(r.student_name) === me ? 'style="background:var(--pc);border-radius:12px;padding-left:8px"' : ''}><div class="lead" style="width:34px;height:34px">${['🥇', '🥈', '🥉'][i] || i + 1}</div><div class="t"><b>${esc(disp(r.student_name))}</b></div><span class="mut"><b style="color:var(--primary)">${r.best_streak} ${tr('days')}</b> • ${tr('now')} ${r.current_streak}</span></div>`).join('')}</div>`; },
  /* ---- teacher panel (Analytics page): pending leaves, add leave, streak / level / goal per student ---- */
  async teacherPanel(batch){
    const soft = p => Promise.resolve(p).catch(() => []);
    const [lv, sb, gl, st] = await Promise.all([soft(DB.get('student_leaves', { order:'created_at', asc:false, limit:200, nocache:true })), soft(DB.get('v_streak_board', { order:'best_streak', asc:false, limit:500, nocache:true })), soft(DB.get('student_goal', { nocache:true })), soft(DB.get('students', { cols:'id,name,batch', f:q => q.eq('approved', true).is('deleted_at', null), order:'name', limit:1000 }))]);
    const g = Object.fromEntries(gl.map(x => [keyName(x.student_name), x])), rows = sb.filter(r => !batch || r.batch === batch), pend = lv.filter(l => l.status === 'pending'), recent = lv.filter(l => l.status !== 'pending').slice(0, 8), d = ymd();
    const lrow = (l, act) => `<div class="li"><div class="t"><b>${esc(l.student_name)}</b><small>${fmtShort(l.from_date)}${l.to_date && l.to_date !== l.from_date ? ' → ' + fmtShort(l.to_date) : ''}${l.reason ? ' • ' + esc(l.reason) : ''}${l.kind === 'teacher' ? ' • ' + tr('set by teacher') : ''}</small></div>${act}</div>`;
    return `<div class="card"><b>${tr('Leave requests')}</b>${pend.map(l => lrow(l, `<div class="acts2"><button class="btn sm ok" onclick="P2.decide(${l.id},'approved')">${tr('Approve')}</button><button class="btn sm er" onclick="P2.decide(${l.id},'rejected')">${tr('Reject')}</button></div>`)).join('') || empty('No pending requests.')}
        <div class="gridf" style="margin-top:10px"><label class="fld"><span>${tr('Student')}</span><select id="pl-s">${opts(st.filter(s => !batch || s.batch === batch).map(s => [s.name, s.name + ' (' + (s.batch || 'General') + ')']))}</select></label><label class="fld"><span>${tr('From')}</span><input id="pl-f" type="date" value="${d}"></label><label class="fld"><span>${tr('To')}</span><input id="pl-t" type="date" value="${d}"></label><label class="fld"><span>${tr('Reason')}</span><input id="pl-r"></label></div>
        <button class="btn f" style="margin-top:10px" onclick="P2.addLeave()">${tr('Set leave')}</button>
        ${recent.length ? `<p class="mut" style="margin:12px 0 0">${tr('Recent')}</p>` + recent.map(l => lrow(l, `<span class="badge ${l.status === 'approved' ? 'b-ok' : 'b-er'}">${tr(l.status === 'approved' ? 'Approved' : 'Rejected')}</span>`)).join('') : ''}</div>
      <div class="card"><b>${tr('Streak, level and daily goal')}</b><p class="mut">${tr('Level and goal can be changed here. Goal minimum is {n}.', { n:this.GMIN })}</p>
        ${rows.map(r => `<div class="li pl-r"><div class="t"><b>${esc(r.student_name)}</b><small>${esc(r.batch)} • ${tr('Streak')} ${r.current_streak} • ${tr('Best')} ${r.best_streak}</small></div>
          <label class="fld pl-f"><span>${tr('Level')}</span><select onchange="P2.setLevel(${arg(r.student_name)},this.value)">${opts([1, 2, 3, 4, 5, 6].map(n => [n, 'Level ' + n]), r.level)}</select></label>
          <label class="fld pl-f"><span>${tr('Goal')}</span><input type="number" min="${this.GMIN}" max="100" value="${g[keyName(r.student_name)]?.words || ''}" placeholder="auto" onchange="P2.setGoalFor(${arg(r.student_name)},this.value)"></label></div>`).join('') || empty('No data.')}</div>`;
  },
  async decide(id, status){ if(await safe(() => DB.upd('student_leaves', { status, decided_at:new Date().toISOString() }, 'id', id), t(status === 'approved' ? 'Leave approved' : 'Leave rejected'))) App.render(); },
  async addLeave(){ const s = val('pl-s'), f = val('pl-f'), to = val('pl-t') || f; if(!s || !f) return toast('Select student and date', 'err'); if(to < f) return toast('To date is before From date', 'err');
    const stu = (await DB.get('students', { cols:'id,name', f:q => q.eq('name', s), nocache:true }))[0];
    if(await safe(() => DB.ins('student_leaves', [{ student_id:stu?.id || null, student_name:s, from_date:f, to_date:to, reason:val('pl-r') || null, status:'approved', kind:'teacher', decided_at:new Date().toISOString() }]), t('Leave set'))) App.render(); },
  async setLevel(name, v){ await safe(() => DB.ups('student_levels', [{ student_name:name, level:+v, set_by:'teacher', updated_at:new Date().toISOString() }], 'student_name'), t('Level saved')); },
  async setGoalFor(name, v){ if(v === '') return safe(() => DB.del('student_goal', 'student_name', name), t('Goal reset')); const n = +v; if(!(n >= this.GMIN)) { toast(tr('Minimum goal is {n} words', { n:this.GMIN }), 'warn'); return App.render(); }
    await safe(() => DB.ups('student_goal', [{ student_name:name, words:n, set_by:'teacher', updated_at:new Date().toISOString() }], 'student_name'), t('Goal saved')); }
};
