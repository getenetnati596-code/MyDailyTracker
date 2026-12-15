/* Local data store: one in-memory object, saved as small documents (goals, one per month of days, one per year of weeks). */
export const fresh=()=>({days:{},weeks:{},goals:{short:[],mid:[],long:[]}});
export let S=fresh();
let uid=null,cache={},lastJ={};
const hooks={push:()=>{},change:()=>{}};
export const on=(k,f)=>{hooks[k]=f;};
const key=()=>'lifeos-v2-'+uid;
const persist=()=>{try{localStorage.setItem(key(),JSON.stringify(cache));}catch(e){}};
export function toDocs(s){
  const o={goals:{goals:s.goals}};
  for(const k in s.days){const id='d-'+k.slice(0,7);(o[id]=o[id]||{days:{}}).days[k]=s.days[k];}
  for(const k in s.weeks){const id='w-'+k.slice(0,4);(o[id]=o[id]||{weeks:{}}).weeks[k]=s.weeks[k];}
  return o;
}
function fromDocs(c){
  const s=fresh();
  for(const id in c){
    let o;try{o=JSON.parse(c[id].j);}catch(e){continue;}
    if(id==='goals'&&o.goals)s.goals=Object.assign(s.goals,o.goals);
    else if(id[0]==='d')Object.assign(s.days,o.days);
    else if(id[0]==='w')Object.assign(s.weeks,o.weeks);
  }
  return s;
}
function rebuild(){S=fromDocs(cache);lastJ={};for(const id in cache)lastJ[id]=cache[id].j;hooks.change();}
export function init(u){uid=u;cache={};try{cache=JSON.parse(localStorage.getItem(key())||'{}');}catch(e){}rebuild();}
export function reset(){uid=null;cache={};S=fresh();lastJ={};hooks.change();}
export function save(){
  const d=toDocs(S);let dirty=false;
  for(const id in d){const j=JSON.stringify(d[id]);if(j!==lastJ[id]){cache[id]={u:Date.now(),j};lastJ[id]=j;dirty=true;}}
  if(dirty){persist();hooks.push();}
}
export function merge(remote){
  let ch=false;
  for(const id in remote){if(!cache[id]||remote[id].u>cache[id].u){cache[id]=remote[id];ch=true;}}
  if(ch){persist();rebuild();}
}
export const pending=ru=>Object.keys(cache).filter(id=>cache[id].u>(ru[id]||0)).map(id=>[id,cache[id]]);
export const isEmpty=()=>!Object.keys(cache).length;
export function importLegacy(o){S=Object.assign(fresh(),o);save();hooks.change();}
