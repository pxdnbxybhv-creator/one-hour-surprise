// A shareable town journal is a short itinerary, not a remotely hosted file.
// This module NEVER reads storage, writes a clipboard, sends a message, or
// contacts a server. The fragment contains only the seed + twelve game moves.
// Decisions in a letter are visible to its recipient; this is not encryption.
import {deserialize, SAVE_VERSION, TOTAL_TURNS} from './engine.js';

// V1 address book: NEVER reorder or remove rows or options. The position, not
// the display text, is the wire address. Append new rows/options, or add a
// separate version when this alphabet fills (row 63 is reserved for rest).
const BOOK_1 = [
  ["home-1-pine","pine-lend","pine-keep"],
  ["clinic-1-bowl","bowl-offer","bowl-note"],
  ["library-1-turning","turning-walk","turning-fold"],
  ["market-1-rim","rim-borrow","rim-portion"],
  ["garden-1-seat","seat-quiet","seat-snip"],
  ["bridge-1-cart","cart-take","cart-count"],
  ["home-2-lids","lids-match","lids-else"],
  ["home-2-sketch","sketch-take","sketch-say"],
  ["clinic-2-window","window-turn","window-label"],
  ["clinic-2-minute","minute-ask","minute-plan"],
  ["library-2-tape","tape-load","tape-cards"],
  ["library-2-margin","margin-listen","margin-margin"],
  ["market-2-underside","underside-rota","underside-join"],
  ["market-2-flour","flour-count","flour-stool"],
  ["garden-2-mark","mark-draw","mark-tray"],
  ["garden-2-rain","rain-shade","rain-quiet"],
  ["bridge-2-lantern","lantern-shade","lantern-tilt"],
  ["bridge-2-weight","weight-split","weight-list"],
  ["home-2-hands","hands-measure","hands-borrow"],
  ["clinic-2-pocket","pocket-mount","pocket-tab"],
  ["library-2-detour","detour-time","detour-space"],
  ["market-2-gap","gap-level","gap-apart"],
  ["garden-2-half","half-separate","half-word"],
  ["bridge-2-parcel","parcel-wrap","parcel-carry"],
  ["home-3-offduty","offduty-walk","offduty-latch"],
  ["home-3-rice","rice-both","rice-share"],
  ["clinic-3-playback","playback-record","playback-wait"],
  ["clinic-3-windowseat","windowseat-carry","windowseat-door"],
  ["library-3-porcelain","porcelain-make","porcelain-pencil"],
  ["library-3-page","page-write","page-gap"],
  ["market-3-twolids","twolids-far","twolids-near"],
  ["market-3-firstbowl","firstbowl-relieve","firstbowl-invite"],
  ["garden-3-lampshade","lampshade-seat","lampshade-leave"],
  ["garden-3-bird","bird-stay","bird-send"],
  ["bridge-3-fish","fish-two","fish-stand"],
  ["bridge-3-bell","bell-tie","bell-meet"],
];
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
const REST = '__', PREFIX='#letter=', VERSION='1';
const lookup = new Map();
for(let r=0;r<BOOK_1.length;r++){
  const [event,...choices]=BOOK_1[r];
  if(r>=63||choices.length>DIGITS.length)throw Error('明信片地址簿已满，需要新版本。');
  choices.forEach((choice,c)=>lookup.set(event+'/'+choice,DIGITS[r]+DIGITS[c]));
}
const bad=(reason='这封手记不完整，或其中的行程已不适用于这一版小镇。')=>({status:'invalid',reason});

/** Decode only a recognized fragment. A failed postcard never starts a new
 * game or touches this device's own game: both choices belong to the reader. */
export function readSharedLetter(fragment) {
  if(typeof fragment!=='string'||!fragment.startsWith(PREFIX))return {status:'none'};
  if(fragment.length>100)return bad();
  const fields=fragment.slice(PREFIX.length).split('.');
  if(fields.length!==3)return bad();
  const [v,seed36,route]=fields;
  if(v!==VERSION)return bad('这封手记使用了不同版本的寄送格式。');
  if(seed36.length<1||seed36.length>7||route.length!==2*TOTAL_TURNS)return bad();
  const seed=parseInt(seed36,36);
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||seed.toString(36)!==seed36)return bad();
  const moves=[];
  for(let i=0;i<route.length;i+=2){
    const pair=route.slice(i,i+2);
    if(pair===REST){moves.push(null);continue;}
    const r=DIGITS.indexOf(pair[0]),c=DIGITS.indexOf(pair[1]);
    const row=BOOK_1[r];
    if(r<0||c<0||!row||c+1>=row.length)return bad();
    moves.push([row[0],row[c+1]]);
  }
  // Recompute every cost, date, prerequisite, receipt and ending from the
  // published game. No arbitrary text/URLs/IDs/stats are accepted or stored.
  try {
    const state=deserialize(JSON.stringify({v:SAVE_VERSION,seed,moves}));
    return state.finished?{status:'ok',state}:bad();
  }catch{return bad();}
}

export function makeShareURL(state,baseURL=globalThis.location?.href){
  if(!state?.finished||state.history?.length!==TOTAL_TURNS)throw Error('等三天收笔后，就能寄出这本手记。');
  if(!Number.isSafeInteger(state.seed)||state.seed<0||state.seed>0xffffffff)throw Error('无法读取这本手记的旅程编号。');
  const route=state.history.map(h=>{
    if(h?.eventId==='@rest'&&h.choiceId==null)return REST;
    const code=lookup.get(h?.eventId+'/'+h?.choiceId);
    if(code==null)throw Error('这个篇章还没有可寄送的版本。');
    return code;
  }).join('');
  const fragment=PREFIX+VERSION+'.'+state.seed.toString(36)+'.'+route;
  if(readSharedLetter(fragment).status!=='ok')throw Error('这本手记的行程暂时无法复原。');
  let url;try{url=new URL(baseURL);}catch{throw Error('需要从小镇网页中寄出这封手记。');}
  if(!['http:','https:'].includes(url.protocol))throw Error('只能为网页上的小镇生成链接。');
  // Do not inadvertently copy query strings, previous postcards, credentials,
  // referrers or campaign parameters from the user's address bar.
  url.username='';url.password='';url.search='';url.hash=fragment;
  return url.href;
}
