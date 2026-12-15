/* Life OS interface: Overview, Daily, Weekly and Goals */
import * as st from './store.js';
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const dk=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const uid=()=>Math.random().toString(36).slice(2,9);
const addDays=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const monday=d=>addDays(d,-((d.getDay()+6)%7));
const fmt=(d,o)=>d.toLocaleDateString(undefined,o);
const fmtBy=by=>fmt(new Date(by+'T00:00'),{month:'short',day:'numeric',year:'numeric'});
const save=()=>st.save();

function h(t,a,...c){
  const e=document.createElement(t);
  for(const k in a||{}){if(k==='class')e.className=a[k];else if(k.startsWith('on'))e.addEventListener(k.slice(2),a[k]);else if(k in e)e[k]=a[k];else e.setAttribute(k,a[k]);}
  c.flat().filter(x=>x!=null&&x!==false).forEach(x=>e.append(x));return e;
}
const ring=p=>{const d=document.createElement('div');d.className='ring';d.innerHTML='<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="rt"/><circle cx="60" cy="60" r="52" class="rf" style="stroke-dasharray:'+(326.7*p/100)+' 326.7"/></svg><b>'+p+'%</b>';return d;};

/* ---- data helpers ---- */
const dayOf=k=>st.S.days[k]||{tasks:[],note:''};
const dayW=k=>st.S.days[k]||(st.S.days[k]={tasks:[],note:''});
const pct=k=>{const d=st.S.days[k];return d&&d.tasks.length?Math.round(d.tasks.filter(t=>t.d).length/d.tasks.length*100):null;};
const allDone=k=>{const d=st.S.days[k];return !!(d&&d.tasks.length&&d.tasks.every(t=>t.d));};
function streaks(){
  let cur=0;const d=new Date();if(!allDone(dk(d)))d.setDate(d.getDate()-1);
  while(allDone(dk(d))){cur++;d.setDate(d.getDate()-1);}
  let best=0,run=0,prev=null;
  for(const k of Object.keys(st.S.days).filter(allDone).sort()){run=prev&&new Date(k)-new Date(prev)===864e5?run+1:1;best=Math.max(best,run);prev=k;}
  return [cur,Math.max(best,cur)];
}
const openGoals=()=>[].concat(...['short','mid','long'].map(x=>st.S.goals[x])).filter(g=>!g.d);
const dleft=by=>{const t=new Date();t.setHours(0,0,0,0);return Math.round((new Date(by+'T00:00')-t)/864e5);};

/* ---- shared pieces ---- */
let tab='overview',selDate=new Date(),weekOff=0,refocus=null,editG=null;
const openG=new Set(),openDone=new Set();

function addRow(id,ph,fn,dated){
  const i=h('input',{type:'text',placeholder:ph,maxLength:200,'data-add':id,'aria-label':ph});
  const dt=dated?h('input',{type:'date','aria-label':'Target date (optional)'}):null;
  const go=()=>{const v=i.value.trim();if(!v)return;fn(v,dt?dt.value:'');save();refocus=id;render();};
  i.addEventListener('keydown',e=>{if(e.key==='Enter')go();});
  return h('div',{class:'row'},i,dt,h('button',{class:'gbtn',type:'button',onclick:go},'Add'));
}
function itemList(arr,empty){
  if(!arr.length)return h('p',{class:'empty'},empty);
  return h('ul',{},arr.map(t=>h('li',{class:t.d?'done':''},
    h('label',{class:'cir-check'},h('input',{type:'checkbox',checked:!!t.d,'aria-label':'Done: '+t.t,onchange:e=>{t.d=e.target.checked;save();render();}}),h('span',{class:'cir-check__box'})),
    h('span',{class:'tx'},t.t),
    h('button',{class:'x','aria-label':'Delete',onclick:()=>{arr.splice(arr.indexOf(t),1);save();render();}},'\u00d7'))));
}
function bars(mon){
  const out=[],now=dk(new Date());
  for(let i=0;i<7;i++){
    const dd=addDays(mon,i),p=pct(dk(dd));
    out.push(h('div',{class:'bar'+(dk(dd)===now?' t':''),title:p==null?'No tasks':p+'% done'},
      h('i',{class:p>0?'f':'',style:'height:'+Math.max(4,(p||0)*.85)+'px'}),h('small',{},fmt(dd,{weekday:'short'}))));
  }
  return h('div',{class:'bars'},out);
}
function weekStats(mon){
  let t=0,c=0;for(let i=0;i<7;i++){const d=st.S.days[dk(addDays(mon,i))];if(d){t+=d.tasks.length;c+=d.tasks.filter(x=>x.d).length;}}
  const w=st.S.weeks[dk(mon)]||[];return {t:t+w.length,c:c+w.filter(x=>x.d).length};
}
const dateBar=(label,sub,onPrev,onNext,chip)=>h('div',{class:'datebar'},
  h('div',{class:'dchip'},h('div',{},h('b',{},chip[0]),h('small',{},chip[1]))),
  h('div',{},h('span',{class:'mute'},label+' '),h('b',{},sub)),
  h('div',{class:'arrows'},h('button',{'aria-label':'Previous',onclick:onPrev},'\u2190'),h('button',{'aria-label':'Next',onclick:onNext},'\u2192')));
