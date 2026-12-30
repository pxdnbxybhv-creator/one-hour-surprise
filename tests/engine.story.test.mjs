// A public story is data, but a single typo in that data can silently make an
// entire promise unreachable. These tests exercise the authored content rather
// than treating a passing fixture as evidence that the real game works.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EVENTS, LOCATIONS, ending} from '../story.js';
import {createGame, listEvents, choose, canChoose, describeEnding, rest, serialize, deserialize, LIMITS, DAYS, TURNS_PER_DAY, TOTAL_TURNS} from '../engine.js';

const asArray = value => value == null ? [] : [].concat(value);
const choices = EVENTS.flatMap(e=>e.choices.map(c=>({e,c})));
const grants = new Map();
for (const {e,c} of choices) for (const f of c.flags??[]) {
  if (!grants.has(f)) grants.set(f,new Set());
  grants.get(f).add(e.id);
}
function assertNumerics(obj, key, cost=false) {
  for(const [k,n] of Object.entries(obj??{})) {
    assert(Object.hasOwn(LIMITS,k),key+': unknown resource '+k);
    assert(Number.isSafeInteger(n),key+': integer amount needed');
    if(cost) assert(n>=0&&n<=LIMITS[k],key+': impossible cost for '+k);
  }
}
function plausibleTime(e) {
  const days=asArray(e.day).length?asArray(e.day):[1,2,3];
  const turns=asArray(e.turn).length?asArray(e.turn):[0,1,2,3];
  return days.flatMap(d=>turns.map(t=>(d-1)*TURNS_PER_DAY+t));
}

test('written choices cannot silently reference nonexistent resources, flags, places or times',()=>{
  const usedIds = new Set(); const authoredPlaces = new Set();
  assert(Object.keys(LOCATIONS).length>=6,'all six places');
  for(const e of EVENTS){
    assert(typeof e.id==='string'&&e.id.length>0&&e.id.length<=128&&e.id!=='@rest'&&!usedIds.has(e.id),'event ID '+e.id);
    usedIds.add(e.id);
    assert(Object.hasOwn(LOCATIONS,e.location),'unknown location '+e.location);
    authoredPlaces.add(e.location);
    for(const d of asArray(e.day)) assert(Number.isInteger(d)&&d>=1&&d<=DAYS,e.id+': day');
    for(const t of asArray(e.turn)) assert(Number.isInteger(t)&&t>=0&&t<TURNS_PER_DAY,e.id+': turn');
    const ids=new Set();
    for(const c of e.choices){
      const id=e.id+' / '+c.id;
      assert(typeof c.id==='string'&&c.id.length>0&&c.id.length<=128&&!ids.has(c.id),'choice ID '+id);ids.add(c.id);
      assert.equal(typeof c.label,'string',id+' label');
      assert.equal(typeof c.outcome,'string',id+' outcome');assert(c.outcome.trim().length>0,id+' outcome');
      assertNumerics(c.cost,id,true); assertNumerics(c.delta,id);
      for(const f of c.flags??[])assert(typeof f==='string'&&f.length>0,id+': empty flag');
    }
    assert(ids.size>=2,e.id+': choice of two actions');
  }
  assert.deepEqual([...authoredPlaces].sort(),Object.keys(LOCATIONS).sort());
  for(const {e,c} of choices){
    const requires=[...(e.requires??[]),...(c.requires??[])];
    for(const f of [...requires,...(e.excludes??[]),...(c.excludes??[])])
      assert(grants.has(f),e.id+'/'+c.id+': flag no event can possibly grant: '+f);
    for(const f of requires){
      assert(!(e.excludes??[]).includes(f)&&!(c.excludes??[]).includes(f),e.id+': requires and excludes '+f);
      const latest=Math.max(...plausibleTime(e));
      assert([...grants.get(f)].some(id=>{
        if(id===e.id)return false;
        const source=EVENTS.find(x=>x.id===id);
        return plausibleTime(source).some(time=>time<latest);
      }),e.id+': '+f+' cannot be obtained earlier');
    }
  }
});

test('an untouched town permits a full gentle journey without choosing rest or spending resources',()=>{
  let s=createGame(2026); const start=serialize(s);
  const logs=[];
  for(let i=0;i<TOTAL_TURNS;i++){
    const options=listEvents(s).flatMap(e=>e.choices.filter(c=>Object.values(c.cost??{}).every(n=>n===0)&&canChoose(s,e.id,c.id).ok).map(c=>({e,c})));
    assert(options.length>0,'no free authored option at step '+(i+1)+': '+logs.join(' / '));
    // Follow different neighbours across the three days without optimizing a stat.
    const selected=options[(i*5+2)%options.length];
    s=choose(s,selected.e.id,selected.c.id);logs.push(selected.e.id+'/'+selected.c.id);
  }
  assert(s.finished);assert.equal(s.history.length,12);assert(s.history.every(h=>h.location));
  assert(Object.values(s.locations).filter(n=>n>0).length>=3);
  assert.deepEqual(describeEnding(s),ending(s));assert.deepEqual(s,deserialize(serialize(s)));
  assert.deepEqual(deserialize(start),createGame(2026));
});

test('results can be read after one entirely quiet visit; the simulation never moves unprompted',()=>{
  let s=createGame('安静的周末');
  for(let i=0;i<12;i++)s=rest(s);
  const end=describeEnding(s), encoded=serialize(s);
  assert(typeof end.title==='string'&&end.title); assert(typeof end.body==='string'&&end.body);
  assert(Array.isArray(end.epilogue)); assert.equal(s.history.length,12);
  for(let i=0;i<10;i++){listEvents(s); describeEnding(s); canChoose(s,'not-there','not-there');}
  assert.equal(encoded,serialize(s));
});

test('third morning at the stall prepares the evening, not an already eaten meal; recounting is exact',()=>{
  let dawn=createGame(2);for(let step=0;step<8;step++)dawn=rest(dawn);
  const morn=listEvents(dawn,'market')[0], raw=EVENTS.find(e=>e.id===morn.id);
  assert.equal(morn.id,'market-3-firstbowl');assert.notEqual(morn.description,raw.description);
  const morningChoice=morn.choices.find(c=>canChoose(dawn,morn.id,c.id).ok);
  const s=choose(dawn,morn.id,morningChoice.id);
  const h=s.history.at(-1);
  assert.equal(h.title,morn.title);assert.equal(h.label,morningChoice.label);
  assert.equal(h.outcome,morningChoice.outcome);assert.notEqual(h.outcome,raw.choices.find(c=>c.id===h.choiceId).outcome);
  assert.deepEqual(deserialize(serialize(s)),s); // reload must remember the earlier clock at which this happened
  let night=dawn;for(let i=0;i<3;i++)night=rest(night);
  const afterDark=listEvents(night,'market')[0];assert.equal(afterDark.id,morn.id);
  assert.notEqual(afterDark.title,morn.title);assert.notEqual(afterDark.choices[0].outcome,morn.choices[0].outcome);
  for(let i=0;i<morn.choices.length;i++){assert.deepEqual(morn.choices[i].cost,afterDark.choices[i].cost);assert.deepEqual(morn.choices[i].delta,afterDark.choices[i].delta);assert.deepEqual(morn.choices[i].flags,afterDark.choices[i].flags);}
  const late=choose(night,afterDark.id,afterDark.choices.find(c=>canChoose(night,afterDark.id,c.id).ok).id);
  assert(late.finished);assert.deepEqual(deserialize(serialize(late)),late);
});
