/* t-tests.js - Teacher > Manage Tests: "+ New Test" builder, chapter-wise list, Assign To, Lock/Duplicate/Delete, Question Bank */
const TT = {
  tab:'tests', building:false, editId:null, draft:[], tests:[], assigns:[], stu:[], topics:[],
  async render(){
    [this.tests, this.assigns, this.stu] = await Promise.all([DB.get('tests', { order:'created_at', asc:false, limit:500 }), DB.get('test_assignments', { limit:5000 }), DB.get('students', { cols:'id,name,batch,approved', f:q => q.is('deleted_at', null) })]);
    this.topics = await DB.get('word_topics', { order:'id' });
    const tabs = subtabs([['tests', 'Tests'], ['placement', t('Placement')], ['bank', 'Question Bank']], this.tab, 'TT.go');
    if(this.tab === 'bank') return tabs + await this.bank();
    if(this.tab === 'placement') return tabs + await TP.page();
    return tabs + head('Manage Tests', `${this.tests.length} tests`, `<button class="btn" onclick="Undo.bin()">${t('Recently deleted')}</button><button class="btn" onclick="TT.multi()">${t('Import many tests')}</button><button class="btn f" onclick="TT.newTest()">${ic('plus', 's')} New Test</button>`) + (this.building ? this.builder() : '') + await this.groups();
  },
  go(t){ this.tab = t; App.render(); },
  /* ----- chapter-wise list ----- */
  qs(t){ return Array.isArray(t.questions_json) ? t.questions_json : (typeof t.questions_json === 'string' ? JSON.parse(t.questions_json || '[]') : []); },
  who(t){ const a = this.assigns.filter(x => same(x.test_id, t.id)); if(!a.length) return 'Everyone'; return a.map(x => x.target_type === 'batch' ? x.target_value : (this.stu.find(s => same(s.id, x.target_value))?.name || 'student')).slice(0, 3).join(', ') + (a.length > 3 ? ` +${a.length - 3}` : ''); },
  async groups(){
    if(!this.tests.length) return `<div class="card">${empty('No tests yet. Press "+ New Test".')}</div>`;
    const row = t => `<div class="li" style="align-items:flex-start;flex-wrap:wrap"><div class="t"><b>${esc(t.title)}</b>
      <small style="color:var(--onv)">${this.qs(t).length} Q • ${t.time_limit} min • Pass ${t.pass_mark}%${t.deadline ? ' • Due ' + fmtShort(t.deadline) : ''} • ${t.is_unlocked ? '<b style="color:var(--ok)">Unlocked</b>' : '<b style="color:var(--wr)">Locked</b>'}</small>
      <div style="margin-top:4px"><span class="badge b-gd">For: ${esc(this.who(t))}</span></div></div>
      <div class="acts2"><button class="btn sm" onclick="TT.assignSheet(${t.id})">Assign to</button><button class="btn sm" onclick="TT.edit(${t.id})">Edit</button><button class="btn sm" onclick="TT.dup(${t.id})">Copy</button><button class="btn sm ${t.is_unlocked ? '' : 'ok'}" onclick="TT.lock(${t.id})">${t.is_unlocked ? 'Lock' : 'Unlock'}</button><button class="btn sm er ic-only" onclick="TT.del(${t.id})">✕</button></div></div>`, badge = ts => `<span class="badge">${ts.length} tests</span>`;
    return testTree(this.tests, row, badge, await subjMap());
  },
  async lock(id){ const t = this.tests.find(x => same(x.id, id)); if(await safe(() => DB.upd('tests', { is_unlocked:!t.is_unlocked }, 'id', id), t.is_unlocked ? 'Locked' : 'Unlocked')) App.render(); },
  async del(id){
    const t = this.tests.find(x => same(x.id, id)); if(!t || !await dlg(tr('Delete "{title}"?', { title:t.title }), [{ t:'Cancel', v:false }, { t:'Delete', v:true, c:'er' }])) return;
    const bid = await safe(() => Undo.archiveTest(t), 'Deleted'); if(bid){ App.render(); Undo.snack(tr('"{title}" deleted', { title:t.title }), () => Undo.restore(bid)); }
  },
  async dup(id){ const t = this.tests.find(x => same(x.id, id)); if(await safe(() => DB.ins('tests', [{ title:t.title + ' (Copy)', subject:t.subject, topic:t.topic || null, pass_mark:t.pass_mark, time_limit:t.time_limit, deadline:t.deadline, is_unlocked:false, shuffle:t.shuffle, negative:t.negative, questions_json:this.qs(t) }]), 'Copied (locked)')) App.render(); },
  /* ----- Assign To ----- */
  assignSheet(id){
    const t = this.tests.find(x => same(x.id, id)), a = this.assigns.filter(x => same(x.test_id, id) && x.source !== 'auto'), bs = batchesOf(this.stu), stu = this.stu.filter(s => s.approved !== false).sort((x, y) => x.name.localeCompare(y.name));
    const mode = !a.length ? 'all' : a.some(x => x.target_type === 'student') ? 'student' : 'batch';
    Sheet.open(`<h3>Assign: ${esc(t.title)}</h3><div class="two" style="margin-bottom:10px">${['all', 'batch', 'student'].map(m => `<label class="chip big ${mode === m ? 'on' : ''}"><input type="radio" name="am" value="${m}" ${mode === m ? 'checked' : ''} onchange="TT.amode(this.value)" style="display:none">${m === 'all' ? 'All' : m === 'batch' ? 'Batches' : 'Students'}</label>`).join('')}</div>
      <div id="am-batch" class="${mode === 'batch' ? '' : 'hidden'}">${bs.map(b => `<label class="opt"><input type="checkbox" class="ab" value="${esc(b)}" ${a.some(x => x.target_type === 'batch' && x.target_value === b) ? 'checked' : ''}> ${esc(b)}</label>`).join('') || empty('Create a batch in Students first.')}</div>
      <div id="am-student" class="${mode === 'student' ? '' : 'hidden'}"><input class="inp" placeholder="Search student" oninput="TT.asearch(this.value)"><div style="max-height:240px;overflow:auto" id="as-list">${stu.map(s => `<label class="opt as" data-n="${esc(keyName(s.name))}"><input type="checkbox" class="asx" value="${s.id}" ${a.some(x => x.target_type === 'student' && same(x.target_value, s.id)) ? 'checked' : ''}> ${esc(s.name)} <span class="mut">${esc(s.batch || '')}</span></label>`).join('')}</div></div>
      <div class="gridf" style="margin:12px 0"><label class="fld"><span>Due date (optional)</span><input id="as-due" type="date" value="${a[0]?.due_date || ''}"></label><label class="fld"><span>Points</span><input id="as-pts" type="number" value="${a[0]?.points || 10}"></label></div>
      <button class="btn f w" onclick="TT.assignSave(${id})">Save</button>`);
  },
  amode(m){ $('#am-batch').classList.toggle('hidden', m !== 'batch'); $('#am-student').classList.toggle('hidden', m !== 'student'); $$('#sheet .chip.big').forEach(c => c.classList.toggle('on', c.querySelector('input').value === m)); },
  asearch(q){ q = keyName(q); $$('#as-list .as').forEach(l => l.style.display = l.dataset.n.includes(q) ? '' : 'none'); },
  async assignSave(id){
    const m = document.querySelector('input[name=am]:checked').value, due = val('as-due') || null, pts = +val('as-pts') || 10; let rows = [];
    if(m === 'batch') rows = $$('.ab:checked').map(c => ({ test_id:String(id), target_type:'batch', target_value:c.value, due_date:due, points:pts }));
    if(m === 'student') rows = $$('.asx:checked').map(c => ({ test_id:String(id), target_type:'student', target_value:c.value, due_date:due, points:pts }));
    if(m !== 'all' && !rows.length) return toast('Select at least one', 'err');
    if(await safe(async () => { { const r = await Cloud.sb.from('test_assignments').delete().eq('test_id', String(id)).is('source', null); if(r.error) throw r.error; } if(rows.length) await DB.ins('test_assignments', rows); }, 'Assignment saved')){ Sheet.close(); App.render(); }
  },
  /* ----- builder ----- */
  newTest(){ this.building = !this.building; this.editId = null; this.draft = []; App.render(); },
  edit(id){ const t = this.tests.find(x => same(x.id, id)); this.building = true; this.editId = id; this.draft = this.qs(t).map(q => ({ ...q })); this._t = t; App.render(); setTimeout(() => scrollTo({ top:0, behavior:'smooth' }), 300); },
  builder(){
    const t = this._t && this.editId ? this._t : {}, dl = t.deadline ? new Date(new Date(t.deadline).getTime() + 330 * 60000).toISOString().slice(0, 16) : '';   /* shown in India time */
    const chapters = uniq(this.topics.filter(x => !x.parent_id).map(x => x.name).concat(this.tests.map(x => x.subject)).filter(Boolean));
    return `<div class="card"><h3 style="margin:0 0 12px;font-size:15px">${this.editId ? 'Edit test' : 'New test'}</h3><div class="gridf">
      <label class="fld wide"><span>Test title *</span><input id="b-title" value="${esc(t.title || '')}" placeholder="e.g. Fractions - Test 1"></label>
      <label class="fld"><span>Chapter *</span><input id="b-subject" list="chl" value="${esc(t.subject || '')}" placeholder="Chapter name"></label><datalist id="chl">${chapters.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <label class="fld"><span>Topic</span><input id="b-topic" list="tpl" value="${esc(t.topic || '')}" placeholder="Topic name (optional)"></label><datalist id="tpl">${uniq(this.topics.filter(x => x.parent_id).map(x => x.name).concat(this.tests.map(x => x.topic)).filter(Boolean)).map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <label class="fld"><span>Pass %</span><input id="b-pass" type="number" value="${t.pass_mark || 50}"></label><label class="fld"><span>Time (min)</span><input id="b-time" type="number" value="${t.time_limit || 30}"></label>
      <label class="fld"><span>Negative mark</span><input id="b-neg" type="number" step="0.25" value="${t.negative || 0}"></label><label class="fld"><span>Deadline</span><input id="b-dl" type="datetime-local" value="${dl}"></label>
      <label class="fld"><span>&nbsp;</span><label class="chip"><span class="sw"><input id="b-shuf" type="checkbox" ${t.shuffle === false ? '' : 'checked'}><i></i></span> Shuffle</label></label></div></div>${TP.bf(t)}
      <div class="card"><h3 style="margin:0 0 12px;font-size:15px">Add question</h3><div class="gridf"><label class="fld wide"><span>Question</span><textarea id="q-q"></textarea></label>
        <label class="fld"><span>✔ Correct answer</span><input id="q-1"></label><label class="fld"><span>Wrong 1</span><input id="q-2"></label><label class="fld"><span>Wrong 2</span><input id="q-3"></label><label class="fld"><span>Wrong 3 (optional)</span><input id="q-4"></label>
        <label class="fld"><span>Topic</span><input id="q-t" placeholder="Topic"></label><label class="fld"><span>Explanation (optional)</span><input id="q-e"></label></div>
        <div class="acts2" style="margin-top:12px"><button class="btn f" onclick="TT.addQ()">Add question</button><label class="btn">Excel import<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="TT.xl(this)"></label><button class="btn" onclick="TT.bulk()">Bulk paste</button><button class="btn" onclick="TT.tpl()">Template</button></div></div>
      <div class="card"><div class="ph-row"><b>Questions (${this.draft.length})</b><button class="btn sm" onclick="TT.draft=[];App.render()">Clear</button></div><div id="dq">${this.draftHTML()}</div>
        <button class="btn ok w" style="margin-top:12px" onclick="TT.publish()">${this.editId ? 'Update test' : 'Publish test'}</button></div>`;
  },
  draftHTML(){ return this.draft.map((q, i) => `<div class="li" style="align-items:flex-start"><div class="t"><b>Q${i + 1}. ${esc(q.q)}</b><small style="color:var(--onv)">✔ ${esc(q.opts[0])} • ${q.opts.slice(1).map(esc).join(' • ')} • <i>${esc(q.topic)}</i></small></div><div class="acts2"><button class="btn sm ic-only" onclick="TT.mv(${i},-1)">↑</button><button class="btn sm ic-only" onclick="TT.mv(${i},1)">↓</button><button class="btn sm er ic-only" onclick="TT.rm(${i})">✕</button></div></div>`).join('') || empty('No questions yet.'); },
  redraw(){ $('#dq').innerHTML = this.draftHTML(); },
  mv(i, d){ const j = i + d; if(j < 0 || j >= this.draft.length) return; [this.draft[i], this.draft[j]] = [this.draft[j], this.draft[i]]; this.redraw(); }, rm(i){ this.draft.splice(i, 1); this.redraw(); },
  addQ(){
    const q = val('q-q'), o = ['q-1', 'q-2', 'q-3', 'q-4'].map(val).filter(Boolean); if(!q || o.length < 2) return toast('A question, the correct answer and 1 wrong answer are required', 'err');
    this.draft.push({ q, opts:o, ans:0, topic:val('q-t') || val('b-subject') || 'General', exp:val('q-e') }); ['q-q', 'q-1', 'q-2', 'q-3', 'q-4', 'q-e'].forEach(i => $('#' + i).value = ''); this.redraw(); $('#q-q').focus();
  },
  bulk(){ Sheet.open(`<h3>Bulk paste</h3><p class="mut">One line per question: Question | Correct | Wrong1 | Wrong2 | Wrong3 | Topic | Explanation</p><textarea id="bk-t" class="inp" style="min-height:160px;padding:10px"></textarea><button class="btn f w" style="margin-top:12px" onclick="TT.bulkOk()">Add</button>`); },
  bulkOk(){ let n = 0; val('bk-t').split('\n').map(l => l.trim()).filter(Boolean).forEach(l => { const p = l.split('|').map(x => x.trim()), o = p.slice(1, 5).filter(Boolean); if(p[0] && o.length >= 2){ this.draft.push({ q:p[0], opts:o, ans:0, topic:p[5] || val('b-subject') || 'General', exp:p[6] || '' }); n++; } }); Sheet.close(); this.redraw(); toast(n + ' question added', n ? 'ok' : 'err'); },
  async xl(inp){ const f = inp.files[0]; if(!f) return; try{ let n = 0; (await readSheet(f)).forEach((c, i) => { if(i === 0 && /^question|^q$/i.test(c[0])) return; const o = [c[1], c[2], c[3], c[4]].filter(Boolean); if(c[0] && o.length >= 2){ this.draft.push({ q:c[0], opts:o, ans:0, topic:c[5] || val('b-subject') || 'General', exp:c[6] || '' }); n++; } }); this.redraw(); toast(n + ' question imported', n ? 'ok' : 'err'); }catch(e){ toast(e.message, 'err'); } },
  /* ---- many tests from ONE Excel file: one sheet = one test (sheet name = title), or one sheet with a "test" column ---- */
  multi(){ this._mt = null; Sheet.open(`<h3>${t('Import many tests')}</h3><p class="mut">${t('One Excel file, many tests. Either: each sheet is one test (sheet name = test title), or one sheet with a "test" column.')}<br>${t('Columns')}: test | chapter | question | correct | wrong1 | wrong2 | wrong3 | topic | explanation</p>
    <div class="acts2" style="margin:10px 0"><label class="btn f">${t('Choose Excel file')}<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="TT.multiRead(this)"></label><button class="btn" onclick="TT.multiTpl()">${t('Template')}</button></div><div id="mt-out"></div>`); },
  async multiTpl(){ await loadJS(XLSX_URL); const wb = XLSX.utils.book_new(), H = ['test', 'chapter', 'question', 'correct', 'wrong1', 'wrong2', 'wrong3', 'topic', 'explanation'];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([H, ['Test 1', 'Unit 1', 'What is 2 + 2?', '4', '5', '3', '6', 'Addition', ''], ['Test 1', 'Unit 1', 'Capital of India?', 'Delhi', 'Mumbai', 'Pune', '', 'GK', ''], ['Test 2', 'Unit 2', 'Opposite of hot?', 'Cold', 'Warm', 'Big', '', 'Opposites', '']]), 'Tests'); XLSX.writeFile(wb, 'many-tests-template.xlsx'); },
  async multiRead(inp){ const f = inp.files[0]; if(!f) return; const out = $('#mt-out');
    try{ await loadJS(XLSX_URL); const wb = XLSX.read(new Uint8Array(await f.arrayBuffer()), { type:'array' }), by = {}, put = (title, ch, c) => { const o = [c[3], c[4], c[5], c[6]].map(x => String(x || '').trim()).filter(Boolean); if(!title || !String(c[2] || '').trim() || o.length < 2) return; (by[title] = by[title] || { ch:ch, qs:[] }).qs.push({ q:String(c[2]).trim(), opts:o, ans:0, topic:String(c[7] || '').trim() || ch || 'General', exp:String(c[8] || '').trim() }); };
      wb.SheetNames.forEach(sn => { const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header:1, defval:'' }); if(!rows.length) return; const head = rows[0].map(x => String(x).trim().toLowerCase());
        if(head[0] === 'test'){ rows.slice(1).forEach(c => put(String(c[0]).trim(), String(c[1]).trim(), c)); }                       /* "test" column mode */
        else{ const hdr = /^question|^q$/i.test(String(rows[0][0]).trim()); rows.slice(hdr ? 1 : 0).forEach(c => put(sn.trim(), '', ['', '', c[0], c[1], c[2], c[3], c[4], c[5], c[6]])); } });   /* sheet = test */
      const names = Object.keys(by); if(!names.length){ out.innerHTML = `<p class="mut">${t('No valid questions found.')}</p>`; return; }
      this._mt = by; const ex = new Set((this.tests || []).map(x => (x.title || '').trim().toLowerCase()));
      out.innerHTML = `<div class="card"><b>${names.length} ${t('tests')} • ${names.reduce((n, k) => n + by[k].qs.length, 0)} ${t('questions')}</b>${names.map(k => `<div class="li"><div class="t"><b>${esc(k)}</b><small>${by[k].qs.length} Q${by[k].ch ? ' • ' + esc(by[k].ch) : ''}${ex.has(k.toLowerCase()) ? ' • ' + t('same name already exists') : ''}</small></div></div>`).join('')}</div>
        <div class="gridf"><label class="fld"><span>${t('Chapter (used when the file has none)')}</span><input id="mt-ch" value="General"></label><label class="fld"><span>${t('Topic for all these tests')}</span><input id="mt-tp" list="tpl2" placeholder="${t('Topic name (optional)')}"><datalist id="tpl2">${uniq((this.topics || []).filter(x => x.parent_id).map(x => x.name).concat((this.tests || []).map(x => x.topic)).filter(Boolean)).map(c => `<option value="${esc(c)}">`).join('')}</datalist></label></div><button class="btn f w" style="margin-top:12px" onclick="TT.multiSave()">${t('Create all tests')}</button>`;
    }catch(e){ out.innerHTML = `<p class="mut">${esc(e.message)}</p>`; } },
  async multiSave(){ const by = this._mt; if(!by) return; const dflt = val('mt-ch') || 'General', rows = Object.keys(by).map(k => { const n = by[k].qs.length, ch = by[k].ch || dflt;
      return { ...TP.rowFields(null), title:k, subject:ch, topic:val('mt-tp') || null, pass_mark:50, time_limit:Math.max(5, Math.ceil(n * 1.2)), negative:0, deadline:null, shuffle:true, questions_json:by[k].qs.map(q => ({ ...q, topic:q.topic || ch })) }; });
    if(await safe(() => DB.ins('tests', rows), rows.length + ' ' + t('tests') + ' ' + t('created'))){ this._mt = null; Sheet.close(); App.render(); } },
  async tpl(){ await loadJS(XLSX_URL); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['question', 'correct', 'wrong1', 'wrong2', 'wrong3', 'topic', 'explanation'], ['What is 2 + 2?', '4', '5', '3', '', 'Addition', '2 ane 2 umerta 4 thay.']]), 'Questions'); XLSX.writeFile(wb, 'test-template.xlsx'); },
  async publish(){
    const title = val('b-title'), subject = val('b-subject'); if(!title || !subject) return toast('Title and Chapter are required', 'err'); if(!this.draft.length) return toast('At least one question is required', 'err');
    const row = { ...TP.rowFields(this._t && this.editId ? this._t : null), title, subject, topic:val('b-topic') || null, pass_mark:+val('b-pass') || 50, time_limit:+val('b-time') || 30, negative:+val('b-neg') || 0, deadline:val('b-dl') ? new Date(val('b-dl') + ':00+05:30').toISOString() : null, shuffle:$('#b-shuf').checked, questions_json:this.draft.map(q => ({ q:q.q, opts:q.opts, ans:0, topic:q.topic || subject, exp:q.exp || '' })) };
    const ok = await safe(() => this.editId ? DB.upd('tests', row, 'id', this.editId) : DB.ins('tests', [{ ...row, is_unlocked:true }]), this.editId ? 'Test updated' : 'Test published');
    if(ok){ this.building = false; this.editId = null; this.draft = []; App.render(); }
  },
  /* ----- Question Bank (topic_questions) ----- */
  async bank(){
    const qs = await DB.get('topic_questions', { order:'id', asc:false, limit:200 }), roots = this.topics.filter(t => !t.parent_id), tn = id => this.topics.find(t => same(t.id, id))?.name || '';
    const tsel = (id, ph) => `<select id="${id}">${ph ? '<option value="">' + ph + '</option>' : ''}${roots.map(r => `<optgroup label="${esc(r.name)}"><option value="${r.id}">${esc(r.name)} (${tr('whole chapter')})</option>${this.topics.filter(x => same(x.parent_id, r.id)).map(x => `<option value="${r.id}:${x.id}">${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}</select>`;
    return `<div class="card"><div class="ph-row"><div><h2 style="margin:0">${tr('Question Bank')}</h2><p class="mut" style="margin:2px 0 12px">${tr('Questions for revision and for building tests')}</p></div></div><div class="gridf"><label class="fld wide"><span>Question</span><textarea id="bq-q"></textarea></label>
      <label class="fld"><span>✔ Correct</span><input id="bq-1"></label><label class="fld"><span>Wrong 1</span><input id="bq-2"></label><label class="fld"><span>Wrong 2</span><input id="bq-3"></label><label class="fld"><span>Wrong 3</span><input id="bq-4"></label>
      <label class="fld"><span>${tr('Chapter / Topic')} *</span>${tsel('bq-t', tr('Select'))}</label><label class="fld"><span>Explanation</span><input id="bq-e"></label></div>
      <div class="acts2" style="margin-top:12px"><button class="btn f" onclick="TT.bankAdd()">Add</button><label class="btn">Excel import<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="TT.bankXl(this)"></label></div></div>
      <div class="card"><div class="ph-row"><b>Build a test from the bank</b></div><div class="gridf"><label class="fld"><span>${tr('Chapter / Topic')}</span>${tsel('bb-t', '')}</label><label class="fld"><span>Questions</span><input id="bb-n" type="number" value="10"></label><label class="fld"><span>Title (optional)</span><input id="bb-title"></label></div><button class="btn f" style="margin-top:12px" onclick="TT.bankBuild()">Create test</button></div>
      <div class="card"><b>Latest questions (${qs.length})</b>${qs.map(q => `<div class="li"><div class="t"><b style="font-size:13px">${esc(q.question)}</b><small style="color:var(--onv)">${esc(tn(q.topic_id))}${q.sub_topic_id ? ' › ' + esc(tn(q.sub_topic_id)) : ''}</small></div><button class="btn sm er ic-only" onclick="TT.bankDel(${q.id})">✕</button></div>`).join('') || empty('The question bank is empty.')}</div>`;
  },
  pt(v){ const [c, s] = String(v || '').split(':'); return { c:+c || 0, s:+s || null }; },
  async bankAdd(){ const o = ['bq-1', 'bq-2', 'bq-3', 'bq-4'].map(val).filter(Boolean), t = val('bq-t'); if(!val('bq-q') || o.length < 2 || !t) return toast('Question, correct answer, 1 wrong answer and Topic are required', 'err'); if(await safe(() => DB.ins('topic_questions', [{ topic_id:this.pt(t).c, sub_topic_id:this.pt(t).s, question:val('bq-q'), opts:o, ans:0, explanation:val('bq-e') || null }]), 'Added')) App.render(); },
  async bankDel(id){ if(await safe(() => DB.del('topic_questions', 'id', id))) App.render(); },
  async bankXl(inp){ const t = val('bq-t'); if(!t) return toast('Select a topic first', 'err'); const f = inp.files[0]; if(!f) return; const rows = (await readSheet(f)).filter((c, i) => !(i === 0 && /^question/i.test(c[0])) && c[0] && [c[1], c[2], c[3], c[4]].filter(Boolean).length >= 2).map(c => ({ topic_id:this.pt(t).c, sub_topic_id:this.pt(t).s, question:c[0], opts:[c[1], c[2], c[3], c[4]].filter(Boolean), ans:0, explanation:c[6] || null })); if(rows.length && await safe(() => DB.ins('topic_questions', rows), rows.length + ' imported')) App.render(); },
  async bankBuild(){
    const P = this.pt(val('bb-t')), t = P.c, n = +val('bb-n') || 10; if(!t) return toast('Select a topic', 'err');
    const rows = await DB.get('topic_questions', { f:q => { q = q.eq('topic_id', t).eq('active', true); return P.s ? q.eq('sub_topic_id', P.s) : q; }, nocache:true }); if(rows.length < 3) return toast('The bank needs at least 3 questions', 'err');
    const name = this.topics.find(x => x.id === t)?.name || 'Topic', tpn = P.s ? this.topics.find(x => x.id === P.s)?.name : null, qs = shuffle(rows).slice(0, n).map(q => ({ q:q.question, opts:q.opts, ans:q.ans, topic:tpn || name, exp:q.explanation || '' }));
    if(await safe(() => DB.ins('tests', [{ title:val('bb-title') || (tpn || name) + ' Test', subject:name, topic:tpn, pass_mark:50, time_limit:Math.max(5, Math.ceil(qs.length * 1.2)), is_unlocked:true, shuffle:true, negative:0, questions_json:qs }]), 'Test created')){ this.tab = 'tests'; App.render(); }
  }
};
App.reg('teacher', 'tests', () => TT.render());