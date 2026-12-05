/* kill.js - removes old service workers and old cached copies so the newest files always load.
   Does NOT touch the login or any saved data. It reloads the page once, only if it actually removed something. */
(async () => {
  try{
    let hit = false;
    if(navigator.serviceWorker){ const rs = await navigator.serviceWorker.getRegistrations(); for(const r of rs){ const u = (r.active || r.waiting || r.installing || {}).scriptURL || ''; if(/\/sw\.js$/.test(u)) continue; await r.unregister(); hit = true; } }   /* keep our own sw.js (PWA) */
    if(window.caches){ const ks = await caches.keys(); for(const k of ks){ if(/^bec-/.test(k)) continue; await caches.delete(k); hit = true; }   /* keep our bec-* caches */ }
    if(hit && !sessionStorage.getItem('bec_killed')){ sessionStorage.setItem('bec_killed', '1'); location.reload(); }
  }catch(e){}
})();
