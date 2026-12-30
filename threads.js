import {EVENTS, LOCATIONS} from './story.js';

// A visual memory of actions actually taken. Nothing is fetched or guessed.
const DEST={home:'家',clinic:'小镇诊所',library:'借阅室',market:'面摊',garden:'河边菜圃',bridge:'旧石桥'};
const TIME=['清晨','午后','黄昏','入夜'];
const DAY=['','第一日','第二日','第三日'];
const ICON={home:'⌂',clinic:'✚',library:'▤',market:'◠',garden:'❀',bridge:'⌒',rest:'·'};
const NS='http://www.w3.org/2000/svg';
function elem(tag, cls, text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function svgEl(tag,attrs){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;}
function attachStyle(){if(!document.querySelector('link[data-thread-css]')){const l=document.createElement('link');l.rel='stylesheet';l.href=new URL('./threads.css',import.meta.url).href;l.dataset.threadCss='';document.head.append(l);}}

/** Actual causal edges: prerequisites required by selected location conversations,
 * satisfied by an earlier choice. They connect facts, not a morality score. */
export function memoryConnections(state) {
  const catalog=new Map(EVENTS.map(ev=>[ev.id,ev]));const flags=new Map(), edges=[];
  (state.history??[]).forEach((entry,index)=>{
    const ev=catalog.get(entry.eventId);
    const requested=[...new Set([...(ev?.requires??[]),...(ev?.choices?.find(c=>c.id===entry.choiceId)?.requires??[])])];
    const earlier=new Set();
    for(const flag of requested){if(flags.has(flag))earlier.add(flags.get(flag));}
    for(const from of earlier)if(from<index)edges.push({from,to:index});
    for(const flag of entry.flags??[])if(!flags.has(flag))flags.set(flag,index);
  });
  return edges;
}
export function mountThreads(container,state) {
  if(!container||!state)return {destroy(){}};
  attachStyle();const hist=Array.isArray(state.history)?state.history:[];const edges=memoryConnections(state);
  const component=elem('section','lt-memory');component.setAttribute('aria-label','灯火相连的旅程');
  const header=elem('header','lt-memory-head');header.append(elem('span','lt-eyebrow','灯火相连'),elem('h3','lt-title','回头看看，走过的路'));
  header.append(elem('p','lt-copy',edges.length?'有些相遇停留在当时，有些会在另一个地方再现。连线只画你真正遇到的回应。':'三天里的停步都在这里。未必每件事都会有后来，也无须把所有门都走一遍。'));
  const stage=elem('div','lt-stage');const lines=svgEl('svg',{'class':'lt-lines','aria-hidden':'true',focusable:'false'});stage.append(lines);
  const grid=elem('div','lt-days');stage.append(grid);
  const details=elem('div','lt-details');details.setAttribute('aria-live','polite');
  const legend=elem('div','lt-legend');const l=elem('span','lt-line-example');legend.append(l,elem('span','', '后一件事承接了前一件事的选择'));
  if(!edges.length)legend.hidden=true;
  component.append(header,stage,legend,details);
  const buttons=new Map();let selected=-1, raf=0, observer=null, disposed=false;
  const small=window.matchMedia('(max-width: 540px)');
  function positionDetails(){
    if(small.matches&&buttons.has(selected)){buttons.get(selected).after(details);details.classList.add('lt-inline');}
    else{component.append(details);details.classList.remove('lt-inline');}
    paintSoon();
  }
  function select(i){
    if(i<0||i>=hist.length||disposed)return;
    selected=i;const entry=hist[i];
    for(const [n,b] of buttons){b.setAttribute('aria-pressed',String(n===i));b.classList.toggle('lt-active',n===i);}
    details.replaceChildren();
    const meta=elem('div','lt-detail-meta',`${DAY[entry.day]||''} · ${TIME[entry.turn]||''} · ${DEST[entry.location]||'歇脚'}`);
    const title=elem('strong','lt-detail-title',entry.title||'歇脚');
    const choice=elem('p','lt-detail-choice',entry.label||'坐一会儿');
    const outcome=elem('p','lt-detail-outcome',entry.outcome||'');
    details.append(meta,title,choice,outcome);
    const related=edges.filter(e=>e.from===i||e.to===i);
    if(related.length){const links=elem('div','lt-related');links.append(elem('span','lt-related-label','与这一刻相连：'));for(const e of related){const target=e.from===i?e.to:e.from;const label=hist[target]?.title||'';const btn=elem('button','lt-jump',`${e.to===i?'承接':'后来'} · ${label}`);btn.type='button';btn.onclick=()=>{select(target);buttons.get(target)?.focus({preventScroll:!small.matches});};links.append(btn);}details.append(links);}
    positionDetails();
  }
  for(let day=1;day<=3;day++){
    const col=elem('div','lt-day');col.append(elem('div','lt-day-label',DAY[day]));
    for(let turn=0;turn<4;turn++){
      const i=hist.findIndex(h=>h.day===day&&h.turn===turn),entry=hist[i];
      if(!entry){const blank=elem('div','lt-blank');blank.append(elem('span','lt-time',TIME[turn]),elem('span','lt-muted','尚未走到'));col.append(blank);continue;}
      const b=elem('button','lt-node');b.type='button';b.dataset.memoryIndex=String(i);b.dataset.place=entry.location||'rest';b.setAttribute('aria-pressed','false');
      const mark=elem('span','lt-mark',ICON[entry.location||'rest']||'·');mark.setAttribute('aria-hidden','true');
      const copy=elem('span','lt-node-copy');copy.append(elem('span','lt-time',`${TIME[turn]} · ${DEST[entry.location]||'歇脚'}`),elem('strong','lt-node-title',entry.title||'歇脚'));
      const isEdge=edges.some(e=>e.from===i||e.to===i);b.append(mark,copy);if(isEdge){const d=elem('span','lt-dot');d.setAttribute('aria-label','与其他时刻相连');b.append(d)}
      b.addEventListener('click',()=>select(i));col.append(b);buttons.set(i,b);
    }
    grid.append(col);
  }
  function paintSoon(){cancelAnimationFrame(raf);if(!disposed)raf=requestAnimationFrame(paint)}
  function paint(){
    if(disposed||!stage.isConnected)return;const box=stage.getBoundingClientRect();if(box.width<20||box.height<20)return;
    lines.setAttribute('viewBox',`0 0 ${box.width} ${box.height}`);lines.replaceChildren();
    for(const [n,e] of edges.entries()){
      const a=buttons.get(e.from)?.getBoundingClientRect(), b=buttons.get(e.to)?.getBoundingClientRect();if(!a||!b)continue;
      let d;
      if(Math.abs(a.x-b.x)>12){
        const x1=a.right-box.x, x2=b.left-box.x, y1=a.top-box.y+a.height*.5, y2=b.top-box.y+b.height*.5;
        const turn=Math.max(14,(x2-x1)*.46);d=`M${x1},${y1} C${x1+turn},${y1} ${x2-turn},${y2} ${x2},${y2}`;
      }else{
        const x1=a.left-box.x, y1=a.top-box.y+a.height*.5, x2=b.left-box.x, y2=b.top-box.y+b.height*.5;
        const x=Math.max(2,Math.min(x1,x2)-10-(n%3)*4);d=`M${x1},${y1} C${x},${y1} ${x},${y1+6} ${x},${y1+13} L${x},${y2-13} C${x},${y2-6} ${x},${y2} ${x2},${y2}`;
      }
      const selectedEdge=e.from===selected||e.to===selected;const p=svgEl('path',{d,fill:'none',stroke:selectedEdge?'#b5733a':'#9e9d77','stroke-width':selectedEdge?2.35:1.5,'stroke-linecap':'round','stroke-dasharray':selectedEdge?'0':'3 4',opacity:selectedEdge?1:.76});lines.append(p);
    }
  }
  container.replaceChildren(component);
  if(hist.length)select(hist.length-1);else details.append(elem('p','lt-copy','等走过一段路，再来看看这里。'));
  if(typeof ResizeObserver==='function'){observer=new ResizeObserver(paintSoon);observer.observe(stage);}
  window.addEventListener('resize',paintSoon,{passive:true});small.addEventListener?.('change',positionDetails);paintSoon();
  return {destroy(){disposed=true;observer?.disconnect();cancelAnimationFrame(raf);window.removeEventListener('resize',paintSoon);small.removeEventListener?.('change',positionDetails);component.remove();}};
}
