// The player keeps the picture. Nothing in this module is sent anywhere.
// Bitmap illustration and locally authored linework, browser fonts, same-origin assets.
import { LOCATIONS } from './story.js';
import { endingArt } from './art.js';

const W = 1200, H = 1500;
const C = { paper:'#f6efde', pale:'#eee4ca', dark:'#263e42', sub:'#52605b',
  faint:'#b9b09a', red:'#a35242', blue:'#507d82', straw:'#c59e65', plum:'#826b80' };
const dayName = ['', '第一天', '第二天', '第三天'];
const serif = '"Lantern Serif","Songti SC","Songti TC","Noto Serif CJK SC","Source Han Serif SC","STSong","SimSun",serif';
const sans = '-apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif';
// Reuse the site's locally licensed serif when available, but never hold the
// keepsake hostage to a missing font. system CJK remains the fallback for other glyphs.
let printingFonts;
export function preparePrintFonts(){
  if(printingFonts)return printingFonts;
  if(!globalThis.document?.fonts?.load)return Promise.resolve(false);
  printingFonts=new Promise(resolve=>{
    let settled=false;const finish=v=>{if(!settled){settled=true;clearTimeout(timer);resolve(v);}};
    const timer=setTimeout(()=>finish(false),2300);
    Promise.all([document.fonts.load('400 22px "Lantern Serif"','灯火之间'),document.fonts.load('700 36px "Lantern Serif"','河湾小镇')]).then(rows=>finish(rows.every(r=>r.length>0)),()=>finish(false));
  });
  return printingFonts;
}
const clean = (x,max=1200) => typeof x === 'string' ? x.slice(0,max).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g,' ').trim() : '';
const known = l => typeof l === 'string' && Object.hasOwn(LOCATIONS,l);

export function postcardContents(state, ending) {
  if (!state?.finished || !Array.isArray(state.history) || !clean(ending?.title))
    throw new TypeError('要走完这三天，才会收到这张明信片。');
  const entries = state.history.filter(e => Number.isInteger(e?.day) && e.day>=1 && e.day<=3);
  const seen = new Set(entries.filter(e=>known(e.location)).map(e=>e.location));
  const restCount = entries.filter(e=>e.eventId==='@rest').length;
  // One memory per actual day. A recurring location may appear, but offer different
  // perspectives if the player's history allows it. No generated/fictitious visits.
  const chosenPlaces = new Set();
  const memories = [1,2,3].map((day,i)=>{
    const today = entries.filter(e=>e.day===day);
    const visits = today.filter(e=>known(e.location));
    const flagsCount = x => Array.isArray(x.flags) && x.flags.length>0 ? 1 : 0;
    const score = x => (chosenPlaces.has(x.location) ? 0:2) + flagsCount(x);
    // Oldest first for day one, last first for day three: bookend this itinerary.
    const seq = i===2 ? visits.slice().reverse() : visits;
    const e = seq.reduce((best,x)=>!best || score(x)>score(best) ? x : best, null)
      || today.find(x=>x.eventId==='@rest');
    if(!e) return null;
    if(known(e.location)) chosenPlaces.add(e.location);
    return {
      day, location:known(e.location)?e.location:null,
      place:known(e.location)?LOCATIONS[e.location].name:'长凳边',
      title:clean(e.title,120), action:clean(e.label,120), outcome:clean(e.outcome,500)
    };
  }).filter(Boolean);
  return {title:clean(ending.title,120), body:clean(ending.body), memories,
    stops:seen.size, visits:entries.filter(e=>known(e.location)).length, rest:restCount};
}

