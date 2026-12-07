/* auth.js - login. Passwords are kept by Supabase Auth (nothing secret is stored on the phone or in this code).
   Teacher: email + password (the account has role "teacher").  Student: ID (BEC-0007) + password (see s-profile.js).
   Auth.ok = a teacher is logged in. */
const Auth = {
  ok:false, user:null, role:'',
  DOMAIN:'students.bec-deesa.in',          /* same value as DOMAIN in supabase/functions/bec-auth/index.ts */
  email(code){ return String(code || '').trim().toLowerCase() + '@' + this.DOMAIN; },
  apply(session){ this.user = session?.user || null; this.role = this.user?.app_metadata?.role || ''; this.ok = this.role === 'teacher'; },
  async init(){
    if(!Cloud.sb) return;
    Cloud.sb.auth.onAuthStateChange((ev, s) => { this.apply(s); if(ev === 'PASSWORD_RECOVERY') setTimeout(() => this.recoverSheet(), 300); });
    try{ const { data } = await Cloud.sb.auth.getSession(); this.apply(data.session); }catch(e){}
  },
  request(after){
    if(this.ok){ after ? after() : App.go('teacher'); return; }
    this.after = after || (() => App.go('teacher')); this.loginSheet();
  },
  pwField(id, label, ph = ''){
    return `<label class="fld"><span>${label}</span><div class="pw"><input id="${id}" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${ph}">
      <button type="button" class="ib" data-eye aria-label="Hold to show">${ic('eye')}</button></div></label>`;
  },
  wire(){ $$('#sheet .pw').forEach(p => holdReveal($('input', p), $('[data-eye]', p))); },
  /* ---- teacher login ---- */
  loginSheet(){
    Sheet.open(`<h3>Teacher Login</h3><label class="fld"><span>Email</span><input id="le" type="email" autocomplete="username" autocapitalize="none" value="${esc(LS.get('temail', ''))}"></label>
      ${this.pwField('lp', 'Password')}<div class="err" id="perr"></div>
      <button class="btn f w" id="lbtn" onclick="Auth.login()">Login</button>
      <p style="text-align:center;margin:14px 0 0"><button class="btn sm" onclick="Auth.forgot()">${tr('Forgot password?')}</button></p>`);
    this.wire(); $('#lp').onkeydown = e => { if(e.key === 'Enter') this.login(); }; setTimeout(() => ($('#le').value ? $('#lp') : $('#le'))?.focus(), 80);
  },
  async login(){
    const email = val('le').toLowerCase(), pw = $('#lp').value, err = m => { $('#perr').textContent = m; };
    if(!email || !pw) return err('Enter email and password'); if(!Cloud.sb) return err('Offline: not connected to the server');
    $('#lbtn').disabled = true;
    const { data, error } = await Cloud.sb.auth.signInWithPassword({ email, password:pw });
    $('#lbtn') && ($('#lbtn').disabled = false);
    if(error) return err('Wrong email or password');
    this.apply(data.session);
    if(!this.ok){ await Cloud.sb.auth.signOut(); this.apply(null); return err('This is not a teacher account'); }
    LS.set('temail', email); Sheet.close(); this.after();
  },
  async forgot(){
    const email = val('le').toLowerCase(); if(!email) return toast('Enter your email first', 'warn');
    const { error } = await Cloud.sb.auth.resetPasswordForEmail(email, { redirectTo:location.origin + location.pathname });
    error ? toast(error.message, 'err') : toast('Reset link sent to your email', 'ok');
  },
  recoverSheet(){
    Sheet.open(`<h3>${tr('Set a new password')}</h3>${this.pwField('rp1', 'New password (min 6)')}${this.pwField('rp2', 'Confirm password')}<div class="err" id="perr"></div><button class="btn f w" onclick="Auth.recover()">Save</button>`); this.wire();
  },
  async recover(){
    const a = $('#rp1').value, b = $('#rp2').value; if(a.length < 6) return $('#perr').textContent = 'Min 6 akshar'; if(a !== b) return $('#perr').textContent = 'Passwords do not match';
    const { error } = await Cloud.sb.auth.updateUser({ password:a }); if(error) return $('#perr').textContent = error.message;
    Sheet.close(); toast('Password badlayo', 'ok');
  },
  /* current password is checked first, then the new one is saved (teacher or student) */
  async changePassword(cur, nw){
    if(!this.user) throw new Error('Please log in first'); if(nw.length < 6) throw new Error('New password must be at least 6 characters');
    const c = await Cloud.sb.auth.signInWithPassword({ email:this.user.email, password:cur }); if(c.error) throw new Error('Current password is wrong');
    const { error } = await Cloud.sb.auth.updateUser({ password:nw }); if(error) throw error;
  },
  async logout(){ try{ App.snapClear(); }catch(e){} try{ await Cloud.sb?.auth.signOut(); }catch(e){} this.apply(null); }
};
