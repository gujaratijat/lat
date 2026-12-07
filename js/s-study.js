/* s-study.js - Student > Study: topic-wise booklets (flip book), video / audio / links, and the Words library chip */
const Study = {
  subj:'', mats:[], prog:{}, lib:null, q:'', lt:'',
  key: m => `booklet:${m.subject || 'General'}|${m.topic || 'General'}`,
  async page(){
    const g = SP.gate(); if(g) return g;
    this.mats = await DB.get('materials', { order:'sort_order', limit:1000 });
    const rp = await DB.get('reading_progress', { f:q => q.eq('student_name', App.student.name), key:'rp_' + App.student.name }); this.prog = Object.fromEntries(rp.map(r => [r.material_key, r]));
    if(App.params?.topic){ const t = App.params.topic; App.params = {}; const m = this.mats.find(x => norm(x.topic) === norm(t)); if(m) setTimeout(() => this.go(this.key(m)), 400); else toast(tr('No material found for {x}', { x:'"' + t + '"' }), 'warn'); }
    const subs = uniq(this.mats.map(m => m.subject || 'General'));
    const chips = `<div class="bar-row"><button class="chip ${this.subj === '' ? 'on' : ''}" onclick="Study.set('')">All</button>${subs.map(s => `<button class="chip ${this.subj === s ? 'on' : ''}" onclick="Study.set(${arg(s)})">${esc(s)}</button>`).join('')}<button class="chip ${this.subj === '__w' ? 'on' : ''}" onclick="Study.set('__w')">📖 Words</button></div>`;
    if(this.subj === '__w') return head('Study', 'Words library') + chips + await this.words();
    const g2 = {}; this.mats.filter(m => !this.subj || (m.subject || 'General') === this.subj).forEach(m => (g2[this.key(m)] = g2[this.key(m)] || []).push(m));
    const cards = Object.entries(g2).map(([k, ms]) => { const p = this.prog[k], pct = p && p.pages_total ? Math.min(100, Math.round(String(p.read_pages || '').split(',').filter(Boolean).length / p.pages_total * 100)) : 0, m = ms[0];
      return `<div class="card"><div class="ph-row"><b>${esc(m.topic || 'General')}</b><span class="badge">${esc(m.subject || 'General')}</span></div><p class="mut">${ms.length} part${ms.length > 1 ? 's' : ''}${p ? ' • last page ' + ((p.page || 0) + 1) : ''}</p>${bar('Progress', pct + '%' + (p?.completed ? ' ✓' : ''), pct)}${ms.some(x => ['text', 'pdf', 'image'].includes(x.type)) ? `<button class="btn f w" style="margin-top:8px" onclick="Study.go(${arg(k)})">📖 ${tr(p ? 'Continue reading' : 'Read')}</button>` : ''}${ms.some(x => !['text', 'pdf', 'image'].includes(x.type)) ? `<button class="btn w" style="margin-top:8px" onclick="Study.open(${arg(k)})">${tr('Videos / links')}</button>` : ''}</div>`; }).join('');
    return head('Study', 'Topic wise booklets') + chips + (cards ? `<div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${cards}</div>` : `<div class="card">${empty('The teacher will add material soon.')}</div>`);
  },
  go(k){ const ms = this.mats.filter(m => this.key(m) === k); if(ms.some(m => ['text', 'pdf', 'image'].includes(m.type))) this.read(k); else this.open(k); },
  set(s){ this.subj = s; App.render(); },
  ytEmbed(u){ const m = String(u).match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/); return m ? 'https://www.youtube-nocookie.com/embed/' + m[1] : null; },
  open(k){
    const ms = this.mats.filter(m => this.key(m) === k); if(!ms.length) return; const pages = ms.filter(m => ['text', 'pdf', 'image'].includes(m.type)), extra = ms.filter(m => !['text', 'pdf', 'image'].includes(m.type));
    Sheet.open(`<h3>${esc(ms[0].topic || 'Booklet')}</h3>${pages.length ? `<button class="btn f w" onclick="Study.read(${arg(k)})">📖 Read as flip book (${pages.length})</button>` : ''}
      ${extra.map(m => m.type === 'video' && this.ytEmbed(m.url) ? `<div class="card t" style="margin-top:12px"><b>${esc(m.title)}</b><div style="position:relative;padding-top:56%;margin-top:8px"><iframe src="${this.ytEmbed(m.url)}" style="position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:12px" allowfullscreen></iframe></div></div>`
        : m.type === 'audio' ? `<div class="card t" style="margin-top:12px"><b>${esc(m.title)}</b><audio controls src="${esc(m.url)}" style="width:100%;margin-top:8px"></audio></div>`
        : `<a class="btn w" style="margin-top:12px" target="_blank" rel="noopener" href="${esc(m.url)}">${esc(m.title)} ↗</a>`).join('')}`, true, 'wide');
  },
  read(k){ Sheet.close(); const ms = this.mats.filter(m => this.key(m) === k && ['text', 'pdf', 'image'].includes(m.type)); Book.open({ title:ms[0].topic || 'Booklet', key:k, items:ms }); },
  /* ---- Words library ---- */
  async words(){
    await Learn.load(); const roots = Learn.topics.filter(t => !t.parent_id);
    return `<div class="card"><div class="gridf"><label class="fld"><span>Search</span><input class="inp" value="${esc(this.q)}" oninput="Study.q=this.value;Study.wdraw()" placeholder="Word ya Gujarati meaning"></label><label class="fld"><span>Topic</span><select onchange="Study.lt=this.value;Study.wdraw()"><option value="">All topics</option>${opts(roots.map(t => [t.id, t.name]), this.lt)}</select></label></div><div id="lib">${this.wl()}</div></div>`;
  },
  wdraw(){ $('#lib').innerHTML = this.wl(); },
  wl(){ const q = norm(this.q), l = Learn.words.filter(w => (!this.lt || same(w.topic_id, this.lt)) && (!q || norm(w.word).includes(q) || norm(w.meaning_gu).includes(q))), done = l.filter(w => Learn.prog[w.id]?.state === 'completed').length;
    return `<p class="mut">${l.length} words • ${done} learned</p>` + l.slice(0, 80).map(w => `<div class="li"><div class="t"><b>${esc(w.word)}</b> <span class="pron">${esc(w.pron_gu || '')}</span><small style="color:var(--onv)">${esc(w.meaning_gu || '')}</small></div>${Learn.prog[w.id]?.state === 'completed' ? '<span class="badge b-ok">✓</span>' : ''}<button class="btn sm ic-only" onclick="Learn.say(${w.id})">🔊</button><button class="btn sm ic-only" onclick="Learn.say(${w.id},1)">🐢</button></div>`).join('') + (l.length > 80 ? `<p class="mut">+${l.length - 80} ${tr('more - use search')}</p>` : ''); }
};
App.reg('student', 'study', () => Study.page());