const progressCard=(p,c,n,title)=>h('div',{class:'card stat gold'},h('h2',{},title),h('div',{class:'statrow'},ring(p),h('div',{},h('div',{class:'big'},c+'/'+n),h('div',{class:'mute'},n?'tasks completed':'No tasks yet'))));

/* ---- views ---- */
function viewOverview(){
  const now=new Date(),k=dk(now),d=dayOf(k),n=d.tasks.length,c=d.tasks.filter(t=>t.d).length,p=n?Math.round(c/n*100):0;
  const [cur,best]=streaks(),mon=monday(now),ws=weekStats(mon),wp=ws.t?Math.round(ws.c/ws.t*100):0;
  const goals=openGoals(),soon=goals.filter(g=>g.by).sort((a,b)=>a.by<b.by?-1:1).slice(0,4);
  const msg=!n?'Add your first task to begin the day.':c===n?'You\u2019ve done all of today\u2019s tasks!':(n-c)+(n-c===1?' task':' tasks')+' left today.';
  return [
    h('section',{class:'hero'},
      h('div',{},h('p',{class:'eyebrow'},'Your daily plan'),h('h1',{},'Stay on Track Today')),
      h('div',{class:'heromsg'},h('b',{},c===n&&n?'Keep it going!':'Let\u2019s go'),h('span',{class:'mute'},msg)),
      h('div',{class:'quick'},h('a',{class:'ghost',href:'#daily'},'+ Task'),h('a',{class:'ghost',href:'#goals'},'+ Goal'))),
    h('div',{class:'grid g4'},
      progressCard(p,c,n,'Daily progress'),
      h('div',{class:'card stat'},h('h2',{},'Current streak'),h('div',{class:'big'},cur+(cur===1?' day':' days')),h('div',{class:'mute'},'Best: '+best+(best===1?' day':' days')+' of finishing every task')),
      h('div',{class:'card stat'},h('h2',{},'Active goals'),h('div',{class:'big'},goals.length),h('div',{class:'mute'},soon.length?soon.length+' with a target date':'Add a date to track deadlines')),
      h('div',{class:'card stat'},h('h2',{},'This week'),h('div',{class:'big'},wp+'%'),h('div',{class:'mute'},ws.c+' of '+ws.t+' tasks done'))),
    h('div',{class:'grid g2'},
      h('div',{},h('div',{class:'card'},h('h2',{},'Today\u2019s tasks'),h('div',{class:'meta'},n?c+' of '+n+' done':'Plan your day'),
        addRow('t-'+k,'Add a task for today',v=>dayW(k).tasks.push({id:uid(),t:v,d:false})),itemList(d.tasks,'No tasks yet.'))),
      h('div',{},h('div',{class:'card'},h('h2',{},'Weekly performance'),h('div',{class:'meta'},'Share of each day\u2019s tasks finished'),bars(mon)),
        h('div',{class:'card'},h('h2',{},'Upcoming deadlines'),
          soon.length?h('ul',{},soon.map(g=>h('li',{},h('span',{class:'tx'},g.t),dueTag(g)))):h('p',{class:'empty'},'No goal dates yet.'))))
  ];
}
function viewDaily(){
  const k=dk(selDate),d=dayOf(k),n=d.tasks.length,c=d.tasks.filter(t=>t.d).length,p=n?Math.round(c/n*100):0;
  const go=o=>()=>{selDate=addDays(selDate,o);render();};
  return [
    h('h1',{},fmt(selDate,{weekday:'long',month:'long',day:'numeric'})),
    h('p',{class:'sub'},k===dk(new Date())?'Plan the day, then finish it.':'Viewing another day.'),
    dateBar('Your daily goals',c+'/'+n+' completed',go(-1),go(1),[selDate.getDate(),fmt(selDate,{month:'short'})]),
    h('div',{class:'grid g2'},
      h('div',{class:'card'},h('h2',{},'Tasks'),addRow('t-'+k,'Add a task',v=>dayW(k).tasks.push({id:uid(),t:v,d:false})),itemList(d.tasks,'No tasks yet. Add your first one above.')),
      h('div',{},progressCard(p,c,n,'Progress'),
        h('div',{class:'card'},h('h2',{},'How did the day go?'),
          h('textarea',{placeholder:'What did you finish? What will you fix tomorrow?',value:d.note,'aria-label':'Daily note',oninput:e=>{dayW(k).note=e.target.value;save();}}))))
  ];
}
function viewWeekly(){
  const mon=monday(addDays(new Date(),weekOff*7)),mk=dk(mon),arr=st.S.weeks[mk]||[],ws=weekStats(mon),sun=addDays(mon,6),f={month:'short',day:'numeric'};
  const go=o=>()=>{weekOff+=o;render();};
  return [
    h('h1',{},weekOff===0?'This week':'Week of '+fmt(mon,f)),
    h('p',{class:'sub'},fmt(mon,f)+' \u2013 '+fmt(sun,f)),
    dateBar('Weekly progress',ws.c+'/'+ws.t+' done',go(-1),go(1),[mon.getDate(),fmt(mon,{month:'short'})]),
    h('div',{class:'grid g2'},
      h('div',{class:'card'},h('h2',{},'Weekly to-dos'),h('div',{class:'meta'},'Big things to finish by Sunday'),
        addRow('w-'+mk,'Add a task for this week',v=>(st.S.weeks[mk]=st.S.weeks[mk]||[]).push({id:uid(),t:v,d:false})),itemList(arr,'No weekly tasks yet.')),
      h('div',{},h('div',{class:'card'},h('h2',{},'Daily completion'),bars(mon)),
        h('div',{class:'card stat'},h('h2',{},'Completed vs open'),h('div',{class:'big'},ws.c+' / '+(ws.t-ws.c)),h('div',{class:'mute'},'done / still open'))))
  ];
}
function dueTag(g){
  if(!g.by)return null;
  if(g.d)return h('span',{class:'dt'},'By '+fmtBy(g.by));
  const n=dleft(g.by),t=n<0?'Overdue by '+(-n)+(n===-1?' day':' days'):n===0?'Due today':n+(n===1?' day left':' days left');
  return h('span',{class:'dt'+(n<0?' over':n<=3?' soon':''),title:fmtBy(g.by)},t+' \u00b7 '+fmtBy(g.by));
}
function goalItem(arr,g){
  g.steps=g.steps||[];
  const n=g.steps.length,c=g.steps.filter(x=>x.d).length,p=n?Math.round(c/n*100):0,open=openG.has(g.id);
  if(editG===g.id){
    const ti=h('input',{type:'text',value:g.t,maxLength:200,'aria-label':'Goal text'}),di=h('input',{type:'date',value:g.by||'','aria-label':'Target date'});
    const ok=()=>{const v=ti.value.trim();if(!v)return;g.t=v;g.by=di.value;editG=null;save();render();};
    ti.addEventListener('keydown',e=>{if(e.key==='Enter')ok();});
    return h('li',{class:'goal'},h('div',{class:'gmain'},h('div',{class:'row'},ti,di),h('div',{class:'gact'},h('button',{class:'linkbtn',onclick:ok},'Save'),h('button',{class:'linkbtn',onclick:()=>{editG=null;render();}},'Cancel'))));
  }
  return h('li',{class:'goal'+(g.d?' gdone':'')},h('div',{class:'gmain'},
    h('div',{class:'grow'},
      h('label',{class:'cir-check'},h('input',{type:'checkbox',checked:!!g.d,'aria-label':'Done: '+g.t,onchange:e=>{g.d=e.target.checked;save();render();}}),h('span',{class:'cir-check__box'})),
      h('span',{class:'tx'},g.t),
      h('button',{class:'x','aria-label':'Edit goal',onclick:()=>{editG=g.id;render();}},'\u270e'),
      h('button',{class:'x','aria-label':'Delete goal',onclick:()=>{arr.splice(arr.indexOf(g),1);save();render();}},'\u00d7')),
    h('div',{class:'gmeta'},dueTag(g),h('button',{class:'linkbtn',onclick:()=>{open?openG.delete(g.id):openG.add(g.id);render();}},(open?'\u25be ':'\u25b8 ')+'Steps'+(n?' '+c+'/'+n:''))),
    n?h('div',{class:'track sm'},h('div',{class:'fill',style:'width:'+p+'%'})):null,
    open?h('div',{class:'steps'},addRow('s-'+g.id,'Add a step',v=>g.steps.push({id:uid(),t:v,d:false})),itemList(g.steps,'No steps yet.')):null));
}
function viewGoals(){
  const secs=[['short','Short term','Days to a few months'],['mid','Medium term','Up to a year'],['long','Long term','A year or more']];
  return [
    h('h1',{},'Goals'),h('p',{class:'sub'},'Write what you want. Add a date if you have one.'),
    h('div',{class:'grid g3'},secs.map(([key,title,desc])=>{
      const all=st.S.goals[key],act=all.filter(g=>!g.d).sort((a,b)=>(a.by||'9999')<(b.by||'9999')?-1:1),done=all.filter(g=>g.d);
      return h('div',{class:'card'},
        h('h2',{},title),h('div',{class:'meta'},desc+(all.length?' \u00b7 '+done.length+' of '+all.length+' done':'')),
        addRow('g-'+key,'Add a goal',(v,by)=>all.push({id:uid(),t:v,d:false,by:by,steps:[]}),true),
        act.length?h('ul',{},act.map(g=>goalItem(all,g))):h('p',{class:'empty'},'No open goals here.'),
        done.length?h('details',{class:'gdonewrap',open:openDone.has(key),ontoggle:e=>{e.target.open?openDone.add(key):openDone.delete(key);}},h('summary',{},'Completed ('+done.length+')'),h('ul',{},done.map(g=>goalItem(all,g)))):null);
    }))
  ];
}

/* ---- router ---- */
const routes=[['overview','Overview',viewOverview],['daily','Daily',viewDaily],['weekly','Weekly',viewWeekly],['goals','Goals',viewGoals]];
function render(){
  tab=(routes.find(r=>r[0]===location.hash.slice(1))||routes[0])[0];
  const r=routes.find(x=>x[0]===tab);
  const links=()=>routes.map(x=>h('a',{href:'#'+x[0],class:x[0]===tab?'on':''},x[1]));
  $('nav').replaceChildren(...links());$('bnav').replaceChildren(...links());
  $('main').replaceChildren(...r[2]().flat());
  if(refocus){const e=document.querySelector('[data-add="'+refocus+'"]');if(e)e.focus();refocus=null;}
}
export function start(){
  st.on('change',render);addEventListener('hashchange',render);render();
}
