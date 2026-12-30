// One sheet, one cut, eight pages. Render entirely on this device; no database,
// print services, tracking pixels or remote fonts. The owner decides whether to print.
import { LOCATIONS } from './story.js';
import { endingArt } from './art.js';
import { postcardContents, preparePrintFonts, printInk } from './postcard.js';
const {colors:C,serif,sans,at,letters,inkLine,stampIcon,lineBreaks,fit,lazyImage,
  rasterCover,fallbackIllustration,postmark}=printInk;
export const IMPOSITION=Object.freeze([
  Object.freeze([5,4,3,2]),Object.freeze([6,7,8,1])
]);
const PW=420,PH=594, SHEET_W=PW*4,SHEET_H=PH*2;
const OUT_W=2940, OUT_H=2079; // 251.5 dpi on A4, safely below mobile canvas size limits.
const dayName=['','第一日','第二日','第三日'];
const clean=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,800):'';
const titleFont=(size,weight=600)=>weight+' '+size+'px '+serif;
const labelFont=(size,weight=550)=>weight+' '+size+'px '+sans;
function body(c,txt,x,y,w,lines,size=20,leading=29,color=C.sub,font=serif) {
  c.font='400 '+size+'px '+font;c.fillStyle=color;
  const wrapped=lineBreaks(c,txt,w,lines);
  wrapped.forEach((v,i)=>c.fillText(v,x,y+i*leading));
  return y+wrapped.length*leading;
}
function folio(c,n,label){
  inkLine(c,30,550,390,550,'#c2baa7',.85);at(c,label,30,574,labelFont(12),C.sub);
  c.textAlign='right';at(c,'0'+n,390,574,titleFont(15),C.red);c.textAlign='left';
}
function runHead(c,sub){
  at(c,'河湾小册',30,47,labelFont(15),C.red);c.textAlign='right';at(c,sub,390,47,labelFont(13),C.sub);c.textAlign='left';
  inkLine(c,30,63,390,63,'#c2baa7',.8);
}
function title(c,txt,y=125,max=45){
  fit(c,txt,356,max,27);c.fillStyle=C.dark;c.fillText(lineBreaks(c,txt,356,1)[0]||'',29,y);
}
function first(c,assets){
  runHead(c,'一张纸  /  八页');
  if(assets.cover)rasterCover(c,assets.cover,29,86,362,253,.54);
  else fallbackIllustration(c,29,86,362,253);
  c.fillStyle=C.red;c.font=labelFont(14);letters(c,'三日小镇手记',31,375,2.1);
  at(c,'灯火之间',26,447,titleFont(74),C.dark);
  body(c,'回来住三天，吃顿街坊饭。',31,499,358,1,22,28);
  folio(c,1,'从河岸寄来的邀约');
}
function daily(c,n,items,mem,assets){
  runHead(c,'四次停步  /  '+dayName[n]);
  title(c,dayName[n],123,47);
  const sym=mem?.location || 'rest';
  const img=assets.portraits[sym];
  if(img)c.drawImage(img,311,67,75,75);else stampIcon(c,sym,325,73,1.08);
  let y=167;
  items.forEach((e,i)=>{
    const loc=LOCATIONS[e.location]?.name || '长凳边';
    // Every row records the actual choice, including multiple rests; no invented composite visit.
    at(c,String(i+1).padStart(2,'0')+'  '+loc,30,y,labelFont(14),C.red);
    fit(c,e.label,354,24,18);c.fillStyle=C.dark;
    c.fillText(lineBreaks(c,e.label,354,1)[0]||'',30,y+32);
    body(c,e.outcome,31,y+57,357,2,16.6,22,C.sub,sans);
    if(i<items.length-1)inkLine(c,30,y+84,388,y+84,'#d9d3c3',.65);
    y+=96;
  });
  folio(c,n+1,'真正走过的四步');
}
function voice(c,ending,card){
  runHead(c,'街坊后来怎样了');
  title(c,card.visits?'一些回声':'窗外的声音',125,45);
  let y=181;const quotes=(Array.isArray(ending.epilogue)?ending.epilogue:[]).map(clean).filter(Boolean).slice(0,3);
  for(let i=0;i<quotes.length;i++){
    c.fillStyle=C.straw;c.beginPath();c.arc(35,y-7,3.3,0,Math.PI*2);c.fill();
    y=body(c,quotes[i],51,y,332,4,20,29,C.dark)+23;
  }
  if(!quotes.length)body(c,card.body,31,185,356,8,22,32,C.dark);
  folio(c,5,'有些改变小到没人宣布');
}
function finale(c,card,assets){
  runHead(c,'最后一页记着');
  if(assets.scene)rasterCover(c,assets.scene,29,83,362,204,.66);else fallbackIllustration(c,29,83,362,204);
  at(c,'三日之后',30,325,labelFont(15),C.red);
  title(c,card.title,380,38);
  body(c,card.body,31,424,358,5,19.1,26,C.dark);
  folio(c,6,'从这一程寄回的画');
}
function blank(c,card){
  runHead(c,'留给拿铅笔的人');
  title(c,'余白',130,54);
  body(c,'还有一件事，我想记着：',31,187,354,2,23,31,C.dark);
  for(let i=0;i<5;i++)inkLine(c,31,244+i*51,388,244+i*51,'#c8c3b2',1);
  // A tea-ring fragment echoes the moon-shaped scorch on the pine table.
  c.save();c.strokeStyle='#cdb591';c.lineWidth=2.3;c.beginPath();c.ellipse(342,476,17,12,-.28,.33,4.9);c.stroke();
  c.strokeStyle='#e1cbaa';c.lineWidth=1.1;c.beginPath();c.ellipse(342,476,20,13.3,-.28,.65,3.7);c.stroke();c.restore();
  folio(c,7,'这一页空着也很好');
}
function back(c,card){
  runHead(c,'把手记合上');
  // The lamp is newly drawn for this small, ink-light print rather than a raster heavy cover.
  c.save();c.translate(208,165);c.rotate(-.045);
  const p=(d,col)=>{c.fillStyle=col;c.fill(new Path2D(d));};
  p('M-70 30q15-71 71-72 60 1 76 63l-3 24-27 20-52 8-53-15z','#efe5cd');
  c.strokeStyle='#5e7674';c.lineJoin='round';c.lineCap='round';c.lineWidth=3.5;
  const line=d=>c.stroke(new Path2D(d));
  line('M-10-29q1-13 12-13 11 1 11 13m-33 4h45l7 8h-59z');
  p('M-19-13h42l-4 44h-32z','#dabb84');line('M-20-14h43l-4 46h-35zM-26 35h53l-5 7h-42zM-16-10L14 30m6-40-32 41');
  p('M2-1q-12 15-6 23 9 6 15-3 2-7-9-20z','#fff4ce');
  c.restore();
  title(c,'灯可以慢慢熄。',331,40);
  at(c,card.visits?'拜访 '+card.visits+' 次  /  歇脚 '+card.rest+' 次':'十二次歇脚',31,392,labelFont(21,450),C.sub);
  body(c,'没有下一关。纸上的这三天，可以留在这里。',31,433,352,3,21,30,C.sub);
  folio(c,8,'灯火之间  /  河湾小册');
}
function guides(c){
  c.save();c.strokeStyle='#b5ac98';c.lineWidth=1;c.setLineDash([3,7]);
  for(const x of [PW,PW*2,PW*3]){c.beginPath();c.moveTo(x,17);c.lineTo(x,SHEET_H-17);c.stroke();}
  for(const [a,b] of [[17,PW],[PW*3,SHEET_W-17]]){c.beginPath();c.moveTo(a,PH);c.lineTo(b,PH);c.stroke();}
  c.setLineDash([]);c.strokeStyle='#9c5948';c.lineWidth=1.5;c.beginPath();c.moveTo(PW,PH);c.lineTo(PW*3,PH);c.stroke();
  for(const x of [PW,PW*3]){c.fillStyle='#9c5948';c.beginPath();c.arc(x,PH,2.6,0,Math.PI*2);c.fill();}
  c.restore();
}
const jpegBlob=canvas=>new Promise((res,rej)=>canvas.toBlob(b=>b?res(b):rej(Error('纸张图稿绘制失败，请再试一次。')),'image/jpeg',.91));
const PT_W=841.8898,PT_H=595.2756;
const pdfHex=s=>'<FEFF'+Array.from({length:s.length},(_,i)=>s.charCodeAt(i).toString(16).padStart(4,'0')).join('')+'>';
const num=v=>Number(v.toFixed(3));
// Record strictly what is painted, AFTER ellipsizing or layout decisions. This is
// important: copies shared outside the game should not silently carry the full save.
function capturePrintText(c) {
  const tape=Array.from({length:8},()=>[]);let leaf=0;
  const native=c.fillText.bind(c);
  c.fillText=function(text,x,y,...args){
    native(text,x,y,...args);if(!leaf||!text||typeof c.getTransform!=='function')return;
    let s=String(text);const mm=c.measureText(s),w=mm.width,align=c.textAlign;
    const px=Number(c.font.match(/([\d.]+)px/)?.[1]);if(!w||!px)return;
    const left=x-(align==='right'||align==='end'?w:align==='center'?w/2:0);
    const m=c.getTransform(),tx=m.a*left+m.c*y+m.e,ty=m.b*left+m.d*y+m.f;
    const di=m.a<0?-1:1,sc=Math.hypot(m.a,m.b)*PT_W/OUT_W;
    const r={text:s,x:tx*PT_W/OUT_W,y:PT_H-ty*PT_H/OUT_H,width:w*sc,px:px*sc,dir:di};
    const rows=tape[leaf-1],last=rows.at(-1);
    // Coalesce letterspaced labels into words rather than six isolated ideographs.
    const gap=last?(r.x-last.x)*di-last.width:999;
    if(last&&Math.abs(last.y-r.y)<.01&&Math.abs(last.px-r.px)<.01&&last.dir===di&&gap>=-.05&&gap<r.px*.42){
      last.text+=s;last.width+=gap+r.width;
    }else rows.push(r);
  };
  return {tape,at(n){leaf=n;},finish(){leaf=0;c.fillText=native;}};
}
function pdfWithPlate(jpg,width,height,tape){
  // A single A4 JPEG plate + selectable Chinese text. The structured reading
  // order is the finished pocket book (1–8), not the reversed imposition order.
  // No JavaScript, links, embedded web content, remote fonts or print service.
  const enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const add=v=>{if(typeof v==='string')v=enc.encode(v);parts.push(v);len+=v.length;};
  const obj=(n,txt)=>{offs[n]=len;add(n+' 0 obj\n'+txt+'\nendobj\n');};
  const rows=tape.flat(),firstSect=10,firstPara=firstSect+8,info=firstPara+rows.length;
  const ref=n=>n+' 0 R';
  add('%PDF-1.5\n');add(new Uint8Array([37,226,227,207,211,10]));
  obj(1,'<< /Type /Catalog /Pages 2 0 R /Lang (zh-CN) /MarkInfo << /Marked true >> /StructTreeRoot 7 0 R >>');
  obj(2,'<< /Type /Pages /Count 1 /Kids [3 0 R] >>');
  obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+PT_W+' '+PT_H+'] /Resources << /XObject << /Plate 4 0 R >> /Font << /F1 6 0 R >> >> /Contents 5 0 R /StructParents 0 /Tabs /S >>');
  offs[4]=len;add('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n');add(jpg);add('\nendstream\nendobj\n');
  let content='/Artifact BMC\nq\n'+PT_W+' 0 0 '+PT_H+' 0 0 cm\n/Plate Do\nQ\nEMC\n';
  rows.forEach((r,i)=>{
    // The transparent glyph occupies the inked line's physical position; its
    // replacement is exactly the visible Unicode string. ActualText is UTF-16BE.
    const wide=Math.max(1,r.width/(.667*r.px)*100);
    content+='/Span << /MCID '+i+' /ActualText '+pdfHex(r.text)+' >> BDC\nBT /F1 '+num(r.px)+' Tf 3 Tr '+num(wide)+' Tz '+r.dir+' 0 0 '+r.dir+' '+num(r.x)+' '+num(r.y)+' Tm (X) Tj ET\nEMC\n';
  });
  obj(5,'<< /Length '+content.length+' >>\nstream\n'+content+'endstream');
  obj(6,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  obj(7,'<< /Type /StructTreeRoot /K [8 0 R] /ParentTree 9 0 R /ParentTreeNextKey 1 >>');
  obj(8,'<< /Type /StructElem /S /Document /P 7 0 R /Pg 3 0 R /Lang (zh-CN) /K ['+tape.map((_,i)=>ref(firstSect+i)).join(' ')+'] >>');
  obj(9,'<< /Nums [0 ['+rows.map((_,i)=>ref(firstPara+i)).join(' ')+']] >>');
  let idx=0;
  tape.forEach((lines,leaf)=>{
    const n=firstSect+leaf;
    obj(n,'<< /Type /StructElem /S /Sect /P 8 0 R /Pg 3 0 R /T '+pdfHex('第 '+(leaf+1)+' 页')+' /K ['+lines.map((_,i)=>ref(firstPara+idx+i)).join(' ')+'] >>');
    for(const l of lines){obj(firstPara+idx,'<< /Type /StructElem /S /P /P '+ref(n)+' /Pg 3 0 R /K '+idx+' >>');idx++;}
  });
  obj(info,'<< /Title '+pdfHex('灯火之间 · 三日口袋手记')+' /Producer (Afterglow Town - on-device print) >>');
  const at=len;add('xref\n0 '+(info+1)+'\n0000000000 65535 f \n');for(let i=1;i<=info;i++)add(String(offs[i]).padStart(10,'0')+' 00000 n \n');
  add('trailer\n<< /Size '+(info+1)+' /Root 1 0 R /Info '+ref(info)+' >>\nstartxref\n'+at+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}
export async function makePocketBook(state,ending){
  const card=postcardContents(state,ending),scene=endingArt(state,ending);
  const portraits=Object.create(null);
  const ids=[...new Set(card.memories.map(m=>m.location).filter(Boolean))];
  const a=await Promise.all([lazyImage('./assets/art-cover-800.webp'),lazyImage(scene.small),preparePrintFonts(),
    ...ids.map(async id=>[id,await lazyImage('./assets/art-portrait-'+id+'.webp') || await lazyImage('./assets/art-portrait-'+id+'.svg')])]);
  for(const [id,img] of a.slice(3))portraits[id]=img;
  const assets={cover:a[0],scene:a[1],portraits},canvas=document.createElement('canvas');
  canvas.width=OUT_W;canvas.height=OUT_H;const c=canvas.getContext('2d',{alpha:false});
  if(!c)throw Error('这个浏览器暂时排不出纸张。');
  c.setTransform(OUT_W/SHEET_W,0,0,OUT_H/SHEET_H,0,0);
  c.fillStyle='#fffdf6';c.fillRect(0,0,SHEET_W,SHEET_H);c.textBaseline='alphabetic';c.textAlign='left';
  const perDay=[1,2,3].map(d=>state.history.filter(e=>e.day===d).slice(0,4).map(e=>({location:e.location,label:clean(e.label),outcome:clean(e.outcome)})));
  const pages=[()=>first(c,assets),...[1,2,3].map(n=>()=>daily(c,n,perDay[n-1],card.memories.find(m=>m.day===n),assets)),
    ()=>voice(c,ending,card),()=>finale(c,card,assets),()=>blank(c,card),()=>back(c,card)];
  const recording=capturePrintText(c);
  for(let row=0;row<2;row++)for(let col=0;col<4;col++){
    c.save();c.translate(col*PW,row*PH);c.beginPath();c.rect(0,0,PW,PH);c.clip();
    if(row===0){c.translate(PW,PH);c.rotate(Math.PI);}
    recording.at(IMPOSITION[row][col]);pages[IMPOSITION[row][col]-1]();c.restore();
  }
  recording.finish();guides(c);
  try {const jpeg=await jpegBlob(canvas);return pdfWithPlate(new Uint8Array(await jpeg.arrayBuffer()),OUT_W,OUT_H,recording.tape);}
  finally{canvas.width=1;canvas.height=1;}
}
const HOW = [
  'A4 横向、单面、实际大小（100%）打印。先把纸压出四栏两行的折痕，再完全摊开。',
  '只剪横中线中间两格的红色实线。两端保留，不剪虚线。',
  '沿长中线对拢，印字朝外。把左右短边轻轻往中间推，剪口就会张开成菱形。',
  '把四个纸翼合在一起，让写着「灯火之间」的第 01 页在最外面，第 08 页在背面。'
];
function node(tag,txt,cls){
  const el=document.createElement(tag);if(txt!==undefined)el.textContent=txt;if(cls)el.className=cls;return el;
}
/** Mount in an already-disclosed secondary drawer; caller owns the details element. */
export function mountPocketBook(container,state,ending){
  let disposed=false,pending=false,url=null;
  const wrap=node('div',undefined,'pocketbook-tools'),intro=node('p','一张纸，剪一刀，是一本八页的小书。里面收了这局的十二次停步，也留了一页给你的铅笔。','sheet-note');
  const btn=node('button','制作我的 A4 折页','text-btn');btn.type='button';
  const status=node('p','','sheet-note');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const actions=node('div',undefined,'sheet-actions pocketbook-actions');
  const diagram=new Image();diagram.src=new URL('./assets/art-fold-guide.svg',import.meta.url).href;diagram.alt='四步图示，折法详见下面的文字。';diagram.width=600;diagram.height=244;diagram.style.cssText='max-width:100%;height:auto;display:block;margin:.8rem 0;';
  const guide=node('details');const heading=node('summary','一张纸怎么折？');
  const how=node('ol',undefined,'help-list');HOW.forEach(line=>how.append(node('li',line)));guide.append(heading,diagram,how);
  wrap.append(intro,btn,status,actions,guide);container.replaceChildren(wrap);
  const onClick=async()=>{
    if(disposed||pending||url)return;
    pending=true;btn.disabled=true;status.textContent='正在把手记排成一张纸…';
    try{
      const blob=await makePocketBook(state,ending);if(disposed)return;
      url=URL.createObjectURL(blob);
      const open=node('a','打开 PDF','primary');open.href=url;open.target='_blank';open.rel='noopener';
      const save=node('a','保存 PDF','text-btn');save.href=url;save.download='灯火之间-我的八页折本.pdf';
      const ownedFocus=document.activeElement===btn;actions.replaceChildren(open,save);btn.hidden=true;if(ownedFocus)open.focus({preventScroll:true});status.textContent='已排成一页 A4；只在这台设备生成。可打开预览，也可以存下以后再印。';
    }catch{if(!disposed){btn.disabled=false;btn.textContent='重新制作折页';status.textContent='折页暂时没排好。手记仍在，可以再试一次。';}}
    finally{pending=false;}
  };
  btn.addEventListener('click',onClick);
  return {destroy(){if(disposed)return;disposed=true;btn.removeEventListener('click',onClick);if(url){URL.revokeObjectURL(url);url=null;}wrap.remove();}};
}
