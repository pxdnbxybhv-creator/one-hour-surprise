import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,listEvents,canChoose,choose,rest,describeEnding} from '../engine.js';
import {makeShareURL,readSharedLetter} from '../share.js';
import {EVENTS} from '../story.js';

const ROOT='https://example.invalid/afterglow-town/';
const finish=s=>{while(!s.finished)s=rest(s);return s;};
const hash=s=>new URL(makeShareURL(s,ROOT)).hash;
function journey(seed){
 let s=createGame(seed);
 for(let i=0;!s.finished;i++){
   const at=listEvents(s).flatMap(e=>e.choices.filter(c=>canChoose(s,e.id,c.id).ok).map(c=>[e.id,c.id]));
   s=(i+seed)%8===0?rest(s):choose(s,...at[((seed>>>0)*11+i*(7+seed%5))%at.length]);
 }
 return s;
}
test('frozen address: the first two actions keep their meaning across code releases',()=>{
 const fromWord=(word)=>readSharedLetter('#letter=1.1.'+word+'__'.repeat(11));
 const a=fromWord('00'),b=fromWord('01');
 assert.equal(a.status,'ok');assert.equal(b.status,'ok');
 assert.deepEqual([a.state.history[0].eventId,a.state.history[0].choiceId],['home-1-pine','pine-lend']);
 assert.deepEqual([b.state.history[0].eventId,b.state.history[0].choiceId],['home-1-pine','pine-keep']);
 assert.equal(hash(a.state),'#letter=1.1.00'+'__'.repeat(11));
 assert.equal(hash(b.state),'#letter=1.1.01'+'__'.repeat(11));
});
test('untouched/rest and authored journeys roundtrip receipts, provenance and endings exactly; short links carry no query or free text',()=>{
 for(const seed of [0,1,127,32768,0xffffffff]){
   const quiet=finish(createGame(seed)), link=makeShareURL(quiet,ROOT+'?campaign=private#prior');
   const u=new URL(link);assert.equal(u.search,'');assert.equal(u.origin+u.pathname,ROOT);assert(u.hash.length<=43);
   assert.deepEqual(readSharedLetter(u.hash).state,quiet);
 }
 const coverage=new Set();
 for(let i=0;i<384;i++){
   const s=journey(i),u=new URL(makeShareURL(s,'https://reader:private@example.invalid/afterglow-town/?name=private#notes'));
   assert.equal(u.username,'');assert.equal(u.password,'');assert.equal(u.search,'');
   const d=readSharedLetter(u.hash);
   assert.equal(d.status,'ok');assert.deepEqual(d.state,s);assert.deepEqual(describeEnding(d.state),describeEnding(s));
   for(const h of s.history)if(h.location)coverage.add(h.eventId+'/'+h.choiceId);
   assert(!u.href.includes('private'));assert.match(u.hash,/^#letter=1\.[0-9a-z]{1,7}\.[a-zA-Z0-9_-]{24}$/);
 }
 assert.deepEqual([...coverage].sort(),EVENTS.flatMap(e=>e.choices.map(c=>e.id+'/'+c.id)).sort(),'all authored entries have working public addresses');
});
test('reject broken fragments, impossible moves, wrong versions and unfinishable/incomplete itineraries without starting a game',()=>{
 for(const none of [null,{},undefined,123,'','#main','#something=else'])assert.deepEqual(readSharedLetter(none),{status:'none'});
 const restRoute='__'.repeat(12);
 for(const invalid of ['#letter=', '#letter=1.1.', '#letter=2.1.'+restRoute,
    '#letter=1.01.'+restRoute,'#letter=1.!!.'+restRoute,'#letter=1.-1.'+restRoute,
    '#letter=1.1z141z4.'+restRoute, // 2^32, greater than maximum uint32
    '#letter=1.1.'+restRoute+'__','#letter=1.1.'+'__'.repeat(11),
    '#letter=1.1.'+'%^'+'__'.repeat(11),'#letter=1.1.'+'__'.repeat(11)+'0Z',
    '#letter=1.1.'+'00'+'01'+'__'.repeat(10), // same day, same location twice
    '#letter=1.1.'+'60'+'__'.repeat(11), // tries to start in a second-day scene
    '#letter=1.1.'+restRoute+'\n','#letter=1.1.'+restRoute+'.extra','#letter='+'x'.repeat(300)]){
     const r=readSharedLetter(invalid);assert.equal(r.status,'invalid',invalid);assert(!('state' in r));
     assert.equal(typeof r.reason,'string');
 }
 assert.throws(()=>makeShareURL(createGame(),ROOT));
 const s=finish(createGame(0));assert.throws(()=>makeShareURL(s,'data:text/plain,hi'));
 assert.throws(()=>makeShareURL(s,undefined));
});
test('one changed letter can be a different legal playthrough, never a claim that a specific person authored it',()=>{
 const sample=hash(journey(482)),start=sample.lastIndexOf('.')+1;
 const symbols='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
 let legal=0,rejected=0;
 for(let i=start;i<sample.length;i++)for(const ch of symbols){
   if(ch===sample[i])continue;const h=sample.slice(0,i)+ch+sample.slice(i+1);
   const parsed=readSharedLetter(h);
   if(parsed.status==='ok'){
     const s=parsed.state;assert(s.finished);assert.equal(s.history.length,12);assert.equal(hash(s),h);legal++;
   }else{assert.equal(parsed.status,'invalid');assert(!('state' in parsed));rejected++;}
 }
 assert(legal>0&&rejected>0,'legitimate alternatives possible; impossible paths refused');
});
test('source fields outside its 12 authored decisions never appear in a letter',()=>{
 const s=journey(41), extra='private custom note not for sharing';
 const fake={...s,owner:extra,history:s.history.map(h=>({...h,outcome:extra,label:extra,freeText:extra}))};
 assert.equal(makeShareURL(s,ROOT),makeShareURL(fake,ROOT),'mutable or personal prose is never serialized');
 const restored=readSharedLetter(hash(fake)).state;
 assert.deepEqual(restored,s);assert(!JSON.stringify(restored).includes(extra));
});
