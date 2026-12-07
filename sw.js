/* sw.js - service worker of the Bharat Education Center portal.
   - app files: network first (so a new GitHub Pages version shows at once), cached copy when offline
   - CDN scripts / fonts: cached after first use
   - Supabase (data + login + functions): NEVER touched, always goes straight to the network
   - daily reminder: shows a notification (also from Periodic Background Sync where the phone allows it) */
const VER = 'bec-v26', CFG_CACHE = 'bec-cfg';
const SHELL = ['./', 'index.html', 'theme.css', 'pages.css', 'css/p6.css', 'manifest.webmanifest', 'assets/bharat-logo.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/kill.js', 'js/config.js', 'js/i18n.js', 'js/i18n-p6.js', 'js/data.js', 'js/loader.js', 'js/cloud.js', 'js/core.js', 'js/auth.js', 'js/s-profile.js', 'js/app.js', 'js/guard.js', 'js/pull.js', 'js/pwa.js', 'js/pdf.js',
  'js/s-daily.js', 'js/s-results.js', 'js/s-status.js', 'js/s-study.js', 'js/s-tests.js', 'js/t-attendance.js', 'js/t-learning.js', 'js/t-material.js', 'js/t-reports.js', 'js/t-settings.js', 'js/t-students.js', 'js/t-tests.js', 'js/book.js', 'js/dash.js', 'js/report.js'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VER).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache:'reload' })).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER && k !== CFG_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if(r.method !== 'GET') return;
  if(/\.supabase\.(co|in)$/.test(u.hostname)) return;                                   /* data, login, edge functions: always live */
  if(u.origin === location.origin){                                                     /* the portal itself: show the saved copy at once, refresh it in the background */
    e.respondWith(caches.open(VER).then(c => c.match(r, { ignoreSearch:true }).then(m => {
      const f = fetch(r, { cache:'no-cache' }).then(res => { if(res.ok) c.put(r, res.clone()); return res; }).catch(() => m || (r.mode === 'navigate' ? c.match('index.html') : Response.error()));
      return m || f;
    })));
    return;
  }
  if(/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname)){   /* libraries and fonts: cache, refresh in background */
    e.respondWith(caches.open(VER).then(c => c.match(r).then(m => { const f = fetch(r).then(res => { if(res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => m); return m || f; })));
  }
});

/* ---------- reminder ---------- */
const istNow = () => { const p = new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Kolkata', hour12:false, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' }).formatToParts(new Date()).reduce((a, x) => (a[x.type] = x.value, a), {}); return { date:`${p.year}-${p.month}-${p.day}`, mins:(+p.hour % 24) * 60 + +p.minute }; };
async function cfgGet(){ try{ const c = await caches.open(CFG_CACHE), r = await c.match('/__reminder'); return r ? await r.json() : null; }catch(e){ return null; } }
async function cfgSet(o){ const c = await caches.open(CFG_CACHE); await c.put('/__reminder', new Response(JSON.stringify(o), { headers:{ 'Content-Type':'application/json' } })); }
async function remindIfDue(){
  const c = await cfgGet(); if(!c || !c.on) return; const n = istNow();
  if(c.last === n.date || n.mins < c.h * 60 + c.m) return;                              /* not yet, or already shown today */
  c.last = n.date; await cfgSet(c);
  await self.registration.showNotification(c.title || 'Time to learn!', { body:c.body || 'Your daily words are waiting. Keep your streak going.', icon:'icons/icon-192.png', badge:'icons/icon-192.png', tag:'bec-daily', renotify:false, data:{ url:'./' } });
}
self.addEventListener('message', e => { const d = e.data || {}; if(d.type === 'reminder'){ e.waitUntil(cfgSet(d.cfg)); } if(d.type === 'check'){ e.waitUntil(remindIfDue()); } });
self.addEventListener('periodicsync', e => { if(e.tag === 'bec-reminder') e.waitUntil(remindIfDue()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type:'window', includeUncontrolled:true }).then(ws => { for(const w of ws){ if('focus' in w) return w.focus(); } return self.clients.openWindow((e.notification.data && e.notification.data.url) || './'); }));
});