// Canvas captures model-independent, intentionally restrained little keepsakes.
// Their meanings duplicate the date/place labels: colour alone never carries data.
const STAMPS = {
  home: [
    ['M5 39 Q17 12 41 24 Q32 22 27 31 Q19 25 15 36 Q11 33 5 39Z','#73938b'],
    ['M26 27 L37 51 Q38 57 33 57 Q29 56 30 52',null,'#546a62',2.7],
    ['M7 37 Q15 21 24 25 M16 34 Q20 25 23 24','#0000','#e3c596',1.2],
    ['M4 50l3-4m3 7 4-5',null,'#8caaa4',1.6]
  ],
  clinic:[
    ['M10 20 Q6 11 15 8 Q26 5 31 15 Q34 25 22 29',null,'#977d50',3],
    ['M18 26 C10 22 6 31 11 36 Q14 40 18 36 L28 52 L31 50 L29 46 L32 44 L29 39 L26 40 L20 33 Q23 29 18 26Z','#d4b274','#78684d',1.4],
    ['M28 22 C23 18 17 24 20 29 Q23 34 28 29 L37 39 L39 38 L42 36 L38 32 L35 34 L30 27 Q32 24 28 22Z','#819393','#5b716e',1.3],
    ['M30 12q9-2 15 5l-4 4-10-6z','#bc7a52']
  ],
  library:[
    ['M6 24l24-7 13 27-27 9z','#c9b98d','#7a816c',1.2],
    ['M13 27l14-4m-11 10 13-5m-10 11 7-3',null,'#869482',1.3],
    ['M24 36l17-27 4 2-18 27-7 5z','#d88e49','#8f684e',1.2],
    ['M20 43l3-5 2 2z','#3f5758'],
    ['M8 47l5 8m7-4 2 3',null,'#b28968',1.4]
  ],
  market:[
    ['M4 32 Q25 41 47 27 Q47 48 28 51 Q10 51 4 32Z','#e2d4af','#566b69',1.6],
    ['M5 32 Q24 20 46 27 Q34 39 5 32Z','#dbc390','#587b7d',2.4],
    ['M13 30q8-6 14-2t11-1m-28 3q7 2 13-2t9 0',null,'#ad895b',1.4],
    ['M20 52q7 2 13-2',null,'#577a7c',2.2],
    ['M13 25l26-13m-21 16 25-12',null,'#795f4a',2.3]
  ],
  garden:[
    ['M12 51q12-18 14-30m-7 16q-9-10-7-19m11 10q11-1 16-11',null,'#627b66',2.1],
    ['M13 34Q3 25 7 14q10 3 11 17z','#829878'],
    ['M22 31q-2-16 6-25 6 12-2 23z','#acba8f'],
    ['M26 25q4-11 17-13-2 12-17 16z','#66877c'],
    ['M10 49l14 2-1 4-14-1z','#c3a573'],
    ['M34 40q4-6 8 0 1-2 4-1-3 2-4 4-4 0-7-2l-4 1z','#5e7068']
  ],
  bridge:[
    ['M7 39 C20 46 40 23 29 18 C16 15 17 41 31 42 Q40 42 44 33',null,'#977750',5],
    ['M7 38 C19 44 38 23 29 20 C19 17 19 38 31 40 Q38 40 43 33',null,'#cfb27e',2],
    ['M18 30Q8 22 11 16q9 1 13 10 7-8 12-6-2 9-11 13l-5 13-4 4 3-17z','#90718b'],
    ['M19 29l5 2m-3-8 3 7',null,'#594f64',1.25]
  ],
  rest:[
    ['M8 27l25-2 1 17q-6 8-21 4z','#9aafa2','#596f67',1.4],
    ['M33 27q12-4 9 5-1 5-9 5',null,'#6a8072',2.6],
    ['M11 27q11-5 21-2-10 5-21 2z','#806b52'],
    ['M18 20q-5-5 1-10m7 11q4-4 0-8',null,'#b3b29e',1.5],
    ['M8 49q12 4 30-1',null,'#9c9e85',1.25]
  ]
};
function stampIcon(ctx,key,x,y,scale=1) {
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.lineJoin='round';ctx.lineCap='round';
  for(const [d,fill,line,lw] of STAMPS[key]||STAMPS.rest){
    const p=new Path2D(d);if(fill){ctx.fillStyle=fill;ctx.fill(p);}
    if(line){ctx.strokeStyle=line;ctx.lineWidth=lw||1;ctx.stroke(p);}
  }
  ctx.restore();
}
function inkLine(ctx,x1,y1,x2,y2,col=C.faint,w=1) {
  ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
}
function letters(ctx,txt,x,y,space=3) {
  for(const ch of Array.from(txt)){ctx.fillText(ch,x,y);x+=ctx.measureText(ch).width+space;}
}
function fit(ctx,text,width,maxSize,minSize,family=serif,weight=600) {
  for(let s=maxSize;s>=minSize;s-=2){ctx.font=weight+' '+s+'px '+family;if(ctx.measureText(text).width<=width)return s;}
  ctx.font=weight+' '+minSize+'px '+family;return minSize;
}
const noStart=/^[，、。；：？！）》」』】…,.!?\]:;)%]/;
const noEnd=/[（《「『【(\[]$/;
function lineBreaks(ctx,text,width,limit) {
  const chars=Array.from(text), lines=[];let i=0;
  while(i<chars.length && lines.length<limit){
    let start=i,line='';
    while(i<chars.length){
      let next=chars[i];
      if(line && ctx.measureText(line+next).width>width)break;
      line+=next;i++;
    }
    if(i<chars.length && line.length>1){
      const g=Array.from(line);
      // Chinese kinsoku: do not strand a closing mark at the beginning of a line.
      while(i>start+1 && (noStart.test(chars[i])||noEnd.test(g.at(-1)))){
        i--;g.pop();
      }
      line=g.join('');
    }
    if(i<chars.length && lines.length===limit-1){
      const g=Array.from(line);while(g.length && ctx.measureText(g.join('')+'…').width>width)g.pop();
      line=g.join('').replace(/[，、；：。…\s]+$/,'')+'…';
    }
    lines.push(line.trim());
  }
  return lines;
}
function firstSentence(x) {
  const found = x.match(/^.{1,55}?[。！？]/u);
  return found ? found[0] : x;
}
function at(ctx,txt,x,y,font,color=C.dark){
  ctx.font=font;ctx.fillStyle=color;ctx.fillText(txt,x,y);
}
function inkLabel(ctx,txt,x,y){
  ctx.fillStyle=C.red;ctx.font='550 21px '+sans;letters(ctx,txt,x,y,3.4);
}
function lazyImage(src,ms=3600) {
  return new Promise(resolve=>{
    const image=new Image();let done=false;
    const fin=v=>{if(done)return;done=true;clearTimeout(timer);image.onload=image.onerror=null;resolve(v);};
    const timer=setTimeout(()=>fin(null),ms);
    image.onload=()=>fin(image);image.onerror=()=>fin(null);image.src=new URL(src,import.meta.url).href;
  });
}
function rasterCover(ctx,img,x,y,w,h,focus=0.62) {
  const s=Math.max(w/img.naturalWidth,h/img.naturalHeight),sw=w/s,sh=h/s;
  ctx.drawImage(img, (img.naturalWidth-sw)/2, (img.naturalHeight-sh)*focus,sw,sh,x,y,w,h);
}
function fallbackIllustration(c,x,y,w,h) {
  c.save();c.translate(x,y);c.scale(w/1000,h/425);
  c.fillStyle='#d3baa1';c.fillRect(0,0,1000,425);
  const path=(d,col)=>{c.fillStyle=col;c.fill(new Path2D(d));};
  path('M0 120q90-52 180-20t180-3q100-50 228 0l100-21 178 6 134-23v126H0z','#879b9a');
  path('M0 175q171-44 336 0t288 5q178-27 376-14v170H0z','#7e9e9c');
  path('M0 205q77-4 164-7t164-6q-177 13-328 22zM38 231l85-8 45 1-100 8z','#c8ba9c');
  for(let i=0;i<11;i++){
    let a=24+i*83, base=107+(i%3)*9;
    path('M'+a+' '+base+'l22-18 27 11 17 11-1 38-65 1z','#627c7c');
    c.fillStyle='#dabc8f';c.fillRect(a+14,base+11,5,10);c.fillRect(a+34,base+15,6,8);
  }
  path('M0 278l350-55 650 34v168H0z','#8a8278');
  path('M108 401l323-140 530 44-82 120H108z','#bd8e67');
  path('M431 261l421 33-150 77-394-41z','#d5ac80');
  for(let i=0;i<5;i++){c.save();c.translate(337+i*91,296+(i%2)*38);c.scale(1.2,.8);path('M-28 0Q0 14 28 0Q20 32 1 37Q-19 33-28 0z','#e8d0a3');path('M-28 0Q-2-12 28 0Q1 12-28 0z','#607e7c');c.restore();}
  path('M706 0h294v32L706 53z','#5c706f');inkLine(c,801,24,801,93,'#515d58',3);
  path('M771 106q7-26 30-26t29 26z','#676e61');path('M774 106q26 13 53 0z','#e8c28a');
  c.restore();
}
function postmark(c,x,y){
  c.save();c.translate(x,y);c.rotate(-.12);c.strokeStyle='#a76754';c.fillStyle='#a76754';
  c.lineWidth=2;c.beginPath();c.arc(0,0,46,0,Math.PI*2);c.stroke();c.beginPath();c.arc(0,0,39,0,Math.PI*2);c.stroke();
  c.textAlign='center';at(c,'河湾',0,-3,'600 20px '+serif,'#955741');at(c,'第三夜',0,21,'500 14px '+sans,'#955741');c.textAlign='left';
  c.globalAlpha=.64;c.lineWidth=1.8;
  for(let i=0;i<3;i++){const y=-14+i*12;c.beginPath();c.moveTo(37,y);c.bezierCurveTo(58,y-12,73,y+12,91,y);c.stroke();}
  c.restore();
}
function grain(c){
  // Fixed plate pattern, rather than random canvas noise, keeps the print legible.
  c.fillStyle='rgba(93,77,51,.087)';
  let v=411;
  for(let i=0;i<4200;i++){v=(v*48271)%2147483647;const x=v%W;v=(v*48271)%2147483647;const y=v%H;c.fillRect(x,y,(v%4===0)?1.8:.9,1);}
}
const png=(canvas)=>new Promise((resolve,reject)=>{
  canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error('这张明信片暂时没印好，请再试一次。')),'image/png');
});

