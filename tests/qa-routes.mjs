// Independent consumer tests: exercise the same public API as the game, never inject state.
// Run: node tests/qa-routes.mjs [number-of-explorations] [--json]
import assert from 'node:assert/strict';
import * as engine from '../engine.js';
import {EVENTS, LOCATIONS} from '../story.js';

const count = Number(process.argv.slice(2).find(x=>/^\d+$/.test(x)) ?? 420);
if (!Number.isSafeInteger(count) || count<1 || count>6000) throw new Error('route count needs to be 1–6000');
const locKeys=Object.keys(LOCATIONS);
const actionKey=(ev,ch)=>ev.id+'::'+ch.id;
const allChoices=new Set(EVENTS.flatMap(e=>e.choices.map(c=>actionKey(e,c))));
const eventSeen = new Set(), choiceSeen = new Set(), affordBlocked=new Map();
const flagsObserved=new Set(), endingCounts=new Map(), simpleRoutes=[];
const dailyOptions=Array.from({length:12},()=>({min:Infinity,max:-Infinity,blocked:0,offered:0}));
const eventCounts=new Map(), choiceCounts=new Map();
const resources=['energy','supplies','trust','wellbeing','knowledge','funds'];
const fieldRange=Object.fromEntries(resources.map(k=>[k,[Infinity,-Infinity]]));
const snapshot=s=>JSON.stringify(s);
const inc=(map,k,n=1)=>map.set(k,(map.get(k)??0)+n);
function rng(seed) {let a=seed>>>0; return ()=>{a=(Math.imul(1664525,a)+1013904223)>>>0;return a/4294967296;};}
function options(s) {
  const entries=[];
  for(const loc of locKeys){
    const offered=engine.listEvents(s,loc);
    assert(Array.isArray(offered),'listEvents returns array');
    for(const ev of offered){
      assert.equal(ev.location,loc,'listed under requested place');
      for(const ch of ev.choices) {
        const availability=engine.canChoose(s,ev.id,ch.id);
        assert.equal(typeof availability?.ok,'boolean','canChoose must state availability');
        if(!availability.ok) assert.equal(typeof availability.reason,'string','reason accompanies unavailable choice');
        entries.push({ev,ch,ok:availability.ok,reason:availability.reason});
      }
    }
  }
  return entries;
}
function rtrip(s) {
  const saved=engine.serialize(s), loaded=engine.deserialize(saved);
  assert.deepEqual(loaded,s,'replaying the save reproduces every field');
  assert.equal(engine.serialize(loaded),saved,'canonical saves are idempotent');
  // Next actions from deserialized state must resolve identically. Avoid requiring Object identity.
  const action=options(s).find(x=>x.ok);
  if(action) {
    const next=a=>engine.choose(a,action.ev.id,action.ch.id);
    assert.deepEqual(next(loaded),next(s),'same legal choice on resumed state');
  } else if(!s.finished) assert.deepEqual(engine.rest(loaded),engine.rest(s),'same rest on resumed state');
}
const spot=['first-visible','frugal','always-home','early-retire','rest'];
function play(path,seed,inspect=false) {
  const random=rng(seed), route=[];
  let s=engine.createGame(seed);
  const stepCount=()=>s.history.length;
  assert.equal(stepCount(),0); assert.equal(s.finished,false); assert.equal(s.day,1); assert.equal(s.turn,0);
  if(inspect) rtrip(s);
  while(!s.finished){
    const t=stepCount();
    assert.ok(t<12,'loop must terminate in at most 12 actions');
    const before=snapshot(s), currDay=s.day, currTurn=s.turn, avail=options(s), valid=avail.filter(x=>x.ok);
    assert.equal(currDay,1+Math.floor(t/4));assert.equal(currTurn,t%4);
    const daily=dailyOptions[t];
    daily.min=Math.min(daily.min,valid.length);daily.max=Math.max(daily.max,valid.length);
    daily.offered+=avail.length;daily.blocked+=(avail.length-valid.length);
    for(const x of avail)if(!x.ok)inc(affordBlocked,actionKey(x.ev,x.ch));
    let picked=null;
    if(path!=='rest' && !(path==='early-retire' && t>=4) && valid.length) {
      if(path==='first-visible') picked=valid[0];
      else if(path==='frugal') picked=[...valid].sort((a,b)=>{
        const sum=c=>Object.values(c.cost??{}).filter(Number.isFinite).reduce((x,y)=>x+y,0);
        return sum(a.ch)-sum(b.ch);
      })[0];
      else if(path==='always-home') picked=valid.find(x=>x.ev.location==='home')??(random()<0.3?null:valid[Math.floor(random()*valid.length)]);
      else if(path==='explore') {
        if(random()>=0.09) {
          // Give rare branches a boost instead of only random uniform visits.
          const bias=x=>1/(1+(choiceCounts.get(actionKey(x.ev,x.ch))??0)*0.28);
          const weight=valid.reduce((a,x)=>a+bias(x),0);
          let needle=random()*weight;
          picked=valid.find(x=>(needle-=bias(x))<=0)??valid[valid.length-1];
        }
      } else picked=valid[Math.floor(random()*valid.length)];
    }
    let next;
    if(picked) {
      const {ev,ch}=picked;
      next=engine.choose(s,ev.id,ch.id);
      route.push({t:t+1,day:currDay,at:ev.location,event:ev.id,choice:ch.id});
      eventSeen.add(ev.id);choiceSeen.add(actionKey(ev,ch));inc(eventCounts,ev.id);inc(choiceCounts,actionKey(ev,ch));
    } else {next=engine.rest(s);route.push({t:t+1,day:currDay,rest:true});}
    assert.equal(snapshot(s),before,'choosing/resting must not mutate the source game');
    assert.notEqual(s,next,'next state has another identity');
    assert.equal(next.history.length,t+1,'one input is exactly one completed action');
    assert.equal(next.finished,t+1===12,'finish exactly at action twelve');
    for(const k of resources){
      assert(Number.isFinite(next[k]),'finite '+k);assert(next[k]>=0,'nonnegative '+k);
      const r=fieldRange[k];r[0]=Math.min(r[0],next[k]);r[1]=Math.max(r[1],next[k]);
    }
    for(const f of next.flags)flagsObserved.add(f);
    if(picked && currDay===next.day && !next.finished) assert.equal(engine.listEvents(next,picked.ev.location).length,0,'resolved location rests that day');
    s=next;
    if(inspect && [1,3,4,7,8,11,12].includes(t+1))rtrip(s);
  }
  assert.equal(s.day,3,'last day');
  assert.equal(s.history.length,12);
  const ending=engine.describeEnding(s);
  assert.equal(typeof ending?.title,'string','finished games get an ending');
  assert(ending.title.trim());
  for(const fn of [()=>engine.rest(s),()=>engine.choose(s,'missing','missing')])assert.throws(fn,'finished game locks incoming actions');
  inc(endingCounts,ending.title);
  if(spot.includes(path)) simpleRoutes.push({path,ending:ending.title,locations:route.map(x=>x.at??'rest'),flags:s.flags.length});
}
function sanity(){
  assert.equal(new Set(EVENTS.map(e=>e.id)).size,EVENTS.length);
  assert.equal(allChoices.size,EVENTS.reduce((n,e)=>n+e.choices.length,0),'unique choice IDs per event');
  for(const ev of EVENTS){assert.ok(LOCATIONS[ev.location],ev.location);assert(ev.choices.length>=2,ev.id+' meaningful alternatives');}
  const s=engine.createGame(17), before=snapshot(s);
  assert.equal(engine.describeEnding(s),null);
  assert.equal(engine.canChoose(s,'not-a-real-event','not-a-real-choice').ok,false);
  assert.throws(()=>engine.choose(s,'not-a-real-event','not-a-real-choice'));
  assert.equal(snapshot(s),before);
  for(const bad of ['', 'not JSON', '[]', '{}','null'])assert.throws(()=>engine.deserialize(bad),'must reject '+bad);
}
sanity();
for(const p of spot)play(p,17,true);
for(let i=0;i<count;i++)play(i%4===0?'uniform':'explore',i+41,i===13||i===31);
const report={
  exploratoryRuns:count, spotRoutes:simpleRoutes,
  observed:{events:eventSeen.size,totalEvents:EVENTS.length,choices:choiceSeen.size,totalChoices:allChoices.size,flags:flagsObserved.size, endings:Object.fromEntries(endingCounts),range:fieldRange},
  unobservedEvents:EVENTS.filter(e=>!eventSeen.has(e.id)).map(e=>e.id),
  unobservedChoices:[...allChoices].filter(k=>!choiceSeen.has(k)),
  blockedByAffordabilityTop:[...affordBlocked.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5),
  perActionAvailability:dailyOptions
};
if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2));
else {
  console.log('PASS: twelve-action routes, immutable legal actions, bad inputs, resumability, all-rest ending');
  console.log('Observed events:',eventSeen.size+'/'+EVENTS.length,'choices:',choiceSeen.size+'/'+allChoices.size,'ending variants:',endingCounts.size,'in',count+spot.length,'routes');
  simpleRoutes.forEach(r=>console.log(' ',r.path+':',r.ending,r.locations.join(' → ')));
  if(report.unobservedEvents.length||report.unobservedChoices.length)console.log('Not yet observed:',report.unobservedEvents,report.unobservedChoices);
}
