// Tiny layout-independent visual contract for storybook endings.
import { ending as storyEnding } from './story.js';
// Match the authored ending rule: last visit *on day three*; if that day was
// spent resting, an earlier visit means "some", and no visits means "rest".
const LOCATIONS = new Set(['home','clinic','library','market','garden','bridge']);
const ALT = Object.freeze({
  home:'松木桌角留着一道月牙烫印，两只饭碗正在晾干。',
  clinic:'诊所的登记窗敞开着，汤和面分别放在窗台上。',
  library:'铅笔和折过的路条留在借阅台上，纸边还有空白。',
  market:'面摊收工了，围裙搭在椅背，桌上留着一碗面。',
  garden:'菜圃的豆架旁放了一只小凳，枝头栖着一只黑鸟。',
  bridge:'两岸的灯映在河里，手推车安静地停在桥头。',
  rest:'窗边有一把空椅子和一杯水，远处是邻家的灯。',
  some:'河埠头上，一把竹椅留在晚饭桌旁。'
});
const READY = new Set(Object.keys(ALT));
export function endingArtKey(state, end){
  const focus=end?.artKey ?? (state?.finished ? storyEnding(state).artKey : null);
  if (Object.hasOwn(ALT,focus)) return focus;
  const history=Array.isArray(state?.history)?state.history:[];
  const visits=history.filter(x=>x&&LOCATIONS.has(x.location)&&x.eventId&&x.eventId!=='@rest'&&x.eventId!=='rest');
  const d3=visits.filter(x=>x.day===3);
  return d3.length?d3[d3.length-1].location:visits.length?'some':'rest';
}
export function endingArt(state,end){
  const aim=endingArtKey(state,end), key=READY.has(aim)?aim:'some';
  const base='./assets/art-ending'+(key==='some'?'':'-'+key);
  return {key,src:base+'.webp',small:base+'-800.webp',alt:ALT[key]};
}
