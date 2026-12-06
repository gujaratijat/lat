/* p4.js - Phase 4: releases the tests of a finished class (server function release_due_tests) and shows them to the student.
   The release runs on the server and never makes duplicates, so calling it often is safe: at start, every minute, and when the tab comes back. */
const P4 = {
  last:0, busy:false,
  async release(force){
    if(!Cloud.sb || this.busy) return 0; if(!force && Date.now() - this.last < 55000) return 0;
    this.busy = true; this.last = Date.now();
    try{
      const { data } = await Cloud.sb.auth.getSession(); if(!data || !data.session) return 0;
      const n = +(await DB.rpc('release_due_tests')) || 0;
      if(n > 0 && typeof Learn !== 'undefined'){ Learn.at = 0; try{ Learn.refresh(); }catch(e){} }
      return n;
    }catch(e){ return 0; }        /* function not installed yet (012_slots.sql) or offline: stay quiet */
    finally{ this.busy = false; }
  },
  start(){
    setTimeout(() => this.release(true), 3000);
    setInterval(() => { if(!document.hidden) this.release(); }, 60000);
    document.addEventListener('visibilitychange', () => { if(!document.hidden) this.release(); });
  },
  /* student: card "Tests after your class" (shown on the Tests page, under the title) */
  async stuCard(){
    const sid = typeof App !== 'undefined' && App.student && App.student.id; if(!sid || !Cloud.sb) return '';
    const rows = await DB.get('test_assignments', { f:q => q.eq('source', 'auto').eq('target_type', 'student').eq('target_value', String(sid)), order:'created_at', asc:false, limit:30, key:'p4_auto', nocache:true }); if(!rows.length) return '';
    const tids = [...new Set(rows.map(r => +r.test_id))], sids = [...new Set(rows.map(r => r.session_id).filter(Boolean))];
    const [tests, ses, res] = await Promise.all([DB.get('tests', { f:q => q.in('id', tids), cols:'id,title,subject,topic,deadline,is_unlocked', nocache:true, key:'p4_t' }), sids.length ? DB.get('attendance_sessions', { f:q => q.in('id', sids), cols:'id,on_date,topic_id', nocache:true, key:'p4_s' }) : [], DB.get('results', { f:q => q.eq('student_name', App.student.name), cols:'test_id,test_name', nocache:true, key:'p4_r' })]);
    const now = Date.now(), list = rows.map(r => ({ r, t:tests.find(x => same(x.id, r.test_id)), s:ses.find(x => same(x.id, r.session_id)) })).filter(x => x.t && x.t.is_unlocked !== false);
    if(!list.length) return '';
    const done = x => res.some(y => y.test_id ? same(y.test_id, x.t.id) : y.test_name === x.t.title);
    return `<div class="card p4-rel"><b>${tr('Tests after your class')}</b>${list.map(x => { const carry = x.s && x.r.due_date > x.s.on_date, closed = x.t.deadline && now > new Date(x.t.deadline).getTime();
      return `<div class="li"><div class="t"><b>${esc(x.t.title)}</b><small style="color:var(--onv)">${esc(x.t.subject || '')}${x.t.topic ? ' › ' + esc(x.t.topic) : ''}${x.s ? ' • ' + tr('Class on') + ' ' + fmtShort(x.s.on_date) : ''}</small><small style="color:var(--onv)">${carry ? tr('Carried forward after your leave') : tr('Given automatically when the class ended')}</small></div>${done(x) ? `<span class="badge">${tr('Attempted')}</span>` : closed ? `<span class="badge b-er">${tr('Closed')}</span>` : `<button class="btn sm f" onclick="ST.open(${x.t.id})">${tr('Start test')}</button>`}</div>`; }).join('')}</div>`;
  }
};
/* the card goes right under the page title of Student > Tests, without touching s-tests.js */
if(typeof ST !== 'undefined' && ST.page && !ST._p4){
  const orig = ST.page.bind(ST); ST._p4 = true;
  ST.page = async function(){ const [card, html] = await Promise.all([P4.stuCard().catch(() => ''), orig()]); if(!card) return html; const i = html.indexOf('</div></div>'); return i < 0 ? card + html : html.slice(0, i + 12) + card + html.slice(i + 12); };
}
P4.start();
