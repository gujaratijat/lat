/* s-status.js - Student > Status: grade, points, streak, leaderboard, points history and "My Record" (own attendance, booklets) */
const SS = {
  scope:'all',
  async page(){
    const g = SP.gate(); if(g) return g; await Learn.load(true); const pts = Learn.pts(), gr = Learn.grade(pts), learned = Object.values(Learn.prog).filter(p => p.state === 'completed').length;
    let lb = await DB.get('v_leaderboard', { f:q => this.scope === 'batch' ? q.eq('batch', Learn.batch()) : q, order:'pts', asc:false, limit:10, key:'lb_' + this.scope });
    const me = keyName(App.student.name), disp = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : (p[0] || '?'); };
    const hist = Learn.points.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 8);
    return `<div class="card"><div class="strip"><div class="avl" style="background:${gr.color};color:#fff;width:56px;height:56px;border-radius:16px">${ic('trophy')}</div><div class="t"><small>Your status</small><b style="font-size:24px;color:${gr.color}">${gr.name}</b><small>${esc(App.student.name)} • ${esc(Learn.batch())}</small></div></div>
      ${bar(pts + ' pts', gr.next ? gr.next[0] + ' @ ' + gr.next[1] : 'Max grade', gr.pct, gr.color)}</div>
      <div class="gridf" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">${stat('Points', pts)}${stat('Words learned', learned, '#059669')}${stat('Streak', Learn.streak() + ' d', '#d97706')}</div>
      <div class="card"><div class="ph-row"><b>Top 10</b><div class="seg"><button class="${this.scope === 'all' ? 'on' : ''}" onclick="SS.sc('all')">All</button><button class="${this.scope === 'batch' ? 'on' : ''}" onclick="SS.sc('batch')">My Batch</button></div></div>
        ${lb.map((r, i) => `<div class="li" ${keyName(r.student_name) === me ? 'style="background:var(--pc);border-radius:12px;padding-left:8px"' : ''}><div class="lead" style="width:34px;height:34px">${['🥇', '🥈', '🥉'][i] || i + 1}</div><div class="t"><b>${esc(disp(r.student_name))}</b></div><span class="mut"><b style="color:var(--primary)">${r.pts} pts</b> • ${r.learned} words</span></div>`).join('') || empty('The leaderboard is empty.')}</div>
      <div class="card"><b>Points history</b>${hist.map(p => `<div class="li"><div class="t">${esc({ word:'Word learned', revision:'Revision', assignment:'Task', bonus:'Bonus', sentence:'Sentence', penalty:'Hearts penalty' }[p.reason] || p.reason)} <small style="color:var(--onv)">${esc(p.code)}</small></div><b style="color:var(--ok)">+${p.points}</b></div>`).join('') || empty('No points yet.')}</div>
      ${await this.record()}`;
  },
  sc(s){ this.scope = s; App.render(); },
  async record(){
    let row = null; try{ if(Cloud.sb && Learn.batch()){ const m = ymd().slice(0, 8) + '01', r = await DB.rpc('attendance_register', { p_batch:Learn.batch(), p_month:m }); row = r.filter(x => keyName(x.student_name) === keyName(App.student.name)); } }catch(e){}
    const days = row ? row.filter(x => x.mark) : [], c = k => days.filter(x => x.mark === k).length, held = c('P') + c('T') + c('A');
    const rp = await DB.get('reading_progress', { f:q => q.eq('student_name', App.student.name), key:'rp_' + App.student.name });
    return `<div class="card"><b>My record</b><p class="mut">${tr("This month's attendance")}</p><div class="gridf" style="grid-template-columns:repeat(5,1fr);gap:8px">${stat('Present', c('P'), '#2e7d32')}${stat('Late', c('T'), '#8a5a00')}${stat('Absent', c('A'), '#c62828')}${stat('Leave', c('L'), '#c77c0a')}${stat('%', held ? Math.round((c('P') + c('T')) / held * 100) + '%' : '—')}</div>
      <div class="reg" style="margin-top:10px"><table><tr>${(row || []).map(x => `<th>${+x.on_date.slice(8)}</th>`).join('')}</tr><tr>${(row || []).map(x => `<td class="${x.mark || ''}">${x.mark || ''}</td>`).join('')}</tr></table></div>
      <h4 style="margin:14px 0 2px">Booklets</h4>${rp.map(r => `<div class="li"><div class="t"><b>${esc(String(r.material_key).replace('booklet:', '').replace('|', ' › '))}</b><small style="color:var(--onv)">page ${(r.page || 0) + 1} / ${r.pages_total || '?'}</small></div>${r.completed ? '<span class="badge b-ok">Completed</span>' : '<span class="badge b-wr">Reading</span>'}</div>`).join('') || empty('No booklet started yet.')}</div>`;
  }
};
App.reg('student', 'status', () => SS.page());