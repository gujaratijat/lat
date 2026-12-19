/* app.js - shell: header, student tabs, teacher tabs, page registry.
   Feature files call  App.reg('student','study', () => html)  to replace a placeholder page. */
const App = {
  role:'student', tab:{ student:'daily', teacher:'dash' }, workDate:ymd(), params:{}, _pid:0, _anim:false,
  student:LS.get('student', { name:'', gender:'', batch:'' }),
  progress:{ pct:0, done:0, total:0, streak:0, grade:'Bronze', pts:0 },   /* s-daily.js fills this */
  TABS:{
    student:[['daily', 'Home', 'home'], ['learn', 'Learn', 'bolt'], ['study', 'Study', 'book'], ['tests', 'Tests', 'quiz'], ['results', 'Results', 'chart'], ['status', 'Status', 'trophy']],
    teacher:[['dash', 'Dashboard'], ['students', 'Students'], ['attendance', 'Attendance'], ['material', 'Chapters'], ['tests', 'Tests'], ['reports', 'Reports'], ['learning', 'Analytics'], ['games', 'Games'], ['retakes', 'Retakes'], ['settings', 'Settings']]
  },
  /* student bottom bar: Home, Study, round Learn button, Tests, Results, Profile */
  NAV:[['daily', 'Home', 'home'], ['learn', 'Learn', 'bolt'], ['tests', 'Tests', 'quiz'], ['status', 'Profile', 'person']],
  /* pages that live under a bottom tab: the tab stays lit, and a small switch at the top moves between the pair */
  NAVOF:{ study:'learn', games:'learn', results:'tests' },
  PAIRS:{ learn:[['learn', 'Learn'], ['study', 'Study']], study:[['learn', 'Learn'], ['study', 'Study']], tests:[['tests', 'Tests'], ['results', 'Results']], results:[['tests', 'Tests'], ['results', 'Results']] },
  sg(k){ this.open('student', k); },
  navKey(k){ return this.NAVOF[k] || k; },
  pages:{ student:{}, teacher:{} },
  reg(role, name, fn){ this.pages[role][name] = fn; if(this.role === role && this.tab[role] === name) this.render(); },

  boot(){
    Cloud.init(); I18n.init();
    $('#logo-img').src = CFG.LOGO;
    $('#shield-ic').innerHTML = ic('person'); $('#stu-ic').innerHTML = ic('school', 's'); $('#tch-ic').innerHTML = ic('lock', 's');
    $('#eye-ic').innerHTML = ic('eye'); $('#set-ic').innerHTML = ic('gear'); $('#date-ic').innerHTML = ic('cal', 's'); $('#att-ic').innerHTML = ic('bolt', 's');
    $('#sub').textContent = `Teacher: ${CFG.TEACHER} • ${CFG.PHONE}`; $('#tname').textContent = CFG.TEACHER; $('#slogan').textContent = ' • ' + CFG.SLOGAN; $('#cloud-c').insertAdjacentHTML('afterbegin', ic('cloud')); $('#deco-t').outerHTML = DECO;
    this.eyeApply();
    addEventListener('resize', () => this.navMove()); if(document.fonts) document.fonts.ready.then(() => this.navMove());
    document.addEventListener('pointerdown', e => { if(!e.target.closest('#eye-pop,#eye-btn')) $('#eye-pop').classList.add('hidden'); });
    this.setDate(''); this.render(); Cloud.ping();
    addEventListener('online', () => Cloud.ping());
    Auth.init().then(() => SP.sync()).then(() => this.render());   /* restore the login, then show the right page */
  },
  go(role){
    if(role === 'teacher' && !Auth.ok){ Auth.request(); return; }
    const sw = this.role !== role; this.role = role; this.render(); if(sw) scrollTo(0, 0);
  },
  open(role, name, params){ this.tab[role] = name; if(role === 'student') this.sel = name; this.params = params || {}; this._anim = true; this.go(role); },
  toggleRole(){ this.go(this.role === 'student' ? 'teacher' : 'student'); },
  async logout(){ await Auth.logout(); SP.reset(); this.go('student'); },
  settings(){ Auth.request(() => this.open('teacher', 'settings')); },
  attendance(){ Auth.request(() => this.open('teacher', 'attendance')); },
  /* Start class: opens the attendance form for a NEW class (several classes per day are allowed) */
  startClass(){ if(typeof TA !== 'undefined'){ TA.tab = 'take'; TA.newClass(); } this.attendance(); },
  /* bottom / top bar: built once per role; the highlight pill slides to the selected button */
  navBuild(n, list, act){
    if(n.dataset.b) return; n.dataset.b = 1;
    n.innerHTML = list.map(([k, l, i]) => `<button data-k="${k}" onclick="${act(k)}"><span class="pill">${ic(i)}</span><span data-t="${l}">${t(l)}</span></button>`).join('') + '<i class="ind"></i>';
  },
  navSet(n, cur){
    const b = n.querySelector(`[data-k="${cur}"]`), ind = n.querySelector('.ind');
    n.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    n.querySelectorAll('[data-t]').forEach(x => x.textContent = t(x.dataset.t));
    if(b && ind && b.offsetWidth){ ind.style.opacity = 1; ind.style.width = (b.offsetWidth - 6) + 'px'; ind.style.transform = `translateX(${b.offsetLeft + 3}px)`; } else if(ind) ind.style.opacity = 0;
  },
  navMove(){ if(this.role === 'student') this.navSet($('#s-nav'), this.navKey(this.sel || this.tab.student)); else this.navSet($('#t-nav'), this.NAVT.some(x => x[0] === this.tab.teacher) ? this.tab.teacher : '__more'); },
  NAVT:[['dash', 'Home', 'home'], ['students', 'Students', 'person'], ['tests', 'Tests', 'quiz'], ['reports', 'Reports', 'chart'], ['__more', 'More', 'dots']],

  /* ---- teacher: Quick add (+) and More sheets ---- */
  quick(){
    const q = [['person', 'Add student', 'Approve a request or add by hand', 'student'], ['upload', 'Import from Excel', 'Add many students at once', 'excel'], ['check', 'Mark attendance', 'Present, Absent, Late, Leave', 'attendance'],
      ['quiz', 'Create test', 'Pick the chapter, then add questions', 'test'], ['book', 'Add study material', 'Goes inside a chapter and topic', 'material'], ['plus', 'New chapter', 'Topics, words, material and tests', 'chapter'],
      ['bell', 'Post notice', 'Shown on student Home', 'notice'], ['cal', "Set today's class topic", 'Students see it before class', 'plan']];
    Sheet.open(`<h3>${tr('Quick add')}</h3><p class="mut" style="text-align:center;margin:-8px 0 8px">${tr('What do you want to do?')}</p>${q.map(([i, T, S, k]) => `<button class="qk" onclick="App.qa('${k}')"><span class="ti">${ic(i)}</span><span class="tx"><b>${tr(T)}</b><small>${tr(S)}</small></span></button>`).join('')}`);
  },
  qa(k){
    Sheet.close(); const go = (n, f) => { this.open('teacher', n); if(f) setTimeout(f, 500); };
    ({ student:() => go('students', () => $('#sa-name') && $('#sa-name').focus()), excel:() => go('students', () => { const e = $('#ts-xl'); if(e) e.scrollIntoView({ block:'center', behavior:'smooth' }); }),
       attendance:() => this.attendance(), test:() => go('tests', () => typeof TT !== 'undefined' && TT.newTest()), material:() => go('material', () => typeof TM !== 'undefined' && TM.go('mat')), chapter:() => go('material', () => typeof TM !== 'undefined' && TM.go('topics')),
       notice:() => { TA.tab = 'notice'; this.attendance(); }, plan:() => { TA.tab = 'plan'; this.attendance(); } })[k]();
  },
  more(){
    const m = [['book', 'Chapters', () => "App.open('teacher','material')"], ['check', 'Attendance', () => 'App.attendance()'], ['trend', 'Analytics', () => "App.open('teacher','learning')"], ['bolt', 'Games', () => "App.open('teacher','games')"], ['upload', 'Retakes', () => "App.open('teacher','retakes')"],
      ['bell', 'Notices', () => "TA.tab='notice';App.attendance()"], ['cal', 'Timetable', () => "TA.tab='time';App.attendance()"], ['gear', 'Settings', () => 'App.settings()']];
    Sheet.open(`<h3>${tr('More')}</h3><div class="mg">${m.map(([i, T, f]) => `<button class="mt" onclick="Sheet.close();${f()}"><span class="ti">${ic(i)}</span>${tr(T)}</button>`).join('')}</div><button class="btn w" onclick="Sheet.close();App.logout()">${tr('Logout')}</button>`);
  },

  /* ---- eye comfort: popover (on/off + warmth slider); level is remembered ---- */
  eyeState(){ const e = LS.get('eye', { on:0, lvl:30 }); return typeof e === 'object' ? e : { on:e ? 1 : 0, lvl:30 }; },
  eyeApply(){
    const e = this.eyeState(); document.body.classList.toggle('eye', !!e.on);
    document.documentElement.style.setProperty('--eye', (e.lvl / 100 * 0.5).toFixed(3)); $('#eye-btn').classList.toggle('on', !!e.on);
  },
  eye(){
    const p = $('#eye-pop'); p.classList.toggle('hidden');
    if(!p.classList.contains('hidden')){ const e = this.eyeState(); $('#eye-sw').checked = !!e.on; $('#eye-rg').value = e.lvl; $('#eye-val').textContent = e.lvl + '%'; }
  },
  eyeSet(src){
    let on = $('#eye-sw').checked; const lvl = +$('#eye-rg').value;
    if(src === 'rg' && lvl > 0){ on = true; $('#eye-sw').checked = true; }
    $('#eye-val').textContent = lvl + '%'; LS.set('eye', { on:on ? 1 : 0, lvl }); this.eyeApply();
  },
  setDate(v){
    this.workDate = v || ymd(); const today = this.workDate === ymd();
    $('#date-in').value = this.workDate; $('#date-chip').classList.toggle('past', !today);
    $('#date-txt').textContent = new Date(this.workDate + 'T00:00:00').toLocaleDateString('en-IN', { weekday:'short', day:'2-digit', month:'short' }) + (today ? '' : ' • view only');
  },

  /* ---- student profile (name + gender only; batch is set by the teacher and read back from the students table) ---- */
  openProfile(){
    if(this.student.authed) return SP.profileSheet();
    if(this.student.id && this.student.token) return toast('Request sent. Please wait for the teacher to approve.', 'info');
    const s = this.student; this._g = s.gender || '';
    Sheet.open(`<h3>${tr('Enter Your Details')}</h3>
      <label class="fld"><span>${tr('Full Name')} *</span><input id="pf-name" placeholder="Example: Vikram M Chaudhary" value="${esc(s.name)}" autocomplete="off"></label>
      <div class="fld"><span>${tr('Gender')} *</span><div class="two"><button type="button" class="chip big" data-g="Male">${tr('Male')}</button><button type="button" class="chip big" data-g="Female">${tr('Female')}</button></div></div>
      <button class="btn f w" onclick="App.saveProfile()">${tr('Save & Continue')}</button>`);
    const paint = () => $$('#sheet [data-g]').forEach(b => b.classList.toggle('on', b.dataset.g === this._g));
    $$('#sheet [data-g]').forEach(b => b.onclick = () => { this._g = b.dataset.g; paint(); }); paint();
  },
  async saveProfile(){
    const name = $('#pf-name').value.trim();
    if(!name) return toast('Please enter your name', 'err');
    if(!this._g) return toast('Select Male or Female', 'err');
    try{ await SP.register(name, this._g); }catch(e){ return toast(e.message || 'Could not send the request', 'err'); }
    Sheet.close(); this.render(); toast('Request sent to the teacher. You will get your ID after approval.', 'ok');
  },

  /* ---- student profile + today's progress in ONE card ---- */
  renderStrip(){
    const s = this.student, p = this.progress, ini = s.name ? s.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() : '?';
    $('#s-strip').innerHTML = DECO + `<div class="pf-top"><div class="avl dk">${esc(ini)}</div><div class="t"><small>${tr('Student')}</small><b>${esc(s.name || t('Not Set'))}</b><span class="btag">${tr('Batch')} : ${esc(s.batch || '--')}</span></div></div>
      <div class="pf-prog"><div class="ring" style="--p:${p.pct}"><span>${p.pct}%</span></div><div><h2>${t("Today's tasks")}</h2><p>${p.done} / ${p.total} ${tr('complete')}</p><div class="pf-chips"><span class="badge">${p.streak} ${tr('day streak')}</span><span class="badge">${esc(tr(p.grade))} • ${p.pts} ${tr('pts')}</span>${typeof P2 !== 'undefined' && Learn.name() ? P2.chips() : ''}</div></div></div>`;
  },

  /* ---- rendering ---- */
  placeholder(label){ return `<div class="card ph">${ic('info')}<h3>${esc(label)}</h3><p>${tr('Coming soon')}</p></div>`; },
  snapClear(){ try{ Object.keys(localStorage).filter(k => k.startsWith('snap:')).forEach(k => localStorage.removeItem(k)); }catch(e){} this._html = {}; },
  async paint(el, role){
    const name = this.tab[role], fn = this.pages[role][name], lab = (this.TABS[role].find(x => x[0] === name) || [])[1] || name, id = ++this._pid, key = role + ':' + name;
    this._html = this._html || {};
    /* instant feedback: show the last copy of this page (or a light skeleton) right now, then swap in the fresh one */
    const sk = 'snap:' + key + ':' + (role === 'teacher' ? 't' : ((this.student && this.student.id) || 'x'));
    let prev = this._html[key]; if(!prev){ try{ prev = localStorage.getItem(sk) || ''; }catch(e){ prev = ''; } }
    el.innerHTML = prev || '<div class="skel"><i></i><i></i><i></i></div>'; if(prev) I18n.apply();
    if(this._anim){ this._anim = false; el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
    let html;
    try{ html = fn ? await fn() : this.placeholder(t(lab)); }
    catch(e){ console.error(e); html = `<div class="card ph">${ic('info')}<h3>${esc(t(lab))}</h3><p>${esc(e.message || e)}</p></div>`; }
    if(id !== this._pid) return;                      /* a newer tab was opened meanwhile: drop this old result */
    if(role === 'student' && this.PAIRS[name]) html = subtabs(this.PAIRS[name].map(([k, l]) => [k, t(l)]), name, 'App.sg') + html;
    this._html[key] = html; try{ if(html.length < 120000) localStorage.setItem(sk, html); }catch(e){ this.snapClear(); }
    if(prev && html === prev) return;                 /* nothing changed */
    const a = document.activeElement;                 /* do not wipe what the person is typing */
    if(prev && a && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    el.innerHTML = html; I18n.apply();
  },
  render(){
    const stu = this.role === 'student';
    $('#view-student').classList.toggle('hidden', !stu); $('#view-teacher').classList.toggle('hidden', stu);
    $('#set-btn').classList.toggle('hidden', stu);   /* settings is a teacher button */
    $('#stu-btn').classList.toggle('active', stu); $('#tch-btn').classList.toggle('active', !stu);
    if(stu){
      this.renderStrip();
      this.navBuild($('#s-nav'), this.NAV, k => `App.open('student','${k}')`); this.sel = this.tab.student; this.navSet($('#s-nav'), this.navKey(this.sel));
      this.paint($('#s-page'), 'student');
    }else{
      $('#t-tabs').innerHTML = this.TABS.teacher.filter(x => x[0] !== 'settings' && x[0] !== 'attendance').map(([k, l]) => `<button class="${this.tab.teacher === k ? 'on' : ''}" onclick="App.open('teacher','${k}')">${t(l)}</button>`).join('');
      this.navBuild($('#t-nav'), this.NAVT, k => k === '__more' ? 'App.more()' : `App.open('teacher','${k}')`); this.navSet($('#t-nav'), this.NAVT.some(x => x[0] === this.tab.teacher) ? this.tab.teacher : '__more');
      this.paint($('#t-page'), 'teacher');
    }
    I18n.apply();
    const on = $(stu ? '#s-nav .on' : '#t-tabs .on'); if(on && on.parentElement.scrollWidth > on.parentElement.clientWidth) on.parentElement.scrollLeft = on.offsetLeft - (on.parentElement.clientWidth - on.offsetWidth) / 2;
  }
};
