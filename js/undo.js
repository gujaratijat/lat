/* undo.js - ONE undo helper for the whole teacher panel.
   Undo.snack(message, onUndo)  -> snackbar with an "Undo" button for 8 seconds.
   Deleting is done at once (and kept): students stay in the list with deleted_at, tests are copied to deleted_items.
   "Recently deleted" (7 days) lets the teacher restore later, even after the snackbar is gone. */
const Undo = {
  MS:8000,
  snack(msg, onUndo, ms = this.MS){
    const el = document.createElement('div'); el.className = 'sn undo';
    el.innerHTML = `<span>${esc(t(String(msg)))}</span><button type="button">${esc(t('Undo'))}</button>`;
    $('#snack').appendChild(el); let gone = false;
    const bye = () => { if(gone) return; gone = true; el.style.transition = 'opacity .3s'; el.style.opacity = 0; setTimeout(() => el.remove(), 320); };
    el.querySelector('button').onclick = async () => { if(gone) return; bye(); try{ await onUndo(); toast('Restored', 'ok'); App.render(); }catch(e){ toast(e.message || String(e), 'err'); } };
    setTimeout(bye, ms);
  },
  /* tests: keep a copy (with its assignments) in deleted_items, then delete */
  async archiveTest(test){
    const asg = await DB.get('test_assignments', { f:q => q.eq('test_id', String(test.id)), nocache:true });
    const row = (await DB.ins('deleted_items', [{ kind:'test', label:test.title, payload:test, extra:asg, deleted_at:new Date().toISOString() }]))[0];
    await DB.del('test_assignments', 'test_id', String(test.id)); await DB.del('tests', 'id', test.id);
    return row.id;
  },
  restore(id){ return DB.rpc('restore_deleted', { p_id:id }); },
  /* ---- the bin ---- */
  async bin(){
    const lim = new Date(Date.now() - 7 * 864e5).toISOString();
    try{ await Cloud.sb.from('deleted_items').delete().lt('deleted_at', lim); }catch(e){}
    const [tests, stu] = await Promise.all([DB.get('deleted_items', { f:q => q.gte('deleted_at', lim), order:'deleted_at', asc:false, nocache:true }), DB.get('students', { f:q => q.not('deleted_at', 'is', null).gte('deleted_at', lim), order:'deleted_at', asc:false, nocache:true })]);
    const sx = stu.filter(s => s.approved !== false);   /* rejected requests are not shown */
    const row = (k, id, title, sub) => `<div class="li"><div class="t"><b>${esc(title)}</b><small style="color:var(--onv)">${esc(sub)}</small></div><button class="btn sm ok" onclick="Undo.back('${k}',${id})">${t('Restore')}</button></div>`;
    Sheet.open(`<h3>${t('Recently deleted')}</h3><p class="mut">${t('Items stay here for 7 days.')}</p>
      <h4 style="margin:10px 0 2px">${t('Students')} (${sx.length})</h4>${sx.map(s => row('s', s.id, s.name, fmtDate(s.deleted_at))).join('') || empty('Nothing here.')}
      <h4 style="margin:14px 0 2px">${t('Tests')} (${tests.length})</h4>${tests.map(x => row('t', x.id, x.label || 'Test', fmtDate(x.deleted_at))).join('') || empty('Nothing here.')}`, true, 'wide');
  },
  async back(k, id){
    if(!await safe(() => k === 's' ? DB.upd('students', { deleted_at:null }, 'id', id) : this.restore(id), 'Restored')) return;
    Sheet.close(); App.render();
  }
};
