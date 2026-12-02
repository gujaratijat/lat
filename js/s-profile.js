/* s-profile.js - student registration + approval state.  Name is saved locally AND sent to the teacher as a pending request. */
const SP = {
  row:null,
  /* find (or create) this student's row in `students`; remembers batch / id / code / approved */
  async sync(){
    const n = (App.student.name || '').trim(); if(!n || !Cloud.sb) return;
    try{
      let { data, error } = await Cloud.sb.from('students').select('*').ilike('name', n.replace(/[%_]/g, '')).is('deleted_at', null).limit(1); if(error) throw error;
      if(!data.length){ const ins = await Cloud.sb.from('students').insert([{ name:n, gender:App.student.gender || null, approved:false }]).select(); if(ins.error) throw ins.error; data = ins.data; }
      const r = this.row = data[0];
      Object.assign(App.student, { id:r.id, batch:r.batch || '', approved:r.approved !== false, code:r.student_code || '' }); LS.set('student', App.student);
      App.renderStrip(); window.Learn && Learn.refresh();
    }catch(e){ DB.err.students = e.message; }
  },
  pending(){ return !!App.student.name && App.student.approved === false; },
  gate(){   /* returns html when the page must not open yet, else '' */
    if(!App.student.name) return `<div class="card ph">${ic('person')}<h3>Pehla tamaru naam set karo</h3><p>Edit Profile dabavo.</p><br><button class="btn f" onclick="App.openProfile()">Edit Profile</button></div>`;
    if(this.pending()) return `<div class="card ph">${ic('info')}<h3>Teacher ni manjuri baki chhe</h3><p>Teacher approve kari batch aapse pachhi badhu khulse.</p></div>`;
    return '';
  }
};
