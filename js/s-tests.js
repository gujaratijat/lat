/* s-tests.js - Student > Tests: chapter-wise cards (only tests assigned to me), rules, quiz with timer + tab-switch warnings, result, retake request, weak-topic practice */
const ST = {
  tests:[], assigns:[], res:[], rq:[],
  mine(t){ return this.res.filter(r => r.test_id ? same(r.test_id, t.id) : r.test_name === t.title); },
  visible(t){ const a = this.assigns.filter(x => same(x.test_id, t.id)); if(!a.length) return true; const b = App.student.batch || 'General', id = App.student.id; return a.some(x => (x.target_type === 'batch' && x.target_value === b) || (x.target_type === 'student' && same(x.target_value, id))); },
  async page(){
    const g = SP.gate(); if(g) return g; const n = App.student.name;
    [this.tests, this.assigns, this.res, this.rq] = await Promise.all([DB.get('tests', { order:'created_at', asc:false, limit:500, key:'st_tests' }), DB.get('test_assignments', { limit:5000 }), DB.get('results', { f:q => q.eq('student_name', n), key:'rr_' + n, order:'created_at', asc:false }), DB.get('retake_requests', { f:q => q.eq('student_name', n).eq('status', 'pending'), key:'rq_' + n })]);
    const subjOf = await subjMap(), list = this.tests.filter(t => t.is_unlocked !== false && this.visible(t));
    const now = Date.now(), act = t => { const mine = this.mine(t), done = mine.length && !mine.some(r => r.allow_retake), pend = this.rq.some(r => r.test_id ? same(r.test_id, t.id) : r.test_name === t.title);
      if(t.deadline && now > new Date(t.deadline).getTime()) return '<span class="badge b-er">Closed</span>'; if(done) return `<div class="acts2"><span class="badge">Attempted</span>${pend ? '<span class="badge b-wr">Request sent</span>' : `<button class="btn sm" onclick="ST.retake(${t.id})">Retake request</button>`}</div>`; return `<button class="btn sm f" onclick="ST.open(${t.id})">Start Test</button>`; };
    const row = t => `<div class="li"><div class="t"><b>${esc(t.title)}</b><small style="color:var(--onv)">${(t.questions_json || []).length} Q • ${t.time_limit} min • Pass ${t.pass_mark}%${t.deadline ? ' • Due ' + fmtShort(t.deadline) : ''}</small></div>${act(t)}</div>`,
      badge = ts => { const dn = ts.filter(t => this.mine(t).length).length; return `<span class="badge ${dn === ts.length ? 'b-ok' : 'b-wr'}">${dn} / ${ts.length} ${tr('done')}</span>`; };
    return head('Tests', 'Subject wise') + (list.length ? testTree(list, row, badge, subjOf) : `<div class="card">${empty('No tests yet.')}</div>`);
  },
  async retake(id){ const t = this.tests.find(x => same(x.id, id)); if(await safe(() => DB.ins('retake_requests', [{ student_name:App.student.name, test_name:t.title, test_id:String(id), status:'pending' }]), 'Retake request sent to the teacher')) App.render(); },
  /* ---- rules -> quiz ---- */
  open(id){
    const t = this.tests.find(x => same(x.id, id)) || Learn.tests.find(x => same(x.id, id)); if(!t) return toast('Test not found', 'err');
    const qn = (t.questions_json || []).length; Sheet.open(`<h3>${esc(t.title)}</h3><div class="card t"><p>1. ${tr('Each correct answer')} = <b>1 ${tr('mark')}</b></p><p>2. ${tr('To pass')}: <b>${t.pass_mark}%</b></p><p>3. ${tr('Time')}: <b>${t.time_limit}</b> ${tr('minutes')}</p><p>4. ${tr('Total questions')}: <b>${qn}</b></p>${+t.negative ? `<p style="color:var(--er)">${tr('Negative marking')}: <b>${t.negative}</b></p>` : ''}<p>5. ${tr('Do not switch tabs. After 3 warnings the test is submitted automatically.')}</p></div><div class="row-btns" style="margin-top:12px"><button class="btn" onclick="Sheet.close()">Back</button><button class="btn f" onclick="ST.begin(${t.id})">Start Test</button></div>`);
  },
  async begin(id){
    const t = this.tests.find(x => same(x.id, id)) || (await DB.get('tests', { f:q => q.eq('id', id), nocache:true }))[0]; Sheet.close();
    const mine = (await DB.get('results', { f:q => q.eq('student_name', App.student.name), nocache:true })).filter(r => r.test_id ? same(r.test_id, t.id) : r.test_name === t.title);
    if(mine.length && !mine.some(r => r.allow_retake)) return toast('You have already taken this test. Send a retake request.', 'warn');
    Quiz.start(t);
  },
  /* practice test from my weak topics (questions of existing tests) */
  async practice(topics, skip){
    const want = new Set(topics.map(norm)), seen = new Set(), pool = []; const all = await DB.get('tests', { cols:'questions_json', limit:500 });
    all.forEach(t => (t.questions_json || []).forEach(q => { const k = norm(q.q); if(!want.has(norm(q.topic)) || seen.has(k) || (skip && skip.has(k))) return; seen.add(k); pool.push(q); }));
    if(!pool.length) return toast('There are no practice questions for these topics', 'warn');
    Sheet.close(); Quiz.start({ id:'practice', title:'Practice • ' + topics.slice(0, 3).join(', ').slice(0, 50), subject:'Practice', pass_mark:50, time_limit:12, negative:0, shuffle:true, questions_json:shuffle(pool).slice(0, 10), practice:true });
  }
};
const Quiz = {
  R:null,
  start(t){
    let qs = (t.questions_json || []).map(q => ({ q:q.q, topic:q.topic || 'General', opts:q.opts.map((x, i) => ({ text:x, ok:i === (q.ans || 0) })) })); if(t.shuffle !== false) qs = shuffle(qs).map(q => ({ ...q, opts:shuffle(q.opts) }));
    this.R = { t, qs, ans:{}, warn:0, left:(t.time_limit || 30) * 60, t0:Date.now(), timer:null, done:false };
    const ov = document.createElement('div'); ov.id = 'quiz'; ov.className = 'ov'; ov.innerHTML = `<div class="ovt"><b>${esc(t.title)}</b><span class="badge" id="qz-p">0 / ${qs.length}</span><span class="badge b-wr" id="qz-t">--:--</span><button class="btn sm" onclick="Quiz.ask()">Submit</button></div><div class="in" id="qz-l"></div>`;
    document.body.appendChild(ov); document.body.style.overflow = 'hidden'; this.draw(); this.tick();
    this.R.timer = setInterval(() => { this.R.left--; this.tick(); if(this.R.left <= 0){ toast('Time is up! Auto-submitting', 'warn'); this.finish(true); } }, 1000);
    this.vis = () => { if(!document.hidden || !this.R || this.R.done) return; this.R.warn++; if(this.R.warn >= 3){ this.finish(true); } else this.warnBox(this.R.warn); }; document.addEventListener('visibilitychange', this.vis);
    addEventListener('beforeunload', this.bu = e => { if(this.R && !this.R.done){ e.preventDefault(); e.returnValue = ''; } });
  },
  /* big centered popup: what happened + what happens next */
  warnBox(n){ const old = $('#tabw'); if(old) old.remove(), 0; const left = 3 - n, d = document.createElement('div'); d.id = 'tabw'; d.className = 'tabw' + (left === 1 ? ' last' : '');
    d.innerHTML = `<div class="bx"><div class="em">⚠️</div><h3>${tr('You left the test screen!')}</h3><div class="cnt">${tr('Warning {n} of 3', { n })}</div>
      <ul><li>${tr('Switching tabs or apps during a test is not allowed.')}</li><li>${tr(left === 1 ? 'One more time and your test will be submitted automatically.' : 'If you do this {k} more times, your test will be submitted automatically.', { k:left })}</li><li>${tr('Answers you have given so far will be saved; unanswered questions count as wrong.')}</li><li>${tr('The teacher can see every warning.')}</li></ul>
      <button class="btn f w" onclick="this.closest('#tabw').remove()">${tr('I understand, continue test')}</button></div>`; document.body.appendChild(d); },
  tick(){ const s = Math.max(0, this.R.left); $('#qz-t').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('#qz-t').className = 'badge ' + (s <= 60 ? 'b-er' : 'b-wr'); },
  draw(){ const R = this.R; $('#qz-l').innerHTML = R.qs.map((q, i) => `<div class="qc"><div class="q">Q${i + 1}. ${esc(q.q)} <button class="btn sm" style="float:right" onclick="Quiz.clear(${i})">Clear</button></div>${q.opts.map((o, k) => `<label class="opt ${R.ans[i] === k ? 'on' : ''}"><input type="radio" name="q${i}" ${R.ans[i] === k ? 'checked' : ''} onchange="Quiz.pick(${i},${k})"> ${esc(o.text)}</label>`).join('')}</div>`).join('') + `<button class="btn f w" onclick="Quiz.ask()">Submit Test</button>`; $('#qz-p').textContent = `${Object.keys(R.ans).length} / ${R.qs.length}`; },
  pick(i, k){ this.R.ans[i] = k; this.draw(); }, clear(i){ delete this.R.ans[i]; this.draw(); },
  /* confirm before submitting: lists the unanswered questions (tap one to jump to it); shown above the test screen */
  ask(){
    const R = this.R, miss = R.qs.map((_, i) => i).filter(i => R.ans[i] === undefined); if(!miss.length) return this.finish(false);
    Sheet.open(`<h3>${tr('Submit the test?')}</h3><p class="mut" style="text-align:center;margin:0 0 12px">${tr('Still {n} questions are unanswered. They will count as wrong.', { n:miss.length })}</p><div class="qmiss">${miss.map(i => `<button class="chip" onclick="Quiz.jump(${i})">Q${i + 1}</button>`).join('')}</div><div class="row-btns" style="margin-top:14px"><button class="btn" onclick="Sheet.close()">${tr('Go back')}</button><button class="btn f" onclick="Sheet.close();Quiz.finish(false)">${tr('Submit anyway')}</button></div>`, false);
  },
  jump(i){ Sheet.close(); const c = $$('#qz-l .qc')[i]; if(c){ c.scrollIntoView({ behavior:'smooth', block:'center' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1400); } },
  async finish(auto){
    const R = this.R; if(!R || R.done) return; R.done = true; clearInterval(R.timer); document.removeEventListener('visibilitychange', this.vis); { const w = $('#tabw'); if(w) w.remove(); } removeEventListener('beforeunload', this.bu);
    let correct = 0, wrong = 0; const wl = [], total = R.qs.length;
    R.qs.forEach((q, i) => { const c = R.ans[i]; if(c !== undefined && q.opts[c].ok) correct++; else { if(c !== undefined) wrong++; wl.push({ q:q.q, topic:q.topic, chosen:c === undefined ? null : q.opts[c].text, correct:q.opts.find(o => o.ok).text }); } });
    const neg = +R.t.negative || 0, score = Math.max(0, +(correct - wrong * neg).toFixed(2)), pct = total ? +((score / total) * 100).toFixed(1) : 0, status = pct >= (R.t.pass_mark ?? 50) ? 'PASS' : 'FAIL';
    const prev = (await DB.get('results', { f:q => q.eq('student_name', App.student.name).eq('test_name', R.t.title), nocache:true })).length;
    const row = { student_name:App.student.name, student_id:App.student.id || null, test_id:R.t.practice ? null : String(R.t.id), test_name:R.t.title, score:`${score} / ${total}`, percentage:pct, grade:Report.grade(pct), status, attempt:prev + 1, time_taken:Math.round((Date.now() - R.t0) / 1000), allow_retake:false, total_n:total, correct_n:correct, wrong_n:wrong, skipped_n:total - correct - wrong };
    let saved = null; try{ saved = (await DB.ins('results', [row]))[0]; }catch(e){ toast('Could not save the result: ' + e.message, 'err'); }
    if(saved && !R.t.practice){ await Cloud.sb.from('results').update({ allow_retake:false }).eq('student_name', row.student_name).eq('test_name', row.test_name).eq('allow_retake', true).neq('id', saved.id); }
    if(saved && wl.length && !R.t.practice) safe(() => DB.ins('attempt_details', wl.map(w => ({ result_id:saved.id, student_name:row.student_name, student_id:row.student_id, test_name:row.test_name, test_id:row.test_id, question:w.q, topic:w.topic, chosen:w.chosen, correct:w.correct }))));
    $('#quiz')?.remove(); document.body.style.overflow = ''; this.R = null;
    const rec = saved || { ...row, created_at:new Date().toISOString() }; const topics = uniq(wl.map(w => w.topic));
    Sheet.open(Report.card(rec, wl) + `<div class="row-btns" style="margin-top:12px">${wl.length ? `<button class="btn" onclick='ST.practice(${JSON.stringify(topics).replace(/'/g, '&#39;')},new Set(${JSON.stringify(wl.map(w => norm(w.q))).replace(/'/g, '&#39;')}))'>Practice weak topics</button>` : ''}<button class="btn f" onclick="Sheet.close();App.render();Learn.refresh()">Close</button></div>`, false, 'wide');
    if(auto) toast('Test was auto-submitted', 'info');
  }
};
App.reg('student', 'tests', () => ST.page());
