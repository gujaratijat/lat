/* s-daily.js - Student > Daily Task: notices, daily words (listen + 3 checks), Day 1/3/7/21 revision, assigned tests, tasks, points / streak / grade.
   Learn is also used by Study (word library), Status and the progress card at the top. */
const Learn = {
  C:{ checks:3, quizN:10, passPct:50, defWords:5, defRev:10, pts:{ word:2, rev:5, assign:10, day:5, streak7:20, perfect:3 } },
  GR:[['Bronze', 0, '#b0733b'], ['Silver', 300, '#8e99ab'], ['Gold', 800, '#d4a017'], ['Diamond', 1800, '#22a6d6'], ['Platinum', 3500, '#6b7fa8'], ['Titanium', 6000, '#334155']],
  plan:[], topics:[], words:[], W:new Map(), settings:[], assigns:[], prog:{}, points:[], sched:[], astat:{}, notices:[], tests:[], tassign:[], results:[], day:[], at:0, CK:{}, RV:{},
  name(){ return App.student.name || ''; }, batch(){ return App.student.batch || 'General'; },
  grade(p){ let g = this.GR[0], nx = null; this.GR.forEach((x, i) => { if(p >= x[1]){ g = x; nx = this.GR[i + 1] || null; } }); return { name:g[0], color:g[2], next:nx, pct:nx ? Math.round((p - g[1]) / (nx[1] - g[1]) * 100) : 100 }; },
  pts(){ return this.points.reduce((a, p) => a + (+p.points || 0), 0); },
  streak(){ const d = new Set(this.points.map(p => ymd(new Date(p.created_at)))); let k = ymd(); if(!d.has(k)) k = addDays(k, -1); let n = 0; while(d.has(k)){ n++; k = addDays(k, -1); } return n; },
  setting(){ const s = this.settings.find(x => x.batch === this.batch()) || this.settings.find(x => x.batch === '*'); return { words:s?.words_per_day || this.C.defWords, rev:s?.revisions_per_day || this.C.defRev }; },
  /* ---- data ---- */
  async syncWords(){   /* 10k words: download again only when count / last id changed */
    const cache = LS.get('dx_words', []); if(!Cloud.sb) return cache;
    try{ const c = await Cloud.sb.from('words').select('id', { count:'exact', head:true }), m = await Cloud.sb.from('words').select('id').order('id', { ascending:false }).limit(1); if(c.error || m.error) throw (c.error || m.error);
      const mx = m.data?.[0]?.id || 0; if(cache.length === c.count && (cache.length ? cache[cache.length - 1].id === mx : mx === 0)) return cache;
      const all = await DB.page('words', { order:'id', key:'words_all', nocache:true }); LS.set('dx_words', all); return all; }catch(e){ return cache; }
  },
  async load(force){
    const n = this.name(); if(!n || !Cloud.sb || SP.pending()) return; if(!force && Date.now() - this.at < 15000) return; this.at = Date.now();
    const eq = q => q.eq('student_name', n), today = ymd();
    const r = await Promise.all([DB.get('word_topics', { order:'id', limit:5000 }), DB.get('daily_settings'), DB.get('topic_assignments', { order:'id', limit:2000 }), DB.page('word_progress', { f:eq, key:'wp_' + n }), DB.page('student_points', { f:eq, key:'pt_' + n }), DB.page('revision_schedule', { f:eq, key:'rs_' + n }),
      DB.get('assignment_status', { f:eq, key:'as_' + n }), DB.get('class_notices', { f:q => q.lte('from_date', today).gte('to_date', today), key:'cn' }), DB.get('tests', { cols:'id,title,subject,is_unlocked' }), DB.get('test_assignments', { limit:5000 }), DB.get('results', { f:eq, cols:'test_id,test_name,created_at', key:'rr_' + n }), Promise.resolve(DB.get('class_plan', { f:q => q.eq('on_date', today), key:'cp_' + today })).catch(() => [])]);
    [this.topics, this.settings, this.assigns, , , this.sched, , this.notices, this.tests, this.tassign, this.results, this.plan] = r;
    this.prog = Object.fromEntries(r[3].map(p => [p.word_id, p])); this.points = r[4]; this.astat = Object.fromEntries(r[6].map(a => [a.assignment_id, a]));
    this.words = await this.syncWords(); this.W = new Map(this.words.map(w => [w.id, w]));
  },
  planItems(){ const b = this.batch(), own = this.assigns.filter(a => a.kind === 'words' && (a.batch === b || a.batch === '*')).sort((x, y) => x.seq - y.seq); return own.length ? own.map(a => ({ t:a.topic_id, s:a.sub_topic_id })) : this.topics.filter(t => !t.parent_id).map(t => ({ t:t.id, s:null })); },
  nextNew(n){ const out = []; for(const it of this.planItems()){ const ws = this.words.filter(w => w.active !== false && w.topic_id === it.t && (!it.s || w.sub_topic_id === it.s) && !this.prog[w.id]).sort((a, b) => (a.sub_topic_id || 0) - (b.sub_topic_id || 0) || a.id - b.id); for(const w of ws){ out.push(w.id); if(out.length >= n) return out; } } return out; },
  async buildDay(){
    const key = 'day_' + this.name() + '_' + ymd(); let ids = LS.get('dx_' + key, null);
    if(!ids){ const q = this.setting().words; ids = Object.values(this.prog).filter(p => p.state === 'learning' && this.W.has(p.word_id)).sort((a, b) => String(a.first_seen).localeCompare(String(b.first_seen)) || a.word_id - b.word_id).map(p => p.word_id).slice(0, q);
      if(ids.length < q){ const fresh = this.nextNew(q - ids.length), rows = fresh.map(id => ({ student_name:this.name(), word_id:id, state:'learning', passed_checks:[], fail_count:0, first_seen:ymd() })); if(rows.length) await safe(() => DB.ups('word_progress', rows, 'student_name,word_id')); rows.forEach(r => this.prog[r.word_id] = r); ids = ids.concat(fresh); }
      LS.set('dx_' + key, ids); }
    this.day = ids;
  },
  async award(reason, code, ref, pts){ if(this.points.some(p => p.reason === reason && p.code === code && String(p.ref_id) === String(ref))) return false; const row = { student_name:this.name(), student_id:App.student.id || null, reason, code, points:pts, ref_id:ref, created_at:new Date().toISOString() }; this.points.push(row); await safe(() => DB.ups('student_points', [row], 'student_name,reason,code,ref_id', true)); return true; },
  /* ---- today ---- */
  myTests(){ const b = this.batch(), id = App.student.id; return this.tassign.filter(a => (a.target_type === 'batch' && a.target_value === b) || (a.target_type === 'student' && same(a.target_value, id))).map(a => ({ a, t:this.tests.find(x => same(x.id, a.test_id)) })).filter(x => x.t && x.t.is_unlocked && (!x.a.due_date || x.a.due_date <= ymd())); },
  dayStats(){
    const t = ymd(), lim = this.setting().rev, words = this.day.map(id => ({ w:this.W.get(id), p:this.prog[id] })).filter(x => x.w);
    const due = this.sched.filter(r => r.due_date <= t), loc = d => d ? ymd(new Date(d)) : '', revs = due.filter(r => r.status !== 'done').sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, lim).concat(due.filter(r => r.status === 'done' && loc(r.completed_at) === t));
    const tasks = this.assigns.filter(a => a.kind === 'task' && (a.batch === '*' || a.batch === this.batch()) && (!a.due_date || a.due_date <= t)).map(a => ({ a, done:this.astat[a.id]?.status === 'done' })).filter(x => !x.done || loc(this.astat[x.a.id]?.completed_at) === t);
    const hit = (r, x) => r.test_id ? same(r.test_id, x.t.id) : r.test_name === x.t.title, tests = this.myTests().map(x => ({ ...x, done:this.results.some(r => hit(r, x)) })).filter(x => !x.done || loc(this.results.find(r => hit(r, x))?.created_at) === t);
    const done = words.filter(x => x.p?.state === 'completed').length + revs.filter(r => r.status === 'done').length + tasks.filter(x => x.done).length + tests.filter(x => x.done).length;
    return { words, revs, tasks, tests, done, total:words.length + revs.length + tasks.length + tests.length };
  },
  progress(st){ st = st || this.dayStats(); const g = this.grade(this.pts()); App.progress = { pct:st.total ? Math.round(st.done / st.total * 100) : 0, done:st.done, total:st.total, streak:this.streak(), grade:g.name, pts:this.pts() }; App.renderStrip(); },
  async refresh(){ if(!this.name() || SP.pending()) return; await this.load(true); await this.buildDay(); this.progress(); },
  async bonus(){ const st = this.dayStats(); if(st.total > 0 && st.done >= st.total){ await this.award('bonus', 'day_complete', +ymd().replace(/-/g, ''), this.C.pts.day); const k = this.streak(); if(k > 0 && k % 7 === 0) await this.award('bonus', 'streak_7', +ymd().replace(/-/g, ''), this.C.pts.streak7); } this.progress(); },
  async page(){
    const g = SP.gate(); if(g) return g; await this.load(); await this.buildDay(); const st = this.dayStats(); this.progress(st);
    const item = (l, r) => `<div class="li"><div class="t">${l}</div>${r}</div>`, sec = (t, d, n, inner) => `<div class="sec" data-sec="${t}"><b>${t}</b>${n ? `<span class="badge ${d === n ? 'b-ok' : 'b-wr'}">${d} / ${n}</span>` : ''}</div><div class="card">${inner || empty('Nothing for today.')}</div>`;
    const notes = this.notices.filter(n => n.batch === '*' || n.batch === this.batch()).map(n => `<div class="notice">${ic('info')}<div><b>${{ cancel:'Class cancelled', late:'Class late', holiday:'Holiday', info:'Notice' }[n.kind]}${n.new_time ? ' • ' + n.new_time.slice(0, 5) : ''}</b>${esc(n.message || '')}</div></div>`).join('');
    const cp = (this.plan || []).find(p => p.batch === this.batch() || p.batch === '*'), plan = cp ? `<div class="card" style="border-color:var(--gold)"><b>${tr("Today's class")}</b><p style="margin-top:6px"><b>${esc(this.tn(cp.topic_id))}</b>${cp.sub_topic_id ? ' › ' + esc(this.tn(cp.sub_topic_id)) : ''}</p>${cp.note ? `<p class="mut">${esc(cp.note)}</p>` : ''}</div>` : '';
    return plan + notes +
      sec('Daily Words', st.words.filter(x => x.p?.state === 'completed').length, st.words.length, st.words.map(({ w, p }) => item(`<b>${esc(w.word)}</b> <span class="pron">${esc(w.pron_gu || '')}</span>${p?.fail_count ? `<small style="color:var(--onv)">${p.fail_count} fail</small>` : ''}`, `<button class="btn sm ic-only" onclick="Learn.say(${w.id})">🔊</button>` + (p?.state === 'completed' ? '<span class="badge b-ok">✓ Done</span>' : `<button class="btn sm f" onclick="Learn.word(${w.id})">Learn</button>`))).join('')) +
      sec('Revision', st.revs.filter(r => r.status === 'done').length, st.revs.length, st.revs.map(r => { const late = r.due_date < ymd() && r.status !== 'done'; return item(`<b>Day-${r.day_offset}</b> <span class="badge">${esc(this.tn(r.topic_id))}</span><small style="color:var(--onv)">${late ? 'Overdue • ' : ''}Due ${r.due_date}${r.status === 'failed' ? ' • retry' : ''}</small>`, r.status === 'done' ? '<span class="badge b-ok">✓ Done</span>' : `<button class="btn sm ${r.status === 'failed' ? '' : 'f'}" onclick="Learn.rev(${r.id})">${r.status === 'failed' ? 'Retry' : 'Start'}</button>`); }).join('')) +
      sec('Assigned Tests', st.tests.filter(x => x.done).length, st.tests.length, st.tests.map(x => item(`<b>${esc(x.t.title)}</b><small style="color:var(--onv)">${x.a.due_date ? 'Due ' + x.a.due_date : 'Assigned'}</small>`, x.done ? '<span class="badge b-ok">✓ Done</span>' : `<button class="btn sm f" onclick="Learn.openTest(${x.t.id})">Start</button>`)).join('')) +
      sec('Teacher tasks', st.tasks.filter(x => x.done).length, st.tasks.length, st.tasks.map(({ a, done }) => item(`<b>${esc(a.title)}</b><small style="color:var(--onv)">${esc(a.instructions || '')} • +${a.points} pts</small>`, done ? '<span class="badge b-ok">✓ Done</span>' : `<button class="btn sm ok" onclick="Learn.task(${a.id})">Mark done</button>`)).join(''));
  },
  async openTest(id){ const t = (await DB.get('tests', { f:q => q.eq('id', id), nocache:true }))[0]; if(!t) return toast('Test not found', 'err'); if(t.deadline && Date.now() > new Date(t.deadline).getTime()) return toast('This test is closed', 'warn'); if(!ST.tests.some(x => same(x.id, t.id))) ST.tests.push(t); ST.open(t.id); },
  tn(id){ return this.topics.find(t => same(t.id, id))?.name || 'Topic'; },
  async task(id){ const a = this.assigns.find(x => same(x.id, id)); const row = { assignment_id:id, student_name:this.name(), status:'done', completed_at:new Date().toISOString() }; if(await safe(() => DB.ups('assignment_status', [row], 'assignment_id,student_name'))){ this.astat[id] = row; await this.award('assignment', 'done', id, a.points || 10); toast('Task done +' + (a.points || 10), 'ok'); await this.bonus(); App.render(); } },
  /* ---- listen ---- */
  say(id, slow){ const w = this.W.get(id); if(!w) return; try{ if(w.audio_url && !slow){ new Audio(w.audio_url).play().catch(() => this.tts(w.word)); return; } this.tts(w.word, slow ? .5 : .85); }catch(e){ this.tts(w.word); } },
  tts(t, r = .85){ if(!window.speechSynthesis) return toast('Audio is not available on this device', 'warn'); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-IN'; u.rate = r; speechSynthesis.cancel(); speechSynthesis.speak(u); },
  /* ---- word learning: listen, then 3 checks ---- */
  word(id){ const w = this.W.get(id), p = this.prog[id], done = p?.state === 'completed'; if(!w) return;
    Sheet.open(`<div class="wc"><div class="w">${esc(w.word)}</div><div class="snd"><button class="btn sm" onclick="Learn.say(${id})">🔊 Normal</button><button class="btn sm" onclick="Learn.say(${id},1)">🐢 Slow</button>${window.Speech ? `<button class="btn sm" onclick="Speech.word(${id})">🎤 Speak</button>` : ''}</div><div class="pron">${esc(w.pron_gu || '')}</div><div class="m">${esc(w.meaning_gu)}</div>${w.example ? `<div class="mut" style="font-style:italic">${esc(w.example)}</div>` : ''}</div>
      <div style="margin-top:16px">${done ? '<span class="badge b-ok">✓ Learned</span>' : `<button class="btn f w" onclick="Learn.start(${id})">Start check</button>`}</div>`); },
  kinds(w){ const k = ['spelling', 'meaning', 'pronunciation']; if(w.example && new RegExp('\\b' + String(w.word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(w.example)) k.push('fill_blank'); return k; },
  distract(w, key, n){ const seen = new Set([norm(w[key])]), pool = shuffle(this.words.filter(x => x.topic_id === w.topic_id && x.id !== w.id)).concat(shuffle(this.words.filter(x => x.topic_id !== w.topic_id)).slice(0, 80)), out = []; for(const x of pool){ const v = x[key]; if(!v || seen.has(norm(v))) continue; seen.add(norm(v)); out.push(v); if(out.length >= n) break; } return out; },
  makeQ(w, kind){ const ch = (h, a, l) => ({ kind, type:'choice', html:h, answer:a, options:shuffle([a].concat(l)) });
    if(kind === 'spelling') return { kind, type:'type', answer:w.word, html:`<div class="mut center">${tr('Type the spelling (English)')}</div><div class="big center">${esc(w.meaning_gu)}</div><div class="pron center">${esc(w.pron_gu || '')}</div>` };
    if(kind === 'meaning') return ch(`<div class="mut center">Sahi Gujarati meaning chuno</div><div class="big center">${esc(w.word)}</div>`, w.meaning_gu, this.distract(w, 'meaning_gu', 3));
    if(kind === 'fill_blank') return ch(`<div class="mut center">${tr('Fill in the blank')}</div><div class="big center" style="font-size:19px">${esc(w.example.replace(new RegExp('\\b' + String(w.word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'), '_____'))}</div>`, w.word, this.distract(w, 'word', 3));
    return ch(`<div class="mut center">${tr('Which word has this pronunciation?')}</div><div class="big center pron">${esc(w.pron_gu)}</div>`, w.word, this.distract(w, 'word', 3)); },
  fk(id){ return 'dx_fails_' + this.name() + '_' + id + '_' + ymd(); },
  start(id){
    const w = this.W.get(id); if((LS.get(this.fk(id), 0)) >= 2){ Sheet.open(`<p class="center big" style="font-size:18px">${tr('Your 2 attempts for today are over.')}</p><p class="center mut">${tr('This word will come again tomorrow.')}</p>`); return; }
    const p = this.prog[id] || (this.prog[id] = { student_name:this.name(), word_id:id, state:'learning', passed_checks:[], fail_count:0, first_seen:ymd() }), av = this.kinds(w), need = Math.min(this.C.checks, av.length), have = new Set(p.passed_checks || []);
    if(have.size >= need) return this.finishWord(id); const kind = shuffle(av.filter(k => !have.has(k)))[0]; this.CK = { id, q:this.makeQ(w, kind) }; const q = this.CK.q;
    Sheet.open(`<div class="mut" style="display:flex;justify-content:space-between"><span>Check ${have.size + 1} / ${need}</span><button class="btn sm ic-only" onclick="Learn.say(${id})">🔊</button></div>${q.html}${q.type === 'type' ? `<input id="dx-sp" class="inp" style="text-align:center;font-size:18px;margin-top:10px" autocomplete="off" autocapitalize="none" spellcheck="false" onkeydown="if(event.key==='Enter')Learn.ans($('#dx-sp').value)"><button class="btn f w" style="margin-top:10px" onclick="Learn.ans($('#dx-sp').value)">Check</button>` : q.options.map((o, i) => `<button class="opt" onclick="Learn.ans(Learn.CK.q.options[${i}])">${esc(o)}</button>`).join('')}`, false); setTimeout(() => $('#dx-sp')?.focus(), 80);
  },
  lev1(a, b){ if(a === b) return true; if(Math.abs(a.length - b.length) > 1) return false; let i = 0; while(i < a.length && i < b.length && a[i] === b[i]) i++; return a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i + 1); },
  async ans(v){
    const { q, id } = this.CK; if(!q) return; const w = this.W.get(id), p = this.prog[id]; this.CK.q = null;
    const ok = q.type === 'type' ? (norm(v) === norm(q.answer) || (q.answer.length >= 9 && this.lev1(norm(v), norm(q.answer)))) : norm(v) === norm(q.answer);
    safe(() => DB.ins('word_checks', [{ student_name:this.name(), word_id:id, kind:q.kind, passed:ok }]));
    if(ok){ p.passed_checks = uniq((p.passed_checks || []).concat(q.kind)); await safe(() => DB.ups('word_progress', [p], 'student_name,word_id')); const need = Math.min(this.C.checks, this.kinds(w).length);
      if(p.passed_checks.length >= need) return this.finishWord(id); Sheet.open(`<div class="center"><div class="big">✅</div><p class="big" style="font-size:18px">Sahi! ${p.passed_checks.length} / ${need}</p></div><button class="btn f w" onclick="Learn.start(${id})">Next check</button>`, false); return; }
    p.fail_count = (p.fail_count || 0) + 1; const f = LS.get(this.fk(id), 0) + 1; LS.set(this.fk(id), f); await safe(() => DB.ups('word_progress', [p], 'student_name,word_id'));
    Sheet.open(`<div class="center"><div class="big">❌</div><p class="big" style="font-size:18px">${tr('Correct answer')}: ${esc(q.answer)}</p><p class="mut">${f >= 2 ? tr('Attempts over for today. This word will come again tomorrow.') : tr('One attempt left.')}</p></div><div class="row-btns"><button class="btn" onclick="Sheet.close();App.render()">Close</button>${f < 2 ? `<button class="btn f" onclick="Learn.start(${id})">Try again</button>` : ''}</div>`, false);
  },
  async finishWord(id){ const p = this.prog[id]; p.state = 'completed'; p.completed_at = new Date().toISOString(); await safe(() => DB.ups('word_progress', [p], 'student_name,word_id')); const got = await this.award('word', 'learn', id, this.C.pts.word);
    Sheet.open(`<div class="center"><div class="big">🎉</div><p class="big" style="font-size:18px">Word learn thai gayo!</p>${got ? `<p class="mut">+${this.C.pts.word} points</p>` : ''}</div><button class="btn f w" onclick="Sheet.close();App.render()">Continue</button>`, false); await this.bonus(); },
  /* ---- revision quiz (10 questions: question bank first, then word meanings) ---- */
  async rev(sid){
    const s = this.sched.find(x => same(x.id, sid)); if(!s) return; Sheet.open(`<p class="center mut">${tr('Preparing questions…')}</p>`, false);
    const bank = (await DB.get('topic_questions', { f:q => q.eq('topic_id', s.topic_id).eq('active', true), key:'tq_' + s.topic_id })).filter(q => !s.sub_topic_id || !q.sub_topic_id || q.sub_topic_id === s.sub_topic_id), seen = new Set(LS.get('dx_seen_' + this.name(), []));
    let pool = shuffle(bank.filter(q => !seen.has(q.id))); if(pool.length < this.C.quizN) pool = pool.concat(shuffle(bank.filter(q => seen.has(q.id))));
    const qs = pool.slice(0, this.C.quizN).map(q => ({ id:q.id, q:q.question, exp:q.explanation || '', opts:shuffle((q.opts || []).map((t, i) => ({ t, ok:i === q.ans }))) }));
    if(qs.length < this.C.quizN) for(const w of shuffle(this.words.filter(x => x.topic_id === s.topic_id))){ if(qs.length >= this.C.quizN) break; const d = this.distract(w, 'meaning_gu', 3); if(!d.length) continue; qs.push({ id:-w.id, q:tr('What is the Gujarati meaning of {w}?', { w:'"' + w.word + '"' }), exp:'', opts:shuffle([{ t:w.meaning_gu, ok:true }].concat(d.map(t => ({ t, ok:false })))) }); }
    if(!qs.length){ Sheet.open(`<p class="center big" style="font-size:18px">${tr('There are no questions for this topic yet.')}</p><p class="center mut">${tr('Ask the teacher to add them in the Question Bank.')}</p>`); return; }
    this.RV = { s, qs, i:0, ok:0, ids:[], t0:new Date().toISOString(), lock:false }; this.rq();
  },
  rq(){ const { qs, i, s } = this.RV, q = qs[i]; Sheet.open(`<div class="mut" style="display:flex;justify-content:space-between"><span>Day-${s.day_offset} • ${esc(this.tn(s.topic_id))}</span><span>${i + 1} / ${qs.length}</span></div><div class="big" style="font-size:17px;margin:10px 0">${esc(q.q)}</div><div id="rv-o">${q.opts.map((o, k) => `<button class="opt" onclick="Learn.rpick(${k})">${esc(o.t)}</button>`).join('')}</div><div id="rv-n"></div>`, false); },
  rpick(k){ const R = this.RV; if(R.lock) return; R.lock = true; const q = R.qs[R.i]; if(q.opts[k].ok) R.ok++; if(q.id > 0) R.ids.push(q.id);
    $$('#rv-o .opt').forEach((b, j) => { b.disabled = true; if(q.opts[j].ok) b.classList.add('ok'); else if(j === k) b.classList.add('bad'); }); $('#rv-n').innerHTML = (q.exp ? `<p class="mut">${esc(q.exp)}</p>` : '') + `<button class="btn f w" style="margin-top:10px" onclick="Learn.rnext()">${R.i + 1 >= R.qs.length ? 'Finish' : 'Next'}</button>`; },
  async rnext(){
    const R = this.RV; R.lock = false; if(++R.i < R.qs.length) return this.rq(); const total = R.qs.length, acc = Math.round(R.ok / total * 1000) / 10, pass = acc >= this.C.passPct, s = R.s;
    await safe(async () => { await DB.ins('revision_attempts', [{ student_name:this.name(), schedule_id:s.id, topic_id:s.topic_id, question_ids:R.ids, correct:R.ok, total, accuracy:acc, started_at:R.t0, finished_at:new Date().toISOString() }]); await DB.upd('revision_schedule', { status:pass ? 'done' : 'failed', completed_at:new Date().toISOString() }, 'id', s.id); });
    s.status = pass ? 'done' : 'failed'; s.completed_at = new Date().toISOString(); let pts = 0; if(pass){ if(await this.award('revision', 'done', s.id, this.C.pts.rev)) pts += this.C.pts.rev; if(R.ok === total && await this.award('bonus', 'perfect_revision', s.id, this.C.pts.perfect)) pts += this.C.pts.perfect; }
    LS.set('dx_seen_' + this.name(), uniq(LS.get('dx_seen_' + this.name(), []).concat(R.ids)).slice(-2000));
    Sheet.open(`<div class="center"><div class="big">${pass ? '🎯' : '📚'}</div><p class="big" style="font-size:18px">${R.ok} / ${total} ${tr('correct')} (${acc}%)</p><p class="mut">${pass ? 'Revision complete' + (pts ? ' • +' + pts + ' points' : '') : tr('You need {p}% to pass. Please try again.', { p:this.C.passPct })}</p></div><button class="btn f w" onclick="Sheet.close();App.render()">Close</button>`, false); await this.bonus();
  }
};
App.reg('student', 'daily', () => Learn.page());