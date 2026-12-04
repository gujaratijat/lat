/* t-settings.js - Teacher settings (gear icon): change password, backup, delete results, database / storage size */
const TSET = {
  async render(){
    const sz = await DB.get('v_table_sizes', { limit:8, nocache:true }), st = await DB.get('v_storage_used', { nocache:true }), mb = b => (b / 1048576).toFixed(1) + ' MB';
    return head('Settings') + `<div class="card"><h3 style="margin:0 0 4px;font-size:15px">Change teacher password</h3><p class="mut" style="margin:0 0 10px">${esc(Auth.user?.email || '')}</p><div class="gridf">${Auth.pwField('sp-o', 'Current password')}${Auth.pwField('sp-n', 'New password (min 6)')}${Auth.pwField('sp-c', 'Confirm new password')}</div><button class="btn f" onclick="TSET.pw()">Save password</button></div>
      <div class="card"><h3 style="margin:0 0 12px;font-size:15px">Backup</h3><button class="btn" onclick="TSET.backup()">Download backup (JSON)</button><p class="mut">Tests, results, students, materials, notices.</p></div>
      <div class="card"><h3 style="margin:0 0 8px;font-size:15px">Storage</h3>${st.map(s => `<div class="li"><div class="t">${esc(s.bucket_id)}</div><span class="mut">${s.files} files • ${mb(s.bytes)}</span></div>`).join('') || empty('Storage data nathi.')}<h4 style="margin:12px 0 2px">Biggest tables</h4>${sz.map(s => `<div class="li"><div class="t">${esc(s.tbl)}</div><span class="mut">${s.rows} rows • ${mb(s.bytes)}</span></div>`).join('')}</div>
      <div class="card"><h3 style="margin:0 0 8px;font-size:15px;color:var(--er)">Danger zone</h3><button class="btn er" onclick="TSET.wipe()">Delete ALL results</button></div>${(setTimeout(() => $$('.pw').forEach(p => holdReveal($('input', p), $('[data-eye]', p))), 0), '')}`;
  },
  async pw(){ const n = $('#sp-n').value; if(n !== $('#sp-c').value) return toast('Password match nathi thato', 'err'); if(await safe(() => Auth.changePassword($('#sp-o').value, n), 'Password badlayo')) App.render(); },
  async backup(){ const out = { at:new Date().toISOString() }; for(const t of ['tests', 'results', 'students', 'materials', 'retake_requests', 'class_notices', 'batch_schedule']) out[t] = await DB.get(t, { limit:5000, nocache:true }); download(`bec-backup-${ymd()}.json`, new Blob([JSON.stringify(out, null, 1)], { type:'application/json' })); toast('Backup downloaded', 'ok'); },
  async wipe(){ if(await dlg('Badha results delete thase. Pachhi parat nahi aave. Continue?', [{ t:'Cancel', v:false }, { t:'Delete all', v:true, c:'er' }]) && await safe(async () => { const { error } = await Cloud.sb.from('results').delete().gte('id', 0); if(error) throw error; }, 'All results deleted')) App.render(); }
};
App.reg('teacher', 'settings', () => TSET.render());
