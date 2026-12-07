/* cloud.js - Supabase connection (keeps the login session) + online badge + call to the server function CFG.FUNC */
const Cloud = {
  sb:null, online:false,
  init(){
    try{
      if(window.supabase) this.sb = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
        auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true },
        global:{ fetch:(url, o = {}) => { const h = {}; new Headers(o.headers).forEach((v, k) => h[k] = v); const w = !/^(GET|HEAD)$/i.test(o.method || 'GET') && !/\/auth\/v1\//.test(String(url));   /* any write clears the read cache */
          if(w && typeof DB !== 'undefined') DB._bust(); const q = !/reading_progress|material_highlights|\/auth\/v1\/|heartbeat|presence/.test(String(url)) && typeof Loader !== 'undefined'; if(q) Loader.begin(w); const r = fetch(url, { ...o, headers:h }); if(q) r.then(() => Loader.end(w), () => Loader.end(w)); if(w) r.finally(() => typeof DB !== 'undefined' && DB._bust()).catch(() => {}); return r; } }
      });
    }catch(e){ this.sb = null; }
    return this.sb;
  },
  /* server-side actions that need the service key: student_set_password, teacher_set_password */
  async fn(action, body){
    if(!this.sb) throw new Error('Offline: not connected to the server');
    const { data, error } = await this.sb.functions.invoke(CFG.FUNC, { body:{ action, ...body } });
    if(error){ let m = error.name === 'FunctionsFetchError' ? 'Server function not found. Deploy it in Supabase > Edge Functions with the exact name: ' + CFG.FUNC : error.message; try{ const j = await error.context.json(); if(j && j.error) m = j.error; }catch(e){} throw new Error(m); }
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
