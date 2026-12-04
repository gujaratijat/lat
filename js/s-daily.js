/* s-daily.js - Student Home + Learn: hearts (5 a day), daily streak, daily words (listen + 3 checks, instant right/wrong), sentence builder,
   Day 1/3/7/21 revision, assigned tests, teacher tasks, points / grade.
   Learn is also used by Study (word library), Status and the progress card at the top. */
const Learn = {
  C:{ checks:3, quizN:10, passPct:50, defWords:5, defRev:10, defSent:3, hearts:5, pts:{ word:2, rev:5, assign:10, day:5, streak7:20, perfect:3, sent:5, penalty:10 } },
  GR:[['Bronze', 0, '#b0733b'], ['Silver', 300, '#8e99ab'], ['Gold', 800, '#d4a017'], ['Diamond', 1800, '#22a6d6'], ['Platinum', 3500, '#6b7fa8'], ['Titanium', 6000, '#334155']],
  plan:[], topics:[], words:[], W:new Map(), settings:[], assigns:[], prog:{}, points:[], sched:[], astat:{}, notices:[], tests:[], tassign:[], results:[], day:[], at:0, CK:{}, RV:{}, days:[], sents:[], S:new Map(), sprog:{}, sday:[], ses:[], SB:{},
  name(){ return App.student.name || ''; }, batch(){ return App.student.batch || 'General'; },
  grade(p){ let g = this.GR[0], nx = null; this.GR.forEach((x, i) => { if(p >= x[1]){ g = x; nx = this.GR[i + 1] || null; } }); return { name:g[0], color:g[2], next:nx, pct:nx ? Math.round((p - g[1]) / (nx[1] - g[1]) * 100) : 100 }; },
  pts(){ return this.points.reduce((a, p) => a + (+p.points || 0), 0); },
  streak(){ const d = new Set(this.days.filter(x => x.goal_done).map(x => String(x.on_date).slice(0, 10))); let k = ymd(); if(!d.has(k)) k = addDays(k, -1); let n = 0; while(d.has(k)){ n++; k = addDays(k, -1); } return n; },
  /* ---- hearts: 5 a day, one lost for every wrong answer, at 0 the learner loses points ---- */
  today(){ return this.days.find(d => String(d.on_date).slice(0, 10) === ymd()) || null; },
  hearts(){ const d = this.today(); return d ? d.hearts : this.C.hearts; },
  async saveDay(patch){ let d = this.today(); if(!d){ d = { student_name:this.name(), student_id:App.student.id || null, on_date:ymd(), hearts:this.C.hearts, goal_done:false, penalty:false }; this.days.push(d); } Object.assign(d, patch); await safe(() => DB.ups('learn_day', [d], 'student_name,on_date')); },
  async lose(){ const h = Math.max(0, this.hearts() - 1); await this.saveDay({ hearts:h }); if(h === 0 && !this.today().penalty){ await this.saveDay({ penalty:true }); await this.award('penalty', 'hearts', +ymd().replace(/-/g, ''), -this.C.pts.penalty); } return h; },
  hb(){ const h = this.hearts(); return `<span class="hrts" title="${tr('Hearts')}">${Array.from({ length:this.C.hearts }, (_, i) => `<i class="${i < h ? '' : 'off'}">${ic('heart')}</i>`).join('')}</span>`; },
  out(){ Sheet.open(`<div class="center"><div class="big hbig">${ic('heart')}</div><p class="big" style="font-size:18px">${tr('Hearts are over for today')}</p><p class="mut">${tr('{n} points were deducted. Come back tomorrow with 5 new hearts.', { n:this.C.pts.penalty })}</p></div><button class="btn f w" onclick="Sheet.close();App.render()">${tr('OK')}</button>`, false); },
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
    const eq = q => q.eq('student_name', n), today = ymd(), soft = p => Promise.resolve(p).catch(() => []);
    const r = await Promise.all([DB.get('word_topics', { order:'id', limit:5000 }), DB.get('daily_settings'), DB.get('topic_assignments', { order:'id', limit:2000 }), DB.page('word_progress', { f:eq, key:'wp_' + n }), DB.page('student_points', { f:eq, key:'pt_' + n }), DB.page('revision_schedule', { f:eq, key:'rs_' + n }),
      DB.get('assignment_status', { f:eq, key:'as_' + n }), DB.get('class_notices', { f:q => q.lte('from_date', today).gte('to_date', today), key:'cn' }), DB.get('tests', { cols:'id,title,subject,is_unlocked' }), DB.get('test_assignments', { limit:5000 }), DB.get('results', { f:eq, cols:'test_id,test_name,created_at,percentage,status', key:'rr_' + n }), soft(DB.get('class_plan', { f:q => q.eq('on_date', today), key:'cp_' + today })),
      soft(DB.get('learn_day', { f:eq, limit:400, key:'ld_' + n, nocache:true })), soft(DB.get('sentences', { limit:5000, key:'sn_all' })), soft(DB.get('sentence_progress', { f:eq, limit:5000, key:'sp_' + n, nocache:true })), soft(DB.get('attendance_sessions', { f:q => q.eq('on_date', today).eq('batch', this.batch()), key:'ats_' + today, nocache:true }))]);
    [this.topics, this.settings, this.assigns, , , this.sched, , this.notices, this.tests, this.tassign, this.results, this.plan, this.days, this.sents, , this.ses] = r;
    this.prog = Object.fromEntries(r[3].map(p => [p.word_id, p])); this.points = r[4]; this.astat = Object.fromEntries(r[6].map(a => [a.assignment_id, a]));
    this.sents = (this.sents || []).filter(x => x.active !== false); this.S = new Map(this.sents.map(x => [x.id, x])); this.sprog = Object.fromEntries((r[14] || []).map(p => [p.sentence_id, p]));
    this.words = await this.syncWords(); this.W = new Map(this.words.map(w => [w.id, w]));
  },
  classTopic(){ const b = this.batch(), s = (this.ses || [])[0], p = (this.plan || []).find(x => x.batch === b || x.batch === '*'); const x = s || p; return x && x.topic_id ? { t:x.topic_id, s:x.sub_topic_id || null } : null; },
  planItems(){ const b = this.batch(), own = this.assigns.filter(a => a.kind === 'words' && (a.batch === b || a.batch === '*')).sort((x, y) => x.seq - y.seq); const base = own.length ? own.map(a => ({ t:a.topic_id, s:a.sub_topic_id })) : this.topics.filter(t => !t.parent_id).map(t => ({ t:t.id, s:null })), c = this.classTopic(); return c ? [c].concat(base) : base; },
  nextNew(n){ const out = []; for(const it of this.planItems()){ const ws = this.words.filter(w => w.active !== false && w.topic_id === it.t && (!it.s || w.sub_topic_id === it.s) && !this.prog[w.id] && !out.includes(w.id)).sort((a, b) => (a.sub_topic_id || 0) - (b.sub_topic_id || 0) || a.id - b.id); for(const w of ws){ out.push(w.id); if(out.length >= n) return out; } } return out; },
  /* today's sentences: the class topic first, new ones before already solved ones */
  pickSent(n){ const out = []; const its = this.planItems(), td = ymd(); for(const pass of [0, 1]) for(const it of its){ const l = this.sents.filter(x => x.topic_id === it.t && (!it.s || x.sub_topic_id === it.s) && !out.includes(x.id) && (pass ? true : !this.sprog[x.id])).sort((a, b) => pass ? String(this.sprog[a.id]?.last_on || '').localeCompare(String(this.sprog[b.id]?.last_on || '')) : a.id - b.id); for(const x of l){ out.push(x.id); if(out.length >= n) return out; } } return out; },
  buildSent(){ const key = 'dx_sday_' + this.name() + '_' + ymd(); let ids = LS.get(key, null); if(ids) ids = ids.filter(id => this.S.has(id)); if(!ids || !ids.length){ ids = this.pickSent(this.C.defSent); if(ids.length) LS.set(key, ids); } this.sday = ids; },
  async buildDay(){
    const key = 'day_' + this.name() + '_' + ymd(); let ids = LS.get('dx_' + key, null);
    if(!ids){ const q = this.setting().words; ids = Object.values(this.prog).filter(p => p.state === 'learning' && this.W.has(p.word_id)).sort((a, b) => String(a.first_seen).localeCompare(String(b.first_seen)) || a.word_id - b.word_id).map(p => p.word_id).slice(0, q);
      if(ids.length < q){ const fresh = this.nextNew(q - ids.length), rows = fresh.map(id => ({ student_name:this.name(), word_id:id, state:'learning', passed_checks:[], fail_count:0, first_seen:ymd() })); if(rows.length) await safe(() => DB.ups('word_progress', rows, 'student_name,word_id')); rows.forEach(r => this.prog[r.word_id] = r); ids = ids.concat(fresh); }
      LS.set('dx_' + key, ids); }
    this.day = ids; this.buildSent();
  },
  async award(reason, code, ref, pts){ if(this.points.some(p => p.reason === reason && p.code === code && String(p.ref_id) === String(ref))) return false; const row = { student_name:this.name(), student_id:App.student.id || null, reason, code, points:pts, ref_id:ref, created_at:new Date().toISOString() }; this.points.push(row); await safe(() => DB.ups('student_points', [row], 'student_name,reason,code,ref_id', true)); return true; },
  /* ---- today ---- */
  myTests(){ const b = this.batch(), id = App.student.id; return this.tassign.filter(a => (a.target_type === 'batch' && a.target_value === b) || (a.target_type === 'student' && same(a.target_value, id))).map(a => ({ a, t:this.tests.find(x => same(x.id, a.test_id)) })).filter(x => x.t && x.t.is_unlocked && (!x.a.due_date || x.a.due_date <= ymd())); },
  dayStats(){
    const t = ymd(), lim = this.setting().rev, words = this.day.map(id => ({ w:this.W.get(id), p:this.prog[id] })).filter(x => x.w);
    const due = this.sched.filter(r => r.due_date <= t), loc = d => d ? ymd(new Date(d)) : '', revs = due.filter(r => r.status !== 'done').sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, lim).concat(due.filter(r => r.status === 'done' && loc(r.completed_at) === t));
    const tasks = this.assigns.filter(a => a.kind === 'task' && (a.batch === '*' || a.batch === this.batch()) && (!a.due_date || a.due_date <= t)).map(a => ({ a, done:this.astat[a.id]?.status === 'done' })).filter(x => !x.done || loc(this.astat[x.a.id]?.completed_at) === t);
    const hit = (r, x) => r.test_id ? same(r.test_id, x.t.id) : r.test_name === x.t.title, tests = this.myTests().map(x => ({ ...x, done:this.results.some(r => hit(r, x)) })).filter(x => !x.done || loc(this.results.find(r => hit(r, x))?.created_at) === t);
    const sents = this.sday.map(id => ({ s:this.S.get(id), done:String(this.sprog[id]?.last_on || '').slice(0, 10) === t })).filter(x => x.s);
    const done = words.filter(x => x.p?.state === 'completed').length + sents.filter(x => x.done).length + revs.filter(r => r.status === 'done').length + tasks.filter(x => x.done).length + tests.filter(x => x.done).length;
    return { words, sents, revs, tasks, tests, done, total:words.length + sents.length + revs.length + tasks.length + tests.length };
  },
  progress(st){ st = st || this.dayStats(); const g = this.grade(this.pts()); App.progress = { pct:st.total ? Math.round(st.done / st.total * 100) : 0, done:st.done, total:st.total, streak:this.streak(), grade:g.name, pts:this.pts(), hearts:this.hearts() }; App.renderStrip(); },
  async refresh(){ if(!this.name() || SP.pending()) return; await this.load(true); await this.buildDay(); this.progress(); },
  async bonus(){ const st = this.dayStats(); if(st.total > 0 && st.done >= st.total){ if(!this.today()?.goal_done) await this.saveDay({ goal_done:true }); await this.award('bonus', 'day_complete', +ymd().replace(/-/g, ''), this.C.pts.day); const k = this.streak(); if(k > 0 && k % 7 === 0) await this.award('bonus', 'streak_7', +ymd().replace(/-/g, ''), this.C.pts.streak7); } this.progress(); },
  /* ---- shared bits ---- */
  notesHtml(){ return this.notices.filter(n => n.batch === '*' || n.batch === this.batch()).map(n => `<div class="notice">${ic('info')}<div><b>${tr({ cancel:'Class cancelled', late:'Class late', holiday:'Holiday', info:'Notice' }[n.kind])}${n.new_time ? ' • ' + n.new_time.slice(0, 5) : ''}</b>${esc(n.message || '')}</div></div>`).join(''); },
  classHtml(){ const c = this.classTopic(); if(!c) return ''; const started = (this.ses || []).length > 0;
    return `<div class="card clsnow"><div class="ph-row"><b>${tr("Today's class")}</b><span class="chip ${started ? 'ok' : 'y'}">${tr(started ? 'Class started' : 'Planned')}</span></div><p style="margin-top:6px"><b>${esc(this.tn(c.t))}</b>${c.s ? ' › ' + esc(this.tn(c.s)) : ''}</p></div>`; },
  item(l, r){ return `<div class="li"><div class="t">${l}</div>${r}</div>`; },
  sec(t, d, n, inner){ return `<div class="sec" data-sec="${t}"><b>${tr(t)}</b>${n ? `<span class="badge ${d === n ? 'b-ok' : 'b-wr'}">${d} / ${n}</span>` : ''}</div><div class="card">${inner || empty('Nothing for today.')}</div>`; },
  doneB(){ return `<span class="badge b-ok">✓ ${tr('Done')}</span>`; },
  /* ---- Home: class, hearts / streak / points, today's tasks, latest score, shortcuts ---- */
  async page(){
    const g = SP.gate(); if(g) return g; await this.load(); await this.buildDay(); const st = this.dayStats(); this.progress(st);
    const gr = this.grade(this.pts()), last = [...this.results].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0], first = String(this.name()).split(/\s+/)[0];
    const when = new Date().toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'short' });
    const row = (ico, T, d, n, go) => `<button class="li tk" onclick="${go}"><span class="ti">${ic(ico)}</span><div class="t"><b>${tr(T)}</b><small>${d} / ${n}</small></div>${d === n ? this.doneB() : `<span class="btn sm f">${tr('Start')}</span>`}</button>`;
    const wd = st.words.filter(x => x.p?.state === 'completed').length, sd = st.sents.filter(x => x.done).length, rd = st.revs.filter(r => r.status === 'done').length;
    const rows = (st.words.length ? row('book', 'Daily Words', wd, st.words.length, "App.open('student','learn')") : '') + (st.sents.length ? row('pen', 'Sentences', sd, st.sents.length, "App.open('student','learn')") : '') + (st.revs.length ? row('refresh', 'Revision', rd, st.revs.length, "App.open('student','learn')") : '') +
      st.tests.map(x => this.item(`<b>${esc(x.t.title)}</b><small>${x.a.due_date ? tr('Due') + ' ' + x.a.due_date : tr('Assigned test')}</small>`, x.done ? this.doneB() : `<button class="btn sm f" onclick="Learn.openTest(${x.t.id})">${tr('Start')}</button>`)).join('') +
      st.tasks.map(({ a, done }) => this.item(`<b>${esc(a.title)}</b><small>${esc(a.instructions || '')} • +${a.points} ${tr('pts')}</small>`, done ? this.doneB() : `<button class="btn sm ok" onclick="Learn.task(${a.id})">${tr('Mark done')}</button>`)).join('');
    return `<div class="thero"><small>${when}</small><h2>${tr('Hello')}, ${esc(first)}</h2><div class="hrow">${this.hb()}<span class="chip">${ic('flame')} ${this.streak()} ${tr('day streak')}</span></div></div>
      <div class="sc"><div class="card">${ic('heart')}<span>${tr('Hearts')}</span><b>${this.hearts()}/${this.C.hearts}</b></div><div class="card">${ic('flame')}<span>${tr('Streak')}</span><b>${this.streak()}</b></div><div class="card">${ic('trophy')}<span>${tr('Points')}</span><b>${this.pts()}</b></div><div class="card">${ic('chart')}<span>${tr('Last score')}</span><b>${last ? Math.round(+last.percentage || 0) + '%' : '--'}</b></div></div>
      ${this.classHtml()}${this.notesHtml()}
      <div class="row-h"><h3>${tr("Today's tasks")}</h3><small class="mut">${st.done} / ${st.total}</small></div><div class="card">${rows || empty('Nothing for today.')}</div>
      <div class="sc sc4"><button class="card" onclick="App.open('student','learn')">${ic('bolt')}<span>${tr('Learn')}</span></button><button class="card" onclick="App.open('student','study')">${ic('book')}<span>${tr('Study')}</span></button><button class="card" onclick="App.open('student','tests')">${ic('quiz')}<span>${tr('Tests')}</span></button><button class="card" onclick="App.open('student','results')">${ic('chart')}<span>${tr('Results')}</span></button></div>`;
  },
  /* ---- Learn: words, sentence builder, revision ---- */
  async learnPage(){
    const g = SP.gate(); if(g) return g; await this.load(); await this.buildDay(); const st = this.dayStats(); this.progress(st); const lock = this.hearts() <= 0;
    const words = st.words.map(({ w, p }) => this.item(`<b>${esc(w.word)}</b> <span class="pron">${esc(w.pron_gu || '')}</span>${p?.fail_count ? `<small>${p.fail_count} ${tr('wrong')}</small>` : ''}`, `<button class="btn sm ic-only" onclick="Learn.say(${w.id})">🔊</button>` + (p?.state === 'completed' ? this.doneB() : `<button class="btn sm f" onclick="Learn.word(${w.id})">${tr('Learn')}</button>`))).join('');
    const sents = st.sents.map(({ s, done }, i) => this.item(`<b>${esc(s.text_gu || ('#' + (i + 1)))}</b><small>${tr('Make the English sentence')}</small>`, done ? this.doneB() : `<button class="btn sm f" onclick="Learn.sentOpen(${s.id})">${tr('Start')}</button>`)).join('');
    const revs = st.revs.map(r => { const late = r.due_date < ymd() && r.status !== 'done'; return this.item(`<b>${tr('Day')}-${r.day_offset}</b> <span class="badge">${esc(this.tn(r.topic_id))}</span><small>${late ? tr('Overdue') + ' • ' : ''}${tr('Due')} ${r.due_date}${r.status === 'failed' ? ' • ' + tr('retry') : ''}</small>`, r.status === 'done' ? this.doneB() : `<button class="btn sm ${r.status === 'failed' ? '' : 'f'}" onclick="Learn.rev(${r.id})">${tr(r.status === 'failed' ? 'Retry' : 'Start')}</button>`); }).join('');
    return `<div class="thero"><small>${tr('Learn')}</small><h2>${tr('Words, sentences and revision')}</h2><div class="hrow">${this.hb()}<span class="chip">${ic('flame')} ${this.streak()} ${tr('day streak')}</span></div>${lock ? `<p class="hnote">${tr('Hearts are over for today')}</p>` : ''}</div>
      ${this.classHtml()}${this.sec('Daily Words', st.words.filter(x => x.p?.state === 'completed').length, st.words.length, words)}${this.sec('Sentences', st.sents.filter(x => x.done).length, st.sents.length, sents)}${this.sec('Revision', st.revs.filter(r => r.status === 'done').length, st.revs.length, revs)}`;
  },
  async openTest(id){ const t = (await DB.get('tests', { f:q => q.eq('id', id), nocache:true }))[0]; if(!t) return toast('Test not found', 'err'); if(t.deadline && Date.now() > new Date(t.deadline).getTime()) return toast('This test is closed', 'warn'); if(!ST.tests.some(x => same(x.id, t.id))) ST.tests.push(t); ST.open(t.id); },
  tn(id){ return this.topics.find(t => same(t.id, id))?.name || 'Topic'; },
  async task(id){ const a = this.assigns.find(x => same(x.id, id)); const row = { assignment_id:id, student_name:this.name(), status:'done', completed_at:new Date().toISOString() }; if(await safe(() => DB.ups('assignment_status', [row], 'assignment_id,student_name'))){ this.astat[id] = row; await this.award('assignment', 'done', id, a.points || 10); toast('Task done +' + (a.points || 10), 'ok'); await this.bonus(); App.render(); } },
  /* ---- listen ---- */
  say(id, slow){ const w = this.W.get(id); if(!w) return; try{ if(w.audio_url && !slow){ new Audio(w.audio_url).play().catch(() => this.tts(w.word)); return; } this.tts(w.word, slow ? .5 : .85); }catch(e){ this.tts(w.word); } },
  tts(t, r = .85){ if(!window.speechSynthesis) return toast('Audio is not available on this device', 'warn'); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-IN'; u.rate = r; speechSynthesis.cancel(); speechSynthesis.speak(u); },
  /* ---- instant feedback (no confirm button): colour the tapped option, show the right answer, move on ---- */
  fb(ok, answer, btn){ const e = $('#lfb'); if(e) e.innerHTML = `<div class="fbar ${ok ? 'ok' : 'bad'}"><b>${ok ? tr('Correct!') : tr('Wrong')}</b>${ok ? '' : `<span>${tr('Correct answer')}: <u>${esc(answer)}</u></span>`}${btn || ''}</div>`; },
  /* ---- word learning: listen, then 3 checks ---- */
  word(id){ const w = this.W.get(id), p = this.prog[id], done = p?.state === 'completed'; if(!w) return;
    Sheet.open(`<div class="wc"><div class="w">${esc(w.word)}</div><div class="snd"><button class="btn sm" onclick="Learn.say(${id})">🔊 ${tr('Normal')}</button><button class="btn sm" onclick="Learn.say(${id},1)">🐢 ${tr('Slow')}</button>${window.Speech ? `<button class="btn sm" onclick="Speech.word(${id})">🎤 ${tr('Speak')}</button>` : ''}</div><div class="pron">${esc(w.pron_gu || '')}</div><div class="m">${esc(w.meaning_gu)}</div>${w.example ? `<div class="mut" style="font-style:italic">${esc(w.example)}</div>` : ''}</div>
      <div style="margin-top:16px">${done ? `<span class="badge b-ok">✓ ${tr('Learned')}</span>` : `<button class="btn f w" onclick="Learn.start(${id})">${tr('Start check')}</button>`}</div>`); },
  kinds(w){ const k = ['spelling', 'meaning', 'pronunciation']; if(w.example && new RegExp('\\b' + String(w.word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(w.example)) k.push('fill_blank'); return k; },
  distract(w, key, n){ const seen = new Set([norm(w[key])]), pool = shuffle(this.words.filter(x => x.topic_id === w.topic_id && x.id !== w.id)).concat(shuffle(this.words.filter(x => x.topic_id !== w.topic_id)).slice(0, 80)), out = []; for(const x of pool){ const v = x[key]; if(!v || seen.has(norm(v))) continue; seen.add(norm(v)); out.push(v); if(out.length >= n) break; } return out; },
  makeQ(w, kind){ const ch = (h, a, l) => ({ kind, type:'choice', html:h, answer:a, options:shuffle([a].concat(l)) });
    if(kind === 'spelling') return { kind, type:'type', answer:w.word, html:`<div class="mut center">${tr('Type the spelling (English)')}</div><div class="big center">${esc(w.meaning_gu)}</div><div class="pron center">${esc(w.pron_gu || '')}</div>` };
    if(kind === 'meaning') return ch(`<div class="mut center">${tr('Choose the correct Gujarati meaning')}</div><div class="big center">${esc(w.word)}</div>`, w.meaning_gu, this.distract(w, 'meaning_gu', 3));
    if(kind === 'fill_blank') return ch(`<div class="mut center">${tr('Fill in the blank')}</div><div class="big center" style="font-size:19px">${esc(w.example.replace(new RegExp('\\b' + String(w.word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'), '_____'))}</div>`, w.word, this.distract(w, 'word', 3));
    return ch(`<div class="mut center">${tr('Which word has this pronunciation?')}</div><div class="big center pron">${esc(w.pron_gu)}</div>`, w.word, this.distract(w, 'word', 3)); },
  start(id){
    if(this.hearts() <= 0) return this.out();
    const w = this.W.get(id), p = this.prog[id] || (this.prog[id] = { student_name:this.name(), word_id:id, state:'learning', passed_checks:[], fail_count:0, first_seen:ymd() }), av = this.kinds(w), need = Math.min(this.C.checks, av.length), have = new Set(p.passed_checks || []);
    if(have.size >= need) return this.finishWord(id); const kind = shuffle(av.filter(k => !have.has(k)))[0]; this.CK = { id, q:this.makeQ(w, kind), lock:false }; const q = this.CK.q;
    Sheet.open(`<div class="lhead"><span>${tr('Check')} ${have.size + 1} / ${need}</span>${this.hb()}<button class="btn sm ic-only" onclick="Learn.say(${id})">🔊</button></div><div id="lq">${q.html}${q.type === 'type' ? `<input id="dx-sp" class="inp" style="text-align:center;font-size:18px;margin-top:10px" autocomplete="off" autocapitalize="none" spellcheck="false" onkeydown="if(event.key==='Enter')Learn.ans($('#dx-sp').value)"><button class="btn f w" style="margin-top:10px" onclick="Learn.ans($('#dx-sp').value)">${tr('Check')}</button>` : q.options.map((o, i) => `<button class="opt" onclick="Learn.pick(${i})">${esc(o)}</button>`).join('')}</div><div id="lfb"></div>`, false); setTimeout(() => $('#dx-sp')?.focus(), 80);
  },
  pick(k){ const C = this.CK; if(!C.q || C.lock) return; const q = C.q; $$('#lq .opt').forEach((b, j) => { b.disabled = true; if(norm(q.options[j]) === norm(q.answer)) b.classList.add('ok'); else if(j === k) b.classList.add('bad'); }); this.ans(q.options[k]); },
  lev1(a, b){ if(a === b) return true; if(Math.abs(a.length - b.length) > 1) return false; let i = 0; while(i < a.length && i < b.length && a[i] === b[i]) i++; return a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i + 1); },
  async ans(v){
    const C = this.CK, { q, id } = C; if(!q || C.lock) return; C.lock = true; const w = this.W.get(id), p = this.prog[id];
    const ok = q.type === 'type' ? (norm(v) === norm(q.answer) || (q.answer.length >= 9 && this.lev1(norm(v), norm(q.answer)))) : norm(v) === norm(q.answer);
    if(q.type === 'type'){ const i = $('#dx-sp'); if(i){ i.disabled = true; i.classList.add(ok ? 'okf' : 'badf'); } }
    safe(() => DB.ins('word_checks', [{ student_name:this.name(), word_id:id, kind:q.kind, passed:ok }]));
    if(ok){ this.fb(true); p.passed_checks = uniq((p.passed_checks || []).concat(q.kind)); const need = Math.min(this.C.checks, this.kinds(w).length), sv = safe(() => DB.ups('word_progress', [p], 'student_name,word_id'));
      setTimeout(async () => { await sv; if(this.CK !== C) return; p.passed_checks.length >= need ? this.finishWord(id) : this.start(id); }, 750); return; }
    p.fail_count = (p.fail_count || 0) + 1; safe(() => DB.ups('word_progress', [p], 'student_name,word_id')); const h = await this.lose();
    this.fb(false, q.answer, h > 0 ? `<button class="btn f" onclick="Learn.start(${id})">${tr('Try again')}</button>` : `<button class="btn f" onclick="Learn.out()">${tr('Continue')}</button>`);
    $('#sheet .lhead .hrts')?.replaceWith(Object.assign(document.createElement('span'), { innerHTML:this.hb() }).firstChild);
  },
  async finishWord(id){ const p = this.prog[id]; p.state = 'completed'; p.completed_at = new Date().toISOString(); await safe(() => DB.ups('word_progress', [p], 'student_name,word_id')); const got = await this.award('word', 'learn', id, this.C.pts.word);
    Sheet.open(`<div class="center"><div class="big">🎉</div><p class="big" style="font-size:18px">${tr('Word learned!')}</p>${got ? `<p class="mut">+${this.C.pts.word} ${tr('points')}</p>` : ''}</div><button class="btn f w" onclick="Sheet.close();App.render()">${tr('Continue')}</button>`, false); await this.bonus(); },
  /* ---- sentence builder: tap the words in order, the sentence builds on the line; checks itself when the line is full ---- */
  sentOpen(id){
    if(this.hearts() <= 0) return this.out(); const s = this.S.get(id); if(!s) return;
    const toks = s.text_en.trim().split(/\s+/), extra = String(s.extra_words || '').split(',').map(x => x.trim()).filter(Boolean);
    this.SB = { id, toks, ans:[], bank:shuffle(toks.concat(extra).map((w, i) => ({ w, i }))), lock:false };
    Sheet.open(`<div class="lhead"><span>${tr('Make the English sentence')}</span>${this.hb()}</div><div class="big center sb-q">${esc(s.text_gu || s.text_en)}</div><div class="sb-line" id="sb-ans"></div><div class="sb-bank" id="sb-bank"></div><div id="lfb"></div>`, false); this.sbPaint();
  },
  sbPaint(){ const B = this.SB, used = new Set(B.ans.map(a => a.i));
    $('#sb-ans').innerHTML = B.toks.map((_, k) => B.ans[k] ? `<button class="tile" onclick="Learn.sbBack(${k})">${esc(B.ans[k].w)}</button>` : '<span class="slot"></span>').join('');
    $('#sb-bank').innerHTML = B.bank.map(b => used.has(b.i) ? `<span class="tile ghost">${esc(b.w)}</span>` : `<button class="tile" onclick="Learn.sbTap(${b.i})">${esc(b.w)}</button>`).join(''); },
  sbTap(i){ const B = this.SB; if(B.lock || B.ans.length >= B.toks.length) return; const b = B.bank.find(x => x.i === i); if(!b || B.ans.some(a => a.i === i)) return; B.ans.push(b); this.sbPaint(); if(B.ans.length === B.toks.length) this.sbCheck(); },
  sbBack(k){ const B = this.SB; if(B.lock) return; B.ans.splice(k, 1); this.sbPaint(); },
  struct(s){ const parts = String(s.parts || '').split('|').map(x => x.split('=')).filter(x => x[0] && x[1]); if(!parts.length) return '';
    const hue = { subject:210, verb:150, object:30, place:280, time:340 };
    return `<div class="sb-st">${parts.map(([a, b]) => { const h = hue[norm(b)] ?? (Math.abs([...b].reduce((x, c) => x + c.charCodeAt(0), 0)) % 360); return `<span class="sp" style="--h:${h}"><b>${esc(a.trim())}</b><i>${esc(b.trim())}</i></span>`; }).join('')}</div>${s.note ? `<p class="mut center">${esc(s.note)}</p>` : ''}`; },
  async sbCheck(){
    const B = this.SB, s = this.S.get(B.id); B.lock = true; const f = x => norm(x).replace(/[.,!?;:]+$/, ''), ok = B.ans.map(a => f(a.w)).join(' ') === B.toks.map(f).join(' ');
    $$('#sb-ans .tile').forEach(b => b.classList.add(ok ? 'ok' : 'bad')); const pr = this.sprog[B.id] || (this.sprog[B.id] = { student_name:this.name(), sentence_id:B.id, student_id:App.student.id || null, correct:0, wrong:0, last_on:null });
    if(ok){ pr.correct++; pr.last_on = ymd(); safe(() => DB.ups('sentence_progress', [pr], 'student_name,sentence_id')); await this.award('sentence', 'done', B.id, this.C.pts.sent);
      const left = this.sday.filter(id => String(this.sprog[id]?.last_on || '').slice(0, 10) !== ymd());
      $('#lfb').innerHTML = `<div class="fbar ok"><b>${tr('Correct!')}</b>${this.struct(s)}<button class="btn f w" onclick="${left.length ? `Learn.sentOpen(${left[0]})` : 'Learn.sentEnd()'}">${tr(left.length ? 'Next sentence' : 'Finish')}</button></div>`; await this.bonus(); return; }
    pr.wrong++; safe(() => DB.ups('sentence_progress', [pr], 'student_name,sentence_id')); const h = await this.lose();
    $('#lfb').innerHTML = `<div class="fbar bad"><b>${tr('Wrong')}</b><span>${tr('Correct answer')}: <u>${esc(s.text_en)}</u></span>${this.struct(s)}<button class="btn f w" onclick="${h > 0 ? `Learn.sentOpen(${B.id})` : 'Learn.out()'}">${tr(h > 0 ? 'Try again' : 'Continue')}</button></div>`;
  },
  sentEnd(){ Sheet.open(`<div class="center"><div class="big">🎉</div><p class="big" style="font-size:18px">${tr('All sentences done!')}</p></div><button class="btn f w" onclick="Sheet.close();App.render()">${tr('Continue')}</button>`, false); },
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
  rq(){ const { qs, i, s } = this.RV, q = qs[i]; Sheet.open(`<div class="lhead"><span>${tr('Day')}-${s.day_offset} • ${esc(this.tn(s.topic_id))}</span><span>${i + 1} / ${qs.length}</span></div><div class="big" style="font-size:17px;margin:10px 0">${esc(q.q)}</div><div id="rv-o">${q.opts.map((o, k) => `<button class="opt" onclick="Learn.rpick(${k})">${esc(o.t)}</button>`).join('')}</div><div id="lfb"></div>`, false); },
  rpick(k){ const R = this.RV; if(R.lock) return; R.lock = true; const q = R.qs[R.i], ok = q.opts[k].ok; if(ok) R.ok++; if(q.id > 0) R.ids.push(q.id);
    $$('#rv-o .opt').forEach((b, j) => { b.disabled = true; if(q.opts[j].ok) b.classList.add('ok'); else if(j === k) b.classList.add('bad'); });
    const last = R.i + 1 >= R.qs.length, nx = `<button class="btn f" onclick="Learn.rnext()">${tr(last ? 'Finish' : 'Next')}</button>`;
    if(ok && !q.exp){ this.fb(true); setTimeout(() => this.RV === R && R.lock && this.rnext(), 700); } else this.fb(ok, q.opts.find(o => o.ok).t, (q.exp ? `<small>${esc(q.exp)}</small>` : '') + nx); },
  async rnext(){
    const R = this.RV; if(!R.lock) return; R.lock = false; if(++R.i < R.qs.length) return this.rq(); const total = R.qs.length, acc = Math.round(R.ok / total * 1000) / 10, pass = acc >= this.C.passPct, s = R.s;
    await safe(async () => { await DB.ins('revision_attempts', [{ student_name:this.name(), schedule_id:s.id, topic_id:s.topic_id, question_ids:R.ids, correct:R.ok, total, accuracy:acc, started_at:R.t0, finished_at:new Date().toISOString() }]); await DB.upd('revision_schedule', { status:pass ? 'done' : 'failed', completed_at:new Date().toISOString() }, 'id', s.id); });
    s.status = pass ? 'done' : 'failed'; s.completed_at = new Date().toISOString(); let pts = 0; if(pass){ if(await this.award('revision', 'done', s.id, this.C.pts.rev)) pts += this.C.pts.rev; if(R.ok === total && await this.award('bonus', 'perfect_revision', s.id, this.C.pts.perfect)) pts += this.C.pts.perfect; }
    LS.set('dx_seen_' + this.name(), uniq(LS.get('dx_seen_' + this.name(), []).concat(R.ids)).slice(-2000));
    Sheet.open(`<div class="center"><div class="big">${pass ? '🎯' : '📚'}</div><p class="big" style="font-size:18px">${R.ok} / ${total} ${tr('correct')} (${acc}%)</p><p class="mut">${pass ? tr('Revision complete') + (pts ? ' • +' + pts + ' ' + tr('points') : '') : tr('You need {p}% to pass. Please try again.', { p:this.C.passPct })}</p></div><button class="btn f w" onclick="Sheet.close();App.render()">${tr('Close')}</button>`, false); await this.bonus();
  }
};
App.reg('student', 'daily', () => Learn.page());
App.reg('student', 'learn', () => Learn.learnPage());