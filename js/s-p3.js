/* s-p3.js - Student (Phase 3): Homework card (today's class material), placement-test reminder, "access paused" screen.
   Plugs into the existing Home page and SP.gate; nothing in s-daily.js is changed. SQL: sql/011_courses.sql */
const HW = {
  async card(){
    try{
      if(typeof SP === 'undefined' || SP.state() !== 'in' || (SP.row && SP.row.paused)) return '';
      const s = App.student, d0 = ymd(), out = [];
      /* 1) placement test not taken yet */
      if(SP.row && SP.row.placement_done === false){
        const pt = await DB.get('tests', { cols:'id,title,is_unlocked', f:q => q.eq('is_placement', true), key:'plc_t' });
        if(pt.some(x => x.is_unlocked !== false)) out.push(`<div class="card hw"><div class="ph-row"><div><b>${tr('Placement test')}</b><p class="mut" style="margin:2px 0 0">${tr('Take it once. It sets your level.')}</p></div><button class="btn f" onclick="App.open('student','tests')">${tr('Start Test')}</button></div></div>`);
      }
      /* 2) homework = what was taught in today's class of my batch */
      const [ses, topics] = await Promise.all([DB.get('attendance_sessions', { f:q => q.eq('on_date', d0).eq('batch', s.batch || 'General'), nocache:true }), DB.get('word_topics', { cols:'id,name,parent_id', key:'tp_hw' })]);
      if(ses.length){
        const tn = id => topics.find(x => same(x.id, id)), names = [], ids = [];
        ses.forEach(x => [x.topic_id, x.sub_topic_id].forEach(i => { const t0 = i && tn(i); if(t0){ names.push(t0.name); ids.push(t0.id); const p = t0.parent_id && tn(t0.parent_id); if(p) names.push(p.name); } }));
        const nm = uniq(names), main = ses.map(x => x.sub_topic_id ? tn(x.sub_topic_id) : tn(x.topic_id)).filter(Boolean);
        const [mats, tasks] = await Promise.all([nm.length ? DB.get('materials', { cols:'id,title,topic,type', f:q => q.in('topic', nm), limit:30, nocache:true }) : [], ids.length ? DB.get('topic_assignments', { f:q => q.in('topic_id', ids).in('batch', [s.batch || 'General', '*']), nocache:true }) : []]);
        const tk = tasks.filter(x => x.kind === 'task' && (!x.student_name || keyName(x.student_name) === keyName(s.name)));
        out.push(`<div class="card hw"><div class="ph-row"><b>${tr('Homework')}</b><span class="badge b-gd">${esc(uniq(main.map(x => x.name)).join(', '))}</span></div>
          <p class="mut" style="margin:2px 0 8px">${tr("Today's class: read the material, practise the words, then do the tasks.")}</p>
          ${mats.map(m => `<div class="li"><div class="t"><b>${esc(m.title || m.topic)}</b><small>${esc(m.type || '')} • ${esc(m.topic || '')}</small></div><button class="btn sm" onclick="App.open('student','study',{topic:${arg(m.topic)}})">${tr('Open')}</button></div>`).join('')}
          ${tk.map(x => `<div class="li"><div class="t"><b>${esc(x.title || 'Task')}</b><small>${esc(x.instructions || '')}</small></div></div>`).join('')}
          <div class="hw-t"><button class="btn sm f" onclick="App.open('student','learn')">${tr('Practise words')}</button><button class="btn sm" onclick="App.open('student','study')">${tr('Study')}</button></div></div>`);
      }
      return out.join('');
    }catch(e){ return ''; }
  }
};
(() => {
  /* student access paused by the teacher: every student page already calls SP.gate() */
  const g0 = SP.gate.bind(SP);
  SP.gate = function(){ const g = g0(); if(g) return g; if(this.row && this.row.paused) return `<div class="card ph">${ic('lock')}<h3>${tr('Your access is paused')}</h3><p>${tr('Please contact your teacher.')}</p></div>`; return ''; };
  /* put the Homework card above the Home page */
  const home = App.pages.student.daily;
  if(home) App.reg('student', 'daily', async () => { const [a, b] = await Promise.all([HW.card(), home()]); return a + b; });
})();
