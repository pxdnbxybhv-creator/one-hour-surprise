// Pure engine tests use a tiny, public-domain fixture so content can change
// without accidentally making a boundary/edge case untestable.
import {test, after} from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const tmp = await mkdtemp(join(tmpdir(),'afterglow-engine-'));
after(() => rm(tmp,{recursive:true,force:true}));
const fixtureLocations = Object.fromEntries(['home','clinic','library','market','garden','bridge'].map(id => [id,{name:id}]));
const choice = (id, params={}) => ({id,label:id,detail:'',outcome:'一声应答。',...params});
const event = (id, location, params={}) => ({id,location,day:null,turn:null,title:id,dialogue:[],description:'见面。',choices:[choice('talk')],...params});
const fixtureEvents = [
  event('oats','home',{day:1,choices:[
    choice('listen',{flags:['promise','promise'],delta:{trust:2,knowledge:1}}),
    choice('buy',{cost:{energy:4,supplies:2},delta:{wellbeing:10,funds:3}}),
    choice('costly',{cost:{energy:5,supplies:3}}),
    choice('locked',{requires:['never']}),
    choice('lost',{delta:{energy:-20,supplies:-20,trust:-5}})]}),
  event('clinic-day1','clinic',{day:1}),
  event('market-any','market'),
  event('clinic-promised','clinic',{day:1,requires:['promise'],choices:[choice('keep',{flags:['kept'],delta:{trust:20}})]}),
  event('garden-no','garden',{excludes:['promise']}),
  event('bridge','bridge',{turn:[1,3]}),
  event('library-any','library'),event('library-day1','library',{day:1}),
  event('library-slot','library',{day:1,turn:2}),
  event('library-day2','library',{day:2}),event('library-day3','library',{day:3}),
];
await writeFile(join(tmp,'package.json'),'{"type":"module"}');
await writeFile(join(tmp,'story.js'),
  'export const LOCATIONS='+JSON.stringify(fixtureLocations)+';export const EVENTS='+JSON.stringify(fixtureEvents)+'; export const ending=s=>({title:s.flags.includes("kept")?"诺言":"归家",body:"新的清晨。",epilogue:[]});');
await copyFile(new URL('../engine.js',import.meta.url), join(tmp,'engine.js'));
const E = await import(pathToFileURL(join(tmp,'engine.js')));

test('a new game is independent, reproducible, frozen; sky is cosmetic', () => {
  const a=E.createGame(12), b=E.createGame(12), c=E.createGame(13);
  assert.deepEqual(a,b); assert.notEqual(a,b); assert(Object.isFrozen(a));
  assert(Object.isFrozen(a.flags)); assert(Object.isFrozen(a.history)); assert(Object.isFrozen(a.locations));
  assert.equal(a.day,1); assert.equal(a.turn,0); assert.equal(a.finished,false);
  assert.equal(a.energy,4); assert.equal(a.supplies,2); assert.equal(a.trust,0);
  assert.equal(Object.keys(a.locations).length,6); assert.notEqual(a.weather,c.weather);
  assert.deepEqual(E.listEvents(a).map(e=>e.id),E.listEvents(c).map(e=>e.id));
  assert.deepEqual(E.listEvents(a,'unknown'),[]);
  assert.equal(E.describeEnding(a),null);
  assert.equal(E.createGame('旅程').seed,E.createGame('旅程').seed);
  assert.deepEqual(E.deserialize(E.serialize(a)),a);
});

test('a choice commits exactly once; narrative and actual deltas are recorded while input remains unchanged', () => {
  const s=E.createGame(), original=E.serialize(s);
  const t=E.choose(s,'oats','listen');
  assert.equal(E.serialize(s),original); assert.notEqual(s,t);
  assert.deepEqual(t.flags,['promise']); assert.equal(t.trust,2);
  assert.equal(t.locations.home,1); assert.equal(t.history.length,1);
  assert.deepEqual(t.history[0],{day:1,turn:0,eventId:'oats',choiceId:'listen',location:'home',title:'oats',label:'listen',outcome:'一声应答。',flags:['promise'],delta:{trust:2,knowledge:1},overnight:{}});
  assert.equal(E.listEvents(t,'home').length,0);
  assert.throws(()=>E.choose(t,'oats','buy'),{code:'event-unavailable'});
  assert.deepEqual(E.deserialize(E.serialize(t)),t);
});

