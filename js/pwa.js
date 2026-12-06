/* pwa.js - install button (PWA), service worker and the daily reminder.
   Reminder time is in India time (IST) and is saved on this phone only.  A web page can show a reminder while the app is open or in the
   background; for reminders when the app is fully closed use the Android app (android/ folder), which uses the phone's alarm clock. */
const Pwa = {
  ev:null, reg:null,
  async init(){
    try{ if('serviceWorker' in navigator && location.protocol.startsWith('http')){ const had = !!navigator.serviceWorker.controller; let done = 0;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if(had && !done){ done = 1; location.reload(); } });   /* a new version took over: reload once so the new files show */
      this.reg = await navigator.serviceWorker.register('sw.js', { updateViaCache:'none' }); await navigator.serviceWorker.ready; this.push();
      const chk = () => { try{ this.reg.update(); }catch(e){} }; chk(); document.addEventListener('visibilitychange', () => { if(!document.hidden) chk(); }); } }catch(e){}
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.ev = e; this.refresh(); });
    addEventListener('appinstalled', () => { this.ev = null; toast(t('App installed'), 'ok'); this.refresh(); });
    setInterval(() => this.tick(), 30000); document.addEventListener('visibilitychange', () => { if(!document.hidden) this.tick(); }); this.tick();
  },
  cfg(){ return LS.get('reminder', { on:false, h:18, m:0, last:'' }); },
  standalone(){ return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || !!window.AndroidBridge; },
  async install(){ if(!this.ev) return; this.ev.prompt(); try{ await this.ev.userChoice; }catch(e){} this.ev = null; this.refresh(); },
  /* ---- reminder ---- */
  hhmm(c){ return String(c.h).padStart(2, '0') + ':' + String(c.m).padStart(2, '0'); },
  async set(on){
    const c = this.cfg(), v = ($('#rem-t') || {}).value || this.hhmm(c); c.h = +v.slice(0, 2) || 0; c.m = +v.slice(3, 5) || 0;
    if(on){
      if(window.AndroidBridge && AndroidBridge.setReminder){ try{ AndroidBridge.setReminder(c.h, c.m); }catch(e){} }
      else if('Notification' in window){ let p = Notification.permission; if(p === 'default') p = await Notification.requestPermission(); if(p !== 'granted'){ toast(t('Notifications are blocked. Allow them in the browser settings.'), 'err'); c.on = false; LS.set('reminder', c); return this.refresh(); } }
      try{ if(this.reg && this.reg.periodicSync) await this.reg.periodicSync.register('bec-reminder', { minInterval:6 * 3600 * 1000 }); }catch(e){}
    }else if(window.AndroidBridge && AndroidBridge.cancelReminder){ try{ AndroidBridge.cancelReminder(); }catch(e){} }
    c.on = !!on; if(!on) c.last = c.last || ''; LS.set('reminder', c); this.push(); this.refresh(); toast(on ? t('Reminder is on at {t}', { t:this.hhmm(c) }) : t('Reminder is off'), 'ok');
  },
  push(){ const c = this.cfg(), m = { type:'reminder', cfg:{ on:c.on && !window.AndroidBridge, h:c.h, m:c.m, last:c.last, title:t('Time to learn!'), body:t('Your daily words are waiting. Keep your streak going.') } };
    try{ const sw = navigator.serviceWorker && navigator.serviceWorker.controller; if(sw) sw.postMessage(m); else if(this.reg && this.reg.active) this.reg.active.postMessage(m); }catch(e){} },
  done(){ try{ if(typeof Learn !== 'undefined' && Learn.dayStats){ const s = Learn.dayStats(); return s.total > 0 && s.done >= s.total; } }catch(e){} return false; },
  tick(){                                                                       /* page open: fire at the chosen time (once a day) */
    const c = this.cfg(); if(!c.on || window.AndroidBridge || !('Notification' in window) || Notification.permission !== 'granted') return;
    const p = new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Kolkata', hour12:false, hour:'2-digit', minute:'2-digit' }).formatToParts(new Date()).reduce((a, x) => (a[x.type] = x.value, a), {}), mins = (+p.hour % 24) * 60 + +p.minute, today = ymd();
    if(c.last === today || mins < c.h * 60 + c.m) return; c.last = today; LS.set('reminder', c); this.push(); if(this.done()) return;
    const o = { body:t('Your daily words are waiting. Keep your streak going.'), icon:'icons/icon-192.png', badge:'icons/icon-192.png', tag:'bec-daily', data:{ url:'./' } };
    try{ if(this.reg && this.reg.showNotification) Promise.resolve(this.reg.showNotification(t('Time to learn!'), o)).catch(() => {}); else new Notification(t('Time to learn!'), o); }catch(e){}
  },
  /* ---- small card shown on the student Results page ---- */
  panel(){
    const c = this.cfg(), inst = !this.standalone() && this.ev;
    return `<div class="card" id="pwa-card"><b>${t('Daily reminder')}</b><p class="mut">${t('Reminders work while the app is open or in the background. For closed-app reminders use the Android app.')}</p>
      <div class="gridf"><label class="fld"><span>${t('Reminder time')} (IST)</span><input id="rem-t" type="time" value="${this.hhmm(c)}"></label>
      <div class="fld"><span>&nbsp;</span><div class="acts2">${c.on ? `<button class="btn sm" onclick="Pwa.set(true)">${t('Save')}</button><button class="btn sm er" onclick="Pwa.set(false)">${t('Turn off reminder')}</button>` : `<button class="btn sm f" onclick="Pwa.set(true)">${t('Turn on reminder')}</button>`}${inst ? `<button class="btn sm" onclick="Pwa.install()">${t('Install app')}</button>` : ''}</div></div></div></div>`;
  },
  refresh(){ const e = $('#pwa-card'); if(e) e.outerHTML = this.panel(); }
};
Pwa.init();
