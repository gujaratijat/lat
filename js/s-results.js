/* s-results.js - Student > Results: my tests, report cards, weak topics (tap = open study booklet) */
const SR = {
  async page(){
    const g = SP.gate(); if(g) return g; const n = App.student.name;
    const [res, wrong] = await Promise.all([DB.get('results', { f:q => q.eq('student_name', n), key:'rr_all_' + n, order:'created_at', asc:false }), DB.get('attempt_details', { f:q => q.eq('student_name', n), cols:'topic', key:'ad_' + n, limit:3000 })]);
    this.res = res; const real = res.filter(r => !isPractice(r.test_name)), avg = real.length ? Math.round(real.reduce((a, r) => a + (+r.percentage || 0), 0) / real.length) : 0, best = real.length ? Math.max(...real.map(r => +r.percentage || 0)) : 0;
    const wt = {}; wrong.forEach(w => { const t = (w.topic || 'General').trim() || 'General'; wt[t] = (wt[t] || 0) + 1; }); const weak = Object.entries(wt).sort((a, b) => b[1] - a[1]).slice(0, 6), mx = weak[0]?.[1] || 1;
    return head('My Results') + `<div class="gridf" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">${stat('Tests taken', real.length)}${stat('Average', avg + '%', '#059669')}${stat('Best', best + '%', '#4f46e5')}${stat('Weak topics', weak.length, '#c62828')}</div>
      <div class="card"><b>My test reports</b>${res.map(r => `<div class="li"><div class="t"><b>${esc(r.test_name)}</b>${isPractice(r.test_name) ? ' <span class="badge">Practice</span>' : ''}<small style="color:var(--onv)">${fmtDate(r.created_at)} • Attempt #${r.attempt || 1}</small></div><div style="text-align:right"><b style="color:${r.status === 'PASS' ? 'var(--ok)' : 'var(--er)'}">${r.percentage}%</b><div class="mut">${esc(r.grade || '')} • ${esc(r.status)}</div></div><button class="btn sm" onclick="SR.view(${r.id})">View</button></div>`).join('') || empty('No results yet. Take a test.')}</div>
      <div class="card"><b>My weak topics</b><p class="mut">${tr('Tap a topic to open its study booklet.')}</p>${weak.map(([t, c]) => `<button class="wk" onclick="App.open('student','study',{topic:${arg(t)}})"><div class="r"><b>${esc(t)}</b><small>${c} wrong</small></div><div class="bar"><i style="width:${Math.round(c / mx * 100)}%"></i></div></button>`).join('') || empty('No weak topics. Well done!')}</div>`;
  },
  view(id){ const r = this.res.find(x => same(x.id, id)); if(r) Report.show(r); }
};
App.reg('student', 'results', () => SR.page());
