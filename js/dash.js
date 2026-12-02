/* dash.js - Teacher Dashboard. Cards open the related page. Reads tests / students / results from Supabase (cached offline). */
const Dash = {
  async data(){
    const d = LS.get('dash', { tests:[], students:[], results:[], weak:[], weakStu:[] });
    if(Cloud.sb) try{
      const [a, b, c] = await Promise.all([
        Cloud.sb.from('tests').select('title,subject'),
        Cloud.sb.from('students').select('name,batch,approved'),
        Cloud.sb.from('results').select('student_name,test_name,percentage,status')]);
      if(!a.error && !b.error && !c.error){ d.tests = a.data; d.students = b.data; d.results = c.data; }
      const w = await Cloud.sb.from('v_weak_topics').select('*').limit(6);   /* view from master.sql */
      if(!w.error) d.weak = w.data;
      const ws = await Cloud.sb.from('v_weak_students').select('*').order('wrong', { ascending:false }).limit(8); if(!ws.error) d.weakStu = ws.data;
      LS.set('dash', d);
    }catch(e){}
    return d;
  },

  /* "Live now": which batch is running, which is next, today's topic, who is present, notices */
  async live(){
    const now = new Date(), hm = now.toTimeString().slice(0, 5), wd = now.getDay(), today = ymd(); let sch = [], ses = [], notes = [], names = [];
    if(Cloud.sb) try{
      sch = (await DB.get('batch_schedule', { f:q => q.eq('active', true), nocache:true })).filter(x => (x.weekdays || []).includes(wd));
      ses = await DB.get('v_today_sessions', { nocache:true }); notes = await DB.get('class_notices', { f:q => q.lte('from_date', today).gte('to_date', today), nocache:true });
      const ids = ses.map(s => s.id); if(ids.length) names = await DB.get('attendance_records', { f:q => q.in('session_id', ids).eq('present', true), cols:'session_id,student_name', nocache:true, limit:2000 });
    }catch(e){}
    const run = sch.filter(x => x.start_time.slice(0, 5) <= hm && hm < x.end_time.slice(0, 5)), next = sch.filter(x => x.start_time.slice(0, 5) > hm).sort((a, b) => a.start_time.localeCompare(b.start_time))[0];
    const nt = b => notes.filter(n => n.batch === '*' || n.batch === b).map(n => `<span class="badge b-er">${{ cancel:'Cancelled', late:'Late', holiday:'Holiday', info:'Notice' }[n.kind]}${n.new_time ? ' ' + n.new_time.slice(0, 5) : ''}</span>`).join(' ');
    const card = x => { const s = ses.find(y => y.batch === x.batch), who = s ? names.filter(n => same(n.session_id, s.id)).map(n => n.student_name) : []; return `<div class="card live" onclick="App.attendance()" style="cursor:pointer"><div class="ph-row"><b>● Live now: ${esc(x.batch)}</b><span class="mut">${x.start_time.slice(0, 5)} - ${x.end_time.slice(0, 5)}${x.teacher ? ' • ' + esc(x.teacher) : ''}</span></div>
      <p style="margin:6px 0"><b>${s ? esc(s.topic) + (s.sub_topic ? ' › ' + esc(s.sub_topic) : '') : 'Topic / attendance hajhi nathi lidhi'}</b> ${nt(x.batch)}</p>${s ? `<p class="mut">${s.present} present: ${who.slice(0, 12).map(esc).join(', ')}${who.length > 12 ? ' +' + (who.length - 12) : ''}</p>` : ''}</div>`; };
    return run.map(card).join('') + (next ? `<div class="card live next" onclick="App.open('teacher','attendance')" style="cursor:pointer"><div class="ph-row"><b>Next: ${esc(next.batch)}</b><span class="mut">${next.start_time.slice(0, 5)} - ${next.end_time.slice(0, 5)}</span></div>${nt(next.batch) ? `<p>${nt(next.batch)}</p>` : ''}</div>` : (!run.length ? `<div class="card">${sch.length ? 'Aaje badhi class puri.' : 'Aaje koi class timetable ma nathi. (Attendance → Timetable ma add karo)'}</div>` : ''));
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
    const liveHtml = await this.live();
    return `<div class="stats">${cards.map(([l, v, to, col]) => `<button class="card stat" onclick="App.open('teacher','${to}')"><small>${t(l)}</small><b style="color:${col}">${v}</b></button>`).join('')}</div>
    ${liveHtml}
    <div class="grid2"><div class="card"><div class="sec"><b>${t('Talent Leaderboard')}</b></div>
      ${lead.map((x, i) => `<div class="li"><div class="lead">${i + 1}</div><div class="t"><b>${esc(x.n)}</b></div><span class="badge lb-b">${x.t >= 85 ? '★ ' : ''}${this.label(x.t)} ${x.t}%</span></div>`).join('') || '<p style="color:var(--onv)">No attempts yet.</p>'}</div>
    <div class="card"><div class="sec"><b>${t('Weak Topics')}</b><small style="color:var(--onv)">${t('Tap a topic to open')}</small></div>
      ${(d.weak || []).map(w => `<button class="wk" onclick="App.open('teacher','material',{topic:decodeURIComponent('${encodeURIComponent(w.topic)}')})"><div class="r"><b>${esc(w.topic)}</b><small>${w.wrong} wrong • ${w.students} students</small></div><div class="bar"><i style="width:${Math.round(w.wrong / Math.max(...d.weak.map(x => x.wrong)) * 100)}%"></i></div></button>`).join('') || '<p style="color:var(--onv)">No wrong-answer data yet.</p>'}</div></div>
    <div class="card"><div class="sec"><b>Weak students</b><small style="color:var(--onv)">Chapter › topic • tap = student</small></div>${(d.weakStu || []).map(w => `<button class="wk" onclick="App.open('teacher','students',{q:decodeURIComponent('${encodeURIComponent(w.student_name)}')})"><div class="r"><b>${esc(w.student_name)}</b><small>${esc(w.chapter)} › ${esc(w.topic)} • ${w.wrong} wrong</small></div></button>`).join('') || '<p style="color:var(--onv)">No weak students data yet.</p>'}</div>`;
  }
};
App.reg('teacher', 'dash', () => Dash.render());
