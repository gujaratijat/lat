/* app.js - shell: header, student tabs, teacher tabs, page registry.
   Feature files call  App.reg('student','study', () => html)  to replace a placeholder page. */
const App = {
  role:'student', tab:{ student:'daily', teacher:'dash' }, workDate:ymd(), params:{}, _pid:0, _anim:false,
  student:LS.get('student', { name:'', gender:'', batch:'' }),
  progress:{ pct:0, done:0, total:0, streak:0, grade:'Bronze', pts:0 },   /* s-daily.js fills this */
  TABS:{
    student:[['daily', 'Daily', 'home'], ['study', 'Study', 'book'], ['tests', 'Tests', 'quiz'], ['results', 'Results', 'chart'], ['status', 'Status', 'trophy']],
    teacher:[['dash', 'Dashboard'], ['students', 'Students'], ['attendance', 'Attendance'], ['material', 'Study Material'], ['tests', 'Manage Tests'], ['reports', 'Reports'], ['retakes', 'Retakes'], ['learning', 'Learning'], ['settings', 'Settings']]
  },
  /* student bottom bar: Home, Study, round Learn button, Tests, Results, Profile */
  NAV:[['daily', 'Home', 'home'], ['study', 'Study', 'book'], ['__learn', 'Learn', 'bolt'], ['tests', 'Tests', 'quiz'], ['results', 'Results', 'chart'], ['status', 'Profile', 'person']],
  pages:{ student:{}, teacher:{} },
  reg(role, name, fn){ this.pages[role][name] = fn; if(this.role === role && this.tab[role] === name) this.render(); },

  boot(){
    Cloud.init(); I18n.init();
    $('#logo-img').src = CFG.LOGO;
    $('#shield-ic').innerHTML = ic('person'); $('#stu-ic').innerHTML = ic('school', 's'); $('#tch-ic').innerHTML = ic('lock', 's');
    $('#eye-ic').innerHTML = ic('eye'); $('#set-ic').innerHTML = ic('gear'); $('#date-ic').innerHTML = ic('cal', 's'); $('#att-ic').innerHTML = ic('check', 's');
    $('#sub').textContent = `Teacher: ${CFG.TEACHER} • ${CFG.PHONE}`; $('#slogan').textContent = CFG.SLOGAN;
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
  learn(){ this.open('student', 'daily'); this.sel = '__learn'; this.navMove(); setTimeout(() => { const e = document.querySelector('[data-sec="Daily Words"]'); if(e) e.scrollIntoView({ behavior:'smooth', block:'start' }); else scrollTo({ top:0, behavior:'smooth' }); }, 350); },
  toggleRole(){ this.go(this.role === 'student' ? 'teacher' : 'student'); },
  async logout(){ await Auth.logout(); SP.reset(); this.go('student'); },
  settings(){ Auth.request(() => this.open('teacher', 'settings')); },
  attendance(){ Auth.request(() => this.open('teacher', 'attendance')); },
  /* bottom bar: built once; the gold underline slides to the selected button */
  navBuild(){
    const n = $('#s-nav'); if(n.dataset.b) return; n.dataset.b = 1;
    n.innerHTML = this.NAV.map(([k, l, i]) => `<button data-k="${k}" onclick="${k === '__learn' ? 'App.learn()' : `App.open('student','${k}')`}"><span class="pill">${ic(i)}</span><span data-t="${l}">${t(l)}</span></button>`).join('') + '<i class="ind"></i>';
  },
  navMove(){
    const n = $('#s-nav'), cur = this.sel || this.tab.student, b = n.querySelector(`[data-k="${cur}"]`), ind = n.querySelector('.ind');
    n.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    n.querySelectorAll('[data-t]').forEach(x => x.textContent = t(x.dataset.t));
    if(b && ind){ ind.style.opacity = 1; ind.style.width = (b.offsetWidth - 6) + 'px'; ind.style.transform = `translateX(${b.offsetLeft + 3}px)`; }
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
    $('#s-strip').innerHTML = `<div class="pf-top"><div class="avl dk">${esc(ini)}</div><div class="t"><small>${tr('Student')}</small><b>${esc(s.name || t('Not Set'))}</b><small>${tr('Batch')} : ${esc(s.batch || '--')}</small></div><button class="btn sm g" onclick="App.openProfile()">${tr('Edit Profile')}</button></div>
      <div class="pf-prog"><div class="ring" style="--p:${p.pct}"><span>${p.pct}%</span></div><div><h2>${t("Today's tasks")}</h2><p>${p.done} / ${p.total} ${tr('complete')}</p><span class="badge">${p.streak} ${tr('day streak')}</span> <span class="badge">${esc(p.grade)} • ${p.pts} pts</span></div></div>`;
  },

  /* ---- rendering ---- */
  placeholder(label){ return `<div class="card ph">${ic('info')}<h3>${esc(label)}</h3><p>${tr('Coming soon')}</p></div>`; },
  async paint(el, role){
    const name = this.tab[role], fn = this.pages[role][name], lab = (this.TABS[role].find(x => x[0] === name) || [])[1] || name, id = ++this._pid;
    let html;
    try{ html = fn ? await fn() : this.placeholder(t(lab)); }
    catch(e){ console.error(e); html = `<div class="card ph">${ic('info')}<h3>${esc(t(lab))}</h3><p>${esc(e.message || e)}</p></div>`; }
    if(id !== this._pid) return;                      /* a newer tab was opened meanwhile: drop this old result */
    el.innerHTML = html; I18n.apply();
    if(this._anim){ this._anim = false; el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
  },
  render(){
    const stu = this.role === 'student';
    $('#view-student').classList.toggle('hidden', !stu); $('#view-teacher').classList.toggle('hidden', stu);
    $('#set-btn').classList.toggle('hidden', stu);   /* settings is a teacher button */
    $('#stu-btn').classList.toggle('active', stu); $('#tch-btn').classList.toggle('active', !stu);
    if(stu){
      this.renderStrip();
      this.navBuild(); if(this.sel !== '__learn') this.sel = this.tab.student; this.navMove();
      this.paint($('#s-page'), 'student');
    }else{
      $('#t-tabs').innerHTML = this.TABS.teacher.filter(x => x[0] !== 'settings' && x[0] !== 'attendance').map(([k, l]) => `<button class="${this.tab.teacher === k ? 'on' : ''}" onclick="App.open('teacher','${k}')">${t(l)}</button>`).join('');
      this.paint($('#t-page'), 'teacher');
    }
    I18n.apply();
    const on = $(stu ? '#s-nav .on' : '#t-tabs .on'); if(on && on.parentElement.scrollWidth > on.parentElement.clientWidth) on.parentElement.scrollLeft = on.offsetLeft - (on.parentElement.clientWidth - on.offsetWidth) / 2;
  }
};
