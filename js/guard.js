/* guard.js - student side only: no copy / cut / paste / select / drag / right-click (typing into the password field may still be pasted) */
(() => {
  const on = () => typeof App !== 'undefined' && App.role === 'student', pw = e => e.target && e.target.type === 'password';
  ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart'].forEach(ev => document.addEventListener(ev, e => {
    if(!on()) return; if(ev === 'selectstart' && e.target && /^(INPUT|TEXTAREA)$/.test(e.target.nodeName || (e.target.parentElement || {}).nodeName)) return; e.preventDefault();
  }, true));
  document.addEventListener('paste', e => { if(on() && !pw(e)) e.preventDefault(); }, true);
  document.addEventListener('keydown', e => { if(on() && (e.ctrlKey || e.metaKey) && ['c', 'x', 'v', 'a', 'u', 's', 'p'].includes(e.key.toLowerCase()) && !(e.key.toLowerCase() === 'v' && pw(e)) && !(e.key.toLowerCase() === 'a' && /^(INPUT|TEXTAREA)$/.test(e.target.nodeName))) e.preventDefault(); }, true);
  const sync = () => { const v = !!on(); if(document.body.classList.contains('nocopy') !== v) document.body.classList.toggle('nocopy', v); }; sync(); setInterval(sync, 700);
})();
