/* kill.js - removes old service workers and old cached copies so the newest files always load.
   Does NOT touch the login or any saved data. It reloads the page once, only if it actually removed something. */
(async () => {
  try{
    let hit = false;
    if(navigator.serviceWorker){ const rs = await navigator.serviceWorker.getRegistrations(); for(const r of rs){ await r.unregister(); hit = true; } }
    if(window.caches){ const ks = await caches.keys(); for(const k of ks){ await caches.delete(k); hit = true; } }
    if(hit && !sessionStorage.getItem('bec_killed')){ sessionStorage.setItem('bec_killed', '1'); location.reload(); }
  }catch(e){}
})();
