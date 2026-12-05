/* pull.js - pull down at the top = refresh, light rubber-band bounce at the end of a page. Only .page / .foot are moved (fixed bars stay put). */
(() => {
  let y0 = 0, dy = 0, mode = '', busy = false;
  const els = () => [...document.querySelectorAll('.page,.foot')], blocked = () => document.body.style.overflow === 'hidden' || document.querySelector('#sheet.on,#sheet.open,.ov');
  const ind = document.createElement('div'); ind.id = 'ptr'; ind.innerHTML = '<span></span>'; document.addEventListener('DOMContentLoaded', () => document.body.appendChild(ind));
  const move = (px, smooth) => { els().forEach(e => { e.style.transition = smooth ? 'transform .32s cubic-bezier(.2,.9,.3,1.3)' : 'none'; e.style.transform = px ? `translateY(${px}px)` : ''; }); };
  const atTop = () => (document.scrollingElement || document.documentElement).scrollTop <= 0, atEnd = () => { const s = document.scrollingElement || document.documentElement; return s.scrollTop + innerHeight >= s.scrollHeight - 1; };
  addEventListener('touchstart', e => { if(busy || blocked() || e.touches.length !== 1) return; y0 = e.touches[0].clientY; dy = 0; mode = ''; }, { passive:true });
  addEventListener('touchmove', e => {
    if(busy || !y0) return; const d = e.touches[0].clientY - y0;
    if(!mode){ if(d > 6 && atTop()) mode = 'pull'; else if(d < -6 && atEnd()) mode = 'end'; else return; }
    dy = mode === 'pull' ? Math.max(0, d) : Math.min(0, d); const px = Math.sign(dy) * Math.min(Math.abs(dy) * .4, mode === 'pull' ? 90 : 36);
    move(px); if(mode === 'pull'){ ind.style.opacity = Math.min(1, Math.abs(px) / 60); ind.style.transform = `translate(-50%,${Math.min(px, 70) - 44}px) rotate(${px * 4}deg)`; ind.classList.toggle('go', px >= 60); }
  }, { passive:true });
  const end = async () => {
    if(!y0) return; const was = mode, ok = was === 'pull' && Math.min(Math.abs(dy) * .4, 90) >= 60; y0 = 0; mode = '';
    if(ok){ busy = true; move(48, true); ind.classList.add('spin'); ind.style.transform = 'translate(-50%,10px)'; ind.style.opacity = 1;
      try{ if(typeof DB !== 'undefined' && DB.clear) DB.clear(); await App.render(); }catch(e){} setTimeout(() => { busy = false; ind.classList.remove('spin', 'go'); ind.style.opacity = 0; ind.style.transform = 'translate(-50%,-44px)'; move(0, true); }, 500); }
    else { ind.style.opacity = 0; ind.style.transform = 'translate(-50%,-44px)'; move(0, true); }
  };
  addEventListener('touchend', end, { passive:true }); addEventListener('touchcancel', end, { passive:true });
})();