test('conversations obey exact costs, optional flags, excludes and authored time slots', () => {
  const s=E.createGame();
  assert.equal(E.canChoose(s,'oats','buy').ok,true); // Exact equality is affordable.
  assert.equal(E.canChoose(s,'oats','costly').code,'cost');
  assert.match(E.canChoose(s,'oats','costly').reason,/精力还差 1、物资还差 1/);
  assert.equal(E.canChoose(s,'oats','locked').code,'choice-locked');
  assert.equal(E.canChoose(s,'oats','missing').code,'choice-unknown');
  assert.equal(E.canChoose(s,'absent','anything').code,'event-unavailable');
  assert.throws(()=>E.choose(s,'oats','costly'),{code:'cost'});
  let t=E.choose(s,'oats','buy');
  assert.deepEqual([t.energy,t.supplies,t.funds],[0,0,3]);
  assert.equal(E.listEvents(t,'bridge')[0].id,'bridge');
  assert.equal(E.listEvents(s,'bridge').length,0);
  assert.equal(E.listEvents(s,'clinic')[0].id,'clinic-day1');
  assert.equal(E.listEvents(s,'garden')[0].id,'garden-no');
  t=E.choose(s,'oats','listen');
  assert.equal(E.listEvents(t,'clinic')[0].id,'clinic-promised');
  assert.deepEqual(E.listEvents(t,'garden'),[]);
  assert.equal(E.canChoose(t,'clinic-day1','talk').ok,false);
  t=E.choose(t,'clinic-promised','keep');
  assert.equal(t.trust,12); assert.deepEqual(t.history[1].delta,{trust:10}); // clamp remembers actual, not headline +20.
  assert.equal(E.listEvents(t,'clinic').length,0);
  assert.equal(E.listEvents(t,'library')[0].id,'library-slot');
});

test('moving to a new day opens a used place but never repeats an earlier event', () => {
  let s=E.createGame();
  s=E.choose(s,'library-day1','talk');
  s=E.choose(s,'market-any','talk');
  s=E.rest(E.rest(s));
  assert.deepEqual([s.day,s.turn,s.locations.library,s.locations.market],[2,0,1,1]);
  assert.deepEqual(E.listEvents(s,'library').map(e=>e.id),['library-day2']);
  assert.deepEqual(E.listEvents(s,'market'),[]);
  s=E.choose(s,'library-day2','talk');
  assert.equal(s.locations.library,2);
});

test('nightly recovery is separate from choice delta, capped and absent on the last night', () => {
  let s=E.createGame();
  s=E.choose(s,'clinic-day1','talk'); s=E.choose(s,'market-any','talk'); s=E.choose(s,'library-slot','talk');
  s=E.choose(s,'oats','buy');
  assert.deepEqual(s.history[3].delta,{energy:-4,supplies:-2,wellbeing:10,funds:3});
  assert.deepEqual(s.history[3].overnight,{energy:2,supplies:1});
  assert.deepEqual([s.day,s.turn,s.energy,s.supplies],[2,0,2,1]);
  while(!s.finished) s=E.rest(s);
  assert.deepEqual(s.history[11].overnight,{});
  assert.deepEqual([s.day,s.turn,s.history.length],[3,3,12]);
  assert.deepEqual(E.listEvents(s),[]); assert.equal(E.canChoose(s,'oats','listen').code,'finished');
  assert.throws(()=>E.rest(s),{code:'finished'}); assert.throws(()=>E.choose(s,'x','x'),{code:'finished'});
  assert.equal(E.describeEnding(s).title,'归家');
});

test('resting is bounded, not a grind; no resource can be negative', () => {
  let s=E.createGame();
  s=E.choose(s,'oats','lost'); assert.deepEqual([s.energy,s.supplies,s.trust],[0,0,0]);
  for(let i=0;i<11;i++) {
    const before=s; s=E.rest(s);
    assert.equal(s.history.length,before.history.length+1);
    for(const [key,max] of Object.entries(E.LIMITS)) assert(s[key]>=0 && s[key]<=max);
    assert.deepEqual(s.locations,before.locations);
  }
  assert.equal(s.energy,6); assert.equal(s.history.filter(h=>h.eventId==='@rest').length,11);
  assert.deepEqual(E.deserialize(E.serialize(s)),s);
});

test('storage only replays legitimate decisions; broken or future save data cannot produce a half-restored run', () => {
  for (const raw of ['', null, '{}', 'x','[]', 'false', '{', '0'.repeat(32769),
    JSON.stringify({v:4,seed:2,moves:[]}),
    JSON.stringify({v:1,seed:-1,moves:[]}), JSON.stringify({v:1,seed:2.5,moves:[]}),
    ...[{},[null,null,null,null,null,null,null,null,null,null,null,null,null],
      [1], [['oats']], [['oats','listen'],['oats','buy']], [['oats','costly']], [['missing','move']],
      [['oats',null]], [['oats','x'.repeat(129)]], [['__proto__','toString']]].map(moves=>JSON.stringify({v:1,seed:0,moves}))
  ]) assert.throws(()=>E.deserialize(raw),{name:'GameRuleError'});
  // Extraneous fields never overwrite recomputed values.
  const rec=JSON.parse(E.serialize(E.createGame(0))); Object.assign(rec,{energy:99999,finished:true,flags:['kept']});
  assert.deepEqual(E.deserialize(JSON.stringify(rec)),E.createGame(0));
});

test('every prefix is replayable, on all 3 weather calendars; a fulfilled promise reaches its own ending',()=>{
  for(let seed=0;seed<3;seed++){
    let s=E.createGame(seed);
    s=E.choose(s,'oats','listen'); s=E.choose(s,'clinic-promised','keep');
    while(!s.finished){
      const encoded=E.serialize(s); assert.deepEqual(E.deserialize(encoded),s);
      const ev=E.listEvents(s)[0]; s=ev?E.choose(s,ev.id,ev.choices[0].id):E.rest(s);
    }
    assert.equal(E.describeEnding(s).title,'诺言');
    assert.deepEqual(E.deserialize(E.serialize(s)),s);
  }
});
