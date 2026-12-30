import { createGame, listEvents, canChoose, choose, rest, describeEnding, serialize, deserialize, LIMITS, RESOURCE_NAMES, SEGMENTS } from "./engine.js";
import { LOCATIONS, townWhisper } from "./story.js";
import { createAmbience } from "./ambience.js";
import { endingArt } from "./art.js";

// All interaction is local to this page. Only the game engine spends time or resources.
// Copy and IDs come from the project's own authored story, not from remote HTML.
const $ = (q, parent = document) => parent.querySelector(q);
const sheet = $("#sheet"), sheetInner = $("#sheetInner"), startButton = $("#startBtn");
const SAVE = "afterglow-town.itinerary.v1";
const ROMAN = ["", "I", "II", "III"];
const DAYS = ["", "一", "二", "三"];
const skies = {breeze:"微风",clear:"放晴",rain:"细雨"};
const icons = {
  off:'<path d="M4 9h4l5-4v14l-5-4H4Zm13 0 5 6m0-6-5 6"/>',
  on:'<path d="M3 9h4l5-4v14l-5-4H3Zm13-1q4 4 0 8m3-11q7 7 0 14"/>',
  home:'<path d="m3 11 9-7 9 7M5 10v10h14V10m-10 9v-6h5v6"/>',
  clinic:'<path d="M5 7h14a1 1 0 0 1 1 1v11H4V8a1 1 0 0 1 1-1Zm4 0V4h6v3m-3 3v6m-3-3h6"/>',
  library:'<path d="M3 5c4-1 6-.3 9 2 3-2.3 5-3 9-2v13c-3.5-.8-6.3 0-9 2-2.7-2-5.5-2.8-9-2Zm9 2v13"/>',
  market:'<path d="M3 10 5 4h14l2 6M3 10q2 3 4 0 2 3 5 0 2 3 5 0 2 3 4 0M5 12v8h14v-8M8 16h7"/>',
  garden:'<path d="M12 21v-7M12 16c-5-.2-8-3-8-8 5 .2 8 3 8 8Zm1-3c-.2-5 2.2-8 7-9 0 5-2 8-7 9Z"/>',
  bridge:'<path d="M2 17h4c1-8 11-8 12 0h4M3 12l3-3 2 1m8 0 2-1 3 3M3 20q2-2 4 0t4 0 4 0 4 0"/>',
  journal:'<path d="M5 3h12l2 2v16H5zM8 3v18m3-13h5m-5 4h5"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.8 9.2a2.4 2.4 0 1 1 4.1 1.7c-.9.7-1.9 1.1-1.9 2.6m0 3h.01"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  clear:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  rain:'<path d="M6 15a4 4 0 0 1-1-7.9A6 6 0 0 1 16 6.5a4.5 4.5 0 1 1 2 8.5h-2M8 14l-2 4m7-4-3 6m8-3-1 2"/>',
  breeze:'<path d="M3 8h11q4 0 3-3-1-2-3-1M2 12h17q4 0 3-3M5 16h9q4 0 3 3-.7 2-3 1"/>'
};
function icon(id) { return '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">'+(icons[id] || '')+'</svg>'; }
function esc(value) {return String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function badge(t){return '<p class="overline">'+esc(t)+'</p>';}
function say(message){$("#live").textContent=message;}
const button = (action,label,classes="text-btn") => '<button type="button" data-action="'+action+'" class="'+classes+'">'+esc(label)+'</button>';
const arrow = (action,label) => '<button type="button" data-action="'+action+'" class="primary">'+esc(label)+' <span aria-hidden="true">→</span></button>';
const locationName = id=>LOCATIONS[id]?.name ?? "路上";
const listPlaces = Object.keys(LOCATIONS);
const shortPlaces={home:"家",clinic:"诊所",library:"借阅室",market:"面摊",garden:"菜圃",bridge:"石桥"};
let state=null, world=null, view="cover", panel=null, returnFocus=null, saved=false, storageFail=false, loading=false;
let corruptSave=false, sceneLocation=null, worldTask=null;
let soundPreference=false, photoURL=null, photoRequest=0, lastSavedRaw=null, sessionOnly=false;
let memoryView=null, memoryRun=0, soundBusy=false;
let pocketView=null, pocketRun=0;
function clearPocket(){pocketRun++;pocketView?.destroy?.();pocketView=null;}
function attachPocket(record,ending){
 const fold=$(".pocket-fold",sheet);if(!fold)return;
 fold.addEventListener("toggle",async()=>{
  const node=$(".pocket-body",fold);if(!node)return;
  if(!fold.open){clearPocket();node.replaceChildren();return;}
  const key=++pocketRun;node.textContent="正在摊开折页…";
  try{
   const {mountPocketBook}=await import("./pocketbook.js");
   if(key!==pocketRun||!node.isConnected||!fold.open)return;
   node.replaceChildren();pocketView=mountPocketBook(node,record,ending);
  }catch{if(key===pocketRun&&node.isConnected)node.textContent="折页暂时没能载入，还可以保存上方的明信片。";}
 });
}
let letter=null, letterRun=0, lastOffer=null, correctedStep=-1;
const coverOriginal={
  sub:$(".cover .subtitle").textContent, desc:$(".cover-description").innerHTML,
  flag:$(".cover .overline").innerHTML, foot:$(".cover-folio").textContent
};
const subject=()=>letter?.status==="ok"?letter.state:state;
const readonly=()=>letter?.status==="ok";
function clearThreads(){memoryRun++;memoryView?.destroy?.();memoryView=null;}
const sound = createAmbience();
try {soundPreference=localStorage.getItem("afterglow-town.sound")==="on";}catch{}
function releasePhoto(){photoRequest++;if(photoURL){URL.revokeObjectURL(photoURL);photoURL=null;}}
function soundButton(){
 const on=sound.enabled;
 const label=!sound.supported?"此浏览器不支持环境声":on?"关闭环境声":soundPreference?"恢复上次开启的环境声":"开启环境声";
 return '<button type="button" data-action="sound" aria-pressed="'+on+'" aria-label="'+label+'" title="'+label+'" '+(!sound.supported?'disabled':'')+'>'+icon(on?"on":"off")+'<span>声音</span></button>';
}
function refreshMast(){
 $("#mastActions").innerHTML=soundButton()+'<button type="button" data-action="help">'+icon("help")+'玩法</button><button type="button" data-action="journal">'+icon("journal")+'手记</button>';
}
async function toggleSound(){
 if(soundBusy||!sound.supported)return;
 soundBusy=true;const requested=!sound.enabled;let active=false;
 const trigger=$('[data-action="sound"]');if(trigger){trigger.setAttribute("aria-busy","true");const label=trigger.querySelector("span");if(label)label.textContent=requested?"开启中":"关闭中";}
 try{active=await sound.setEnabled(requested);}catch{}finally{soundBusy=false;}
 soundPreference=active;try{localStorage.setItem("afterglow-town.sound",active?"on":"off");}catch{}
 const focused=document.activeElement?.dataset?.action==="sound";
 refreshMast();if(focused)$('#mastActions [data-action="sound"]').focus({preventScroll:true});
 say(active?"环境声已开启。":requested?"声音暂时没能播放，游戏仍可继续。":"环境声已关闭。");
}
// Choosing a reply is cheap; redrawing an entire illustrated riverbank on a
// high-DPI tablet need not hold up the receipt. Coalesce stale phases and give
// the new page two frames before the one-off background repaint.
let paintTicket=0, paintRAF=0, paintIdle=0, paintTimer=0, pendingWorld=null;
function cancelMapWork(){
  if(paintRAF)cancelAnimationFrame(paintRAF);
  if(paintIdle && typeof cancelIdleCallback==="function")cancelIdleCallback(paintIdle);
  if(paintTimer)clearTimeout(paintTimer);
  paintRAF=paintIdle=paintTimer=0;
}
function paintPending(){
  cancelMapWork();const next=pendingWorld;pendingWorld=null;
  if(!world||!next||view!=="game")return;
  try{world.draw(next);}catch(err){console.error("Map not updated",err);$("#mapFallback").hidden=false;}
}
function scheduleMap(next){
  cancelMapWork();const ticket=++paintTicket;pendingWorld=next;if(!world)return;
  if(!sheet.open){paintPending();return;}
  paintRAF=requestAnimationFrame(()=>{paintRAF=requestAnimationFrame(()=>{
    paintRAF=0;const run=()=>{if(ticket===paintTicket)paintPending();};
    if(typeof requestIdleCallback==="function")paintIdle=requestIdleCallback(run,{timeout:360});
    else paintTimer=setTimeout(run,32);
  });});
}
function initWorld(){
 if(world||worldTask)return;
 worldTask=import("./world.js").then(({mountWorld})=>{
  world=mountWorld($("#world"),{onSelect:openPlace});world.setActive?.(view==="game"&&!sheet.open);paintGame();
 }).catch(err=>{console.error("Map rendering unavailable",err);$("#mapFallback").hidden=false;});
}
// If persistence is unavailable, play is still possible for this tab.
try { const data=localStorage.getItem(SAVE); lastSavedRaw=data; if(data){ try{state=deserialize(data);saved=true;}catch{corruptSave=true;} } }
catch {storageFail=true;}
function absorbOtherTab({warn=false}={}){
  let raw;try{raw=localStorage.getItem(SAVE);}catch{return false;}
  if(raw===lastSavedRaw)return false;
  lastSavedRaw=raw;
  let newer=null;if(raw){try{newer=deserialize(raw);}catch{}}
  if(view==="cover"){
    state=newer;saved=!!newer;corruptSave=!!raw&&!newer;setupCover();return true;
  }
  if(newer){
    state=newer;saved=true;storageFail=false;sessionOnly=false;
    paintGame();
    if(warn)wrap("synced","另一页的手记",'<h2 id="sheetTitle">翻到同一页了</h2><p class="receipt-text">另一个窗口刚记下了新进展。已接上那一页，刚才这次没有重复消耗行动。</p><div class="sheet-actions">'+arrow(state.finished?"ending":"close",state.finished?"看看结尾":"回到地图")+'</div>');
    else say("已接上另一个窗口的最新记录。");
  }else{
    sessionOnly=true;storageFail=true;saved=false;paintGame();
    if(warn)wrap("synced","存档有变化",'<h2 id="sheetTitle">先留在这一页</h2><p class="receipt-text">另一个窗口清除或更改了手记。为避免覆盖，本局仍可继续，但只会保留在当前页面。</p><div class="sheet-actions">'+arrow("close","回到地图")+'</div>');
    else say("存档有变化。当前手记只留在这一页。");
  }
  return true;
}
window.addEventListener("storage",e=>{
  if(e.key!==SAVE && e.key!==null)return;
  if(view==="cover" || !sheet.open){absorbOtherTab();return;}
  if($("#saveStatus"))$("#saveStatus").textContent="另一页有更新，将在下次行动前核对";
});
function persist() {
  if(sessionOnly)return;
  try {const text=serialize(state);localStorage.setItem(SAVE,text);lastSavedRaw=text;saved=true;storageFail=false;corruptSave=false;}catch{storageFail=true;}
}
function setupCover(){
  if(letter){
    const valid=letter.status==="ok";
    $(".cover .overline").textContent=valid?"一封只读的来信":"收到一封来信";
    $(".cover-folio").textContent="河岸邮局 / 来件";
    $(".cover .subtitle").textContent=valid?"有人把这三天寄给了你。":"这封手记没能拆开。";
    $(".cover-description").textContent=valid?"拆开这封信，看看对方在哪几扇门前停过步。它不会改动你在这台设备上的进度。":"链接可能没复制完整，或来自另一个版本。自己的小镇手记不受影响。";
    startButton.disabled=false;startButton.dataset.action=valid?"unseal":"leave-letter";
    startButton.textContent=valid?"拆开这封信 →":"回到我的小镇";
    $("#helpCover").disabled=false;$("#helpCover").hidden=!valid;
    $("#helpCover").dataset.action="leave-letter";$("#helpCover").textContent="回到我的小镇";
    $("#coverFoot").textContent=valid?"只读来信 · 不消耗本地行动":"可以请寄信人重新复制完整链接。";
    return;
  }
  $(".cover .overline").innerHTML=coverOriginal.flag;$(".cover-folio").textContent=coverOriginal.foot;
  $(".cover .subtitle").textContent=coverOriginal.sub;$(".cover-description").innerHTML=coverOriginal.desc;
  startButton.dataset.action="start";$("#helpCover").hidden=false;$("#helpCover").dataset.action="help";$("#helpCover").textContent="怎么玩";
  startButton.innerHTML=(state ? state.finished ? "翻看这本手记" : "接着在小镇走走" : "摊开小镇地图")+' <span aria-hidden="true">→</span>';
  startButton.disabled=false;$("#helpCover").disabled=false;
  $("#coverFoot").textContent= storageFail && state ? "本页还能继续，但当前进度暂未保存到设备。" : saved ? (state.finished?"上次的三天，已收进手记":"上次走到第"+DAYS[state.day]+"日"+" · "+SEGMENTS[state.turn]+"　进度已保留") :
    storageFail ? "此浏览器暂不能保存进度；仍可在本页完整游玩。" : corruptSave ? "旧手记暂不能读取。摊开地图，就能重新开始。" : "单人短篇 · 进度保存在这台设备";
}
function openGame(fresh=false) {
  if(letter)return;
  // Re-check a stale cover before the first write. A second tab might have
  // finished a chapter while this one was hidden.
  const wasResuming=!!state;
  if(!fresh && absorbOtherTab() && wasResuming && !state){say("另一页刚更改了手记，已更新封面。");return;}
  if(fresh){sessionOnly=false;correctedStep=-1;}
  if(fresh || !state) state=createGame(Math.floor(Math.random()*3));
  view="game";document.body.dataset.view="game";$("#cover").hidden=true;$("#game").hidden=false;
  initWorld();world?.setActive?.(true);
  refreshMast();
  persist();paintGame();
  window.scrollTo({top:0,behavior:"instant"});
  if(state.finished)openEnding();else $("#phaseTitle").focus({preventScroll:true});
}
function resourceMark(key){return '<span class="res">'+esc(RESOURCE_NAMES[key])+' <b>'+state[key]+'</b><i> / '+LIMITS[key]+'</i></span>';}
function paintGame(){
  sound.update(state);
  $("#folio").textContent='第'+DAYS[state.day]+'日 / '+ROMAN[state.day]+' · 三日手记';
  $("#phaseTitle").textContent=state.finished?"三日之后":'第'+DAYS[state.day]+'天的'+SEGMENTS[state.turn];
  $("#weather").innerHTML=icon(state.weather)+esc(skies[state.weather]??"河岸");
  const events=listEvents(state), available=new Set(events.map(e=>e.location));
  const rumor=townWhisper(state,events), w=$("#whisper");
  w.hidden=!rumor;$("#routeLine").classList.toggle("has-whisper",!!rumor);
  if(rumor){w.dataset.whisper=rumor.location;$("#whisperText").textContent=rumor.text;$("#whisperGo").textContent="去"+locationName(rumor.location)+" →";}
  else {delete w.dataset.whisper;$("#whisperText").textContent="";$("#whisperGo").textContent="";}
  scheduleMap({...state,availableLocations:[...available], selected:sceneLocation});
  $("#places").innerHTML=listPlaces.map(id=>{
    const open=available.has(id);return '<button type="button" class="place" data-location="'+esc(id)+'" data-empty="'+!open+'" aria-label="'+esc(locationName(id)+"，"+(state.finished?"已收进手记":open?"可以拜访":"此时无新事"))+'">'+icon(id)+'<span><b><span class="long-place">'+esc(locationName(id))+'</span><span class="short-place">'+esc(shortPlaces[id]??locationName(id))+'</span></b><small>'+esc(state.finished?"已收进手记":open?LOCATIONS[id].character:"此时无新事")+'</small></span></button>';
  }).join("");
  $("#turnDots").innerHTML=Array.from({length:4},(_,i)=>'<i aria-hidden="true" class="'+(i<(state.finished?4:state.turn)?"spent":"")+'"></i>').join("");
  $("#turnText").textContent=state.finished?"三天已过":'还可停步 '+(4-state.turn)+' 次';
  $("#resources").innerHTML=resourceMark("energy")+resourceMark("supplies");
  const rb=$(".rest-btn");rb.dataset.action=state.finished?"ending":"rest";rb.textContent=state.finished?"翻到最后一页":"坐一会儿";
  $("#saveStatus").textContent=storageFail?"此浏览器无法保存，关页后会失去本局。":"已在此设备保存";
  $("#mapHint").textContent=state.finished?"街坊的故事都记在手记里。":"点地名去看看，没做选择就不花时间。";
}
function wrap(kind,overline,html,{closeLabel="合上",allowClose=true}={}){
  if(kind!=="postcard" && panel==="postcard"){releasePhoto();clearPocket();}
  if(panel==="receipt"&&kind!=="receipt")lastOffer=null;
  clearThreads();
  const before=document.activeElement;
  if(!sheet.open) returnFocus=before instanceof HTMLElement?before:null;
  panel=kind;sheet.dataset.panel=kind;sheet.dataset.reader=readonly()?"letter":"local";world?.setActive?.(false);
  sheetInner.innerHTML='<div class="sheet-inner-wrap"><div class="sheet-top">'+badge(overline)+(allowClose?'<button type="button" class="icon-btn" data-action="close" aria-label="'+esc(closeLabel)+'">'+icon("close")+'</button>':'')+'</div>'+html+'</div>';
  if(!sheet.open){sheet.showModal();document.body.classList.add("modal-open");}
  sheet.scrollTop=0;
  const target=$("#sheetTitle",sheet);if(target){target.tabIndex=-1;target.focus({preventScroll:true});}
}
function closeSheet({restore=true}={}){
  if(!sheet.open)return;
  sheet.close();lastOffer=null;clearThreads();document.body.classList.remove("modal-open");if(panel==="postcard"){releasePhoto();clearPocket();}panel=null;
  sceneLocation=null;world?.focus(null);world?.setActive?.(view==="game"&&!letter);
  if(pendingWorld && view==="game" && !letter){pendingWorld.selected=null;cancelMapWork();paintRAF=requestAnimationFrame(paintPending);}
  if(restore) { const dest=returnFocus?.isConnected&&returnFocus.offsetParent!==null?returnFocus:(view==="game"?$("#phaseTitle"):startButton);dest?.focus({preventScroll:true});}
}
sheet.addEventListener("cancel",e=>{e.preventDefault();closeSheet();});
sheet.addEventListener("click",e=>{
  if(e.target!==sheet)return;
  const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSheet();
});
function lastAt(id){return state.history.findLast?state.history.findLast(h=>h.location===id):[...state.history].reverse().find(h=>h.location===id);}
function echoOf(id){
 const last=lastAt(id);if(!last)return "";
 return '<details class="place-memory"><summary>上次在这里 · 第'+DAYS[last.day]+'日'+esc(SEGMENTS[last.turn])+'</summary><p>'+esc(last.outcome)+'</p></details>';
}
function picture(id){
 const base="./assets/art-portrait-"+esc(id), image='<img class="portrait" src="'+base+'.svg" alt="" width="82" height="82" decoding="async">';
 return navigator.connection?.saveData?image:'<picture class="portrait-frame"><source type="image/webp" srcset="'+base+'.webp">'+image+'</picture>';
}
// A partial offline cache need not leave a missing portrait. Dropping <source>
// selects the local lightweight line drawing without changing the story or hit area.
document.addEventListener("error",e=>{
 const target=e.target;if(!(target instanceof HTMLImageElement)||!target.matches(".portrait"))return;
 const source=target.closest("picture")?.querySelector("source");
 if(source){source.remove();target.src=target.getAttribute("src");}
},true);
function showHelp(){
  wrap("help","入镇前 · 一分钟用法",'<h2 id="sheetTitle">怎么过这三天</h2><ol class="help-list"><li>点一处地名，先听听发生了什么。只看看或退出，都不花时间。</li><li>每做一个选择，时间向前一格。一天四格，三天后自然收尾。</li><li>有些事要用精力、物资或公用金。没力气也有别的办法；点「坐一会儿」能恢复精力。</li><li>手记会记下你做过的事，没有总分和排行榜。进度会保存在当前浏览器，通常下次还能接着走。</li></ol><details class="game-credits"><summary>关于这座小镇与声音</summary><p>人物与街坊的三日故事都是虚构的。地图、人物画与便笺为这个小镇而作。</p><p>河水录音：Extemporalist；雨声：ezwa；池塘夜声：Glaneur de sons（CC BY 3.0）；鸟鸣：The Nature Box。录音经剪辑、压缩和混合，用来画出一个虚构的河岸声景。</p><p><a href="./assets/SOUND-ATTRIBUTION.md" target="_blank" rel="noopener">查看原始录音与许可（新页面）</a></p><p>声音默认关闭。本作无需麦克风，不使用统计追踪。手记只在此浏览器保存，除非你主动把只读链接或明信片交给别人。</p></details><div class="sheet-actions">'+arrow("close",view==="cover"?"明白了":"回到地图")+'</div>');
}
function openPlace(id){
  if(letter||!state||view!=="game"||!Object.hasOwn(LOCATIONS,id)||loading)return;
  sceneLocation=id;world?.focus(id);
  const loc=LOCATIONS[id], events=listEvents(state,id);
  if(events.length===1){openEvent(events[0]);return;}
  wrap("place",loc.name,'<div class="scene-intro">'+picture(id)+'<div><p class="scene-kicker">'+esc(loc.character)+'</p><h2 id="sheetTitle">'+esc(loc.name)+'</h2></div></div><p class="sheet-intro">'+esc(loc.description)+'</p>'+(events.length?'<div class="event-list">'+events.map(e=>'<button class="event-link" type="button" data-open-event="'+esc(e.id)+'"><b>'+esc(e.title)+'</b></button>').join('')+'</div>':'<p class="receipt-text">'+esc(state.finished?"这三日的事已经在手记里。":"这里暂时没有新事。沿着河岸，去别处看看吧。")+'</p>'+echoOf(id)+'<div class="sheet-actions">'+arrow("close","回到地图")+'</div>'));
}
function asCosts(cost={}){return Object.entries(cost).filter(([k,v])=>!!RESOURCE_NAMES[k]&&Number.isFinite(v)&&v>0).map(([k,v])=>RESOURCE_NAMES[k]+" −"+v).join(" · ");}
function changes(delta={}){return Object.entries(delta).filter(([k,v])=>!!RESOURCE_NAMES[k]&&v!==0).map(([k,v])=>'<span>'+esc(RESOURCE_NAMES[k])+' '+(v>0?"+":"−")+esc(Math.abs(v))+'</span>').join("");}
function openEvent(event) {
  const loc=LOCATIONS[event.location];
  const spoken=(event.dialogue??[]).map(d=>'<p><small>'+esc(d.speaker)+'</small>'+esc(d.text)+'</p>').join("");
  const opts=event.choices.map(c=>{
    const verdict=canChoose(state,event.id,c.id), price=asCosts(c.cost);
    return '<button type="button" class="choice" data-choice="'+esc(c.id)+'" data-event="'+esc(event.id)+'"'+(!verdict.ok?' disabled':'')+'><b>'+esc(c.label)+'</b>'+(c.detail?'<span class="detail">'+esc(c.detail)+'</span>':'')+'<span class="cost">'+esc(price||"不耗物资和精力")+' · 1 次停步</span>'+(!verdict.ok?'<span class="locked">'+esc(verdict.reason)+'</span>':'')+'</button>';
  }).join("");
  wrap("event",'第'+DAYS[state.day]+'日 · '+SEGMENTS[state.turn]+' / '+loc.name,'<div class="scene-intro">'+picture(event.location)+'<div><p class="scene-kicker">'+esc(loc.character)+' / '+esc(loc.subtitle)+'</p><h2 id="sheetTitle">'+esc(event.title)+'</h2></div></div><p class="sheet-intro">'+esc(event.description)+'</p>'+(spoken?'<div class="dialogue">'+spoken+'</div>':'')+echoOf(event.location)+'<div class="choices" aria-label="选择这次要做的事">'+opts+'</div><p class="sheet-note">随身：'+esc(RESOURCE_NAMES.energy)+' '+state.energy+' · '+esc(RESOURCE_NAMES.supplies)+' '+state.supplies+(event.choices.some(c=>(c.cost?.funds??0)>0)?' · 公用金 '+state.funds:'')+'。关上这页不会消耗行动。</p>');
}
function showRest(){
  if(!state||state.finished)return;
  const gain=Math.min(2,LIMITS.energy-state.energy);
  wrap("rest","在河边歇脚",'<h2 id="sheetTitle">坐一会儿吗？</h2><p class="receipt-text">门口有张长凳。什么也不办，也算好好过了一段时间。</p><p class="sheet-intro">'+(gain?'精力 '+state.energy+' → '+(state.energy+gain)+'，占用今天一次停步。':'精力已经满了。这次休息不会再加精力，仍然占用一次停步。')+'</p><div class="sheet-actions">'+arrow("confirm-rest","坐一会儿")+button("close","还是去走走")+'</div>');
}
function enact(eid,cid){
  if(letter||!state||state.finished||loading)return;
  if(absorbOtherTab({warn:true}))return;
  loading=true;
  try{
    const next=eid===null?rest(state):choose(state,eid,cid);
    lastOffer=state.history.length===correctedStep?null:{before:state,eid,cid};
    state=next;persist();paintGame();showReceipt(state.history.at(-1));
  }catch(err){say(err?.message??"这一次选择没有生效。");}
  finally{loading=false;}
}
function showReceipt(entry){
  const night=state.day!==entry.day;
  wrap("receipt",'第'+DAYS[entry.day]+'日 · '+SEGMENTS[entry.turn]+' / '+locationName(entry.location),
    '<h2 id="sheetTitle">'+esc(entry.label)+'</h2><p class="receipt-text">'+esc(entry.outcome)+'</p><div class="receipt-changes">'+changes(entry.delta)+'</div>'+
    (night?'<p class="sheet-note">一夜过去。'+(changes(entry.overnight)?'清早整理行囊：'+changes(entry.overnight).replace(/<\/span><span>/g,"、")+'。':'明天的时间又空出来了。')+'</p>':'')+
    '<div class="sheet-actions">'+arrow("continue",state.finished?"看看三天后的镇子":night?"走进新的一天":"继续走走")+(lastOffer?button("undo","刚才点错了"):"")+'</div>');
  say("这次停步已记下。");
}
function undoOne(){
 if(readonly()||!lastOffer||panel!=="receipt"||absorbOtherTab({warn:true}))return;
 const {before,eid}=lastOffer;lastOffer=null;correctedStep=before.history.length;
 state=before;persist();paintGame();
 if(eid===null)showRest();else{
   const ev=listEvents(state).find(e=>e.id===eid);
   if(ev){sceneLocation=ev.location;world?.focus(ev.location);openEvent(ev);}else closeSheet();
 }
 say("已撤回刚才那次停步。可以重新选，也可以回到地图。");
}
function openJournal(){
 const record=subject();if(!record)return;
 const full=record.history;
 const bag=["energy","supplies","funds"].map(k=>'<p><span>'+esc(RESOURCE_NAMES[k])+'</span><b>'+record[k]+(k==="funds"?"":" / "+LIMITS[k])+'</b></p>').join("");
 const trace=["trust","wellbeing","knowledge"].map(k=>'<p><span>'+esc(RESOURCE_NAMES[k])+'</span><b>'+(record[k]>0?"+":"")+record[k]+'</b></p>').join("");
 const days=[1,2,3].map(day=>{
   const arr=full.filter(h=>h.day===day);
   return arr.length?'<h3>第'+DAYS[day]+'日</h3>'+arr.map(h=>'<article class="ledger-entry"><p class="scene-kicker">'+esc(SEGMENTS[h.turn]+' · '+locationName(h.location))+'</p><b>'+esc(h.label)+'</b><p>'+esc(h.outcome)+'</p></article>').join(""):"";
 }).join("");
 wrap("journal",(readonly()?"只读来信":"随身手记")+" / "+full.length+" 次停步",'<h2 id="sheetTitle">这几天的事</h2><p class="sheet-intro">'+(full.length?"按发生的次序，一件也没漏下。":"手记还是空的。第一件事，等你回来再写。")+'</p><details class="journal-stats"><summary>翻看随身与小镇近况</summary><div class="stat-rows">'+bag+'</div><p class="sheet-note">互信、安稳、见闻记的是一路的变化，不是对错分数，也不决定结局。</p><div class="stat-rows">'+trace+'</div></details><div class="ledger">'+days+'</div><div class="sheet-actions">'+(record.finished?arrow("ending","翻到结尾"):arrow("close","回到地图"))+(readonly()?button("leave-letter","回到我的小镇"):button("replay","重新开始"))+'</div>');
}
function openEnding(){
 const record=subject();if(!record)return;
 const end=describeEnding(record);if(!end)return;
 const epilogue=Array.isArray(end.epilogue)?end.epilogue:[end.epilogue].filter(Boolean);
 const art=endingArt(record);
 wrap("ending",readonly()?"只读来信 / 最后一页":"三日之后 / 最后一页",'<picture><source media="(max-width:650px)" srcset="'+esc(art.small)+'"><img class="ending-art" src="'+esc(art.src)+'" alt="'+esc(art.alt)+'" width="1536" height="1024"></picture><h2 id="sheetTitle">'+esc(end.title)+'</h2><p class="ending-body">'+esc(end.body)+'</p><div class="ending-lines">'+epilogue.map(p=>'<p>'+esc(p)+'</p>').join("")+'</div><details class="memory-fold"><summary>'+(readonly()?"回看信里的十二次停步":"回看我的十二次停步")+'</summary><div id="memoryThreads"></div></details><div class="sheet-actions">'+arrow("postcard","留一张明信片")+button("journal","翻回这三天")+button("share","分享手记")+(readonly()?button("leave-letter","回到我的小镇"):button("replay","另过三天"))+'</div>');
 const details=$(".memory-fold",sheet);
 if(details)details.addEventListener("toggle",async()=>{
   if(!details.open||memoryView)return;
   const ticket=++memoryRun, container=$("#memoryThreads",sheet);
   if(!container)return;container.textContent="正在摊开路线…";
   try{const {mountThreads}=await import("./threads.js");if(ticket!==memoryRun||!container.isConnected)return;container.replaceChildren();memoryView=mountThreads(container,record);}
   catch{if(ticket===memoryRun&&container.isConnected)container.textContent="路线图暂时打不开，仍可在手记里逐条回看。";}
 });
}
async function openPostcard(){
 const record=subject();if(!record)return;const ending=describeEnding(record);if(!ending)return;
 releasePhoto();clearPocket();const request=photoRequest;
 wrap("postcard","一张可以留下的明信片",'<h2 id="sheetTitle">'+(readonly()?"把这张来信留下":"寄给自己")+'</h2><p class="sheet-intro" id="postcardStatus" role="status">正在把这三天排进画里…</p><div id="postcardResult"></div><details class="pocket-fold memory-fold"><summary>折一本口袋手记</summary><div class="pocket-body"></div></details><div class="sheet-actions">'+button("ending","回到结尾")+'</div>');
 attachPocket(record,ending);
 try{
   const {makePostcard,postcardDescription}=await import("./postcard.js");
   const blob=await makePostcard(record,ending);
   if(request!==photoRequest||panel!=="postcard")return;
   photoURL=URL.createObjectURL(blob);
   $("#postcardStatus").textContent="长按图片可保存；也可以下载原尺寸 PNG。";
   const img=new Image();img.className="postcard-preview";img.alt=postcardDescription(record,ending);img.src=photoURL;
   const link=document.createElement("a");link.href=photoURL;link.download="灯火之间-三日手记.png";link.className="primary download-card";link.textContent="下载明信片";
   $("#postcardResult").append(img,link);
 }catch{
   if(request!==photoRequest||panel!=="postcard")return;
   $("#postcardStatus").textContent="这张明信片暂时没画好。手记已保留，可以再试一次。";
   $("#postcardResult").innerHTML=button("postcard","重新生成");
 }
}
function replay(){
 if(letter)return;
 wrap("replay","新的一本",'<h2 id="sheetTitle">另过三天？</h2><p class="receipt-text">这台设备上的手记会从第一页重新写。还没看完的话，可以先留下。</p><div class="sheet-actions">'+arrow("cancel-replay","先留下")+button("confirm-replay","重新开始")+'</div>');
}
async function openShare(){
 const record=subject();if(!record?.finished)return;
 wrap("share","河岸邮局 / 只读链接",'<h2 id="sheetTitle">寄出这本手记</h2><p class="sheet-intro">收到的人可以读到这局的选择和结尾，但不能改动你的进度。链接里没有账号、姓名或自填文字。</p><div class="share-line"><label for="letterURL">手记链接</label><input id="letterURL" readonly spellcheck="false"><p class="sheet-note" id="copyStatus" role="status">正在折好信纸…</p></div><div class="sheet-actions">'+arrow("copy-letter","复制链接")+button("ending","回到结尾")+'</div>');
 const target=$("#letterURL");const copyButton=$('[data-action="copy-letter"]',sheet);copyButton.disabled=true;
 try{const {makeShareURL}=await import("./share.js");const url=makeShareURL(record,location.href);
   if(!target.isConnected)return;target.value=String(url);copyButton.disabled=false;$("#copyStatus").textContent="只会复制到剪贴板，不会替你发给别人。";
 }catch{if(target.isConnected)$("#copyStatus").textContent="链接暂时没能写好，还可以把这一局另存为明信片。";}
}
async function copyLetter(){
 const field=$("#letterURL");if(!field?.value)return;
 try{await navigator.clipboard.writeText(field.value);if(field.isConnected)$("#copyStatus").textContent="已复制。可以把链接交给想读这本手记的人。";}
 catch{if(!field.isConnected)return;field.focus();field.select();field.setSelectionRange(0,field.value.length);$("#copyStatus").textContent="浏览器没有开放剪贴板。链接已选中，可长按或按 Ctrl/Cmd+C 复制。";}
}
function leaveLetter(){
 ++letterRun;letter=null;closeSheet({restore:false});
 try{const u=new URL(location.href);u.hash="";history.replaceState(history.state,"",u.href);}catch{}
 // Local state was never replaced by the visitor's itinerary. Re-read only if
 // another tab changed it, and do not write anything on leaving a letter.
 view="cover";document.body.dataset.view="cover";$("#game").hidden=true;$("#cover").hidden=false;$("#mastActions").replaceChildren();
 absorbOtherTab();setupCover();startButton.focus({preventScroll:true});
}
async function followAddress(){
 const hash=location.hash, ticket=++letterRun;
 if(!hash.startsWith("#letter=")){if(letter)leaveLetter();return;}
 closeSheet({restore:false});view="cover";document.body.dataset.view="cover";
 $("#game").hidden=true;$("#cover").hidden=false;$("#mastActions").replaceChildren();world?.setActive?.(false);
 startButton.disabled=true;$("#helpCover").disabled=true;
 if(sound.enabled)sound.setEnabled(false).catch(()=>{});
 try{
   const {readSharedLetter}=await import("./share.js");
   if(ticket!==letterRun||location.hash!==hash)return;
   const decoded=readSharedLetter(hash);letter=decoded.status==="ok"?decoded:{status:"invalid"};
 }catch{if(ticket!==letterRun)return;letter={status:"invalid"};}
 setupCover();
}
window.addEventListener("hashchange",followAddress);
function handle(action){
 switch(action){
 case "unseal":openEnding();break;case "leave-letter":leaveLetter();break;case "share":openShare();break;case "copy-letter":copyLetter();break;case "undo":undoOne();break;
 case "start":openGame();break;case "sound":toggleSound();break;case "postcard":openPostcard();break;case "help":showHelp();break;case "close":closeSheet();break;
 case "rest":showRest();break;case "confirm-rest":if(panel==="rest")enact(null,null);break;
 case "continue":if(state.finished)openEnding();else{closeSheet({restore:false});$("#phaseTitle").focus({preventScroll:true});}break;
 case "journal":openJournal();break;case "ending":openEnding();break;case "replay":replay();break;
 case "cancel-replay":if(state.finished)openEnding();else openJournal();break;
 case "confirm-replay":if(panel==="replay"&&!absorbOtherTab({warn:true})){closeSheet({restore:false});sceneLocation=null;openGame(true);}break;
 }
}
document.addEventListener("click",e=>{
 const target=e.target.closest?.("button");if(!target||target.disabled)return;
 if(target.dataset.action){handle(target.dataset.action);return;}
 if(target.dataset.whisper){openPlace(target.dataset.whisper);return;}
 if(target.hasAttribute("data-choice")&&panel==="event"){enact(target.dataset.event,target.dataset.choice);return;}
 if(target.hasAttribute("data-open-event")){const ev=listEvents(state,sceneLocation).find(it=>it.id===target.dataset.openEvent);if(ev)openEvent(ev);return;}
 if(target.hasAttribute("data-location")&&target.closest("#places"))openPlace(target.dataset.location);
});
if(location.hash.startsWith("#letter="))followAddress();else setupCover();
