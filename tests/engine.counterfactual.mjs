// Structural playtest, not a recommendation or player-facing score. Choose at
// one real fork; then send both timelines along the exact same priority list.
// Record whether a decision changes a later offered scene, the possible actions,
// the named ending, or the epilogue even when the title stays the same.
// Run: node tests/engine.counterfactual.mjs [--full] [--json]
import {createGame,listEvents,canChoose,choose,rest,describeEnding,serialize,deserialize,TOTAL_TURNS} from '../engine.js';
import {EVENTS} from '../story.js';
import assert from 'node:assert/strict';
const full=process.argv.includes('--full'), json=process.argv.includes('--json');
const places=['home','clinic','library','market','garden','bridge'];
const maxGames=full?120:20;
const paths=new Map();
const potential=EVENTS.filter(e=>e.choices.length>=2);
const turnPlan=seed=>Array.from({length:TOTAL_TURNS},(_,i)=>({
  // Compare the same planned location and option in both timelines. A
  // difference forced by availability is a downstream effect, so record it.
  places:places.map((_,j)=>places[(j+seed*5+i*5+Math.floor(i/4)*2)%places.length]),
  opt:((seed*13 + i*17 + seed*i)%19+19)%19,
}));
function options(s){return listEvents(s).flatMap(e=>e.choices
  .filter(c=>canChoose(s,e.id,c.id).ok).map(c=>({e,c,key:e.id+'/'+c.id})));
}
function select(s,plan){
  const slot=plan[s.history.length];
  const all=options(s);
  for(const place of slot.places){
    const at=all.filter(x=>x.e.location===place);
    if(at.length)return at[slot.opt%at.length];
  }
  return null;
}
function advance(s,plan){const move=select(s,plan);return move?choose(s,move.e.id,move.c.id):rest(s);}
function sameList(a,b){return a.length===b.length && a.every((v,i)=>v===b[i]);}
function flagsOf(prev,s){return s.flags.filter(f=>!prev.flags.includes(f));}
const signature = outcome => JSON.stringify([outcome.title,outcome.body,outcome.epilogue]);
const sourceSeed=129;  // Weather only; no lottery, rerolls or interest.
function blank(){return {seen:0,sceneDiff:false,affordDiff:false,endingDiff:false,letterDiff:false,example:null};}
let pairs=0,decisiveExample=null;
function examine(s,event,left,right,plan){
  const key=event.id+':'+[left.id,right.id].sort().join('|');
  const report=paths.get(key)??blank();paths.set(key,report);report.seen++;pairs++;
  let a=choose(s,event.id,left.id),b=choose(s,event.id,right.id);
  const changes=[];
  const early=flagsOf(s,a).join('→')+' / '+flagsOf(s,b).join('→');
  let first=false;
  while(!a.finished&&!b.finished){
    const ea=listEvents(a).map(e=>e.id),eb=listEvents(b).map(e=>e.id);
    if(!sameList(ea,eb)) {
      report.sceneDiff=true;
      if(!first){changes.push({step:a.history.length+1,sceneA:ea.filter(id=>!eb.includes(id)),sceneB:eb.filter(id=>!ea.includes(id))});first=true;}
    }
    if(!sameList(options(a).map(x=>x.key),options(b).map(x=>x.key)))report.affordDiff=true;
    a=advance(a,plan);b=advance(b,plan);
  }
  assert(a.finished&&b.finished);
  const endA=describeEnding(a),endB=describeEnding(b);
  if(endA.title!==endB.title)report.endingDiff=true;
  if(signature(endA)!==signature(endB))report.letterDiff=true;
  const sample=()=>({from:s.history.length+1,decision:event.title,choiceA:left.label,choiceB:right.label,
    nextScene:changes,endingA:endA.title,endingB:endB.title,traceBefore:serialize(s)});
  if(!report.example&&(first||endA.title!==endB.title))report.example=sample();
  if(!decisiveExample && first && endA.title!==endB.title){
    assert.deepEqual(deserialize(serialize(a)),a);assert.deepEqual(deserialize(serialize(b)),b);
    decisiveExample={...sample(),flags:early,firstDifference:changes[0],leftSave:serialize(a),rightSave:serialize(b)};
  }
}
for(let run=0;run<maxGames;run++){
  const plan=turnPlan(run);let s=createGame(sourceSeed);
  while(!s.finished){
    const at=select(s,plan);
    if(at){
      const alts=at.e.choices.filter(c=>canChoose(s,at.e.id,c.id).ok);
      for(let i=0;i<alts.length;i++)for(let j=i+1;j<alts.length;j++)examine(s,at.e,alts[i],alts[j],plan);
    }
    s=advance(s,plan);
  }
}
const entries=[...paths];
const summary={
  kind:'paired, deterministic, legal policy replay (not probabilities)',
  trials:pairs,uniqueForks:entries.length,authoredEvents:potential.length,
  observedForksWithChangedAvailableScene:entries.filter(([,v])=>v.sceneDiff).length,
  observedForksWithChangedPossibleAction:entries.filter(([,v])=>v.affordDiff).length,
  observedForksWithChangedEndingTitle:entries.filter(([,v])=>v.endingDiff).length,
  observedForksWithChangedLettersOrEnding:entries.filter(([,v])=>v.letterDiff).length,
  omittedEvents:potential.filter(e=>!entries.some(([key])=>key.startsWith(e.id+':'))).map(e=>e.id),
  example:decisiveExample
};
if(json)console.log(JSON.stringify({summary,perFork:Object.fromEntries(entries)},null,2));
else{
  console.log('Counterfactual test: same state, different choices, then identical policy.');
  const {example,...short}=summary;console.log(JSON.stringify(short,null,2));
  if(example)console.log(JSON.stringify({fork:example.decision,a:example.choiceA,b:example.choiceB,firstDifference:example.firstDifference,endingA:example.endingA,endingB:example.endingB},null,2));
}
