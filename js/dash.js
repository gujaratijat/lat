/* dash.js - Teacher Dashboard. Cards open the related page. Reads tests / students / results from Supabase (cached offline). */
const Dash = {
  async data(){
    const d = LS.get('dash', { tests:[], students:[], results:[], weak:[] });
    if(Cloud.sb) try{
      const [a, b, c] = await Promise.all([
        Cloud.sb.from('tests').select('title,subject'),
        Cloud.sb.from('students').select('name,batch,approved'),
        Cloud.sb.from('results').select('student_name,test_name,percentage,status')]);
      if(!a.error && !b.error && !c.error){ d.tests = a.data; d.students = b.data; d.results = c.data; }
      const w = await Cloud.sb.from('v_weak_topics').select('*').limit(6);   /* view from sql/004_live_weak.sql */
      if(!w.error) d.weak = w.data;
      LS.set('dash', d);
    }catch(e){}
    return d;
  },
  label(t){ return t >= 85 ? 'Star' : t >= 70 ? 'Strong' : t >= 55 ? 'Average' : t >= 40 ? 'Improving' : 'Needs Help'; },
  talent(p){
    const n = p.length, avg = p.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(p.reduce((a, x) => a + (x - avg) ** 2, 0) / n);
    return Math.round(.6 * avg + .25 * Math.max(...p) + .15 * (100 - Math.min(100, sd)));
  },
  async render(){
    const d = await this.data(), real = d.results.filter(r => !/^practice\s*•/i.test(r.test_name || ''));
    const stu = d.students.filter(s => s.approved !== false);
    const avg = real.length ? Math.round(real.reduce((a, r) => a + (+r.percentage || 0), 0) / real.length) : 0;
    const pass = real.length ? Math.round(real.filter(r => r.status === 'PASS').length / real.length * 100) : 0;
    const by = {}; real.forEach(r => (by[r.student_name] = by[r.student_name] || []).push(+r.percentage || 0));
    const lead = Object.entries(by).map(([n, p]) => ({ n, t:this.talent(p) })).sort((a, b) => b.t - a.t).slice(0, 8);
    const cards = [
      ['Chapters', new Set(d.tests.map(x => (x.subject || '').trim() || 'General')).size, 'tests', '#1f3a73'],
      ['Students', stu.length, 'students', '#2563eb'],
      ['Batches', new Set(stu.map(x => x.batch || 'General')).size, 'students', '#7c3aed'],
      ['Tests', d.tests.length, 'tests', '#4f46e5'],
      ['Attempts', real.length, 'reports', '#0d9488'],
      ['Avg %', avg + '%', 'reports', '#059669'],
      ['Pass Rate', pass + '%', 'reports', '#d97706']];
    return `<div class="stats">${cards.map(([l, v, to, col]) => `<button class="card stat" onclick="App.open('teacher','${to}')"><small>${t(l)}</small><b style="color:${col}">${v}</b></button>`).join('')}</div>
    <div class="grid2"><div class="card"><div class="sec"><b>${t('Talent Leaderboard')}</b></div>
      ${lead.map((x, i) => `<div class="li"><div class="lead">${i + 1}</div><div class="t"><b>${esc(x.n)}</b></div><span class="badge lb-b">${x.t >= 85 ? '★ ' : ''}${this.label(x.t)} ${x.t}%</span></div>`).join('') || '<p style="color:var(--onv)">No attempts yet.</p>'}</div>
    <div class="card"><div class="sec"><b>${t('Weak Topics')}</b><small style="color:var(--onv)">${t('Tap a topic to open')}</small></div>
      ${(d.weak || []).map(w => `<button class="wk" onclick="App.open('teacher','material',{topic:decodeURIComponent('${encodeURIComponent(w.topic)}')})"><div class="r"><b>${esc(w.topic)}</b><small>${w.wrong} wrong • ${w.students} students</small></div><div class="bar"><i style="width:${Math.round(w.wrong / Math.max(...d.weak.map(x => x.wrong)) * 100)}%"></i></div></button>`).join('') || '<p style="color:var(--onv)">No wrong-answer data yet.</p>'}</div></div>`;
  }
};
App.reg('teacher', 'dash', () => Dash.render());
