// Exhaustive *rule reachability* by merging states indistinguishable to the
// next and all future action validators. This is NOT equivalent for epilogues,
// the artwork, or the player's journal; those retain full histories.
// Usage: node tests/engine.reachability.mjs [--json] [--strict]
// For the three-day catalog: prove each option has an affordable route and no
// reachable offered scene has zero affordable choices. Every witness is a real
// 12-or-fewer-move save replayable by the game. No synthetic states.
import assert from 'node:assert/strict';
import {EVENTS,LOCATIONS} from '../story.js';
import {createGame,choose,canChoose,rest,listEvents,serialize,deserialize,DAYS,TURNS_PER_DAY,TOTAL_TURNS,LIMITS} from '../engine.js';
const verbose=process.argv.includes('--json'),strict=process.argv.includes('--strict');
const arr=v=>v==null?[]:Array.isArray(v)?v:[v];
const names=Object.keys(LOCATIONS);
const allSteps=(e)=>Array.from({length:TOTAL_TURNS},(_,i)=>i).filter(i=>{
 const d=1+Math.floor(i/TURNS_PER_DAY),t=i%TURNS_PER_DAY;
 return (e.day==null||arr(e.day).includes(d))&&(e.turn==null||arr(e.turn).includes(t));
});
const layouts=Array.from({length:TOTAL_TURNS},(_,i)=>{
 const live=EVENTS.filter(e=>allSteps(e).some(n=>n>=i));
 const multi=live.filter(e=>new Set(allSteps(e).map(n=>Math.floor(n/TURNS_PER_DAY))).size>1);
 const predicates=new Set(live.flatMap(e=>[...(e.requires??[]),...(e.excludes??[]),...e.choices.flatMap(c=>[...(c.requires??[]),...(c.excludes??[])])]));
 const keys=Object.keys(LIMITS).filter(k=>live.some(e=>e.choices.some(c=>(c.cost?.[k]??0)>0)));
 return {flags:[...predicates],multi:new Set(multi.map(e=>e.id)),keys};
});
const subset=(items,has)=>items.map(item=>Number(has(item))).join('');
function keyFor(s){
 if(s.finished)return 'end';
 const {flags,multi,keys}=layouts[s.history.length];
 // Per-day availability depends on the places already seen today, not their
 // order. Multi-day events separately remember their globally-once ID.
 const seen=new Set(),done=[];
 for(const h of s.history){
   if(h.location&&h.day===s.day)seen.add(h.location);
   if(multi.has(h.eventId))done.push(h.eventId);
 }
 return [subset(names,k=>seen.has(k)),subset(flags,f=>s.flags.includes(f)),
   ...keys.map(k=>s[k]),done.sort().join(',')].join('|');
}
const branchWitness=new Map(), blockedWitness=new Map(),gateOpenWitness=new Map(),gained=new Set();
const layers=[];let costsReached=new Set(),largestNode=0,firstNoFree=null;
// Independent sanity check on a deterministic subset of merged nodes. If new
// mechanics are added that read a field omitted by the equivalence key, the
// test fails instead of reporting a false certificate.
const signature=s=>s.finished?'closed':listEvents(s).map(e=>e.id+':'+e.choices.map(c=>c.id+(canChoose(s,e.id,c.id).ok?'✓':'×')).join(',')).join(';');
let mergeChecks=0,mergeAttempts=0;
let nodes=new Map();const newGame=createGame('窗口旁的灯');nodes.set(keyFor(newGame),{s:newGame,n:1n});
for(let i=0;i<TOTAL_TURNS;i++){
 const next=new Map();let total=0n, minLegal=Infinity,maxLegal=0,minFree=Infinity,rawEdges=0;
 const keep=(s,n)=>{const key=keyFor(s);const found=next.get(key);if(found){if(!s.finished&&(++mergeAttempts%191)===0){
    assert.equal(signature(s),signature(found.s),'different options merged at step '+s.history.length);mergeChecks++;
  }found.n+=n;}else next.set(key,{s,n});};
 for(const {s,n} of nodes.values()){
   total+=n;const offered=listEvents(s);assert(offered.length>0,'map has only rest at step '+(i+1));
   let legal=0,free=0;
   for(const e of offered){
     let affordHere=0;
     for(const c of e.choices){
       const id=e.id+'/'+c.id, verdict=canChoose(s,e.id,c.id);
       if(!verdict.ok){if(!blockedWitness.has(id))blockedWitness.set(id,{saved:serialize(s),reason:verdict.reason});continue;}
       const t=choose(s,e.id,c.id);
       if(!branchWitness.has(id)){
         const saved=serialize(t);assert.deepEqual(t,deserialize(saved));
         branchWitness.set(id,{saved,day:s.day,turn:s.turn,at:e.location,cost:c.cost??{},f:t.flags.length});
       }
       if(!gateOpenWitness.has(e.id))gateOpenWitness.set(e.id,serialize(t));
       for(const f of c.flags??[])gained.add(f);
       for(const [k,cost] of Object.entries(c.cost??{}))if(cost>0)costsReached.add(k);
       affordHere++;legal++;if(!Object.values(c.cost??{}).some(v=>v>0))free++;
       keep(t,n);rawEdges++;
     }
     assert(affordHere>0,'present but cannot act: '+e.id+' after '+serialize(s));
   }
   if(free===0&&!firstNoFree)firstNoFree=serialize(s);
   minLegal=Math.min(minLegal,legal);maxLegal=Math.max(maxLegal,legal);minFree=Math.min(minFree,free);
   keep(rest(s),n);rawEdges++;
 }
 const record={step:i+1,groups:nodes.size,prefixes:String(total),minLegal,maxLegal,minFree,transitionsExamined:rawEdges};
 layers.push(record);if(!verbose)console.log('step',String(i+1).padStart(2),'groups',String(nodes.size).padStart(6),'legal',minLegal+'..'+maxLegal,'free≥'+minFree);
 largestNode=Math.max(largestNode,nodes.size);nodes=next;
}
const allChoices=EVENTS.flatMap(e=>e.choices.map(c=>e.id+'/'+c.id));
const unreach=allChoices.filter(id=>!branchWitness.has(id));
const totalHistories=String([...nodes.values()].reduce((a,x)=>a+x.n,0n));
const summary={scope:'All legal action histories, merged ONLY for future availability; endings and prose not merged or counted.',
 numberOfFullHistories:totalHistories,sampledEquivalenceChecks:mergeChecks,largestFrontier:largestNode,events:gateOpenWitness.size+'/'+EVENTS.length,
 choices:branchWitness.size+'/'+allChoices.length,allGrantedFlags:gained.size,spendableResources:[...costsReached],
 unavailableChoices:unreach,choicesSometimesTooExpensive:blockedWitness.size,
 minimumFreeActionsAnytime:Math.min(...layers.map(x=>x.minFree)),
 allRestAllowed:deserialize(JSON.stringify({v:1,seed:0,moves:Array(12).fill(null)})).finished
};
if(verbose)console.log(JSON.stringify({summary,layers,branchWitness:Object.fromEntries(branchWitness),blockedWitness:Object.fromEntries(blockedWitness),firstNoFree},null,2));
else console.log(JSON.stringify(summary,null,2));
if(strict && (unreach.length||firstNoFree))process.exitCode=1;
