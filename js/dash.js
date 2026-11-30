/* dash.js - Teacher Dashboard. Cards open the related page. Reads tests / students / results from Supabase (cached offline). */
const Dash = {
  async data(){
    const d = LS.get('dash', { tests:[], students:[], results:[], weak:[] });
    if(Cloud.sb) try{
      const [a, b, c] = await Promise.all([
        Cloud.sb.from('tests').select('title,subject'),
        Cloud.sb.from('students').select('name,batch,approved'),
        Cloud.sb.from('results').select('student_name,test_name,percentage,status')]);
      if(!a.error && !b.error && !c.error){ d.tests = a.data; d.students = b.data; d.results = c.data; }
      const w = await Cloud.sb.from('v_weak_topics').select('*').limit(6);   /* view from sql/004_live_weak.sql */
      if(!w.error) d.weak = w.data;
      LS.set('dash', d);
    }catch(e){}
    return d;
  },
  label(t){ return t >= 85 ? 'Star' : t >= 70 ? 'Strong' : t >= 55 ? 'Average' : t >= 40 ? 'Improving' : 'Needs Help'; },
  talent(p){
    const n = p.length, avg = p.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(p.reduce((a, x) => a + (x - avg) ** 2, 0) / n);
    return Math.round(.6 * avg + .25 * Math.max(...p) + .15 * (100 - Math.min(100, sd)));
  },
 async render(){

 const d = await this.data(),
 real = d.results.filter(
  r => !/^practice\s*•/i.test(r.test_name || '')
 );

 const stu =
 d.students.filter(
  s => s.approved !== false
 );

 const avg =
 real.length
 ? Math.round(
 real.reduce(
 (a,r)=>a+(+r.percentage||0),0
 )/real.length
 )
 :0;

 const pass =
 real.length
 ? Math.round(
 real.filter(
 r=>r.status==="PASS"
 ).length/real.length*100
 )
 :0;

 const by={};

 real.forEach(r=>{
   (by[r.student_name]
   =
   by[r.student_name]
   || []).push(+r.percentage||0);
 });

 const lead =
 Object.entries(by)
 .map(([n,p])=>({
   n,
   t:this.talent(p)
 }))
 .sort((a,b)=>b.t-a.t)
 .slice(0,8);

 const cards=[
 ['Chapters',
  new Set(
   d.tests.map(x=>
   (x.subject||'').trim()
   ||'General')
  ).size,
 'tests',
 'text-slate-800'],

 ['Students',
  stu.length,
 'students',
 'text-blue-600'],

 ['Batches',
  new Set(
   stu.map(
   x=>x.batch||'General'
  )).size,
 'students',
 'text-violet-600'],

 ['Tests',
  d.tests.length,
 'tests',
 'text-indigo-600'],

 ['Attempts',
  real.length,
 'reports',
 'text-cyan-600'],

 ['Avg %',
  avg+'%',
 'reports',
 'text-emerald-600'],

 ['Pass Rate',
  pass+'%',
 'reports',
 'text-amber-600']
 ];

 return `

<div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-7 gap-4">

${cards.map(([l,v,to,col])=>`

<button
onclick="App.open('teacher','${to}')"
class="
bg-white
border
border-slate-200
rounded-2xl
p-5
shadow-sm
hover:shadow-md
transition
text-center
">

<div
class="
text-[11px]
font-bold
uppercase
tracking-wider
text-slate-400
">
${t(l)}
</div>

<div
class="
mt-2
text-3xl
font-black
${col}
">
${v}
</div>

</button>

`).join('')}

</div>


<div class="
grid
lg:grid-cols-2
gap-4
mt-4
">

<div class="
bg-white
border
border-slate-200
rounded-2xl
shadow-sm
p-4
">

<h3 class="
font-bold
text-slate-700
mb-4
">
🏆 ${t('Talent Leaderboard')}
</h3>

${lead.map((x,i)=>`

<div class="
flex
items-center
gap-3
py-3
border-b
last:border-b-0
">

<div class="
w-9
h-9
rounded-full
bg-blue-100
text-blue-700
font-bold
flex
items-center
justify-center
">
${i+1}
</div>

<div class="flex-1">

<div class="
font-semibold
text-slate-800
">
${esc(x.n)}
</div>

</div>

<div class="
px-3
py-1
rounded-full
bg-slate-100
font-semibold
text-sm
">
${x.t >=85 ? '★ ' : ''}
${x.t}%
</div>

</div>

`).join('') ||

`<p class="text-slate-500">
No attempts yet
</p>`}

</div>



<div class="
bg-white
border
border-slate-200
rounded-2xl
shadow-sm
p-4
">

<div class="
flex
items-center
justify-between
mb-4
">

<h3 class="
font-bold
text-slate-700
">
⚠ ${t('Weak Topics')}
</h3>

</div>

${(d.weak||[]).map(w=>`

<button
onclick="
App.open(
'teacher',
'material',
{
topic:
decodeURIComponent(
'${encodeURIComponent(w.topic)}'
)
}
)"
class="
w-full
text-left
mb-3
p-3
rounded-xl
border
border-slate-200
hover:bg-slate-50
transition
">

<div class="
flex
justify-between
mb-2
">

<span class="font-semibold">
${esc(w.topic)}
</span>

<span class="
text-xs
text-slate-500
">
${w.wrong} wrong
</span>

</div>

<div class="
h-2
bg-slate-200
rounded-full
overflow-hidden
">

<div
class="
h-full
bg-red-500
"
style="
width:
${Math.round(
w.wrong/
Math.max(
...d.weak.map(
x=>x.wrong
)
)*100
)}%
">
</div>

</div>

</button>

`).join('')
||
`<p class="text-slate-500">
No topic data yet
</p>`}

</div>

</div>

`;

}
App.reg('teacher', 'dash', () => Dash.render());
