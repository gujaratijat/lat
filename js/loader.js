/* loader.js - one running progress bar + percentage for the whole app.
   Loader.run(setFn) = a bar that always moves (never jumps to 100), Loader.begin()/end() wrap network calls and show a popup when something takes long. */
const Loader = {
  /* animated number: creeps while waiting, follows the real value, then rushes to 100 when finish() is called */
  run(set){ const r = { real:0, cr:0, v:0, done:false, cb:null, last:0 };
    const tick = () => { if(r.stop) return; if(!r.done){ r.cr += (92 - r.cr) * .014; const tg = Math.min(95, Math.max(r.real, r.cr)); r.v += (tg - r.v) * .09; }
      else r.v += (100 - r.v) * .28 + .4; if(r.v > 100) r.v = 100; const n = Math.round(r.v); if(n !== r.last){ r.last = n; set(n); }
      if(r.done && r.v >= 99.9){ r.stop = true; set(100); r.cb && setTimeout(r.cb, 180); return; } requestAnimationFrame(tick); };
    r.finish = cb => { r.done = true; r.cb = cb; }; r.stop = false; set(0); requestAnimationFrame(tick); return r; },
  n:0, w:0, run1:null, el:null, tm:null, fin:null,
  begin(write){ this.n++; if(write) this.w++; clearTimeout(this.fin); if(this.n === 1 && !this.el){ clearTimeout(this.tm); this.tm = setTimeout(() => this.show(), 420); } },
  end(write){ this.n = Math.max(0, this.n - 1); if(write) this.w = Math.max(0, this.w - 1); if(this.n === 0){ clearTimeout(this.fin); this.fin = setTimeout(() => this.hide(), 220); } },
  want(){ return !document.getElementById('bk') && !!document.querySelector('.skel'); },   /* only when nothing is on screen yet (empty skeleton) */
  show(){ if(this.n === 0 || this.el || !this.want()) return; const d = document.createElement('div'); d.id = 'ld-pop';
    d.innerHTML = '<div class="ld-card"><div class="bk-sp"></div><b class="ld-pc">0%</b><div class="bk-pb"><i></i></div><small>' + (window.t ? t('Loading…') : 'Loading…') + '</small></div>'; document.body.appendChild(d); this.el = d;
    const pc = d.querySelector('.ld-pc'), bar = d.querySelector('.bk-pb i'); this.run1 = this.run(n => { pc.textContent = n + '%'; bar.style.width = n + '%'; });
    clearInterval(this.iv); this.iv = setInterval(() => { if(!this.want()){ clearInterval(this.iv); this.hide(true); } }, 120); },
  hide(force){ clearTimeout(this.tm); clearInterval(this.iv); if(this.n > 0 && !force) return; const d = this.el, r = this.run1; if(!d){ return; } this.el = null; this.run1 = null; if(force){ r.stop = true; d.classList.add('out'); setTimeout(() => d.remove(), 300); return; } r.finish(() => { d.classList.add('out'); setTimeout(() => d.remove(), 300); }); }
};
