/* t-learning.js - Teacher > Learning analytics: leaderboard, weak students (chapter + topic), revision, topic performance.
   Reads the views v_leaderboard, v_revision_summary, v_topic_perf, v_weak_students (created by sql/001_migration.sql). */
const TL = {
  b:'',
  async render(){
    let lb, rv, tp, ws, stu, sp = [];
    try{
      [lb, rv, tp, ws, stu] = await Promise.all([DB.get('v_leaderboard', { order:'pts', asc:false, limit:500, nocache:true }), DB.get('v_revision_summary', { limit:1000, nocache:true }), DB.get('v_topic_perf', { limit:500, nocache:true }), DB.get('v_weak_students', { order:'wrong', asc:false, limit:500, nocache:true }), DB.get('students', { cols:'name,batch', f:q => q.is('deleted_at', null) })]);
    }catch(e){ return head('Learning', 'Words • revision • weak students') + `<div class="card">${empty(tr('Could not load learning data') + ': ' + esc(e.message) + ' (' + t('did you run 000_master.sql?') + ')')}</div>`; }
    try{ sp = await DB.get('v_subtopic_perf', { limit:2000, nocache:true }); }catch(e){ sp = []; }
    const bm = {}; stu.forEach(s => bm[keyName(s.name)] = s.batch || 'General');
    const rows = lb.filter(r => !this.b || r.batch === this.b), rvm = Object.fromEntries(rv.map(r => [keyName(r.student_name), r]));
    const tbl = (h, body, from = 2) => `<div class="tw"><table class="tbl"><thead><tr>${h.map((x, i) => `<th${i >= from ? ' class="num"' : ''}>${x}</th>`).join('')}</tr></thead><tbody>${body || `<tr><td colspan="${h.length}" class="mut">No data</td></tr>`}</tbody></table></div>`;
    const weak = ws.filter(w => !this.b || bm[keyName(w.student_name)] === this.b).slice(0, 40), sum = k => rows.reduce((a, r) => a + (+r[k] || 0), 0);
    const tap = n => typeof TS !== 'undefined' && TS.viewByName ? `style="cursor:pointer" onclick="TS.viewByName(${arg(n)})"` : '';
    return `<div class="half">` + head('Analytics', 'Words • revision • weak students') + `<div class="card"><label class="fld" style="margin:0"><span>Batch</span><select onchange="TL.b=this.value;App.render()"><option value="">All batches</option>${opts(uniq(lb.map(r => r.batch)).sort(), this.b)}</select></label></div></div>
      <div class="gridf" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">${stat('Students', rows.length)}${stat('Words learned', sum('learned'), '#059669')}${stat('Points', sum('pts'), '#d97706')}</div>
      <div class="card"><b>Weak students — chapter & topic</b><p class="mut">Tap a row to see the student details</p>${tbl(['Student', 'Chapter', 'Topic', 'Wrong'], weak.map(w => `<tr ${tap(w.student_name)}><td><b>${esc(w.student_name)}</b></td><td>${esc(w.chapter)}</td><td>${esc(w.topic)}</td><td class="num"><span class="badge b-er">${w.wrong}</span></td></tr>`).join(''), 3)}</div>
      <div class="card"><b>Vocabulary & revision</b>${tbl(['Student', 'Batch', 'Learned', 'Pending', 'Points', 'Rev done', 'Missed', 'Accuracy %'], rows.slice(0, 200).map(r => { const v = rvm[keyName(r.student_name)] || {}; return `<tr><td><b>${esc(r.student_name)}</b></td><td>${esc(r.batch)}</td><td class="num">${r.learned}</td><td class="num">${r.pending}</td><td class="num">${r.pts}</td><td class="num">${v.done || 0}</td><td class="num">${v.missed || 0}</td><td class="num">${r.retention || 0}</td></tr>`; }).join(''))}</div>
      ${await P2.teacherPanel(this.b)}
      <div class="card"><b>Topic performance</b><p class="mut">Chapter wise — tap a chapter to open its topics</p>${tp.length ? tp.map(t => { const st = sp.filter(x => x.chapter === t.topic);
        return `<details class="acc"><summary><b>${esc(t.topic)}</b><span class="badge">${t.learned} / ${t.words} learned</span></summary><div class="in">${tbl(['Topic', 'Words', 'Learned', 'Check acc %'], (st.length ? st.map(x => `<tr><td><b>${esc(x.topic)}</b></td><td class="num">${x.words}</td><td class="num">${x.learned}</td><td class="num">${x.check_acc ?? '—'}</td></tr>`).join('') : '') + `<tr><td><b>${tr('Whole chapter')}</b></td><td class="num">${t.words}</td><td class="num">${t.learned}</td><td class="num">${t.check_acc ?? '—'}</td></tr>`, 1)}<p class="mut" style="margin-top:6px">${tr('Revision accuracy')}: ${t.rev_acc ?? '—'}${t.rev_acc != null ? ' %' : ''}</p></div></details>`; }).join('') : empty('No data yet.')}</div>`;
  }
};
App.reg('teacher', 'learning', () => TL.render());
