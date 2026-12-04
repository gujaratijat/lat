/* cloud.js - Supabase connection (keeps the login session) + online badge + call to the server function bec-auth */
const Cloud = {
  sb:null, online:false,
  init(){
    try{
      if(window.supabase) this.sb = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
        auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true },
        global:{ fetch:(url, o = {}) => { const h = {}; new Headers(o.headers).forEach((v, k) => h[k] = v); return fetch(url, { ...o, headers:h }); } }
      });
    }catch(e){ this.sb = null; }
    return this.sb;
  },
  /* server-side actions that need the service key: student_set_password, teacher_set_password */
  async fn(action, body){
    if(!this.sb) throw new Error('Offline: not connected to the server');
    const { data, error } = await this.sb.functions.invoke('quick-worker', { body:{ action, ...body } });
    if(error){ let m = error.name === 'FunctionsFetchError' ? 'Server function "quick-worker" not found. Is it deployed in Supabase > Edge Functions (exact name quick-worker)?' : error.message; try{ const j = await error.context.json(); if(j && j.error) m = j.error; }catch(e){} throw new Error(m); }
    if(data && data.error) throw new Error(data.error);
    return data;
  },
  async ping(){
    if(!this.sb) return this.set(false);
    try{ const { error } = await this.sb.from('tests').select('id', { head:true, count:'exact' }).limit(1); return this.set(!error); }
    catch(e){ return this.set(false); }
  },
  set(on){
    this.online = on; const b = $('#cloud-badge');
    if(b){ b.textContent = on ? 'Cloud: Online' : 'Offline'; b.className = 'badge ' + (on ? 'b-ok' : 'b-wr'); }
    document.querySelectorAll('.cl').forEach(e => e.classList.toggle('off', !on));
    return on;
  }
};
