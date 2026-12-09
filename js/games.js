/* games.js - Phase 5: word games. Needs sql/013_games.sql.
   Kinds: gap (pick the missing word), meaning (English word -> Gujarati meaning), listen (hear the word, pick it; 3 replays).
   GM  = student side + the game engine used by both sides:  solo (race against the system)  or a ROOM the teacher starts.
   GT  = teacher side: create a room (topic, game type, students, end rule), start it, watch it live, end it.
   Room rules: the server (013_games.sql) keeps the clock, freezes every score when the time is over and ends the room when the first 3 players are perfect. */
const GM = {
  KINDS:[['gap', 'Fill in the gap', 'pen'], ['meaning', 'Gujarati meaning', 'book'], ['listen', 'Listen & pick', 'bolt']],
  END:{ time:'Time is over', first3:'The first 3 students finished perfectly', all:'Everyone finished', teacher:'The teacher ended the game' },
  f:{ kind:'gap', topic:'', sub:'', n:10 }, _d:null, _at:0, R:null, P:null, inv:[], _seen:{}, _tk:null,
  kn(k){ return t((this.KINDS.find(x => x[0] === k) || [])[1] || k); },
  me(){ return (this.R?.pl || []).find(p => same(p.student_id, App.student.id)); },

  /* ---------- data + question builder (pure: used by solo and by the teacher's room) ---------- */
  async data(force){
    if(!force && this._d && Date.now() - this._at < 60000) return this._d;
    const [tp, words, sents] = await Promise.all([DB.get('word_topics', { order:'id', limit:5000 }), Learn.syncWords(), DB.page('sentences', { key:'gm_sent' })]);
    this._d = { tp, words:words.filter(w => w.active !== false && String(w.word || '').trim()), sents:sents.filter(s => s.active !== false) }; this._at = Date.now(); return this._d;
  },
  topicOpts(d, sel){ return `<option value="">${tr('Select chapter')}</option>` + d.tp.filter(x => !x.parent_id).map(r => { const n = d.words.filter(w => same(w.topic_id, r.id)).length; return n ? `<option value="${r.id}" ${same(r.id, sel) ? 'selected' : ''}>${esc(r.name)} (${n})</option>` : ''; }).join(''); },
  subOpts(d, topic, sel){ return `<option value="">${tr('All topics')}</option>` + d.tp.filter(x => topic && same(x.parent_id, topic)).map(c => { const n = d.words.filter(w => same(w.sub_topic_id, c.id)).length; return n ? `<option value="${c.id}" ${same(c.id, sel) ? 'selected' : ''}>${esc(c.name)} (${n})</option>` : ''; }).join(''); },
  lack(k){ return k === 'gap' ? 'Not enough example sentences with words of this chapter (need at least 3).' : k === 'meaning' ? 'Need at least 3 words with a Gujarati meaning in this chapter.' : 'Need at least 3 words in this chapter.'; },
  build(kind, d, topic, sub, n){
    const m = x => same(x.topic_id, topic) && (!sub || same(x.sub_topic_id, sub)), pool = d.words.filter(m), qs = [];
    const dis = (w, key) => { const seen = new Set([norm(w[key])]), out = []; for(const x of [...shuffle(pool), ...shuffle(d.words)]){ const v = String(x[key] || '').trim(); if(!v || seen.has(norm(v))) continue; seen.add(norm(v)); out.push(v); if(out.length === 2) break; } return out; };
    const mk = (w, k, q, key, extra = {}) => { const dd = dis(w, key); if(dd.length < 2) return null; const right = String(w[key]).trim(), opts = shuffle([right, ...dd]); return { k, q, opts, a: opts.findIndex(x => String(x).trim() === String(right).trim()), wid:w.id, word:w.word, audio:w.audio_url || '', ...extra }; };
    if(kind === 'meaning') shuffle(pool.filter(w => String(w.meaning_gu || '').trim())).forEach(w => { const q = mk(w, 'meaning', w.word, 'meaning_gu', { hint:w.pron_gu || '' }); if(q) qs.push(q); });
    if(kind === 'listen') shuffle(pool).forEach(w => { const q = mk(w, 'listen', '', 'word'); if(q) qs.push(q); });
    if(kind === 'gap'){
      const src = [...d.sents.filter(m).map(s => ({ text:s.text_en, gu:s.text_gu || '' })), ...pool.filter(w => w.example).map(w => ({ text:w.example, gu:'' }))], seen = new Set(), used = new Set();
      const re = w => new RegExp('(^|[^A-Za-z])(' + String(w.word).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![A-Za-z])', 'i');
      shuffle(src).forEach(s => {
        const text = String(s.text || '').trim(), key = norm(text); if(!text || seen.has(key)) return; seen.add(key);
        const hit = shuffle(pool).find(w => !used.has(w.id) && re(w).test(text)); if(!hit) return;
        const q = mk(hit, 'gap', text.replace(re(hit), '$1_____'), 'word', { hint:s.gu }); if(q){ qs.push(q); used.add(hit.id); }
      });
    }
    return qs.slice(0, n);
  },
  play(q){ try{ if(q.audio){ new Audio(q.audio).play().catch(() => Learn.tts(q.word, .8)); } else Learn.tts(q.word, .8); }catch(e){ Learn.tts(q.word, .8); } },

  /* ---------- the question screen (same for solo and room) ---------- */
  ovOpen(title){
    let o = $('#gmov'); if(!o){ o = document.createElement('div'); o.id = 'gmov'; o.className = 'ov gmov'; document.body.appendChild(o); }
    o.innerHTML = `<div class="ovt"><b>${esc(title)}</b><span class="badge" id="gm-tm"></span><button class="btn sm" onclick="GM.exit()">${tr('Exit')}</button></div><div class="in" id="gm-in"></div>`; document.body.style.overflow = 'hidden';
  },
  ovClose(){ $('#gmov')?.remove(); document.body.style.overflow = ''; clearInterval(this._tk); this._tk = null; this.roomStop(); this.P = null; },
  async exit(){
    const P = this.P, live = P && P.i < P.qs.length && (P.mode === 'solo' || this.R?.g?.status === 'live');
    if(live && !(await dlg(P.mode === 'solo' ? 'Leave this game? Your score will be lost.' : 'Leave the room? You can join again while it is live.', [{ t:'Stay', v:false }, { t:'Leave', v:true, c:'f' }]))) return;
    this.ovClose(); App.render();
  },
  qdraw(){
    const P = this.P, q = P.qs[P.i], n = P.qs.length; P.rep = 3; P.locked = false;
    const body = q.k === 'gap' ? `<div class="gm-q">${esc(q.q).replace('_____', '<span class="gm-bl">_____</span>')}</div>${q.hint ? `<p class="mut gm-h">${esc(q.hint)}</p>` : ''}`
      : q.k === 'meaning' ? `<div class="gm-q"><b>${esc(q.q)}</b>${q.hint ? ` <span class="pron">${esc(q.hint)}</span>` : ''} <button class="btn sm ic-only" onclick="GM.say()">🔊</button></div><p class="mut gm-h">${tr('What is the Gujarati meaning?')}</p>`
      : `<div class="gm-q"><button class="btn f gm-ls" id="gm-ls" onclick="GM.say()"></button></div><p class="mut gm-h">${tr('Which word did you hear?')}</p>`;
    $('#gm-in').innerHTML = `<div class="card gm-card"><div class="gm-top"><span class="badge">Q ${P.i + 1} / ${n}</span><div class="gm-bar"><i style="width:${Math.round(P.i / n * 100)}%"></i></div><span class="badge b-ok">${P.correct} ✓</span></div>${body}
      <div class="gm-opts">${q.opts.map((o, i) => `<button class="gm-opt" data-i="${i}" onclick="GM.pick(${i})">${esc(o)}</button>`).join('')}</div></div><div id="gm-side"></div>`;
    if(q.k === 'listen'){ this.lsBtn(); this.play(q); }
    this.side();
  },
  lsBtn(){ const b = $('#gm-ls'), P = this.P; if(b && P){ b.textContent = `🔊 ${t('Listen')} (${P.rep} ${t('left')})`; b.disabled = P.rep <= 0; } },
  say(){ const P = this.P, q = P && P.qs[P.i]; if(!q) return; if(q.k === 'listen'){ if(P.rep <= 0) return; P.rep--; this.lsBtn(); } this.play(q); },
  pick(i){
    const P = this.P; if(!P || P.locked) return; P.locked = true; const q = P.qs[P.i], ok = i === q.a;
    if(ok) P.correct++; else P.wrong++; P.log.push(ok);
    $$('#gm-in .gm-opt').forEach(b => { const k = +b.dataset.i; b.disabled = true; if(k === q.a) b.classList.add('ok'); else if(k === i) b.classList.add('bad'); });
    P.i++; if(P.mode === 'room') this.syncUp();
    setTimeout(() => { if(this.P !== P) return; if(P.i >= P.qs.length) this.done(); else this.qdraw(); }, ok ? 650 : 1300);
  },

  /* ---------- solo: race against the system ---------- */
  async soloStart(){
    const f = this.f; if(!f.topic) return toast('Select a chapter', 'warn');
    const qs = this.build(f.kind, await this.data(), f.topic, f.sub, f.n); if(qs.length < 3) return toast(this.lack(f.kind), 'err');
    let at = 0; const bot = { cum:[], res:[] }; qs.forEach(() => { at += 4 + Math.random() * 4; bot.cum.push(at); bot.res.push(Math.random() < .7); });
    this.P = { mode:'solo', kind:f.kind, qs, i:0, correct:0, wrong:0, log:[], bot, t0:Date.now() };
    this.ovOpen(this.kn(f.kind)); this.qdraw(); this.tick(); this._tk = setInterval(() => this.tick(), 500);
  },
  botAt(P){ const s = (Date.now() - P.t0) / 1000, n = P.bot.cum.filter(c => c <= s).length; return { n, ok:P.bot.res.slice(0, n).filter(Boolean).length }; },
  done(){
    const P = this.P; if(P.mode === 'room'){ this.rdraw(); return; }
    clearInterval(this._tk); const bot = this.botAt(P), you = P.correct * 10, bs = bot.ok * 10, win = you > bs || (you === bs && bot.n < P.qs.length), draw = you === bs && !win;
    const pts = Math.min(P.correct, 5); if(pts > 0) Learn.award('game', 'solo-' + P.kind, +ymd().replace(/-/g, ''), pts);
    $('#gm-in').innerHTML = `<div class="card gm-res"><div class="gm-big">${win ? '🏆' : draw ? '🤝' : '💪'}</div><h2>${tr(win ? 'You win!' : draw ? 'It is a draw' : 'The system won this time')}</h2>
      <div class="gm-two"><div><small>${tr('You')}</small><b>${P.correct} / ${P.qs.length}</b></div><div><small>${tr('System')}</small><b>${bot.ok} / ${P.qs.length}</b></div></div>
      <p class="mut">${pts > 0 ? '+' + pts + ' ' + tr('points today') + ' • ' : ''}${tr('Wrong')}: ${P.wrong}</p><div class="row-btns"><button class="btn" onclick="GM.ovClose();App.render()">${tr('Close')}</button><button class="btn f" onclick="GM.ovClose();GM.soloStart()">${tr('Play again')}</button></div></div>`;
    $('#gm-tm').textContent = '';
  },

  /* ---------- the small panel under the question: system race (solo) or live ranking (room) ---------- */
  rank(pl){ return [...pl].sort((a, b) => b.score - a.score || String(a.last_at || '9').localeCompare(String(b.last_at || '9')) || String(a.student_name).localeCompare(String(b.student_name))); },
  lb(pl, qn, max){
    const r = this.rank(pl), meId = App.student.id; let show = r.slice(0, max); const mi = r.findIndex(p => same(p.student_id, meId)); if(mi >= max) show = [...show, r[mi]];
    return show.map(p => `<div class="gm-row ${same(p.student_id, meId) ? 'me' : ''}"><span class="rk">${r.indexOf(p) + 1}</span><span class="nm">${esc(p.student_name)}</span><div class="gm-bar"><i style="width:${Math.round(p.answered / qn * 100)}%"></i></div><b>${p.score}</b></div>`).join('');
  },
  side(){
    const el = $('#gm-side'), P = this.P; if(!el) return;
    if(this.R){ const R = this.R; el.innerHTML = R.pl.length ? `<div class="card"><b>${tr('Live ranking')}</b><div class="gm-lb">${this.lb(R.pl, R.g.qn, 5)}</div></div>` : ''; }
    else if(P && P.mode === 'solo'){ const b = this.botAt(P), n = P.qs.length; el.innerHTML = `<div class="card gm-race"><div class="gm-row me"><span class="nm">${tr('You')}</span><div class="gm-bar"><i style="width:${Math.round(P.i / n * 100)}%"></i></div><b>${P.i}/${n}</b></div><div class="gm-row"><span class="nm">🤖 ${tr('System')}</span><div class="gm-bar bot"><i style="width:${Math.round(b.n / n * 100)}%"></i></div><b>${b.n}/${n}</b></div></div>`; }
  },
  tick(){
    const P = this.P, R = this.R, tm = $('#gm-tm'); this._n = (this._n || 0) + 1;
    if(R && R.g){
      if(R.g.status === 'live' && R.g.ends_at){ const left = Math.max(0, Math.round((new Date(R.g.ends_at).getTime() - Date.now() - R.off) / 1000)); if(tm) tm.textContent = '⏱ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); if(left <= 0 && !R.endCalled){ R.endCalled = true; DB.rpc('game_end', { p_game:R.id }).catch(() => {}).then(() => this.roomTick()); } }
      else if(tm) tm.textContent = '';
      if(this._n % 4 === 0) this.roomTick();
    }else if(P && P.mode === 'solo'){ if(tm) tm.textContent = '⏱ ' + Math.floor((Date.now() - P.t0) / 1000) + 's'; this.side(); }
  },

  /* ---------- ROOM (student side) ---------- */
  async roomOpen(id){
    this.roomStop(); const R = this.R = { id, g:null, pl:[], off:0, screen:'', busy:false, endCalled:false };
    this.ovOpen(t('Game')); $('#gm-in').innerHTML = `<p class="mut" style="text-align:center">${tr('Loading')}…</p>`;
    try{ const a = Date.now(), s = await DB.rpc('game_now'), b = Date.now(); R.off = new Date(s).getTime() - (a + b) / 2; }catch(e){ R.off = 0; }
    try{ R.ch = Cloud.sb.channel('gm' + id).on('postgres_changes', { event:'*', schema:'public', table:'game_players', filter:'game_id=eq.' + id }, () => this.roomTick()).on('postgres_changes', { event:'*', schema:'public', table:'games', filter:'id=eq.' + id }, () => this.roomTick()).subscribe(); }catch(e){}
    clearInterval(this._tk); this._tk = setInterval(() => this.tick(), 500); await this.roomTick();
  },
  roomStop(){ const R = this.R; if(!R) return; try{ if(R.ch) Cloud.sb.removeChannel(R.ch); }catch(e){} this.R = null; },
  async roomTick(){
    const R = this.R; if(!R || R.busy) return; R.busy = true;
    try{
      const [g, pl] = await Promise.all([DB.get('games', { f:q => q.eq('id', R.id), nocache:true, limit:1 }), DB.get('game_players', { f:q => q.eq('game_id', R.id), nocache:true, limit:500 })]);
      if(this.R !== R) return; if(!g[0]){ $('#gm-in').innerHTML = `<div class="card">${empty('This game is not available.')}</div>`; return; }
      R.g = g[0]; R.pl = pl; await this.syncUp(); if(this.R === R) this.rdraw();
    }finally{ R.busy = false; }
  },
  /* push my answers to the server one question at a time (the server accepts only +1 per update and only while the room is live) */
  async syncUp(){
    const R = this.R, P = this.P; if(!R || !P || P.mode !== 'room' || R.up) return; R.up = true;
    try{
      let me = this.me(); while(me && me.answered < P.i && R.g.status === 'live'){
        const k = me.answered + 1, c = P.log.slice(0, k).filter(Boolean).length;
        const { data, error } = await Cloud.sb.from('game_players').update({ answered:k, correct:c }).eq('game_id', R.id).eq('student_id', App.student.id).select(); if(error) break;
        const row = data && data[0]; if(!row || row.answered !== k) break; Object.assign(me, row);
      }
    }catch(e){} finally{ if(this.R === R) R.up = false; }
  },
  rdraw(){
    const R = this.R, g = R.g, me = this.me(), P = this.P; if(!g) return;
    if(!me){ $('#gm-in').innerHTML = `<div class="card">${empty('You are not in this game.')}</div>`; return; }
    if(g.status === 'ended'){ if(R.screen !== 'end') this.rend(); return; }
    if(g.status === 'waiting'){ R.screen = 'wait'; $('#gm-in').innerHTML = `<div class="card gm-res"><div class="gm-big">⏳</div><h2>${esc(g.title || tr('Game'))}</h2><p>${tr('Waiting for the teacher to start…')}</p><p class="mut">${R.pl.length} ${tr('students are in this game')}</p></div>`; return; }
    if(me.answered >= g.qn || (P && P.i >= g.qn)){
      if(R.screen !== 'fin'){ R.screen = 'fin'; $('#gm-in').innerHTML = `<div class="card gm-res"><div class="gm-big">✅</div><h2>${tr('You finished!')}</h2><p class="mut">${tr('Waiting for the others…')}</p></div><div id="gm-side"></div>`; }
      this.side(); return;
    }
    if(R.screen !== 'play'){
      R.screen = 'play'; this.P = { mode:'room', kind:g.kind, qs:g.questions, i:me.answered, correct:me.correct, wrong:me.wrong, log:[...Array(me.correct).fill(true), ...Array(me.wrong).fill(false)], t0:Date.now() };
      this.qdraw();
    }else this.side();
  },
  rend(){
    const R = this.R, g = R.g, me = this.me(); R.screen = 'end'; const r = this.rank(R.pl), pos = r.findIndex(p => same(p.student_id, me.student_id)) + 1;
    const bonus = pos === 1 ? 5 : pos === 2 ? 3 : pos === 3 ? 2 : 0, pts = Math.min(me.correct, 10) + (me.score > 0 ? bonus : 0);
    if(pts > 0) Learn.award('game', 'room', R.id, pts);
    $('#gm-in').innerHTML = `<div class="card gm-res"><div class="gm-big">${pos === 1 ? '🥇' : pos === 2 ? '🥈' : pos === 3 ? '🥉' : '🎯'}</div><h2>${tr('Rank')} ${pos} / ${r.length}</h2><p class="mut">${tr(this.END[g.end_reason] || 'Game over')}</p>
      <div class="gm-two"><div><small>${tr('Score')}</small><b>${me.score}</b></div><div><small>${tr('Correct')}</small><b>${me.correct} / ${g.qn}</b></div><div><small>${tr('Reached')}</small><b>Q ${me.answered} / ${g.qn}</b></div></div>
      <p class="mut">${pts > 0 ? '+' + pts + ' ' + tr('points') : ''}</p></div>
      <div class="card"><b>${tr('Final ranking')}</b><div class="gm-lb">${this.lb(R.pl, g.qn, 50)}</div></div><button class="btn f w" onclick="GM.ovClose();App.render()">${tr('Close')}</button>`;
    $('#gm-tm').textContent = ''; clearInterval(this._tk); this._tk = null; try{ if(R.ch) Cloud.sb.removeChannel(R.ch); }catch(e){}
  },

  /* ---------- student: my rooms (join / results) ---------- */
  async mine(){
    if(!Cloud.sb || !App.student.id) return { active:[], recent:[] };
    const gp = await DB.get('game_players', { f:q => q.eq('student_id', App.student.id), nocache:true, order:'joined_at', asc:false, limit:20 }), ids = gp.map(x => x.game_id); if(!ids.length) return { active:[], recent:[] };
    const gs = await DB.get('games', { f:q => q.in('id', ids), nocache:true, cols:'id,title,kind,topic_name,status,qn,created_at,end_reason', order:'created_at', asc:false, limit:20 });
    return { active:gs.filter(g => g.status !== 'ended'), recent:gs.filter(g => g.status === 'ended').slice(0, 5) };
  },
  invHtml(m){
    const row = (g, live) => `<div class="li"><div class="t"><b>${esc(g.title || this.kn(g.kind))}</b><small>${esc(g.topic_name || '')} • ${g.qn} ${tr('questions')} • ${fmtShort(g.created_at)}</small></div>${live ? `<span class="badge ${g.status === 'live' ? 'b-ok' : 'b-wr'}">${tr(g.status === 'live' ? 'LIVE' : 'Waiting')}</span>` : ''}<button class="btn sm ${live ? 'f' : ''}" onclick="GM.roomOpen(${g.id})">${tr(live ? 'Join' : 'Result')}</button></div>`;
    return (m.active.length ? `<div class="card gm-inv"><b>${tr('Your teacher started a game')}</b>${m.active.map(g => row(g, true)).join('')}</div>` : '') + (m.recent.length ? `<div class="card"><b>${tr('Recent games')}</b>${m.recent.map(g => row(g, false)).join('')}</div>` : '');
  },
  async watch(){
    if(App.role !== 'student' || !App.student.authed || this.R || this.P) return;
    const m = await this.mine(); this.inv = m.active;
    m.active.filter(g => g.status === 'live' && !this._seen[g.id]).forEach(g => { this._seen[g.id] = 1; toast('Your teacher started a game. Open Learn > Games.', 'info'); });
    const box = $('#gm-inv'); if(box && App.role === 'student' && App.tab.student === 'games') box.innerHTML = this.invHtml(m);
  },
  set(k, v){ this.f[k] = v; if(k === 'topic') this.f.sub = ''; App.render(); },
  card(){ return `<div class="card gmc"><div class="ph-row"><div><b>${tr('Games')}</b><p class="mut" style="margin:2px 0 0">${tr('Fill in the gap, Gujarati meaning, Listen & pick')}</p></div><button class="btn f sm" onclick="App.open('student','games')">${ic('bolt', 's')}${tr('Play')}${this.inv.length ? ' •' : ''}</button></div></div>`; },
  async page(){
    const g = SP.gate(); if(g) return g; const f = this.f, d = await this.data(), m = await this.mine(); this.inv = m.active;
    const miss = DB.err.games || DB.err.game_players ? `<div class="card ph">${ic('info')}<p>${/permission denied/i.test(DB.err.games || DB.err.game_players) ? esc(dbHint(DB.err.games || DB.err.game_players)) : tr('Games are not set up yet. Ask the teacher to run 013_games.sql.')}</p></div>` : '';
    return head(t('Games'), t('Play, learn and earn points')) + miss + `<div id="gm-inv">${this.invHtml(m)}</div>
      <div class="card"><b>${tr('Play alone against the system')}</b>
        <div class="gm-kinds">${this.KINDS.map(([k, l, i]) => `<button class="gm-kind ${f.kind === k ? 'on' : ''}" onclick="GM.set('kind','${k}')">${ic(i)}<span>${tr(l)}</span></button>`).join('')}</div>
        <div class="gridf"><label class="fld"><span>${tr('Chapter')}</span><select onchange="GM.set('topic',this.value)">${this.topicOpts(d, f.topic)}</select></label>
          <label class="fld"><span>${tr('Topic')}</span><select onchange="GM.set('sub',this.value)">${this.subOpts(d, f.topic, f.sub)}</select></label>
          <label class="fld"><span>${tr('Questions')}</span><select onchange="GM.f.n=+this.value">${opts([5, 10, 15], f.n)}</select></label></div>
        <button class="btn f w" style="margin-top:12px" onclick="GM.soloStart()">${tr('Start')}</button></div>`;
  }
};
setInterval(() => { try{ GM.watch(); }catch(e){} }, 8000);
App.reg('student', 'games', () => GM.page());

/* ---------------------------------------------------------------- TEACHER ---------------------------------------------------------------- */
const GT = {
  f:{ kind:'gap', topic:'', sub:'', n:10, mode:'time', min:3, title:'', batch:'', q:'' }, sel:new Set(), stu:[], cur:null, _pt:null, off:0, _n:0,
  set(k, v){ this.f[k] = v; if(k === 'topic') this.f.sub = ''; App.render(); },
  async page(){
    if(this.cur) return this.view();
    const f = this.f, d = await GM.data(); this.stu = await DB.get('students', { f:q => q.eq('approved', true).is('deleted_at', null), order:'name', limit:2000, key:'gm_stu' });
    const gs = await DB.get('games', { nocache:true, cols:'id,title,kind,topic_name,status,qn,end_mode,time_limit_sec,created_at', order:'created_at', asc:false, limit:15 });
    const cnt = {}; if(gs.length) (await DB.get('game_players', { f:q => q.in('game_id', gs.map(x => x.id)), nocache:true, cols:'game_id', limit:3000 })).forEach(p => cnt[p.game_id] = (cnt[p.game_id] || 0) + 1);
    const miss = DB.err.games ? `<div class="card ph">${ic('info')}<p>${/permission denied/i.test(DB.err.games) ? esc(dbHint(DB.err.games)) : tr('Games are not set up yet. Run sql/013_games.sql in Supabase.')}</p></div>` : '', batches = uniq(this.stu.map(s => s.batch || 'General'));
    return head(t('Games'), t('Create a room, start it and watch every student live')) + miss + `<div class="card"><b>${tr('New game room')}</b>
      <div class="gm-kinds">${GM.KINDS.map(([k, l, i]) => `<button class="gm-kind ${f.kind === k ? 'on' : ''}" onclick="GT.set('kind','${k}')">${ic(i)}<span>${tr(l)}</span></button>`).join('')}</div>
      <div class="gridf"><label class="fld"><span>${tr('Chapter')}</span><select onchange="GT.set('topic',this.value)">${GM.topicOpts(d, f.topic)}</select></label>
        <label class="fld"><span>${tr('Topic')}</span><select onchange="GT.set('sub',this.value)">${GM.subOpts(d, f.topic, f.sub)}</select></label>
        <label class="fld"><span>${tr('Questions')}</span><select onchange="GT.f.n=+this.value">${opts([5, 10, 15, 20], f.n)}</select></label>
        <label class="fld"><span>${tr('Game ends')}</span><select onchange="GT.set('mode',this.value)">${opts([['time', t('After a time limit')], ['first3', t('When the first 3 students are perfect')]], f.mode)}</select></label>
        ${f.mode === 'time' ? `<label class="fld"><span>${tr('Time limit (minutes)')}</span><select onchange="GT.f.min=+this.value">${opts([1, 2, 3, 5, 10, 15], f.min)}</select></label>` : ''}
        <label class="fld wide"><span>${tr('Title (optional)')}</span><input value="${esc(f.title)}" oninput="GT.f.title=this.value" placeholder="${tr('Example: Friday word race')}"></label></div>
      <div class="gm-pick"><div class="ph-row"><b>${tr('Students')} <span class="badge" id="gt-n">${this.sel.size}</span></b><div class="bar-row"><button class="btn sm" onclick="GT.all()">${tr('Select all shown')}</button><button class="btn sm" onclick="GT.clear()">${tr('Clear')}</button></div></div>
        <div class="gridf"><label class="fld"><span>${tr('Batch')}</span><select onchange="GT.f.batch=this.value;GT.paint()">${opts([['', t('All batches')], ...batches], f.batch)}</select></label>
          <label class="fld"><span>${tr('Search')}</span><input value="${esc(f.q)}" oninput="GT.f.q=this.value;GT.paint()"></label></div><div class="gm-sl" id="gt-sl">${this.slist()}</div></div>
      <button class="btn f w" style="margin-top:12px" onclick="GT.create()">${tr('Create room')}</button></div>
      <div class="card"><b>${tr('Recent rooms')}</b>${gs.map(g => `<div class="li"><div class="t"><b>${esc(g.title || GM.kn(g.kind))}</b><small>${esc(g.topic_name || '')} • ${cnt[g.id] || 0} ${tr('students')} • ${fmtDate(g.created_at)}</small></div><span class="badge ${g.status === 'live' ? 'b-ok' : g.status === 'waiting' ? 'b-wr' : ''}">${tr(g.status === 'live' ? 'LIVE' : g.status === 'waiting' ? 'Waiting' : 'Ended')}</span><button class="btn sm f" onclick="GT.open(${g.id})">${tr('Open')}</button><button class="btn sm er ic-only" onclick="GT.del(${g.id})">✕</button></div>`).join('') || empty('No games yet.')}</div>`;
  },
  shown(){ const f = this.f, q = norm(f.q); return this.stu.filter(s => (!f.batch || (s.batch || 'General') === f.batch) && (!q || norm(s.name + ' ' + (s.student_code || '')).includes(q))); },
  slist(){ return this.shown().map(s => `<label class="gm-st"><input type="checkbox" ${this.sel.has(s.id) ? 'checked' : ''} onchange="GT.tog(${s.id},this.checked)"><span><b>${esc(s.name)}</b><small>${esc(s.batch || 'General')}${s.student_code ? ' • ' + esc(s.student_code) : ''}</small></span></label>`).join('') || empty('No students found.'); },
  paint(){ const e = $('#gt-sl'); if(e) e.innerHTML = this.slist(); },
  tog(id, on){ on ? this.sel.add(id) : this.sel.delete(id); $('#gt-n').textContent = this.sel.size; },
  all(){ this.shown().forEach(s => this.sel.add(s.id)); this.paint(); $('#gt-n').textContent = this.sel.size; },
  clear(){ this.sel.clear(); this.paint(); $('#gt-n').textContent = 0; },
  async create(){
    const f = this.f; if(!f.topic) return toast('Select a chapter', 'warn'); if(!this.sel.size) return toast('Select at least one student', 'warn');
    const d = await GM.data(), qs = GM.build(f.kind, d, f.topic, f.sub, f.n); if(qs.length < 3) return toast(GM.lack(f.kind), 'err');
    const tp = d.tp.find(x => same(x.id, f.topic)), st = f.sub ? d.tp.find(x => same(x.id, f.sub)) : null, name = tp.name + (st ? ' › ' + st.name : '');
    const row = { title:f.title.trim() || t(GM.KINDS.find(x => x[0] === f.kind)[1]) + ' • ' + name, kind:f.kind, topic_id:+f.topic, sub_topic_id:+f.sub || null, topic_name:name, qn:qs.length, questions:qs, end_mode:f.mode, time_limit_sec:f.mode === 'time' ? f.min * 60 : null, created_by:CFG.TEACHER };
    const g = await safe(async () => { const r = (await DB.ins('games', [row]))[0]; await DB.ins('game_players', [...this.sel].map(id => { const s = this.stu.find(x => same(x.id, id)); return { game_id:r.id, student_id:s.id, student_name:s.name }; })); return r; });
    if(g && g.id){ this.cur = g.id; toast('Room created. Press Start when everybody is ready.', 'ok'); App.render(); }
  },
  open(id){ this.cur = id; App.render(); },
  back(){ this.stop(); this.cur = null; App.render(); },
  async del(id){ if(await dlg('Delete this game and its results?', [{ t:'Cancel', v:false }, { t:'Delete', v:true, c:'f' }]) && await safe(() => DB.del('games', 'id', id), 'Deleted')) App.render(); },
  async fetch(){ const id = this.cur, [g, pl] = await Promise.all([DB.get('games', { f:q => q.eq('id', id), nocache:true, limit:1 }), DB.get('game_players', { f:q => q.eq('game_id', id), nocache:true, limit:500 })]); return [g[0], pl]; },
  bar(g){
    const st = g.status; let tm = '';
    if(st === 'live' && g.ends_at){ const left = Math.max(0, Math.round((new Date(g.ends_at).getTime() - Date.now() - this.off) / 1000)); tm = '⏱ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); }
    return `<div class="ph-row"><div><h2>${esc(g.title || GM.kn(g.kind))}</h2><p class="mut">${esc(g.topic_name || '')} • ${GM.kn(g.kind)} • ${g.qn} ${tr('questions')} • ${g.end_mode === 'time' ? Math.round(g.time_limit_sec / 60) + ' ' + tr('min') : tr('first 3 perfect')}</p></div>
      <div class="bar-row"><span class="badge ${st === 'live' ? 'b-ok' : st === 'waiting' ? 'b-wr' : ''}">${tr(st === 'live' ? 'LIVE' : st === 'waiting' ? 'Waiting' : 'Ended')}</span><b>${tm}</b>
      ${st === 'waiting' ? `<button class="btn f" onclick="GT.start()">${tr('Start')}</button>` : ''}${st === 'live' ? `<button class="btn" onclick="GT.end()">${tr('End now')}</button>` : ''}<button class="btn" onclick="GT.back()">${tr('Back')}</button></div></div>${st === 'ended' ? `<p class="mut">${tr(GM.END[g.end_reason] || 'Game over')} • ${g.ended_at ? fmtDate(g.ended_at) : ''}</p>` : ''}`;
  },
  board(g, pl){
    const r = GM.rank(pl);
    return `<div class="gm-lb">${r.map((p, i) => `<div class="gm-row"><span class="rk">${i + 1}</span><span class="nm">${esc(p.student_name)}</span><div class="gm-bar"><i style="width:${Math.round(p.answered / g.qn * 100)}%"></i></div><span class="mut">${p.answered}/${g.qn}</span><span class="badge b-ok">${p.correct} ✓</span><span class="badge ${p.wrong ? 'b-wr' : ''}">${p.wrong} ✗</span><span class="gm-st2">${p.perfect_at ? '⭐' : p.finished_at ? '✅' : ''}</span><b>${p.score}</b></div>`).join('') || empty('No students in this game.')}</div>`;
  },
  async view(){
    const [g, pl] = await this.fetch(); if(!g){ this.cur = null; return this.page(); }
    try{ const a = Date.now(), s = await DB.rpc('game_now'), b = Date.now(); this.off = new Date(s).getTime() - (a + b) / 2; }catch(e){ this.off = 0; }
    this.g = g; setTimeout(() => this.watch(), 0);
    return `<div class="card" id="gt-bar">${this.bar(g)}</div><div class="card" id="gt-board">${this.board(g, pl)}</div>`;
  },
  watch(){
    this.stop(); const id = this.cur; this._n = 0;
    try{ this.ch = Cloud.sb.channel('gt' + id).on('postgres_changes', { event:'*', schema:'public', table:'game_players', filter:'game_id=eq.' + id }, () => this.refresh()).on('postgres_changes', { event:'*', schema:'public', table:'games', filter:'id=eq.' + id }, () => this.refresh()).subscribe(); }catch(e){}
    this._pt = setInterval(() => { if(App.role !== 'teacher' || App.tab.teacher !== 'games' || this.cur !== id) return this.stop(); this._n++; if(this._n % 2 === 0) this.refresh(); else if(this.g) this.paintBar(); }, 1000);
  },
  stop(){ clearInterval(this._pt); this._pt = null; try{ if(this.ch) Cloud.sb.removeChannel(this.ch); }catch(e){} this.ch = null; },
  paintBar(){ const b = $('#gt-bar'); if(b && this.g) b.innerHTML = this.bar(this.g); },
  async refresh(){
    if(this._busy || !this.cur) return; this._busy = true;
    try{ const [g, pl] = await this.fetch(); if(!g || !$('#gt-board')) return; this.g = g;
      if(g.status === 'live' && g.ends_at && Date.now() + this.off >= new Date(g.ends_at).getTime() && !this._ending){ this._ending = true; await DB.rpc('game_end', { p_game:g.id }).catch(() => {}); this._ending = false; return; }
      this.paintBar(); $('#gt-board').innerHTML = this.board(g, pl); }finally{ this._busy = false; }
  },
  async start(){ if(await safe(() => DB.rpc('game_start', { p_game:this.cur }), 'Game started')) this.refresh(); },
  async end(){ if(await dlg('End the game now? Scores stay as they are.', [{ t:'Cancel', v:false }, { t:'End now', v:true, c:'f' }]) && await safe(() => DB.rpc('game_end', { p_game:this.cur, p_reason:'teacher' }), 'Game ended')) this.refresh(); }
};
App.reg('teacher', 'games', () => GT.page());
