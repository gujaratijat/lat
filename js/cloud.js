/* cloud.js - Supabase connection + online badge */
const Cloud = {
  sb:null, online:false,
  init(){
    try{
      if(window.supabase) this.sb = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
        global:{ fetch:(url, o = {}) => { const h = {}; new Headers(o.headers).forEach((v, k) => h[k] = v); return fetch(url, { ...o, headers:h }); } }
      });
    }catch(e){ this.sb = null; }
    return this.sb;
  },
  async ping(){
    if(!this.sb) return this.set(false);
    try{ const { error } = await this.sb.from('tests').select('id', { head:true, count:'exact' }).limit(1); return this.set(!error); }
    catch(e){ return this.set(false); }
  },
  set(on){
    this.online = on; const b = $('#cloud-badge');
    if(b){ b.textContent = on ? 'Cloud: Online' : 'Offline'; b.className = 'badge ' + (on ? 'b-ok' : 'b-wr'); }
    return on;
  }
};
