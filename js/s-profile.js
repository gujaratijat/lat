/* s-profile.js - student registration + login.
   Steps: 1) name + gender -> request to teacher   2) teacher approves (batch, roll, ID BEC-0007)
          3) student sets own password   4) next time: ID + password.
   App.student = { name, gender, id, code, batch, approved, authed, token }   token = secret of a pending request (this phone only). */
const SP = {
  row:null,
  st(){ return App.student; },
  save(){ LS.set('student', App.student); },
  pending(){ return !App.student.authed; },          /* pages must not load data until the student is logged in */
  state(){ const s = this.st(); return s.authed ? 'in' : s.id && s.token && !s.approved ? 'wait' : s.id && s.token && s.approved && s.code ? 'setpw' : 'login'; },
  /* ---- 1) request ---- */
  async register(name, gender){
    if(!Cloud.sb) throw new Error('Offline: not connected to the server');
    const { data, error } = await Cloud.sb.rpc('request_student', { p_name:name, p_gender:gender }); if(error) throw error;
    App.student = { name, gender, id:data[0].id, token:data[0].token, approved:false, code:'', batch:'', authed:false }; this.save();
  },
  /* ---- find out where this phone stands (called at start, after login, after "check again") ---- */
  async sync(){
    if(!Cloud.sb) return; const s = this.st();
    try{
      if(Auth.user && Auth.role === 'student'){
        const { data, error } = await Cloud.sb.from('students').select('*').eq('auth_uid', Auth.user.id).is('deleted_at', null).limit(1); if(error) throw error;
        const r = data[0];
        if(r && r.approved){ this.row = r; App.student = { name:r.name, gender:r.gender || '', id:r.id, code:r.student_code || '', batch:r.batch || '', approved:true, authed:true }; this.save(); App.renderStrip(); if(typeof Learn !== 'undefined') Learn.refresh(); return; }
        await Cloud.sb.auth.signOut(); Auth.apply(null);   /* removed by the teacher */
      }
      App.student = { ...s, authed:false };
      if(s.id && s.token){
        const { data, error } = await Cloud.sb.rpc('student_status', { p_id:s.id, p_token:s.token }); if(error) throw error; const x = data[0];
        if(!x || x.rejected){ App.student = { name:'', gender:'', code:s.code || '' }; toast('The teacher rejected this request', 'warn'); }
        else Object.assign(App.student, { approved:x.approved, code:x.student_code || '', batch:x.batch || '' });
      }
      this.save(); App.renderStrip();
    }catch(e){ DB.err.students = e.message; }
  },
  async refresh(){ await this.sync(); App.render(); },
  reset(){   /* after logout: forget the previous student's data */
    App.student = { name:'', gender:'', code:App.student.code || '' }; this.save(); this.row = null;
    App.progress = { pct:0, done:0, total:0, streak:0, grade:'Bronze', pts:0 };
    if(typeof Learn !== 'undefined') Object.assign(Learn, { at:0, prog:{}, points:[], sched:[], astat:{}, results:[], day:[], notices:[], plan:[] });
    App.renderStrip();
  },
  /* ---- screens ---- */
  gate(){   /* html when the page must not open yet, else '' */
    const s = this.st(), z = this.state(); if(z === 'in') return '';
    if(z === 'wait') return `<div class="card ph">${ic('info')}<h3>${tr('Waiting for teacher approval')}</h3><p>${esc(s.name)} • ${tr('Request sent. Your ID will appear here once the teacher approves.')}</p><br><button class="btn" onclick="SP.refresh()">Check again</button></div>`;
    if(z === 'setpw') return `<div class="card">${ic('person')}<h3 style="margin:8px 0 2px">${tr('You are approved!')}</h3><p class="mut">${tr('Your ID')}: <b style="color:var(--primary);font-size:18px">${esc(s.code)}</b>${s.batch ? ' • ' + esc(s.batch) : ''}</p><p class="mut" style="margin:8px 0">${tr('Now set your own password. You will log in with this ID and password.')}</p>
      ${Auth.pwField('sp-n1', 'New password (min 6)')}${Auth.pwField('sp-n2', 'Confirm password')}<button class="btn f w" onclick="SP.doSetPw()">Set password</button></div>${(setTimeout(() => $$('.pw').forEach(p => holdReveal($('input', p), $('[data-eye]', p))), 0), '')}`;
    return `<div class="card"><h3 style="margin:0 0 8px">Student Login</h3><label class="fld"><span>Student ID</span><input id="sp-id" placeholder="BEC-0007" autocapitalize="characters" autocomplete="username" value="${esc(s.code || '')}"></label>${Auth.pwField('sp-pw', 'Password')}
      <button class="btn f w" onclick="SP.doLogin()">Login</button><p class="mut" style="margin:12px 0 6px">${tr('New student?')}</p><button class="btn w" onclick="App.openProfile()">${tr('Send request to teacher')}</button></div>${(setTimeout(() => { $$('.pw').forEach(p => holdReveal($('input', p), $('[data-eye]', p))); $('#sp-pw')?.addEventListener('keydown', e => { if(e.key === 'Enter') SP.doLogin(); }); }, 0), '')}`;
  },
  async doLogin(){
    const code = val('sp-id').toUpperCase(), pw = $('#sp-pw').value; if(!code || !pw) return toast('Enter ID and password', 'warn');
    await this.signIn(code, pw);
  },
  async signIn(code, pw){
    const { data, error } = await Cloud.sb.auth.signInWithPassword({ email:Auth.email(code), password:pw }); if(error) return toast('Wrong ID or password', 'err');
    Auth.apply(data.session); App.student = { ...App.student, code }; await this.sync();
    if(!App.student.authed){ toast('This account is not active. Please tell your teacher.', 'err'); return; } toast('Logged in', 'ok'); App.render();
  },
  async doSetPw(){
    const a = $('#sp-n1').value, b = $('#sp-n2').value, s = this.st(); if(a.length < 6) return toast('Password min 6 akshar', 'warn'); if(a !== b) return toast('Passwords do not match', 'err');
    if(await safe(() => Cloud.fn('student_set_password', { id:s.id, token:s.token, password:a }), 'Password set thayo')) await this.signIn(s.code, a);
  },
  profileSheet(){
    const s = this.st();
    Sheet.open(`<h3>${esc(s.name)}</h3><p class="mut">${esc(s.code)} • ${esc(s.batch || '--')}</p><h4 style="margin:14px 0 4px">Password badlo</h4>${Auth.pwField('pp-c', 'Current password')}${Auth.pwField('pp-n', 'New password (min 6)')}
      <button class="btn f w" onclick="SP.changePw()">Save password</button><button class="btn er w" style="margin-top:10px" onclick="SP.logout()">Logout</button>`); Auth.wire();
  },
  async changePw(){ if(await safe(() => Auth.changePassword($('#pp-c').value, $('#pp-n').value), 'Password badlayo')) Sheet.close(); },
  async logout(){ await Auth.logout(); this.reset(); Sheet.close(); App.render(); toast('Logged out', 'ok'); }
};
