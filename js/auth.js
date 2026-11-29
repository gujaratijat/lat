/* auth.js - teacher PIN (6 characters: letters / digits / symbols). LEVEL A = this device only:
   salted SHA-256 in localStorage, 3 wrong tries -> lock 15 min, then 1 h, then 24 h.
   No default PIN exists in the code: first run asks the teacher to create one.
   LEVEL B (server: Edge Function + recovery code + RLS) replaces this in phase 2/6. */
const Auth = {
  ok:false, tick:null,
  LOCKS:[15 * 60e3, 60 * 60e3, 24 * 60 * 60e3],
  st(){ return LS.get('tlock', { f:0, u:0, r:0 }); },
  async hash(pin, salt){
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  },
  request(after){
    if(this.ok){ after ? after() : App.go('teacher'); return; }
    this.after = after || (() => App.go('teacher'));
    LS.get('tpin') ? this.loginSheet() : this.setupSheet();
  },
  pwField(id, label){
    return `<label class="fld"><span>${label}</span><div class="pw"><input id="${id}" type="password" maxlength="6" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="6 characters">
      <button type="button" class="ib" data-eye aria-label="Hold to show">${ic('eye')}</button></div></label>`;
  },
  wire(){ $$('#sheet .pw').forEach(p => holdReveal($('input', p), $('[data-eye]', p))); },
  setupSheet(){
    Sheet.open(`<h3>Create Teacher PIN</h3><p style="text-align:center;color:var(--onv);margin:-6px 0 16px;font-size:13px">6 characters: letters, numbers or symbols</p>
      ${this.pwField('np1', 'New PIN')}${this.pwField('np2', 'Confirm PIN')}<div class="err" id="perr"></div>
      <button class="btn f w" onclick="Auth.create()">Save PIN</button>`);
    this.wire();
  },
  async create(){
    const a = $('#np1').value, b = $('#np2').value;
    if(a.length !== 6) return $('#perr').textContent = 'PIN must be exactly 6 characters';
    if(a !== b) return $('#perr').textContent = 'PINs do not match';
    const salt = crypto.getRandomValues(new Uint8Array(8)).join('');
    LS.set('tpin', { salt, hash:await this.hash(a, salt) }); this.ok = true; Sheet.close(); toast('PIN saved', 'ok'); this.after();
  },
  loginSheet(){
    Sheet.open(`<h3>Teacher Login</h3>${this.pwField('lp', 'PIN')}<div class="err" id="perr"></div>
      <button class="btn f w" id="lbtn" onclick="Auth.login()">Login</button>
      <p style="text-align:center;font-size:12px;color:var(--onv);margin:14px 0 0">Hold the eye button to check what you typed.</p>`);
    this.wire(); $('#lp').onkeydown = e => { if(e.key === 'Enter') this.login(); };
    clearInterval(this.tick); this.lockUI(); this.tick = setInterval(() => this.lockUI(), 1000); setTimeout(() => $('#lp')?.focus(), 80);
  },
  lockUI(){
    if(!$('#lp')){ clearInterval(this.tick); return; }
    const left = this.st().u - Date.now(), locked = left > 0;
    $('#lp').disabled = $('#lbtn').disabled = locked;
    if(locked){ const s = Math.ceil(left / 1000); $('#perr').textContent = `Locked. Try again in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  },
  async login(){
    const s = this.st(); if(s.u > Date.now()) return;
    const rec = LS.get('tpin'), pin = $('#lp').value;
    if(await this.hash(pin, rec.salt) === rec.hash){ LS.set('tlock', { f:0, u:0, r:0 }); this.ok = true; clearInterval(this.tick); Sheet.close(); this.after(); return; }
    s.f++;
    if(s.f >= 3){ s.u = Date.now() + this.LOCKS[Math.min(s.r, 2)]; s.r++; s.f = 0; }
    LS.set('tlock', s);
    $('#lp').value = ''; $('.sheet').classList.remove('shake'); void $('.sheet').offsetWidth; $('.sheet').classList.add('shake');
    s.u > Date.now() ? this.lockUI() : $('#perr').textContent = `Wrong PIN. ${3 - s.f} attempt(s) left`;
  }
};
