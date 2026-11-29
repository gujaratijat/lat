/* t-material.js - Teacher > Study Material: Material (booklets) | Words | Topics & Plan | Assignments(tasks) */
const TM = {
  tab:'mat', mats:[], topics:[], words:[], assigns:[], settings:[], stu:[], editId:null, filterTopic:'',
  async render(){
    if(App.params && App.params.topic){ this.filterTopic = App.params.topic; this.tab = 'mat'; App.params = {}; }
    const tabs = subtabs([['mat', 'Material'], ['words', 'Words'], ['topics', 'Topics & Plan'], ['tasks', 'Assignments']], this.tab, 'TM.go');
    [this.mats, this.topics, this.stu] = await Promise.all([DB.get('materials', { order:'sort_order', limit:1000 }), DB.get('word_topics', { order:'id' }), DB.get('students', { cols:'batch,approved', f:q => q.is('deleted_at', null) })]);
    return tabs + await this[this.tab]();
  },
  go(t){ this.tab = t; App.render(); },
  /* ============ MATERIAL ============ */
  async mat(){
    const m = this.mats.find(x => same(x.id, this.editId)) || {}, subs = uniq(this.mats.map(x => x.subject).filter(Boolean)), tops = uniq(this.mats.map(x => x.topic).filter(Boolean));
    const list = this.mats.filter(x => !this.filterTopic || x.topic === this.filterTopic), g = {};
    list.forEach(x => { const k = (x.subject || 'General') + ' › ' + (x.topic || 'General'); (g[k] = g[k] || []).push(x); });
    return `<div class="card"><h3 style="margin:0 0 12px;font-size:15px">${this.editId ? 'Edit material' : 'Add material'}</h3><div class="gridf">
      <label class="fld wide"><span>Title *</span><input id="m-title" value="${esc(m.title || '')}" placeholder="e.g. Chapter 1 - Number System"></label>
      <label class="fld"><span>Subject</span><input id="m-sub" list="m-sl" value="${esc(m.subject || '')}"></label><datalist id="m-sl">${subs.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
      <label class="fld"><span>Topic (booklet) *</span><input id="m-top" list="m-tl" value="${esc(m.topic || '')}"></label><datalist id="m-tl">${tops.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
      <label class="fld"><span>Type</span><select id="m-type" onchange="TM.typeUI()">${opts([['text', 'Notes (text)'], ['pdf', 'PDF'], ['image', 'Image'], ['video', 'Video (YouTube link)'], ['audio', 'Audio'], ['link', 'Website link']], m.type || 'text')}</select></label>
      <label class="fld"><span>Order no.</span><input id="m-ord" type="number" value="${m.sort_order || 0}"></label>
      <label class="fld wide" id="m-url-w"><span>URL / YouTube link</span><input id="m-url" value="${esc(m.url || '')}" placeholder="https://..."></label>
      <label class="fld wide" id="m-file-w"><span>...ya file upload (PDF/Image/Audio, max 25 MB)</span><input id="m-file" type="file" accept="application/pdf,image/*,audio/*"></label>
      <label class="fld wide" id="m-txt-w"><span>Notes (# heading, ## sub, - bullet, **bold**, --- page break)</span><textarea id="m-txt" style="min-height:150px">${esc(m.content || '')}</textarea></label></div>
      <div class="acts2" style="margin-top:12px"><button class="btn f" onclick="TM.saveMat()">${this.editId ? 'Update' : 'Save'}</button>${this.editId ? '<button class="btn" onclick="TM.editId=null;App.render()">Cancel</button>' : ''}</div></div>
      <div class="card"><div class="ph-row"><b>Booklets ${this.filterTopic ? '• ' + esc(this.filterTopic) : ''}</b>${this.filterTopic ? '<button class="btn sm" onclick="TM.filterTopic=\'\';App.render()">Show all</button>' : ''}</div>
      ${Object.entries(g).map(([k, ms]) => `<h4 style="margin:12px 0 2px">${esc(k)}</h4>${ms.map(x => `<div class="li"><div class="t"><b>${esc(x.title)}</b><small style="color:var(--onv)">${esc(x.type)} • #${x.sort_order || 0}${x.file_bytes ? ' • ' + Math.round(x.file_bytes / 1024) + ' KB' : ''}</small></div><div class="acts2"><button class="btn sm" onclick="TM.editMat(${x.id})">Edit</button><button class="btn sm er ic-only" onclick="TM.delMat(${x.id})">✕</button></div></div>`).join('')}`).join('') || empty('Hajhi material nathi.')}</div><script>TM.typeUI()</script>`;
  },
  typeUI(){ const t = val('m-type'); ['m-url-w', 'm-file-w', 'm-txt-w'].forEach(id => $('#' + id)?.classList.add('hidden')); if(t === 'text') $('#m-txt-w').classList.remove('hidden'); else if(t === 'link' || t === 'video') $('#m-url-w').classList.remove('hidden'); else { $('#m-file-w').classList.remove('hidden'); $('#m-url-w').classList.remove('hidden'); } },
  editMat(id){ this.editId = id; App.render().then?.(); setTimeout(() => { this.typeUI(); scrollTo({ top:0, behavior:'smooth' }); }, 300); },
  async delMat(id){ if(await dlg('Aa material delete karvu?', [{ t:'Cancel', v:false }, { t:'Delete', v:true, c:'er' }]) && await safe(() => DB.del('materials', 'id', id), 'Deleted')) App.render(); },
  /* resize big images before upload to save storage */
  async shrink(f){ if(!/^image\//.test(f.type) || f.size < 300e3) return f; const im = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(b => r(new File([b], f.name.replace(/\.\w+$/, '.jpg'), { type:'image/jpeg' })), 'image/jpeg', .8)); },
  async saveMat(){
    const type = val('m-type'), title = val('m-title'), top = val('m-top'); if(!title || !top) return toast('Title ane Topic jaruri', 'err');
    let url = val('m-url'), path = null, bytes = null, f = $('#m-file')?.files[0];
    if(type === 'text' && !val('m-txt')) return toast('Notes lakho', 'err');
    if(f){ if(f.size > 25e6) return toast('File 25 MB thi moti chhe', 'err'); f = await this.shrink(f); path = `materials/${Date.now()}-${f.name.replace(/[^\w.\-]/g, '_')}`; bytes = f.size;
      const up = await Cloud.sb.storage.from('media').upload(path, f, { contentType:f.type }); if(up.error) return toast('Upload failed: ' + up.error.message, 'err'); url = Cloud.sb.storage.from('media').getPublicUrl(path).data.publicUrl; }
    if(type !== 'text' && !url) return toast('URL athva file joiye', 'err');
    const row = { title, subject:val('m-sub') || null, topic:top, type, url:type === 'text' ? null : url, content:type === 'text' ? $('#m-txt').value : null, sort_order:+val('m-ord') || 0 }; if(path){ row.file_path = path; row.file_bytes = bytes; }
    if(await safe(() => this.editId ? DB.upd('materials', row, 'id', this.editId) : DB.ins('materials', [row]), 'Saved')){ this.editId = null; App.render(); }
  },
  /* ============ WORDS ============ */
  async words(){
    this.words_ = await DB.page('words', { order:'id' }); const roots = this.topics.filter(t => !t.parent_id);
    return `<div class="card"><h3 style="margin:0 0 12px;font-size:15px">Add word</h3><div class="gridf"><label class="fld"><span>English word *</span><input id="w-w"></label><label class="fld"><span>Gujarati pronunciation *</span><input id="w-p" placeholder="એબ્ઝોર્બ"></label><label class="fld"><span>Gujarati meaning *</span><input id="w-m"></label>
      <label class="fld"><span>Topic *</span><input id="w-t" list="w-tl"></label><datalist id="w-tl">${roots.map(t => `<option value="${esc(t.name)}">`).join('')}</datalist><label class="fld"><span>Sub topic</span><input id="w-s"></label>
      <label class="fld"><span>Level</span><select id="w-d"><option value="1">Easy</option><option value="2">Medium</option><option value="3">Hard</option></select></label><label class="fld"><span>Audio URL</span><input id="w-a"></label><label class="fld wide"><span>Example sentence</span><input id="w-e"></label></div>
      <div class="acts2" style="margin-top:12px"><button class="btn f" onclick="TM.addWord()">Add word</button><label class="btn">Excel import<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="TM.impWords(this)"></label><button class="btn" onclick="TM.tplWords()">Template</button></div><div id="w-res" class="mut"></div></div>
      <div class="card"><div class="ph-row"><b>All words (${this.words_.length})</b><input class="inp" style="max-width:240px" placeholder="Search" oninput="TM.wl(this.value)"></div><div id="w-list">${this.wlist('')}</div></div>`;
  },
  wlist(q){ q = keyName(q); const l = this.words_.filter(w => !q || keyName(w.word).includes(q) || keyName(w.meaning_gu).includes(q)).slice().reverse().slice(0, 60);
    return l.map(w => `<div class="li"><div class="t"><b>${esc(w.word)}</b> <span class="pron">${esc(w.pron_gu || '')}</span><small style="color:var(--onv)">${esc(w.meaning_gu || '')} • ${esc(this.tn(w.topic_id))}</small></div><button class="btn sm er ic-only" onclick="TM.delWord(${w.id})">✕</button></div>`).join('') || empty('No words.'); },
  wl(q){ $('#w-list').innerHTML = this.wlist(q); }, tn(id){ return this.topics.find(t => same(t.id, id))?.name || ''; },
  async topicId(name, parent = null){
    name = String(name || '').trim(); if(!name) return null; const f = this.topics.find(t => (t.parent_id || null) === parent && norm(t.name) === norm(name)); if(f) return f.id;
    const r = await DB.ins('word_topics', [{ name, parent_id:parent }]); this.topics.push(r[0]); return r[0].id;
  },
  async addWord(){
    const w = val('w-w'), p = val('w-p'), m = val('w-m'), t = val('w-t'); if(!w || !p || !m || !t) return toast('Word, Pronunciation, Meaning, Topic jaruri', 'err');
    if(await safe(async () => { const tid = await this.topicId(t), sid = val('w-s') ? await this.topicId(val('w-s'), tid) : null; await DB.ups('words', [{ topic_id:tid, sub_topic_id:sid, word:w, pron_gu:p, meaning_gu:m, example:val('w-e') || null, difficulty:+val('w-d'), audio_url:val('w-a') || null }], 'topic_id,word_lc'); }, 'Word added')) App.render();
  },
  async delWord(id){ if(await safe(() => DB.del('words', 'id', id))) App.render(); },
  async impWords(inp){
    const f = inp.files[0]; if(!f) return; const rows = await readSheet(f), recs = [], errs = [];
    rows.forEach((c, i) => { if(i === 0 && /^word$/i.test(c[0])) return; if(!c[0] && !c[2]) return; if(!c[0] || !c[1] || !c[2] || !c[3]) return errs.push('Row ' + (i + 1)); recs.push(c); });
    $('#w-res').textContent = 'Import chale chhe...';
    const ok = await safe(async () => { const out = new Map(); for(const c of recs){ const tid = await this.topicId(c[3]), sid = c[4] ? await this.topicId(c[4], tid) : null; out.set(tid + '|' + norm(c[0]), { topic_id:tid, sub_topic_id:sid, word:c[0], pron_gu:c[1], meaning_gu:c[2], example:c[5] || null, difficulty:/^(2|med)/i.test(c[6]) ? 2 : /^(3|hard)/i.test(c[6]) ? 3 : 1, audio_url:c[7] || null }); }
      const all = [...out.values()]; for(let i = 0; i < all.length; i += 500) await DB.ups('words', all.slice(i, i + 500), 'topic_id,word_lc'); return all.length; });
    toast(ok ? `${ok} words imported${errs.length ? ' • skipped: ' + errs.length : ''}` : 'Import failed', ok ? 'ok' : 'err'); App.render();
  },
  async tplWords(){ await loadJS(XLSX_URL); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Word', 'Gujarati Pronunciation', 'Gujarati Meaning', 'Topic', 'Sub Topic', 'Example Sentence', 'Difficulty', 'Audio URL'], ['Apple', 'એપલ', 'સફરજન', 'Fruits', 'Common', 'I eat an apple every day.', 'Easy', '']]), 'Words'); XLSX.writeFile(wb, 'words-template.xlsx'); },
  /* ============ TOPICS & PLAN ============ */
  async topics_(){ return ''; },
  async topicsTab(){
    [this.assigns, this.settings, this.words_] = await Promise.all([DB.get('topic_assignments', { f:q => q.eq('kind', 'words'), order:'seq' }), DB.get('daily_settings'), DB.page('words', { cols:'id,topic_id,sub_topic_id' })]);
    const roots = this.topics.filter(t => !t.parent_id), bs = ['*', ...batchesOf(this.stu)], cnt = id => this.words_.filter(w => same(w.topic_id, id) || same(w.sub_topic_id, id)).length;
    return `<div class="card"><h3 style="margin:0 0 12px;font-size:15px">Topic / Sub topic</h3><div class="gridf"><label class="fld"><span>Name</span><input id="tp-n"></label><label class="fld"><span>Parent</span><select id="tp-p"><option value="">Main topic</option>${opts(roots.map(t => [t.id, t.name]))}</select></label></div><button class="btn f" style="margin-top:12px" onclick="TM.addTopic()">Add</button></div>
      <div class="card"><b>Topics (${roots.length})</b>${roots.map(t => `<div class="li"><div class="t"><b>${esc(t.name)}</b> <span class="badge">${cnt(t.id)} words</span><small style="color:var(--onv)">${this.topics.filter(s => same(s.parent_id, t.id)).map(s => esc(s.name) + ' (' + cnt(s.id) + ')').join(' • ') || 'No sub topics'}</small></div><button class="btn sm er ic-only" onclick="TM.delTopic(${t.id})">✕</button></div>`).join('') || empty('No topics yet.')}</div>
      <div class="card"><h3 style="margin:0 0 4px;font-size:15px">Daily words plan</h3><p class="mut">Kaya batch ne kaya topic sikhavvo (kram pramane).</p><div class="gridf"><label class="fld"><span>Batch</span><select id="pl-b">${bs.map(b => `<option value="${esc(b)}">${b === '*' ? 'All batches' : esc(b)}</option>`).join('')}</select></label><label class="fld"><span>Topic</span><select id="pl-t" onchange="TM.planSub()">${opts(roots.map(t => [t.id, t.name]))}</select></label><label class="fld"><span>Sub topic</span><select id="pl-s"><option value="">All</option></select></label></div>
        <button class="btn f" style="margin:12px 0" onclick="TM.addPlan()">Add to plan</button>${this.assigns.map((a, i) => `<div class="li"><div class="t"><b>${i + 1}. ${esc(this.tn(a.topic_id))}${a.sub_topic_id ? ' › ' + esc(this.tn(a.sub_topic_id)) : ''}</b></div><span class="badge">${a.batch === '*' ? 'All' : esc(a.batch)}</span><button class="btn sm er ic-only" onclick="TM.delPlan(${a.id})">✕</button></div>`).join('') || empty('Plan khali hoy to badha topics kram ma aave chhe.')}</div>
      <div class="card"><h3 style="margin:0 0 12px;font-size:15px">Daily settings</h3><div class="gridf"><label class="fld"><span>Batch</span><select id="ds-b">${bs.map(b => `<option value="${esc(b)}">${b === '*' ? 'Default (all)' : esc(b)}</option>`).join('')}</select></label><label class="fld"><span>Words / day</span><input id="ds-w" type="number" placeholder="5"></label><label class="fld"><span>Revisions / day</span><input id="ds-r" type="number" placeholder="10"></label><label class="fld"><span>Speaking check</span><select id="ds-s"><option value="optional">Optional</option><option value="off">Off</option><option value="required">Required</option></select></label></div>
        <button class="btn ok" style="margin:12px 0" onclick="TM.saveSet()">Save</button>${this.settings.map(s => `<div class="mut">${s.batch === '*' ? 'Default' : esc(s.batch)}: <b>${s.words_per_day}</b> words • <b>${s.revisions_per_day}</b> revisions • speaking ${esc(s.speaking_mode || 'optional')}</div>`).join('')}</div>`;
  },
  planSub(){ const t = +val('pl-t'); $('#pl-s').innerHTML = '<option value="">All</option>' + opts(this.topics.filter(x => same(x.parent_id, t)).map(x => [x.id, x.name])); },
  async addTopic(){ const n = val('tp-n'); if(!n) return toast('Name lakho', 'err'); if(await safe(() => this.topicId(n, val('tp-p') ? +val('tp-p') : null), 'Added')) App.render(); },
  async delTopic(id){ if(await dlg('Topic delete karvo?', [{ t:'Cancel', v:false }, { t:'Delete', v:true, c:'er' }]) && await safe(() => DB.del('word_topics', 'id', id), 'Deleted')) App.render(); },
  async addPlan(){ const t = +val('pl-t'); if(!t) return toast('Topic select karo', 'err'); const seq = this.assigns.reduce((m, a) => Math.max(m, a.seq || 0), 0) + 1; if(await safe(() => DB.ins('topic_assignments', [{ kind:'words', topic_id:t, sub_topic_id:+val('pl-s') || null, batch:val('pl-b'), title:this.tn(t), seq }]), 'Added')) App.render(); },
  async delPlan(id){ if(await safe(() => DB.del('topic_assignments', 'id', id))) App.render(); },
  async saveSet(){ const b = val('ds-b'), o = this.settings.find(s => s.batch === b); if(await safe(() => DB.ups('daily_settings', [{ batch:b, words_per_day:+val('ds-w') || o?.words_per_day || 5, revisions_per_day:+val('ds-r') || o?.revisions_per_day || 10, speaking_mode:val('ds-s'), updated_at:new Date().toISOString() }], 'batch'), 'Saved')) App.render(); },
  /* ============ ASSIGNMENTS (tasks) ============ */
  async tasks(){
    const a = await DB.get('topic_assignments', { f:q => q.eq('kind', 'task'), order:'id', asc:false }), done = await DB.get('v_assignment_done', { nocache:true }), bs = ['*', ...batchesOf(this.stu)];
    return `<div class="card"><h3 style="margin:0 0 12px;font-size:15px">New task</h3><div class="gridf"><label class="fld wide"><span>Title *</span><input id="tk-t"></label><label class="fld"><span>Batch</span><select id="tk-b">${bs.map(b => `<option value="${esc(b)}">${b === '*' ? 'All batches' : esc(b)}</option>`).join('')}</select></label><label class="fld"><span>Due date</span><input id="tk-d" type="date"></label><label class="fld"><span>Points</span><input id="tk-p" type="number" value="10"></label><label class="fld wide"><span>Instructions</span><input id="tk-i"></label></div><button class="btn f" style="margin-top:12px" onclick="TM.addTask()">Create</button></div>
      <div class="card"><b>Tasks</b>${a.map(x => `<div class="li"><div class="t"><b>${esc(x.title)}</b><small style="color:var(--onv)">${x.batch === '*' ? 'All' : esc(x.batch)}${x.due_date ? ' • due ' + x.due_date : ''} • ${x.points} pts • done: ${done.find(d => same(d.assignment_id, x.id))?.done || 0}</small></div><button class="btn sm er ic-only" onclick="TM.delPlan(${x.id})">✕</button></div>`).join('') || empty('No tasks.')}</div>`;
  },
  async addTask(){ if(!val('tk-t')) return toast('Title lakho', 'err'); if(await safe(() => DB.ins('topic_assignments', [{ kind:'task', title:val('tk-t'), instructions:val('tk-i') || null, batch:val('tk-b'), due_date:val('tk-d') || null, points:+val('tk-p') || 10 }]), 'Created')) App.render(); }
};
TM.topics_ = undefined; const _tm = TM;
TM.words_ = []; Object.defineProperty(TM, 'topicsFn', { value:TM.topicsTab });
App.reg('teacher', 'material', async () => { const t = TM.tab; if(t === 'topics') { const tabs = subtabs([['mat', 'Material'], ['words', 'Words'], ['topics', 'Topics & Plan'], ['tasks', 'Assignments']], t, 'TM.go'); [TM.mats, TM.topics, TM.stu] = await Promise.all([DB.get('materials', { order:'sort_order', limit:1000 }), DB.get('word_topics', { order:'id' }), DB.get('students', { cols:'batch,approved', f:q => q.is('deleted_at', null) })]); return tabs + await TM.topicsTab(); } return TM.render(); });
