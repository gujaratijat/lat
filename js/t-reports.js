/* t-reports.js - Teacher > Reports (filters, table, A4 print, A4 Excel, report card) and Retakes */
const TR = {
  all:[], stu:[], f:{ test:'', student:'', batch:'', status:'', from:'', to:'', hide:true }, shown:[],
  resetFilters(){

 this.f = {
  test:'',
  student:'',
  batch:'',
  status:'',
  from:'',
  to:'',
  hide:true
 };

 App.render();

}
  async render(){
    [this.all, this.stu] = await Promise.all([DB.get('results', { order:'created_at', asc:false, limit:3000 }), DB.get('students', { cols:'name,batch,approved' })]);
    const mapB = {}; this.stu.forEach(s => mapB[keyName(s.name)] = s.batch || 'General'); this.all.forEach(r => r.batch = mapB[keyName(r.student_name)] || 'General');
    const f = this.f;
   return head(
 'Reports',
 'Test results',

 `
 <button
 class="btn ok sm"
 onclick="TR.exportX()">
 Export Excel
 </button>

 <button
 class="btn f sm"
 onclick="TR.print()">
 Print
 </button>
 `
)

+

`

<div class="card">

<div class="rep-filters">

<label class="fld">
<span>Test</span>

<select
id="rf-test"
onchange="TR.set()">

<option value="">
All tests
</option>

${opts(
uniq(
this.all.map(
r=>r.test_name
)
),
f.test
)}

</select>

</label>

<label class="fld">
<span>Student</span>

<select
id="rf-student"
onchange="TR.set()">

<option value="">
All students
</option>

${opts(
uniq(
this.all.map(
r=>r.student_name
)
).sort(),
f.student
)}

</select>

</label>

<label class="fld">
<span>Batch</span>

<select
id="rf-batch"
onchange="TR.set()">

<option value="">
All batches
</option>

${opts(
uniq(
this.all.map(
r=>r.batch
)
).sort(),
f.batch
)}

</select>

</label>

<label class="fld">
<span>Status</span>

<select
id="rf-status"
onchange="TR.set()">

<option value="">
All
</option>

${opts(
['PASS','FAIL'],
f.status
)}

</select>

</label>

<label class="fld">
<span>From</span>

<input
id="rf-from"
type="date"
value="${f.from}"
onchange="TR.set()">
</label>

<label class="fld">
<span>To</span>

<input
id="rf-to"
type="date"
value="${f.to}"
onchange="TR.set()">
</label>

<div class="fld">

<span>&nbsp;</span>

<button
class="btn"
onclick="TR.resetFilters()">
Reset
</button>

</div>

<div class="fld">

<span>&nbsp;</span>

<label class="chip">

<input
id="rf-hide"
type="checkbox"
${f.hide?'checked':''}
onchange="TR.set()">

Hide practice

</label>

</div>

</div>

</div>

<div class="card">

<div id="tr-list">

${this.list()}

</div>

</div>

`;
  },
  set(){ this.f = { test:val('rf-test'), student:val('rf-student'), batch:val('rf-batch'), status:val('rf-status'), from:val('rf-from'), to:val('rf-to'), hide:$('#rf-hide').checked }; $('#tr-list').innerHTML = this.list(); },
  filt(){ const f = this.f; return this.all.filter(r => (!f.test || r.test_name === f.test) && (!f.student || r.student_name === f.student) && (!f.batch || r.batch === f.batch) && (!f.status || r.status === f.status) && (!f.hide || !isPractice(r.test_name)) && (!f.from || new Date(r.created_at) >= new Date(f.from + 'T00:00:00')) && (!f.to || new Date(r.created_at) <= new Date(f.to + 'T23:59:59'))); },
  list(){
    this.shown = this.filt(); if(!this.shown.length) return empty('No results match these filters.');
    return `<table class="tbl"><thead><tr><th>Date</th><th>Student</th><th>Batch</th><th>Test</th><th>Score</th><th class="num">%</th><th class="num">Grade</th><th>Status</th><th></th></tr></thead><tbody>${this.shown.map(r => `<tr><td>${fmtShort(r.created_at)}</td><td><b>${esc(r.student_name)}</b></td><td>${esc(r.batch)}</td><td>${esc(r.test_name)}</td><td>${esc(r.score)} <span class="mut">#${r.attempt || 1}</span></td><td class="num"><b>${r.percentage}%</b></td><td class="num">${esc(r.grade || '')}</td><td><span class="badge ${r.status === 'PASS' ? 'b-ok' : 'b-er'}">${esc(r.status)}</span></td>
      <td><div class="acts2"><button class="btn sm" onclick="TR.view(${r.id})">View</button><button class="btn sm" onclick="TR.retake(${r.id})">Retake</button><button class="btn sm er ic-only" onclick="TR.del(${r.id})">✕</button></div></td></tr>`).join('')}</tbody></table>`;
  },
  view(id){ const r = this.all.find(x => same(x.id, id)); if(r) Report.show(r); },
  async retake(id){ const r = this.all.find(x => same(x.id, id)); if(await safe(() => DB.upd('results', { allow_retake:true }, 'id', id), 'Retake allowed: ' + r.student_name)) r.allow_retake = true; },
  async del(id){ const r = this.all.find(x => same(x.id, id)); if(await dlg(`${r.student_name} (${r.test_name}) nu result delete karvu?`, [{ t:'Cancel', v:false }, { t:'Delete', v:true, c:'er' }]) && await safe(() => DB.del('results', 'id', id), 'Deleted')) App.render(); },
  data(){ const l = this.shown.length ? this.shown : this.filt(); return { l, head:['#', 'Date', 'Student', 'Batch', 'Test', 'Score', 'Percentage', 'Grade', 'Status'], rows:l.map((r, i) => [i + 1, fmtShort(r.created_at), r.student_name, r.batch, r.test_name, String(r.score).replace(/\s/g, ''), r.percentage + '%', r.grade, r.status]) }; },
  flt(){ return Object.entries({ Test:this.f.test, Student:this.f.student, Batch:this.f.batch, Status:this.f.status, From:this.f.from, To:this.f.to }).filter(x => x[1]).map(x => `${x[0]}: <b>${esc(x[1])}</b>`).join(' • '); },
  print(){ const d = this.data(), n = d.l.length; if(!n) return toast('Data nathi', 'err'); Report.printTable({ title:'Student Performance Report', filters:this.flt(), head:d.head, rows:d.rows, landscape:false, stats:[['Students', new Set(d.l.map(r => r.student_name)).size], ['Attempts', n], ['Average', round(d.l.reduce((a, r) => a + (+r.percentage || 0), 0) / n) + '%'], ['Pass Rate', Math.round(d.l.filter(r => r.status === 'PASS').length / n * 100) + '%']] }); },
  exportX(){ const d = this.data(); Report.xlsx({ file:'results-' + ymd(), title:'Student Performance Report', sub:this.flt().replace(/<[^>]+>/g, ''), headers:d.head, rows:d.rows, widths:[5, 12, 24, 14, 26, 10, 11, 8, 9] }); }
};
const TRT = {
  async render(){
    const q = (await DB.get('retake_requests', { f:x => x.eq('status', 'pending'), order:'created_at', asc:false }));
    return head('Retake requests', `${q.length} pending`) + `<div class="card">${q.map(r => `<div class="li"><div class="t"><b>${esc(r.student_name)}</b><small style="color:var(--onv)">${esc(r.test_name)}</small></div><button class="btn sm ok" onclick="TRT.ok(${r.id})">Approve</button><button class="btn sm" onclick="TRT.no(${r.id})">Reject</button></div>`).join('') || empty('No pending requests.')}</div>`;
  },
  async ok(id){
    const rows = await DB.get('retake_requests', { f:x => x.eq('id', id), nocache:true }), r = rows[0]; if(!r) return;
    if(await safe(async () => { await Cloud.sb.from('results').update({ allow_retake:true }).eq('student_name', r.student_name).eq('test_name', r.test_name); await DB.upd('retake_requests', { status:'approved' }, 'id', id); }, 'Retake approved')) App.render();
  },
  async no(id){ if(await safe(() => DB.upd('retake_requests', { status:'rejected' }, 'id', id), 'Rejected')) App.render(); }
};
App.reg('teacher', 'reports', () => TR.render());
App.reg('teacher', 'retakes', () => TRT.render());
