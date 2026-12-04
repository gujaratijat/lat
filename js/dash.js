/* dash.js - Teacher Dashboard. Tiles open the related page. Data comes from Supabase (cached offline). */
const Dash = {
  async data(){
    const [tests, students, results, weak] = await Promise.all([
      DB.get('tests', { cols:'title,subject', key:'dash_tests' }),
      DB.get('students', { cols:'name,batch,approved', f:q => q.is('deleted_at', null), key:'dash_students' }),
      DB.page('results', { cols:'student_name,test_name,percentage,status,created_at', key:'dash_results' }),
      DB.get('v_weak_topics', { order:'wrong', asc:false, limit:6, key:'dash_weak' })   /* view from sql/004_live_weak.sql */
    ]);
    return { tests, students:students.filter(s => s.approved !== false), pend:students.filter(s => s.approved === false).length, results:results.filter(r => !isPractice(r.test_name)), weak };
  },
  label(v){ return v >= 85 ? 'Star' : v >= 70 ? 'Strong' : v >= 55 ? 'Average' : v >= 40 ? 'Improving' : 'Needs Help'; },
  /* talent = 60% average + 25% best + 15% consistency */
  talent(p){
    const n = p.length, avg = p.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(p.reduce((a, x) => a + (x - avg) ** 2, 0) / n);
    return Math.round(.6 * avg + .25 * Math.max(...p) + .15 * (100 - Math.min(100, sd)));
  },
  /* ---- top of the dashboard: hello, counts, today's classes (batch-wise attendance), absent notes, notices ---- */
  tm(x){ if(!x) return ''; const [h, m] = String(x).split(':'), H = +h; return `${H % 12 || 12}:${m} ${H < 12 ? 'AM' : 'PM'}`; },
  take(b){ TA.sel.batch = b; TA.sel.topic = ''; TA.sel.sub = ''; TA.guests = []; TA.tab = 'take'; TA.started = null; App.attendance(); },
  async top(d, tal){
    const d0 = App.workDate, today = d0 === ymd(), wd = new Date(d0 + 'T00:00:00Z').getUTCDay();
    const [ses, plan, sched, topics, leaves, notices] = await Promise.all([
      DB.get('attendance_sessions', { f:q => q.eq('on_date', d0), key:'d_ses_' + d0, nocache:true }), DB.get('class_plan', { f:q => q.eq('on_date', d0), key:'d_cp_' + d0, nocache:true }),
      DB.get('batch_schedule', { key:'d_bs' }), DB.get('word_topics', { order:'id', limit:5000, key:'d_tp' }), DB.get('student_leaves', { f:q => q.eq('status', 'approved').lte('from_date', d0), key:'d_lv' }),
      DB.get('class_notices', { f:q => q.gte('to_date', d0), order:'from_date', key:'d_cn', nocache:true })]);
    const rec = ses.length ? await DB.get('attendance_records', { f:q => q.in('session_id', ses.map(x => x.id)), key:'d_ar_' + d0, limit:3000, nocache:true }) : [];
    const tn = id => topics.find(x => same(x.id, id))?.name || '', code = r => r.status || (r.present ? 'P' : 'A');
    const present = new Set(rec.filter(r => ['P', 'T'].includes(code(r))).map(r => keyName(r.student_name))).size, absent = new Set(rec.filter(r => code(r) === 'A').map(r => keyName(r.student_name))).size;
    const need = Object.values(tal).filter(v => v < 40).length, first = String(CFG.TEACHER || '').split(' ')[0] || 'Teacher';
    const when = new Date(d0 + 'T00:00:00').toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'short' });
    const bl = uniq(d.students.map(x => x.batch || 'General').concat(sched.map(x => x.batch))).sort();
    const cls = bl.map(b => {
      const sc = sched.find(x => x.batch === b && (x.weekdays || []).includes(wd)), pl = plan.find(x => x.batch === b || x.batch === '*'), ss = ses.filter(x => x.batch === b), rr = rec.filter(r => ss.some(x => same(x.id, r.session_id))), pc = rr.filter(r => ['P', 'T'].includes(code(r))).length;
      const sub = [sc ? this.tm(sc.start_time) : '', pl ? tn(pl.topic_id) + (pl.sub_topic_id ? ' › ' + tn(pl.sub_topic_id) : '') : ss.length ? tn(ss[0].topic_id) : ''].filter(Boolean).join(' · ') || tr('No class planned');
      const st = ss.length ? `<span class="chip ok">${tr(today ? 'Class running' : 'Attendance taken')}</span>` : `<span class="chip ${today ? 'y' : ''}">${tr(today ? 'Attendance pending' : 'No class record')}</span>`;
      const btn = ss.length ? `<button class="btn w" onclick="Dash.take(${arg(b)})">${tr('View attendance')}</button>` : today ? `<button class="btn n w" onclick="Dash.take(${arg(b)})">${tr('Take attendance')}</button>` : '';
      return `<div class="card cls ${ss.length ? '' : 'pend'}"><div class="ph-row"><b>${esc(b)}</b>${st}</div><p class="mut">${esc(sub)}${ss.length ? ` · ${pc} / ${rr.length} ${tr('present')}` : ''}</p>${btn}</div>`;
    }).join('');
    const nl = rec.filter(r => ['A', 'L'].includes(code(r))).slice(0, 8).map(r => { const lv = leaves.find(l => (l.student_id && same(l.student_id, r.student_id)) || keyName(l.student_name) === keyName(r.student_name)); return `<div class="li"><div class="t"><b>${esc(r.student_name)}</b>${lv && lv.reason ? `<small>"${esc(lv.reason)}"</small>` : ''}</div><span class="badge ${code(r) === 'L' ? 'b-wr' : 'b-er'}">${tr(code(r) === 'L' ? 'Leave' : 'Absent')}</span></div>`; }).join('');
    const kind = { cancel:'Class cancelled', late:'Class late', holiday:'Holiday', info:'Notice' };
    const nt = notices.slice(0, 3).map(n => `<div class="li"><div class="t"><b>${tr(kind[n.kind] || 'Notice')}${n.batch && n.batch !== '*' ? ' · ' + esc(n.batch) : ''}</b><small>${esc(n.message || '')} • ${fmtShort(n.from_date)}${n.to_date !== n.from_date ? ' - ' + fmtShort(n.to_date) : ''}</small></div></div>`).join('');
    return `<div class="thero"><span class="cl${Cloud.online ? '' : ' off'}" title="Cloud"><svg class="ic" viewBox="0 0 24 24"><path d="${IC.cloud}"/></svg><i></i></span><small>${when}</small><h2>${tr('Namaste')}, ${esc(first)} sir</h2>${d.pend ? `<button class="chip" onclick="App.open('teacher','students')">${d.pend} ${tr('approvals waiting')}</button>` : ''}</div>
      <div class="sc"><button class="card" onclick="App.open('teacher','students')">${ic('person')}<span>${tr('Students')}</span><b>${d.students.length}</b></button><div class="card">${ic('check')}<span>${tr('Present')}</span><b>${present}</b></div><div class="card">${ic('bell')}<span>${tr('Absent')}</span><b>${absent}</b></div><button class="card" onclick="App.open('teacher','learning')">${ic('warn')}<span>${tr('Needs help')}</span><b>${need}</b></button></div>
      <div class="row-h"><h3>${tr("Today's classes")}</h3><small class="mut">${bl.length} ${tr('batches')}</small></div><div class="clsgrid">${cls || `<div class="card">${empty('No batches yet.')}</div>`}</div>
      <div class="grid2"><div class="card"><div class="ph-row"><h3>${tr('Absent today')}</h3><span class="badge b-er">${absent}</span></div>${nl || empty('Nobody is absent.')}</div>
      <div class="card"><div class="ph-row"><h3>${tr('Notice board')}</h3><button class="btn sm" onclick="TA.tab='notice';App.attendance()">${tr('New notice')}</button></div>${nt || empty('No notices.')}</div></div>`;
  },
  async render(){
    const d = await this.data(), R = d.results, n = R.length, pct = r => +r.percentage || 0;
    const avg = n ? Math.round(R.reduce((a, r) => a + pct(r), 0) / n) : 0;
    const pass = n ? Math.round(R.filter(r => r.status === 'PASS').length / n * 100) : 0;

    /* talent per student */
    const by = {}; R.forEach(r => (by[r.student_name] = by[r.student_name] || []).push(pct(r)));
    const lead = Object.entries(by).map(([k, p]) => ({ k, v:this.talent(p) })).sort((a, b) => b.v - a.v).slice(0, 8);
    const tal = {}; Object.entries(by).forEach(([k, p]) => tal[keyName(k)] = this.talent(p));

    /* batch performance */
    const bs = {}, bOf = {};
    d.students.forEach(s => { const b = s.batch || 'General'; bOf[keyName(s.name)] = b; (bs[b] = bs[b] || { b, n:0, r:[], top:null }).n++; });
    R.forEach(r => { const b = bOf[keyName(r.student_name)]; if(b) bs[b].r.push(r); });
    d.students.forEach(s => { const o = bs[s.batch || 'General'], v = tal[keyName(s.name)]; if(v !== undefined && (!o.top || v > o.top.v)) o.top = { n:s.name, v }; });
    const batches = Object.values(bs).map(o => ({
      ...o, avg:o.r.length ? Math.round(o.r.reduce((a, r) => a + pct(r), 0) / o.r.length) : 0,
      pass:o.r.length ? Math.round(o.r.filter(r => r.status === 'PASS').length / o.r.length * 100) : 0
    })).sort((a, b) => b.avg - a.avg);

    const recent = [...R].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 6);
    const mx = Math.max(1, ...d.weak.map(w => +w.wrong || 0)), medals = ['🥇', '🥈', '🥉'];

    const top = await this.top(d, tal);
    const tiles = [
      ['Tests', d.tests.length, 'tests', '#4f46e5'],
      ['Attempts', n, 'reports', '#0891b2'],
      ['Avg %', avg + '%', 'reports', '#059669'],
      ['Pass Rate', pass + '%', 'reports', '#d97706']
    ];
    const card = (title, body) => `<div class="card"><h3 style="margin:0 0 8px;padding-bottom:8px;border-bottom:1px solid var(--line2);font-size:14px;font-weight:700">${title}</h3>${body}</div>`;

    return top + `<div class="row-h"><h3>${tr('Performance')}</h3></div><div class="stats">${tiles.map(([l, v, to, c]) => `<button class="stat" onclick="App.open('teacher','${to}')"><small>${t(l)}</small><b style="color:${c}">${v}</b></button>`).join('')}</div>

    <div class="grid2">
      ${card('🏆 ' + t('Talent Leaderboard'), lead.map((x, i) => `<div class="li"><div class="lead">${i < 3 ? medals[i] : i + 1}</div><div class="t"><b>${esc(x.k)}</b></div>
        <span class="badge ${x.v >= 70 ? 'b-ok' : x.v >= 40 ? 'b-wr' : 'b-er'}">${x.v} • ${this.label(x.v)}</span></div>`).join('') || empty(t('No attempts yet')))}
      ${card('⚠️ ' + t('Weak Topics'), d.weak.map(w => `<button class="wk" onclick="App.open('teacher','material',{topic:${arg(w.topic)}})">
        <div class="r"><span><b>${esc(w.topic)}</b></span><small>${w.wrong} wrong</small></div>
        <div class="bar"><i style="width:${Math.round((+w.wrong || 0) / mx * 100)}%"></i></div></button>`).join('') || empty(t('No topic data yet')))}
    </div>

    <div class="grid2">
      ${card('👥 ' + t('Batch Performance'), batches.map(b => `<div class="li"><div class="t"><b>${esc(b.b)}</b><small>${b.n} ${tr('Students').toLowerCase()}${b.top ? ' • Top: ' + esc(b.top.n) : ''}</small></div>
        <span class="badge b-ok">Avg ${b.avg}%</span><span class="badge b-wr">Pass ${b.pass}%</span></div>`).join('') || empty(t('No attempts yet')))}
      ${card('🕒 ' + t('Recent Attempts'), recent.map(r => `<div class="li"><div class="t"><b>${esc(r.student_name)}</b><small>${esc(r.test_name)}</small></div>
        <span class="badge ${r.status === 'PASS' ? 'b-ok' : 'b-er'}">${pct(r)}%</span></div>`).join('') || empty(t('No attempts yet')))}
    </div>`;
  }
};
App.reg('teacher', 'dash', () => Dash.render());
