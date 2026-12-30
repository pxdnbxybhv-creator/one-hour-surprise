// Spoilers: compact, actually playable witnesses for the authored letters.
// No seeded localStorage, social account, paid service, or synthetic stats.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createGame,listEvents,canChoose,choose,rest,describeEnding,serialize,deserialize} from '../engine.js';

const pairs = [
  [['dry_noodles'],['jars_ready'],[['jars_delivered','橘子瓶里的汤'],['jars_handed','有人接了这一趟']]],
  [['handcart'],['tape_ready'],[['tape_window','带子上没有她的笑声'],['tape_choice','窗口三分钟']]],
  [['picture_route','two_sizes'],['map_at_turn'],[['two_sided_sign','向左，也向右'],['live_directions','问路的人有了徒弟']]],
  [['quiet_corner'],['low_lamp'],[['quiet_lantern','豆叶压着的坐垫'],['dim_enough','光没有照到的地方']]],
  [['blue_bowls'],['bowl_marks'],[['bowl_archive','碗也借得出去'],['bowl_pencil','多出来的那一只']]],
  [['table_out'],['wash_rota'],[['sunset_sketch','纸上没画饭桌'],['sister_solo','今天她自己出门']]],
  [['supper_home'],['table_aisle'],[['self_serve','从桌缝端过一碗']]],
  [['folded_map'],['one_hand_map'],[['window_stool','空出来的那只手']]],
  [[],['garden_pause'],[['garden_message','鸟来的那一刻']]],
  [[],['cook_stool'],[['cook_fed','凳子终于坐热了']]],
  [[],[],[['home_two','桌角那道月牙'],['shift_supper','门里门外'],['loose_pages','还可以添一行'],['cook_fed','面摊也有一把椅子'],['small_table','靠豆架的一席'],['walk_home','桥有两头']]],
  [['supper_home'],[],[[null,'雨后的桌边']]],
  [[],[],[[null,'窗后的灯']]]
];
function one(s,flag){
  if(!flag) return rest(s);
  const options = listEvents(s).flatMap(e=>e.choices.filter(c=>c.flags.includes(flag)).map(c=>[e,c]));
  const candidate=options.find(([e,c])=>canChoose(s,e.id,c.id).ok);
  assert.ok(candidate,'no affordable, real event offers '+flag+' after '+JSON.stringify(s.history));
  return choose(s,candidate[0].id,candidate[1].id);
}
const four=(chosen,before=0)=>Array.from({length:4},(_,t)=>chosen[t-before] || null);
export function letterRoutes(){
  const result=[];
  for(const [first,second,replies] of pairs)for(const [reply,title] of replies){
    // Different actual clock slots are deliberate; a night scene must not be
    // incorrectly replayed as a morning reservation. All actions still cost one stop.
    const slot=result.length%4;
    const itinerary=[...four(first),...four(second,1),...four([reply],slot)];
    let s=createGame(314159);for(const flag of itinerary)s=one(s,flag);
    const envelope=describeEnding(s);
    assert.ok(s.finished);assert.equal(s.history.length,12);
    assert.equal(envelope.title,title);
    assert.deepEqual(describeEnding(deserialize(serialize(s))),envelope);
    result.push({
      title,body:envelope.body,epilogue:envelope.epilogue,artKey:envelope.artKey,
      steps:s.history.map(h=>h.location?{where:h.location,event:h.eventId,choice:h.choiceId,label:h.label,outcome:h.outcome}:{where:null,outcome:h.outcome})
    });
  }
  assert.equal(new Set(result.map(r=>r.title)).size,result.length);
  return result;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=letterRoutes();
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows));
  else console.log(rows.length+' letters, 12 honest UI-replayable choices each. '+rows.map(r=>r.title).join(' / '));
}
