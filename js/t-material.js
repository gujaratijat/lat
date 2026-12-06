/* t-material.js - Teacher > Study Material: Material (booklets) | Words | Topics & Plan | Assignments(tasks) */
const TM = {
  tab:'chap', subj:'', focus:null, subjects:[], mats:[], topics:[], words:[], assigns:[], settings:[], stu:[], editId:null, filterTopic:'',
  async render(){
    if(App.params && App.params.topic){ if(typeof App.params.topic === 'number'){ this.focus = App.params.topic; this.tab = 'chap'; } else { this.filterTopic = App.params.topic; this.tab = 'mat'; } App.params = {}; }
    const tabs = subtabs([['chap', 'Chapters'], ['mat', 'Material'], ['plan', 'Daily plan'], ['tasks', 'Assignments']], this.tab, 'TM.go');
    [this.mats, this.topics, this.stu, this.subjects] = await Promise.all([DB.get('materials', { order:'sort_order', limit:1000 }), DB.get('word_topics', { order:'id', limit:5000 }), DB.get('students', { cols:'batch,approved', f:q => q.is('deleted_at', null) }), DB.get('subjects', { order:'sort' })]);
    return tabs + await this[this.tab]();
  },
  go(t){ this.tab = t; App.render(); },
  /* ============ MATERIAL ============ */
  async mat(){
    const m = this.mats.find(x => same(x.id, this.editId)) || {}, subs = uniq(this.mats.map(x => x.subject).filter(Boolean)), tops = uniq(this.mats.map(x => x.topic).filter(Boolean));
    const list = this.mats.filter(x => !this.filterTopic || x.topic === this.filterTopic), g = {};
    list.forEach(x => { const k = (x.subject || 'General') + ' › ' + (x.topic || 'General'); (g[k] = g[k] || []).push(x); });
    setTimeout(() => this.typeUI(), 0);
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
      ${Object.entries(g).map(([k, ms]) => `<h4 style="margin:12px 0 2px">${esc(k)}</h4>${ms.map(x => `<div class="li"><div class="t"><b>${esc(x.title)}</b><small style="color:var(--onv)">${esc(x.type)} • #${x.sort_order || 0}${x.file_bytes ? ' • ' + Math.round(x.file_bytes / 1024) + ' KB' : ''}</small></div><div class="acts2"><button class="btn sm" onclick="TM.editMat(${x.id})">Edit</button><button class="btn sm er ic-only" onclick="TM.delMat(${x.id})">✕</button></div></div>`).join('')}`).join('') || empty('No material yet.')}</div>`;
  },
  typeUI(){ const t = val('m-type'); ['m-url-w', 'm-file-w', 'm-txt-w'].forEach(id => $('#' + id)?.classList.add('hidden')); if(t === 'text') $('#m-txt-w').classList.remove('hidden'); else if(t === 'link' || t === 'video') $('#m-url-w').classList.remove('hidden'); else { $('#m-file-w').classList.remove('hidden'); $('#m-url-w').classList.remove('hidden'); } },
  editMat(id){ this.editId = id; App.render(); setTimeout(() => scrollTo({ top:0, behavior:'smooth' }), 300); },
  async delMat(id){ if(await dlg('Delete this material?', [{ t:'Cancel', v:false }, { t:'Delete', v:true, c:'er' }]) && await safe(() => DB.del('materials', 'id', id), 'Deleted')) App.render(); },
  /* resize big images before upload to save storage */
  async shrink(f){ if(!/^image\//.test(f.type) || f.size < 300e3) return f; const im = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(b => r(new File([b], f.name.replace(/\.\w+$/, '.jpg'), { type:'image/jpeg' })), 'image/jpeg', .8)); },
  async saveMat(){
    const type = val('m-type'), title = val('m-title'), top = val('m-top'); if(!title || !top) return toast('Title and Topic are required', 'err');
    let url = val('m-url'), path = null, bytes = null, f = $('#m-file')?.files[0];
    if(type === 'text' && !val('m-txt')) return toast('Enter the notes', 'err');
    if(f){ if(f.size > 25e6) return toast('File is larger than 25 MB', 'err'); f = await this.shrink(f); path = `materials/${Date.now()}-${f.name.replace(/[^\w.\-]/g, '_')}`; bytes = f.size;
      const up = await Cloud.sb.storage.from('media').upload(path, f, { contentType:f.type }); if(up.error) return toast('Upload failed: ' + up.error.message, 'err'); url = Cloud.sb.storage.from('media').getPublicUrl(path).data.publicUrl; }
    if(type !== 'text' && !url) return toast('A URL or a file is required', 'err');
    const row = { title, subject:val('m-sub') || null, topic:top, type, url:type === 'text' ? null : url, content:type === 'text' ? $('#m-txt').value : null, sort_order:+val('m-ord') || 0 }; if(path){ row.file_path = path; row.file_bytes = bytes; }
    if(await safe(() => this.editId ? DB.upd('materials', row, 'id', this.editId) : DB.ins('materials', [row]), 'Saved')){ this.editId = null; App.render(); }
  },
  /* ============ WORDS ============ */
  tn(id){ return this.topics.find(t => same(t.id, id))?.name || ''; },
  /* ============ CHAPTERS: Subject > Chapter > Topic (words + sentences per topic) ============ */
  async chap(){
    const [W, S, T] = await Promise.all([DB.page('words', { cols:'id,topic_id,sub_topic_id', key:'tm_w', nocache:true }), DB.page('sentences', { cols:'id,topic_id,sub_topic_id', key:'tm_s', nocache:true }), DB.get('tests', { cols:'id,subject', key:'tm_t', nocache:true })]);
    const roots = this.topics.filter(t => !t.parent_id).sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id), subs = this.subjects, cur = this.subj;
    const chips = `<div class="bar-row" style="margin-bottom:12px"><button class="chip ${cur === '' ? 'on' : ''}" onclick="TM.subj='';App.render()">${tr('All')}</button>${subs.map(x => `<button class="chip ${same(cur, x.id) ? 'on' : ''}" onclick="TM.subj=${x.id};App.render()">${esc(x.name)}</button>`).join('')}<button class="chip" onclick="TM.subjForm()">+ ${tr('Subject')}</button></div>`;
    const list = roots.filter(c => cur === '' || same(c.subject_id, cur));
    const cw = (c, f) => f.filter(x => same(x.topic_id, c.id)).length, tw = (t, f) => f.filter(x => same(x.sub_topic_id, t.id)).length;
    const cards = list.map((c, i) => {
      const tops = this.topics.filter(t => same(t.parent_id, c.id)), sj = subs.find(x => same(x.id, c.subject_id)), loose = W.filter(x => same(x.topic_id, c.id) && !x.sub_topic_id).length + S.filter(x => same(x.topic_id, c.id) && !x.sub_topic_id).length;
      const ntest = T.filter(t => keyName(t.subject) === keyName(c.name)).length;
      const row = t => { const w = t ? tw(t, W) : W.filter(x => same(x.topic_id, c.id) && !x.sub_topic_id).length, s2 = t ? tw(t, S) : S.filter(x => same(x.topic_id, c.id) && !x.sub_topic_id).length;
        return `<div class="tpr"><div class="tpr-h"><div class="t"><b>${t ? esc(t.name) : tr('General (no topic)')}</b><small>${w} ${tr('words')} · ${s2} ${tr('sentences')}</small></div>${t ? `<button class="btn sm er ic-only" onclick="TM.delTopic(${t.id})" title="${tr('Delete')}">✕</button>` : ''}</div><div class="tpr-a"><button class="btn sm" onclick="TM.wordsSheet(${c.id},${t ? t.id : 0})">${tr('Words')}</button><button class="btn sm" onclick="TM.sentSheet(${c.id},${t ? t.id : 0})">${tr('Sentences')}</button></div></div>`; };
      return `<div class="card chc ${same(this.focus, c.id) ? 'focus' : ''}" id="ch-${c.id}"><div class="chh"><div class="chn">${i + 1}</div><div class="t"><b>${esc(c.name)}</b><div class="chm">${sj ? `<span class="chip sm">${esc(sj.name)}</span>` : ''}<span class="badge ${c.status === 'draft' ? 'b-wr' : 'b-ok'}">${tr(c.status === 'draft' ? 'Draft' : 'Live')}</span></div></div></div>
        <div class="chs"><span><b>${tops.length}</b>${tr('topics')}</span><span><b>${cw(c, W)}</b>${tr('words')}</span><span><b>${cw(c, S)}</b>${tr('sentences')}</span><span><b>${ntest}</b>${tr('tests')}</span></div>
        <div class="cha"><button class="btn sm" onclick="TM.chForm(${c.id})">${tr('Edit')}</button><button class="btn sm" onclick="App.open('teacher','tests')">${tr('Create test')}</button><button class="btn sm er" onclick="TM.delTopic(${c.id})">${tr('Delete')}</button></div>
        <div class="tps">${tops.map(t => row(t)).join('')}${loose || !tops.length ? row(null) : ''}</div>
        <div class="chadd"><input class="inp" id="nt-${c.id}" placeholder="${tr('New topic name')}"><button class="btn sm f" onclick="TM.addTopic(${c.id})">+ ${tr('Topic')}</button></div></div>`; }).join('');
    setTimeout(() => { if(this.focus){ const e = $('#ch-' + this.focus); if(e) e.scrollIntoView({ block:'center' }); this.focus = null; } }, 200);
    return `<div class="card"><div class="ph-row"><div><h3 style="margin:0">${tr('Chapters')}</h3><p class="mut">${tr('Subject → Chapter → Topic. Upload words and sentences for each topic, like a test.')}</p></div><button class="btn f" onclick="TM.chForm()">+ ${tr('New chapter')}</button></div></div>${chips}<div class="chgrid">${cards || `<div class="card">${empty('No chapters yet.')}</div>`}</div>`;
  },
  subjForm(){ Sheet.open(`<h3>${tr('New subject')}</h3><label class="fld"><span>${tr('Subject name')} *</span><input id="sj-n" placeholder="Science"></label><button class="btn f w" onclick="TM.addSubject()">${tr('Add')}</button>`); },
  async addSubject(){ const n = val('sj-n'); if(!n) return toast('Enter a name', 'err'); if(await safe(() => DB.ins('subjects', [{ name:n, sort:this.subjects.length + 1 }]), 'Added')){ Sheet.close(); App.render(); } },
  chForm(id){
    const c = id ? this.topics.find(x => same(x.id, id)) : null;
    Sheet.open(`<h3>${tr(c ? 'Edit chapter' : 'New chapter')}</h3><label class="fld"><span>${tr('Chapter name')} *</span><input id="ch-n" value="${esc(c?.name || '')}"></label>
      <label class="fld"><span>${tr('Subject')}</span><select id="ch-s"><option value="">—</option>${opts(this.subjects.map(x => [x.id, x.name]), c?.subject_id || this.subj)}</select></label>
      <label class="fld"><span>${tr('Status')}</span><select id="ch-st"><option value="live" ${c?.status !== 'draft' ? 'selected' : ''}>${tr('Live')}</option><option value="draft" ${c?.status === 'draft' ? 'selected' : ''}>${tr('Draft')}</option></select></label>
      <button class="btn f w" onclick="TM.saveChapter(${id || 0})">${tr('Save')}</button>`);
  },
  async saveChapter(id){
    const n = val('ch-n'); if(!n) return toast('Enter a name', 'err'); const row = { name:n, subject_id:+val('ch-s') || null, status:val('ch-st') || 'live' };
    if(!id && this.topics.some(x => !x.parent_id && norm(x.name) === norm(n))) return toast('This chapter already exists', 'warn');
    if(await safe(() => id ? DB.upd('word_topics', row, 'id', id) : DB.ins('word_topics', [{ ...row, sort:this.topics.filter(x => !x.parent_id).length + 1 }]), 'Saved')){ Sheet.close(); App.render(); }
  },
  async topicId(name, parent = null){
    name = String(name || '').trim(); if(!name) return null; const f = this.topics.find(t => (t.parent_id || null) === parent && norm(t.name) === norm(name)); if(f) return f.id;
    const r = await DB.ins('word_topics', [{ name, parent_id:parent }]); this.topics.push(r[0]); return r[0].id;
  },
  async addTopic(cid){ const n = val('nt-' + cid); if(!n) return toast('Enter a name', 'err'); if(await safe(() => this.topicId(n, cid), 'Added')) App.render(); },
  async delTopic(id){ if(await dlg('Delete this? Its words, sentences and topics inside will also be deleted.', [{ t:'Cancel', v:false }, { t:'Delete', v:true, c:'er' }]) && await safe(() => DB.del('word_topics', 'id', id), 'Deleted')) App.render(); },
  /* ---- words of ONE topic: add by hand or Excel (Word | Gujarati Pronunciation | Gujarati Meaning | Example | Difficulty) ---- */
  async wordsSheet(cid, tid){
    this.cx = { cid, tid }; const rows = await DB.get('words', { f:q => { q = q.eq('topic_id', cid); return tid ? q.eq('sub_topic_id', tid) : q.is('sub_topic_id', null); }, order:'id', asc:false, limit:300, nocache:true });
    Sheet.open(`<h3>${esc(this.tn(cid))}${tid ? ' › ' + esc(this.tn(tid)) : ''}: ${tr('Words')}</h3>
      <div class="gridf"><label class="fld"><span>${tr('English word')} *</span><input id="w-w"></label><label class="fld"><span>${tr('Gujarati pronunciation')} *</span><input id="w-p" placeholder="એબ્ઝોર્બ"></label><label class="fld"><span>${tr('Gujarati meaning')} *</span><input id="w-m"></label><label class="fld"><span>${tr('Example sentence')}</span><input id="w-e"></label></div>
      <div class="acts2" style="margin:10px 0"><button class="btn f" onclick="TM.addWord()">${tr('Add word')}</button><label class="btn">${tr('Excel import')}<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="TM.impWords(this)"></label><button class="btn" onclick="TM.tplWords()">${tr('Template')}</button></div><div id="w-res" class="mut"></div>
      <b>${tr('Words')} (${rows.length}${rows.length >= 300 ? '+' : ''})</b><div class="sheet-list">${rows.map(w => `<div class="li"><div class="t"><b>${esc(w.word)}</b> <span class="pron">${esc(w.pron_gu || '')}</span><small>${esc(w.meaning_gu || '')}</small></div><button class="btn sm er ic-only" onclick="TM.delWord(${w.id})">✕</button></div>`).join('') || empty('No words.')}</div>`);
  },
  async addWord(){
    const { cid, tid } = this.cx, w = val('w-w'), p = val('w-p'), m = val('w-m'); if(!w || !p || !m) return toast('Word, Pronunciation and Meaning are required', 'err');
    if(await safe(() => DB.ups('words', [{ topic_id:cid, sub_topic_id:tid || null, word:w, pron_gu:p, meaning_gu:m, example:val('w-e') || null }], 'topic_id,word_lc'), 'Word added')) this.wordsSheet(cid, tid);
  },
  async delWord(id){ if(await safe(() => DB.del('words', 'id', id))){ this.wordsSheet(this.cx.cid, this.cx.tid); } },
  async impWords(inp){
    const f = inp.files[0]; if(!f) return; const { cid, tid } = this.cx, out = new Map(); let bad = 0;
    (await readSheet(f)).forEach((c, i) => { if(i === 0 && /^word$/i.test(c[0])) return; if(!c[0] && !c[1] && !c[2]) return; if(!c[0] || !c[1] || !c[2]){ bad++; return; }
      out.set(norm(c[0]), { topic_id:cid, sub_topic_id:tid || null, word:c[0], pron_gu:c[1], meaning_gu:c[2], example:c[3] || null, difficulty:/^(2|med)/i.test(c[4]) ? 2 : /^(3|hard)/i.test(c[4]) ? 3 : 1 }); });
    const all = [...out.values()]; if(!all.length) return toast('No valid rows found', 'err'); $('#w-res').textContent = tr('Importing...');
    const ok = await safe(async () => { for(let i = 0; i < all.length; i += 500) await DB.ups('words', all.slice(i, i + 500), 'topic_id,word_lc'); return all.length; });
    if(ok){ toast(`${ok} ${t('words imported')}` + (bad ? ` • ${t('skipped')}: ${bad}` : ''), 'ok'); this.wordsSheet(cid, tid); }
  },
  async tplWords(){ await loadJS(XLSX_URL); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Word', 'Gujarati Pronunciation', 'Gujarati Meaning', 'Example Sentence', 'Difficulty'], ['Ancient', 'એન્શન્ટ', 'પ્રાચીન', 'Ancient temples are very old.', 'Easy']]), 'Words'); XLSX.writeFile(wb, 'words-template.xlsx'); },
  /* ---- sentences of ONE topic: English | Gujarati | Extra wrong words | Structure | Note ---- */
  async sentSheet(cid, tid){
    this.cx = { cid, tid }; const rows = await DB.get('sentences', { f:q => { q = q.eq('topic_id', cid); return tid ? q.eq('sub_topic_id', tid) : q.is('sub_topic_id', null); }, order:'id', asc:false, limit:300, nocache:true });
    Sheet.open(`<h3>${esc(this.tn(cid))}${tid ? ' › ' + esc(this.tn(tid)) : ''}: ${tr('Sentences')}</h3>
      <div class="gridf"><label class="fld wide"><span>${tr('English sentence')} *</span><input id="s-en" placeholder="He goes to school every day."></label><label class="fld wide"><span>${tr('Gujarati sentence')} *</span><input id="s-gu" placeholder="તે દરરોજ શાળાએ જાય છે."></label>
        <label class="fld"><span>${tr('Extra wrong words')}</span><input id="s-x" placeholder="go, at"></label><label class="fld"><span>${tr('Structure (optional)')}</span><input id="s-p" placeholder="He=Subject | goes=Verb | to school=Place | every day=Time"></label></div>
      <div class="acts2" style="margin:10px 0"><button class="btn f" onclick="TM.addSent()">${tr('Add sentence')}</button><label class="btn">${tr('Excel import')}<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="TM.impSent(this)"></label><button class="btn" onclick="TM.tplSent()">${tr('Template')}</button></div><div id="w-res" class="mut"></div>
      <b>${tr('Sentences')} (${rows.length}${rows.length >= 300 ? '+' : ''})</b><div class="sheet-list">${rows.map(x => `<div class="li"><div class="t"><b>${esc(x.text_en)}</b><small>${esc(x.text_gu || '')}</small></div><button class="btn sm er ic-only" onclick="TM.delSent(${x.id})">✕</button></div>`).join('') || empty('No sentences.')}</div>`);
  },
  sentRow(en, gu, x, p){ en = String(en || '').trim().replace(/\s+/g, ' '); if(!en || !gu) return null; const parts = String(p || '').trim(); return { topic_id:this.cx.cid, sub_topic_id:this.cx.tid || null, text_en:en, text_gu:String(gu).trim(), extra_words:String(x || '').trim() || null, parts:parts || null }; },
  async addSent(){ const r = this.sentRow(val('s-en'), val('s-gu'), val('s-x'), val('s-p')); if(!r) return toast('English and Gujarati sentences are required', 'err'); if(await safe(() => DB.ups('sentences', [r], 'topic_id,text_lc'), 'Sentence added')) this.sentSheet(r.topic_id, this.cx.tid); },
  async delSent(id){ if(await safe(() => DB.del('sentences', 'id', id))) this.sentSheet(this.cx.cid, this.cx.tid); },
  async impSent(inp){
    const f = inp.files[0]; if(!f) return; const out = new Map(); let bad = 0;
    (await readSheet(f)).forEach((c, i) => { if(i === 0 && /^(english|sentence)/i.test(c[0])) return; if(!c[0] && !c[1]) return; const r = this.sentRow(c[0], c[1], c[2], c[3]); if(!r){ bad++; return; } out.set(norm(r.text_en), r); });
    const all = [...out.values()]; if(!all.length) return toast('No valid rows found', 'err');
    const ok = await safe(async () => { for(let i = 0; i < all.length; i += 500) await DB.ups('sentences', all.slice(i, i + 500), 'topic_id,text_lc'); return all.length; });
    if(ok){ toast(`${ok} ${t('sentences imported')}` + (bad ? ` • ${t('skipped')}: ${bad}` : ''), 'ok'); this.sentSheet(this.cx.cid, this.cx.tid); }
  },
  async tplSent(){ await loadJS(XLSX_URL); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['English Sentence', 'Gujarati Sentence', 'Extra Wrong Words', 'Structure', 'Note'], ['He goes to school every day.', 'તે દરરોજ શાળાએ જાય છે.', 'go, at', 'He=Subject | goes=Verb | to school=Place | every day=Time', 'He/She/It takes goes']]), 'Sentences'); XLSX.writeFile(wb, 'sentences-template.xlsx'); },
  /* ============ TOPICS & PLAN ============ */
  async plan(){
    [this.assigns, this.settings] = await Promise.all([DB.get('topic_assignments', { f:q => q.eq('kind', 'words'), order:'seq' }), DB.get('daily_settings')]);
    const roots = this.topics.filter(t => !t.parent_id), bs = ['*', ...batchesOf(this.stu)];
    return `<div class="card"><h3 style="margin:0 0 4px;font-size:15px">Daily words plan</h3><p class="mut">Which topic to teach which batch (in order).</p><div class="gridf"><label class="fld"><span>Batch</span><select id="pl-b">${bs.map(b => `<option value="${esc(b)}">${b === '*' ? 'All batches' : esc(b)}</option>`).join('')}</select></label><label class="fld"><span>Topic</span><select id="pl-t" onchange="TM.planSub()">${opts(roots.map(t => [t.id, t.name]))}</select></label><label class="fld"><span>Sub topic</span><select id="pl-s"><option value="">All</option></select></label></div>
        <button class="btn f" style="margin:12px 0" onclick="TM.addPlan()">Add to plan</button>${this.assigns.map((a, i) => `<div class="li"><div class="t"><b>${i + 1}. ${esc(this.tn(a.topic_id))}${a.sub_topic_id ? ' › ' + esc(this.tn(a.sub_topic_id)) : ''}</b></div><span class="badge">${a.batch === '*' ? 'All' : esc(a.batch)}</span><button class="btn sm er ic-only" onclick="TM.delPlan(${a.id})">✕</button></div>`).join('') || empty('If the plan is empty, all topics are used in order.')}</div>
      <div class="card"><h3 style="margin:0 0 12px;font-size:15px">Daily settings</h3><div class="gridf"><label class="fld"><span>Batch</span><select id="ds-b">${bs.map(b => `<option value="${esc(b)}">${b === '*' ? 'Default (all)' : esc(b)}</option>`).join('')}</select></label><label class="fld"><span>Words / day (min 5)</span><input id="ds-w" type="number" min="5" placeholder="10"></label><label class="fld"><span>Revisions / day</span><input id="ds-r" type="number" placeholder="10"></label><label class="fld"><span>Speaking check</span><select id="ds-s"><option value="optional">Optional</option><option value="off">Off</option><option value="required">Required</option></select></label></div>
        <button class="btn ok" style="margin:12px 0" onclick="TM.saveSet()">Save</button>${this.settings.map(s => `<div class="mut">${s.batch === '*' ? 'Default' : esc(s.batch)}: <b>${s.words_per_day}</b> words • <b>${s.revisions_per_day}</b> revisions • speaking ${esc(s.speaking_mode || 'optional')}</div>`).join('')}</div>`;
  },
  planSub(){ const t = +val('pl-t'); $('#pl-s').innerHTML = '<option value="">All</option>' + opts(this.topics.filter(x => same(x.parent_id, t)).map(x => [x.id, x.name])); },
  async addPlan(){ const t = +val('pl-t'); if(!t) return toast('Select a topic', 'err'); const seq = this.assigns.reduce((m, a) => Math.max(m, a.seq || 0), 0) + 1; if(await safe(() => DB.ins('topic_assignments', [{ kind:'words', topic_id:t, sub_topic_id:+val('pl-s') || null, batch:val('pl-b'), title:this.tn(t), seq }]), 'Added')) App.render(); },
  async delPlan(id){ if(await safe(() => DB.del('topic_assignments', 'id', id))) App.render(); },
  async saveSet(){ const b = val('ds-b'), o = this.settings.find(s => s.batch === b); if(await safe(() => DB.ups('daily_settings', [{ batch:b, words_per_day:Math.max(5, +val('ds-w') || o?.words_per_day || 10), revisions_per_day:+val('ds-r') || o?.revisions_per_day || 10, speaking_mode:val('ds-s'), updated_at:new Date().toISOString() }], 'batch'), 'Saved')) App.render(); },
  /* ============ ASSIGNMENTS (tasks) ============ */
  async tasks(){
    const a = await DB.get('topic_assignments', { f:q => q.eq('kind', 'task'), order:'id', asc:false }), done = await DB.get('v_assignment_done', { nocache:true }), bs = ['*', ...batchesOf(this.stu)];
    return `<div class="card"><h3 style="margin:0 0 12px;font-size:15px">New task</h3><div class="gridf"><label class="fld wide"><span>Title *</span><input id="tk-t"></label><label class="fld"><span>Batch</span><select id="tk-b">${bs.map(b => `<option value="${esc(b)}">${b === '*' ? 'All batches' : esc(b)}</option>`).join('')}</select></label><label class="fld"><span>Due date</span><input id="tk-d" type="date"></label><label class="fld"><span>Points</span><input id="tk-p" type="number" value="10"></label><label class="fld wide"><span>Instructions</span><input id="tk-i"></label></div><button class="btn f" style="margin-top:12px" onclick="TM.addTask()">Create</button></div>
      <div class="card"><b>Tasks</b>${a.map(x => `<div class="li"><div class="t"><b>${esc(x.title)}</b><small style="color:var(--onv)">${x.batch === '*' ? 'All' : esc(x.batch)}${x.due_date ? ' • due ' + x.due_date : ''} • ${x.points} pts • done: ${done.find(d => same(d.assignment_id, x.id))?.done || 0}</small></div><button class="btn sm er ic-only" onclick="TM.delPlan(${x.id})">✕</button></div>`).join('') || empty('No tasks.')}</div>`;
  },
  async addTask(){ if(!val('tk-t')) return toast('Enter a title', 'err'); if(await safe(() => DB.ins('topic_assignments', [{ kind:'task', title:val('tk-t'), instructions:val('tk-i') || null, batch:val('tk-b'), due_date:val('tk-d') || null, points:+val('tk-p') || 10 }]), 'Created')) App.render(); }
};
App.reg('teacher', 'material', () => TM.render());
