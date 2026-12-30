// Tests for narrative coherence, not a walkthrough or a route score.
// Run locally: node --test tests/story-scenes.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { EVENTS, LOCATIONS, ending, eventAt, townWhisper } from '../story.js';
import { createGame, listEvents, canChoose, choose, rest, serialize, deserialize } from '../engine.js';
import { memoryConnections } from '../threads.js';

const pick = (s, where, key) => {
  const [e] = listEvents(s, where);
  assert.ok(e, 'The next scene must be reachable: ' + where);
  const c = e.choices.find(c => c.flags.includes(key));
  assert.ok(c, e.id + ' should offer ' + key);
  assert.equal(canChoose(s,e.id,c.id).ok,true);
  return choose(s,e.id,c.id);
};
const until = (s, day, turn = 0) => {
  while (!s.finished && (s.day < day || (s.day === day && s.turn < turn))) s = rest(s);
  return s;
};
const finish = s => { while (!s.finished) s = rest(s); return s; };
const shape = ({id,location,day,turn,requires,excludes,choices}) => ({
  id,location,day,turn,requires,excludes,
  choices:choices.map(({id,cost,delta,flags}) => ({id,cost,delta,flags}))
});

test('each opening choice, including the free quiet alternatives, really changes a different place tomorrow', () => {
  const s = createGame(0);
  for (const e of listEvents(s)) {
    const tomorrow = e.choices.map(c => {
      const state = until(choose(s, e.id, c.id), 2);
      const relevant = listEvents(state).filter(candidate => candidate.requires?.some(f => c.flags.includes(f)));
      assert.equal(relevant.length, 1, e.id + ' ' + c.id);
      const ev = relevant[0];
      assert.notEqual(ev.location,e.location);
      const next = choose(state,ev.id,ev.choices.find(ch => canChoose(state,ev.id,ch.id).ok).id);
      assert.deepEqual(memoryConnections(next), [{from:0,to:4}]);
      return ev;
    });
    assert.equal(tomorrow.length,2);
    assert.equal(tomorrow[0].location,tomorrow[1].location,'same destination, two different versions');
    assert.notEqual(tomorrow[0].id,tomorrow[1].id,'quiet choices are not missing content');
  }
});
test('time can change prose and receipts; it never secretly changes price, flags, or character identity', () => {
  const before=JSON.stringify(EVENTS); let n=0;
  for(const e of EVENTS) for(let turn=0; turn<4; turn++){
    const variant=eventAt(e,{day:e.day,turn});
    if(variant!==e)n++;
    assert.deepEqual(shape(variant),shape(e));
    assert.ok(variant.dialogue.every(s => s.speaker.length && s.text.length));
    assert.equal(variant.choices.length,2);
    for(const c of variant.choices) assert.ok(c.label.length && c.detail.length && c.outcome.length);
  }
  assert.equal(JSON.stringify(EVENTS),before);
  assert.ok(n>=16,'at least eight scenes are aware of early/late visits');
});
function packingRoute(){
  let s=createGame(42);
  s=pick(s,'clinic','shift_note');
  s=until(s,2);s=pick(s,'home','jars_ready');
  return until(s,3);
}
test('one changed handoff on the same itinerary gives a different letter, without inventing an evening meal at dawn', () => {
  const start = packingRoute();
  const a = finish(pick(start,'market','jars_delivered'));
  const b = finish(pick(start,'market','jars_handed'));
  assert.deepEqual(a.history.map(h=>h.location),b.history.map(h=>h.location));
  assert.equal(ending(a).title,'橘子瓶里的汤');
  assert.equal(ending(b).title,'有人接了这一趟');
  assert.equal(ending(a).artKey,'clinic');assert.equal(ending(b).artKey,'clinic');
  assert.ok(a.history[8].outcome.includes('等装热汤'));
  assert.deepEqual(ending(deserialize(serialize(a))),ending(a));
  assert.equal(deserialize(serialize(a)).history[8].outcome,a.history[8].outcome);
  const later=pick(until(start,3,2),'market','jars_delivered');
  assert.notEqual(a.history[8].outcome,later.history[10].outcome);
  assert.ok(later.history[10].outcome.includes('瓶子搁上登记窗'));
  assert.deepEqual(memoryConnections(a),[{from:0,to:4},{from:4,to:8}]);
});
test('a quiet visit and three whole days at rest are not turned into scores or fictitious errands', () => {
  const blank=finish(createGame());
  const earlier=finish(pick(until(createGame(),2),'market','cook_stool'));
  const early=ending(earlier);
  assert.equal(ending(blank).artKey,'rest');assert.equal(early.artKey,'some');
  assert.equal(early.epilogue.length,1);assert.match(early.epilogue[0],/板凳/);
  assert.notDeepEqual(early.epilogue,ending(blank).epilogue);
  assert.deepEqual(ending({...earlier,trust:0,knowledge:0,funds:999}),early,'stats are not a morality score');
  assert.ok(Object.keys(LOCATIONS).length===6);
});

test('news reaches the town only after its source, and disappears when the response has been visited', () => {
  const initial=createGame();
  assert.equal(townWhisper(initial,listEvents(initial)),null);
  const unattended=until(initial,2);assert.equal(townWhisper(unattended,listEvents(unattended)),null);
  const active=until(pick(initial,'home','supper_home'),2);
  const hint=townWhisper(active,listEvents(active));
  assert.equal(hint.location,'market');assert.match(hint.text,/小方桌/);
  const next=pick(active,'market','table_aisle');
  assert.equal(townWhisper(next,listEvents(next)),null);
  assert.equal(townWhisper(next,EVENTS),null,'passing the full catalog must not leak future stories');
  assert.equal(townWhisper(finish(active),[]),null);
});
