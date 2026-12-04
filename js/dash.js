/* dash.js - Teacher Dashboard. Tiles open the related page. Data comes from Supabase (cached offline). */
const Dash = {
  async data(){
    const [tests, students, results, weak] = await Promise.all([
      DB.get('tests', { cols:'title,subject', key:'dash_tests' }),
      DB.get('students', { cols:'name,batch,approved', f:q => q.is('deleted_at', null), key:'dash_students' }),
      DB.page('results', { cols:'student_name,test_name,percentage,status,created_at', key:'dash_results' }),
      DB.get('v_weak_topics', { order:'wrong', asc:false, limit:6, key:'dash_weak' })   /* view from sql/004_live_weak.sql */
    ]);
    return { tests, students:students.filter(s => s.approved !== false), results:results.filter(r => !isPractice(r.test_name)), weak };
  },
  label(v){ return v >= 85 ? 'Star' : v >= 70 ? 'Strong' : v >= 55 ? 'Average' : v >= 40 ? 'Improving' : 'Needs Help'; },
  /* talent = 60% average + 25% best + 15% consistency */
  talent(p){
    const n = p.length, avg = p.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(p.reduce((a, x) => a + (x - avg) ** 2, 0) / n);
    return Math.round(.6 * avg + .25 * Math.max(...p) + .15 * (100 - Math.min(100, sd)));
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

    const tiles = [
      ['Chapters', new Set(d.tests.map(x => (x.subject || '').trim() || 'General')).size, 'tests', '#1e293b'],
      ['Students', d.students.length, 'students', '#1f3a73'],
      ['Batches', new Set(d.students.map(x => x.batch || 'General')).size, 'students', '#7c3aed'],
      ['Tests', d.tests.length, 'tests', '#4f46e5'],
      ['Attempts', n, 'reports', '#0891b2'],
      ['Avg %', avg + '%', 'reports', '#059669'],
      ['Pass Rate', pass + '%', 'reports', '#d97706']
    ];
    const card = (title, body) => `<div class="card"><h3 style="margin:0 0 8px;padding-bottom:8px;border-bottom:1px solid var(--line2);font-size:14px;font-weight:700">${title}</h3>${body}</div>`;

    return `<div class="stats">${tiles.map(([l, v, to, c]) => `<button class="stat" onclick="App.open('teacher','${to}')"><small>${t(l)}</small><b style="color:${c}">${v}</b></button>`).join('')}</div>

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