/** True to the saved journey. No names supplied by players or system device info. */
export async function makePostcard(state, ending) {
  const card=postcardContents(state,ending);
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('当前浏览器暂时不能绘制明信片。');
  // Do not rely on fonts or origins outside this Pages project. A missing image
  // falls back to an original vector riverside meal; the written memory survives.
  const scene=endingArt(state,ending);
  const [image]=await Promise.all([lazyImage(scene.src),preparePrintFonts()]);
  ctx.fillStyle=C.paper;ctx.fillRect(0,0,W,H);grain(ctx);
  ctx.textBaseline='alphabetic';inkLabel(ctx,'河湾来信',65,77);
  ctx.fillStyle=C.sub;ctx.font='500 17px '+sans;letters(ctx,'AFTERGLOW  /  TOWN POST',226,77,2.2);
  ctx.textAlign='right';at(ctx,'灯火之间',1135,82,'600 32px '+serif,C.dark);ctx.textAlign='left';
  inkLine(ctx,64,110,1136,110);
  const px=64,py=133,pw=1072,ph=458;
  if(image)rasterCover(ctx,image,px,py,pw,ph,.73);else fallbackIllustration(ctx,px,py,pw,ph);
  inkLine(ctx,px,py+ph+.7,px+pw,py+ph+.7,'#b1a58c',1.4);
  inkLabel(ctx,'第三夜  ｜  '+(scene.key==='rest'?'从自己的窗边寄出':scene.key==='some'?'从街坊饭桌寄出':'从'+LOCATIONS[scene.key].name+'寄出'),65,644);
  fit(ctx,card.title,1050,72,48);
  ctx.fillStyle=C.dark;ctx.fillText(lineBreaks(ctx,card.title,1050,1)[0],62,740);
  ctx.fillStyle=C.sub;ctx.font='400 31px '+serif;
  const summary=lineBreaks(ctx,card.body,1065,3);
  summary.forEach((s,i)=>ctx.fillText(s,66,808+i*46));
  inkLine(ctx,66,952,1134,952);
  inkLabel(ctx,'三天里，记得这些事',66,1000);
  // The text lines are manually measured. Object drawings repeat the location in
  // another visual language; screen readers already receive the full in-game diary.
  card.memories.forEach((m,i)=>{
    const y=1021+i*103;stampIcon(ctx,m.location,66,y,1.18);
    at(ctx,m.day+' / 3',143,y+29,'550 18px '+sans,C.sub);
    at(ctx,m.place,143,y+62,'600 25px '+sans,C.dark);
    let memory=m.action || m.title || m.outcome;
    ctx.font='600 30px '+serif;ctx.fillStyle=C.dark;
    ctx.fillText(lineBreaks(ctx,memory,722,1)[0]||dayName[m.day],382,y+29);
    ctx.font='400 23px '+sans;ctx.fillStyle=C.sub;
    const v=firstSentence(m.outcome);ctx.fillText(lineBreaks(ctx,v,724,1)[0]||'',382,y+66);
    if(i<card.memories.length-1)inkLine(ctx,144,y+85,1134,y+85,'#ddd3bd',.8);
  });
  inkLine(ctx,66,1353,1134,1353);
  const record=card.visits===0 ? '十二段歇脚的时间，也算三天。' : '走过 '+card.stops+' 处地方，停下来拜访了 '+card.visits+' 次。';
  at(ctx,record,67,1410,'500 27px '+serif,C.dark);
  at(ctx,card.visits===0?'你给自己留了一张空椅。':card.rest?'也给自己留了 '+card.rest+' 段歇脚的时间。':'这一程的十二步，都给了街坊。',67,1450,'400 21px '+sans,C.sub);
  postmark(ctx,1014,1419);
  const result=await png(canvas);canvas.width=1;canvas.height=1;return result;
}
export function postcardDescription(state,ending) {
  const c=postcardContents(state,ending);
  return '三日手记明信片，《'+c.title+'》。'+c.memories.map(m=>dayName[m.day]+'在'+m.place+'，'+m.action).join('；')+'。拜访 '+c.visits+' 次，歇脚 '+c.rest+' 次。';
}
export const renderPostcard=makePostcard;
// Shared letterpress primitives for the optional A4 folded edition.
export const printInk = Object.freeze({serif,sans,colors:C,stampIcon,inkLine,fit,lineBreaks,
  firstSentence,at,letters,lazyImage,rasterCover,postmark,fallbackIllustration});
