/* app.js - shell: header, student bottom-nav, teacher tabs, page registry.
   Feature files call  App.reg('student','study', () => html)  to replace a placeholder page. */
const App = {
  role:'student', tab:{ student:'daily', teacher:'dash' }, workDate:ymd(), student:LS.get('student', { name:'', gender:'' }), progress:{ pct:0, done:0, total:0, streak:0, grade:'Bronze', pts:0 },   /* daily module fills this */
  TABS:{
    student:[['daily', 'Daily', 'home'], ['study', 'Study', 'book'], ['tests', 'Tests', 'quiz'], ['results', 'Results', 'chart'], ['status', 'Status', 'trophy']],
    teacher:[['dash', 'Dashboard'], ['students', 'Students'], ['material', 'Study Material'], ['tests', 'Manage Tests'], ['reports', 'Reports'], ['retakes', 'Retakes'], ['learning', 'Learning'], ['attendance', 'Attendance'], ['settings', 'Settings']]
  },
  pages:{ student:{}, teacher:{} },
  reg(role, name, fn){ this.pages[role][name] = fn; if(this.role === role && this.tab[role] === name) this.render(); },

  boot(){
    Cloud.init(); I18n.init();
    if(!getComputedStyle(document.documentElement).getPropertyValue('--bec-theme')) setTimeout(() => toast('theme.css junu chhe ke load nathi thayu - Ctrl+Shift+R dabavo', 'err'), 800);
    $('#logo-img').src = CFG.LOGO; /* logo address comes from js/config.js */ $('#shield-ic').innerHTML = ic('person');   /* teacher profile icon */ $('#stu-ic').innerHTML = ic('school', 's'); $('#tch-ic').innerHTML = ic('lock', 's');
    $('#sub').textContent = `Teacher: ${CFG.TEACHER} • ${CFG.PHONE}`; $('#slogan').textContent = CFG.SLOGAN;
    $('#eye-ic').innerHTML = ic('eye'); $('#set-ic').innerHTML = ic('gear'); $('#date-ic').innerHTML = ic('cal', 's'); $('#att-ic').innerHTML = ic('check', 's');
    this.eyeApply(); document.addEventListener('pointerdown', e => { if(!e.target.closest('#eye-pop,#eye-btn')) $('#eye-pop').classList.add('hidden'); });
    this.setDate(''); this.render(); Cloud.ping(); window.SP && SP.sync(); addEventListener('online', () => Cloud.ping());
  },
  go(role){
    if(role === 'teacher' && !Auth.ok){ Auth.request(); return; }
    this.role = role; this.render(); scrollTo(0, 0);
  },
  open(role, name, params){ this.tab[role] = name; this.params = params || {}; this._anim = true; this.go(role); },
  toggleRole(){ this.go(this.role === 'student' ? 'teacher' : 'student'); },
  logout(){ Auth.ok = false; this.go('student'); },
  settings(){ Auth.request(() => this.open('teacher', 'settings')); },
  attendance(){ this.open('teacher', 'attendance'); },
  /* eye comfort: button opens a popover (on/off + warmth slider); the level is remembered */
  eyeState(){ let e = LS.get('eye', { on:0, lvl:30 }); return typeof e === 'object' ? e : { on:e ? 1 : 0, lvl:30 }; },
  eyeApply(){ const e = this.eyeState(); document.body.classList.toggle('eye', !!e.on); document.documentElement.style.setProperty('--eye', (e.lvl / 100 * 0.5).toFixed(3)); $('#eye-btn').classList.toggle('on', !!e.on); },
  eye(){ const p = $('#eye-pop'); p.classList.toggle('hidden'); if(!p.classList.contains('hidden')){ const e = this.eyeState(); $('#eye-sw').checked = !!e.on; $('#eye-rg').value = e.lvl; $('#eye-val').textContent = e.lvl + '%'; } },
  eyeSet(src){ let on = $('#eye-sw').checked; const lvl = +$('#eye-rg').value; if(src === 'rg' && lvl > 0){ on = true; $('#eye-sw').checked = true; } $('#eye-val').textContent = lvl + '%'; LS.set('eye', { on:on ? 1 : 0, lvl }); this.eyeApply(); },
  setDate(v){
    this.workDate = v || ymd(); const today = this.workDate === ymd();
    $('#date-in').value = this.workDate; $('#date-chip').classList.toggle('past', !today);
    if(this.role === 'teacher' && this.tab.teacher === 'attendance') this.render();
    $('#date-txt').textContent = new Date(this.workDate + 'T00:00:00').toLocaleDateString('en-IN', { weekday:'short', day:'2-digit', month:'short' }) + (today ? '' : ' • view only');
  },

  /* ---- student profile (name + gender only; roll / batch are set by the teacher) ---- */
  openProfile(){
    const s = this.student; this._g = s.gender || '';
    Sheet.open(`<h3>${t('Enter Your Details')}</h3>
      <label class="fld"><span>${t('Full Name')} *</span><input id="pf-name" placeholder="Example: Vikram M Chaudhary" value="${esc(s.name)}" autocomplete="off"></label>
      <div class="fld"><span>${t('Gender')} *</span><div class="two"><button type="button" class="chip big" data-g="Male">${t('Male')}</button><button type="button" class="chip big" data-g="Female">${t('Female')}</button></div></div>
      <button class="btn f w" onclick="App.saveProfile()">${t('Save & Continue')}</button>`);
    const paint = () => $$('#sheet [data-g]').forEach(b => b.classList.toggle('on', b.dataset.g === this._g));
    $$('#sheet [data-g]').forEach(b => b.onclick = () => { this._g = b.dataset.g; paint(); }); paint();
  },
  saveProfile(){
    const name = $('#pf-name').value.trim();
    if(!name) return toast('Please enter your name', 'err');
    if(!this._g) return toast('Select Male or Female', 'err');
    this.student = { ...this.student, name, gender:this._g }; LS.set('student', this.student); Sheet.close(); this.render(); toast('Saved', 'ok'); window.SP && SP.sync();
  },

  /* ---- student profile + today's progress in ONE card ---- */
  renderStrip(){
    const s = this.student, p = this.progress, ini = s.name ? s.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() : '?';
    $('#s-strip').innerHTML = `<div class="pf-top"><div class="avl dk">${esc(ini)}</div><div class="t"><small>${t('Student')}</small><b>${esc(s.name || t('Not Set'))}</b><small>${t('Batch')} : ${esc(s.batch || '--')}${s.code ? ' • ' + esc(s.code) : ''}</small></div><button class="btn sm g" onclick="App.openProfile()">${t('Edit Profile')}</button></div>
      <div class="pf-prog"><div class="ring" style="--p:${p.pct}"><span>${p.pct}%</span></div><div><h2>${t("Today's tasks")}</h2><p>${p.done} / ${p.total} ${t('complete')}</p><span class="badge">${p.streak} ${t('day streak')}</span> <span class="badge">${esc(p.grade)} • ${p.pts} pts</span></div></div>`;
  },
  /* ---- rendering ---- */
  placeholder(label){ return `<div class="card ph">${ic('info')}<h3>${esc(label)}</h3><p>${t('Coming soon')}</p></div>`; },
  async paint(el, role){
    const name = this.tab[role], fn = this.pages[role][name], lab = (this.TABS[role].find(x => x[0] === name) || [])[1] || name;
    const tok = this._tok = (this._tok || 0) + 1; let html;
    try{ html = fn ? await fn() : this.placeholder(t(lab)); }catch(e){ console.error(e); html = `<div class="card ph"><h3>Error</h3><p>${esc(e.message || e)}</p></div>`; }
    if(tok !== this._tok) return; el.innerHTML = html;
    if(this._anim){ this._anim = false; el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }   /* soft move between tabs */
  },
  render(){
    const stu = this.role === 'student';
    $('#view-student').classList.toggle('hidden', !stu); $('#view-teacher').classList.toggle('hidden', stu);
    $('#stu-btn').classList.toggle('active', stu); $('#tch-btn').classList.toggle('active', !stu);
    if(stu){
      this.renderStrip();
      $('#s-nav').innerHTML = this.TABS.student.map(([k, l, i]) => `<button class="${this.tab.student === k ? 'on' : ''}" onclick="App.open('student','${k}')"><span class="pill">${ic(i)}</span>${t(l)}</button>`).join('');
      this.paint($('#s-page'), 'student');
    }else{
      $('#t-tabs').innerHTML = this.TABS.teacher.filter(x => !['settings', 'attendance'].includes(x[0])).map(([k, l]) => `<button class="${this.tab.teacher === k ? 'on' : ''}" onclick="App.open('teacher','${k}')">${t(l)}</button>`).join('');
      this.paint($('#t-page'), 'teacher');
    }
    I18n.apply();
  }
};
