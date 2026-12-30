/**
 * A little atlas for 灯火之间. Original code-drawn scenery; no downloaded
 * images, fonts, map tiles, or trackers. Coordinates are picture-book units.
 */
const SIZE = {w:1000,h:600};
const PLACES = {
  home:{x:214,y:259, lx:203,ly:265, name:'家',mark:'窗',rx:73,ry:52},
  clinic:{x:472,y:229, lx:465,ly:238, name:'诊所',mark:'十',rx:77,ry:55},
  library:{x:738,y:262,lx:738,ly:280,name:'图书馆',mark:'册',rx:80,ry:69},
  market:{x:348,y:367,lx:333,ly:383,name:'集市',mark:'市',rx:84,ry:52},
  garden:{x:699,y:389,lx:712,ly:413,name:'花园',mark:'苗',rx:106,ry:57},
  bridge:{x:543,y:482,lx:537,ly:503,name:'旧桥',mark:'桥',rx:72,ry:56}
};
const KEYS=Object.keys(PLACES);
const COLORS=[
  {sky0:'#a8c6cb',sky1:'#f7d9b0',sky2:'#ead7b2',far:'#b3b9a8',mid:'#a0ae9d',near:'#909f8c',ground:'#d4cd9d',shore:'#c6bb8c',water0:'#8fbed0',water1:'#b0ccc1',pen:'#555744',light:'#f8eac7',phase:'晨'},
  {sky0:'#95c4cf',sky1:'#e6e4ca',sky2:'#dde0c0',far:'#afbfad',mid:'#92ac98',near:'#809d86',ground:'#c4cb98',shore:'#bab988',water0:'#78acb9',water1:'#a5c8b8',pen:'#4c564a',light:'#efeacb',phase:'昼'},
  {sky0:'#b4a8ba',sky1:'#f0bf9c',sky2:'#e9c19e',far:'#bbaeaa',mid:'#ab9f98',near:'#938e84',ground:'#c4b58d',shore:'#b1a181',water0:'#8b9fae',water1:'#c1b3a3',pen:'#595250',light:'#f4d6af',phase:'暮'},
  {sky0:'#242f46',sky1:'#697380',sky2:'#8a8c88',far:'#647381',mid:'#596e76',near:'#4c6265',ground:'#62706a',shore:'#617370',water0:'#485f75',water1:'#607d88',pen:'#374853',light:'#a4b1a1',phase:'夜'}
];
function rng(seed) { return () => {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function rgb(h){let i=parseInt(h.slice(1),16);return [(i>>16)&255,(i>>8)&255,i&255];}
function mix(a,b,t){const u=rgb(a),v=rgb(b);return '#'+u.map((n,i)=>Math.round(n+(v[i]-n)*t).toString(16).padStart(2,'0')).join('');}
function iso(x,y,s=1){return (u,v,z=0)=>[x+(.94*u-.83*v)*s,y+(.34*u+.44*v-z)*s];}
function segmentDistance(x,y,a,b){let dx=b[0]-a[0],dy=b[1]-a[1],q=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-q*dx,y-a[1]-q*dy);}
function pen(ctx,turn){
 const memo=new Map(),tone=(col)=>{
  if(!col || !col.startsWith('#')||turn===1)return col;
  if(memo.has(col))return memo.get(col);
  const tint=turn===0?['#efd5ad',.13]:turn===2?['#c49993',.25]:['#2f4354',.63];
  const s=mix(col,tint[0],tint[1]);memo.set(col,s);return s;
 };
 const ink=tone('#50594c');
 function poly(pts,color,edge=null,lw=.75){
 if(!pts.length)return;ctx.beginPath();ctx.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)ctx.lineTo(...pts[i]);ctx.closePath();
 if(color){ctx.fillStyle=tone(color);ctx.fill();}if(edge){ctx.strokeStyle=tone(edge);ctx.lineWidth=lw;ctx.stroke();}
 }
 function line(pts,color,lw=1){if(!pts.length)return;ctx.beginPath();ctx.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)ctx.lineTo(...pts[i]);ctx.strokeStyle=tone(color);ctx.lineWidth=lw;ctx.stroke();}
 function oval(x,y,rx,ry,color,edge=null,lw=.7){if(rx<=0||ry<=0)return;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(color){ctx.fillStyle=tone(color);ctx.fill();}if(edge){ctx.strokeStyle=tone(edge);ctx.lineWidth=lw;ctx.stroke();}}
 function path(d,color,edge=null,lw=.8){const q=new Path2D(d);if(color){ctx.fillStyle=tone(color);ctx.fill(q);}if(edge){ctx.strokeStyle=tone(edge);ctx.lineWidth=lw;ctx.stroke(q);}}
 return {ctx,turn,tone,ink,poly,line,oval,path};
}
// Most geometry is drawn in a small local isometric frame. All edges facing
// the road are independent so windows/steps/people don't read as stamped icons.
function slab(p,s,a,b,c,d,z,h,pal){
 const {poly}=p; const P=s;
 poly([P(a,d,z),P(c,d,z),P(c,d,z+h),P(a,d,z+h)],pal[1]||pal[0],pal[3],.65);
 poly([P(c,b,z),P(c,d,z),P(c,d,z+h),P(c,b,z+h)],pal[2]||pal[1]||pal[0],pal[3],.65);
 poly([P(a,b,z+h),P(c,b,z+h),P(c,d,z+h),P(a,d,z+h)],pal[0],pal[3],.65);
}
function wallPanel(p,P,side,pos,start,end,base,top,col,line=null,lw=.7){
 const f=(h,z)=>side==='v'?P(h,pos,z):P(pos,h,z);
 p.poly([f(start,base),f(end,base),f(end,top),f(start,top)],col,line,lw);
}
function rail(p,P,side,pos,start,end,z,color,lw=.8){p.line([side==='v'?P(start,pos,z):P(pos,start,z),side==='v'?P(end,pos,z):P(pos,end,z)],color,lw);}
function post(p,P,u,v,z,h,color,lw=1.7){p.line([P(u,v,z),P(u,v,z+h)],color,lw);}
function windowBox(p,P,side,edge,a,z,w,h,opt={}){
 const f=(h,z)=>side==='v'?P(h,edge,z):P(edge,h,z);const frame=opt.frame||'#665c4d', trim=opt.trim||'#e4d4ad';
 const q=(a,b,z,k,c,e=null,lw=.7)=>wallPanel(p,P,side,edge,a,b,z,k,c,e,lw);
 q(a-1.8,a+w+1.8,z-1.4,z+h+1.6,trim,frame,.75);
 q(a,a+w,z,z+h,frame);
 const lights=p.turn===2||p.turn===3;
 const glass=lights&&!opt.dark? (opt.warm?'#ffbd64':'#e5b878') : (opt.glass||'#769498');
 q(a+1,a+w-1,z+1,z+h-1,glass);
 if(lights&&!opt.dark){p.ctx.save();p.ctx.globalAlpha=p.turn===3?.66:.35;p.poly([f(a+1,z+1),f(a+w-1,z+1),f(a+w-1,z+h-1),f(a+1,z+h-1)],null);p.ctx.fillStyle=opt.warm?'#ffd482':'#f3c889';p.ctx.fill();p.ctx.restore();}
 if(w>11)p.line([f(a+w*.5,z),f(a+w*.5,z+h)],frame,1.05);
 if(h>9)p.line([f(a,z+h*.57),f(a+w,z+h*.57)],frame,.85);
 if(opt.shutters){q(a-5,a-2,z,z+h,'#899c86',frame);q(a+w+2,a+w+5,z,z+h,'#899c86',frame);}
 if(opt.ledge!==false)p.line([f(a-2,z-.9),f(a+w+2,z-.9)],trim,1.8);
}
function door(p,P,side,edge,a,w,h,opt={}){
 const f=(u,z)=>side==='v'?P(u,edge,z):P(edge,u,z), col=opt.col||'#647c76',trim=opt.trim||'#dfc99e';
 wallPanel(p,P,side,edge,a-1,a+w+1,0,h+1.8,trim,'#635c48');
 wallPanel(p,P,side,edge,a,a+w,0,h,col,'#635c48');
 wallPanel(p,P,side,edge,a+2.4,a+w-2.4,h*.52,h-2,'#82a1a1','#536c69');
 p.oval(...f(a+w-2.5,h*.36),1,.82,'#edcb81');
}
function gable(p,P,a,b,c,d,base,peak,opt={}){
 const tile=opt.tile||'#53807b', light=opt.light||'#75968a', shade=opt.shade||'#536b69', trim=opt.trim||'#bfac88',tm=opt.timber||'#6d6654',vm=(b+d)/2;
 p.poly([P(c,b,base),P(c,d,base),P(c,vm,peak)],opt.gable||'#e3d3ad',tm,.85);
 p.line([P(c-1,b,base),P(c,vm,peak),P(c,d,base)],trim,2);
 p.poly([P(a-3,b-4,base),P(c+3,b-4,base),P(c+3,vm,peak+1),P(a-3,vm,peak+1)],light,tm,.85);
 p.poly([P(a-3,vm,peak+1),P(c+3,vm,peak+1),P(c+3,d+4,base),P(a-3,d+4,base)],tile,tm,.9);
 const M=(u,v)=>P(u,vm+(d+4-vm)*v,peak+1+(base-peak-1)*v);
 for(let i=1;i<=5;i++){let t=i/5;p.line([M(a-3,t),M(c+3,t)],shade,.73);}
 for(let u=a-1;u<c+3;u+=5.5){
  if(opt.seam){p.line([M(u,0),M(u,1)],light,.83);}
  else{for(let i=0;i<5;i++){const U=u+(i%2)*2.4;if(U<c+2)p.line([M(U,i/5+.019),M(U,(i+1)/5-.02)],shade,.55);}}
 }
 p.line([P(a-3,vm,peak+1),P(c+3,vm,peak+1)],light,2.15);
 p.line([P(a-3,d+4,base-.9),P(c+3,d+4,base-.9)],trim,1.6);
}
function chimney(p,P,u,v,z,h){
 slab(p,P,u,v,u+5.5,v+5.5,z,h,['#bfa78c','#a78975','#88796b','#686b58']);
 slab(p,P,u-.8,v-.8,u+6.3,v+6.3,z+h,2,['#a38c76','#997f6b','#847965']);
}
function brickMarks(p,P,w,d,h,n,seed){const r=rng(seed);for(let i=0;i<n;i++){let a=-w/2+r()*(w-8),z=2+r()*(h-7);p.line([P(a,d/2,z),P(a+2+r()*5,d/2,z)],'#bd9a81',.7);}}
function tree(p,x,y,h,type=0,seed=1){
 const r=rng(seed);p.oval(x+h*.13,y+1,h*.35,h*.096,'#a7aa82');
 const trunk='#6c7159', branch='#777a5d';
 p.path('M'+(x-h*.036)+' '+y+' Q'+(x+h*.009)+' '+(y-h*.20)+' '+(x-h*.026)+' '+(y-h*.57)+' L'+(x+h*.03)+' '+(y-h*.58)+' Q'+(x+h*.06)+' '+(y-h*.24)+' '+(x+h*.052)+' '+(y-.3)+'Z',trunk);
 if(type===3){ // river willow: drooping, needle-thin spray
  const colors=['#77936f','#8ea878','#b2bc82','#9bad73'];
  p.line([[x,y-h*.28],[x-h*.095,y-h*.58],[x-h*.03,y-h*.82]],branch,2);
  for(let i=0;i<22;i++){const dx=(r()-.5)*h*.65,yy=y-h*(.64+r()*.26),sx=x+dx,rx=h*(.08+r()*.06);
   p.oval(sx,yy,rx,rx*.85,colors[i%4]);for(let j=0;j<4;j++){const q=(r()-.5)*rx*1.5,k=(.13+r()*.23)*h;p.path('M'+(sx+q)+' '+yy+' q'+(-h*.05*dx/h)+' '+(k*.25)+' '+(q*.19)+' '+k,null,colors[(i+1)%4],.9);}}
 } else if(type===2){ // pencil cypress
  const width=h*.135;
  p.path(`M${x} ${y-h} Q${x-width*.35} ${y-h*.92} ${x-width} ${y-h*.48} Q${x-width*.77} ${y-h*.28} ${x+width*.3} ${y-h*.34} Q${x+width*1.17} ${y-h*.49} ${x} ${y-h}Z`,'#708976','#5d796a',.6);
  for(let i=0;i<12;i++){let ht=.40+r()*.45,dx=(1-ht)*h*.085;p.line([[x-dx,y-h*ht],[x+1,y-h*(ht+.03)]],'#9ba77a',.8);}
 } else{
  const shades=type===1?['#b39d6a','#cdb177','#d6bd88','#baa375']:['#779378','#8fa67e','#a8b58a','#8aa080'];
  const centers=[[-.15,.60,.18],[.13,.65,.18],[-.05,.79,.19],[.1,.81,.145],[-.22,.71,.11],[.05,.55,.17]];
  for(let i=0;i<centers.length;i++){
   const [dx,ht,rad]=centers[i],sx=x+dx*h,sy=y-ht*h,rr=h*rad;
   const pts=[];for(let j=0;j<20;j++){let q=j*Math.PI/10,r2=rr*(.95+.18*r());pts.push([sx+Math.cos(q)*r2,sy+Math.sin(q)*r2*.95]);}
   p.poly(pts,shades[(i===0?0:i===2?2:i%3)]);
   for(let j=0;j<8;j++){let ax=sx+(r()-.5)*rr*1.45,ay=sy+(r()-.5)*rr*1.2;p.line([[ax,ay],[ax+1.4,ay-1],[ax+2.8,ay-.9]],shades[(i+1)%4],.85);}
  }
  p.line([[x,y-h*.27],[x-.022*h,y-h*.5],[x-.105*h,y-h*.60]],branch,1.3);
  p.line([[x,y-h*.31],[x+.045*h,y-h*.45],[x+.12*h,y-h*.53]],branch,1.1);
 }
}
function shrub(p,x,y,s,seed=1,flowers=false){
 const r=rng(seed),base=['#7d9274','#91a07c','#a9af78'];
 for(let i=0;i<s*1.6;i++){
  let xx=x+(r()-.5)*s*1.8,yy=y+(r()-.5)*s*.35,hh=s*(.3+r()*.8);
  p.path(`M${xx} ${yy} q${-s*.3} ${-hh*.6} ${-s*.06} ${-hh} q${s*.3} ${hh*.65} ${s*.06} ${hh}Z`,base[i%3]);
  if(flowers&&i%3===0)p.oval(xx,yy-hh,s*.07,s*.07,i%2?'#d08672':'#edd4a5');
 }
}
// A home with a cook's kitchen, cedar door, crooked chimney and drying rail.
function drawHome(p,x,y,inhabited){
 const P=iso(x,y,1.02);const w=75,d=53,h=34;
 p.poly([P(-45,-34),P(48,-34),P(52,37),P(-49,37)],'#b6b98b');
 slab(p,P,-w/2,-d/2,w/2,d/2,0,h,['#dbc9a2','#e5d1a8','#cfb995','#7a7963']);
 for(let v=-22;v<23;v+=14)windowBox(p,P,'u',w/2,v,12,9,12,{shutters:true});
 windowBox(p,P,'v',d/2,-28,10,15,13,{shutters:true,warm:true});
 door(p,P,'v',d/2,2,14,24,{col:'#8c5844'});
 windowBox(p,P,'v',d/2,22,13,10,10);
 rail(p,P,'v',d/2,-w/2,w/2,3,'#c0ae89',3.2);
 slab(p,P,0,d/2,20,d/2+8,0,2,['#d4caa6','#c8bb9b','#b8ad8d']);
 for(let u=-32;u<36;u+=10)post(p,P,u,d/2+.5,29,4,'#a68c66',1.15);
 gable(p,P,-w/2,-d/2,w/2,d/2,h,h+21,{tile:'#ae6d55',shade:'#965e4d',light:'#c48362',trim:'#dfb187'});
 chimney(p,P,-18,-8,h+10,16);
 const D=iso(x+35,y+15,.92);
 slab(p,D,-10,-11,11,10,0,17,['#d9c59e','#cfb98d','#b1a684','#7a7963']);gable(p,D,-10,-11,11,10,17,23,{tile:'#698578',shade:'#526b62',light:'#859887'});
 // Little birdhouse, herb pots and a rain barrel give the doorstep a lived-in edge.
 for(const [u,v,hh,cl] of [[-29,31,4,'#b67754'],[19,32,5,'#ad745c'],[23,29,3.5,'#bd875f']]){
  const [sx,sy]=P(u,v);p.path(`M${sx-2.8} ${sy-hh} l5.6 0 -1 4.8 -3.5 0Z`,cl,'#88755b',.4);shrub(p,sx,sy-hh,3.4,Math.round(u+58),inhabited);}
 const B=P(-43,12);p.oval(B[0],B[1]-2,4.6,2.1,'#ac8b63','#7d7860');p.poly([[B[0]-4.6,B[1]-2],[B[0]-4.6,B[1]-11],[B[0]+4.6,B[1]-11],[B[0]+4.6,B[1]-2]],'#a78b65','#7b7960',.5);p.oval(B[0],B[1]-11,4.6,1.9,'#718b88','#77755f');
 // Washing line: catenary and fabrics hung at uneven intervals.
 const a=P(-42,24,19),b=P(-35,60,16);p.line([P(-42,24),a],'#8b8065',1.25);p.line([P(-35,60),b],'#8b8065',1.25);
 const A=[a[0],a[1]],B2=[b[0],b[1]];
 p.path(`M${A} Q${(A[0]+B2[0])/2} ${(A[1]+B2[1])/2+4} ${B2}`,null,'#87775e',.75);
 const cloth=['#f5deae','#9db9ad','#c78172','#ebd8ab'];for(let i=0;i<4;i++){let k=.08+i*.22,sx=A[0]+(B2[0]-A[0])*k,sy=A[1]+(B2[1]-A[1])*k+2*Math.sin(Math.PI*k);p.poly([[sx,sy],[sx-3.5,sy+1.7],[sx-3.5,sy+7+i%2],[sx-.1,sy+5.7]],cloth[i],'#ab9678',.4);}
}
function drawClinic(p,x,y,visits){
 const P=iso(x,y,1.02),w=83,d=52,h=38;
 p.poly([P(-46,-32),P(56,-32),P(52,39),P(-45,39)],'#c5c29b');
 slab(p,P,-w/2,-d/2,w/2,d/2,0,2,['#acac94','#a4a28a','#8e9787']);
 slab(p,P,-w/2,-d/2,w/2,d/2,2,h-2,['#dfd6b7','#ece1bd','#d1c7a9','#799080']);
 rail(p,P,'v',d/2,-w/2,w/2,4,'#9ba995',5);
 rail(p,P,'u',w/2,-d/2,d/2,4,'#8f9e89',5);
 for(const u of [-34,-14,19])windowBox(p,P,'v',d/2,u,12,14,15,{frame:'#5a776d',shutters:false});
 for(const v of [-21,2])windowBox(p,P,'u',w/2,v,12,16,15,{frame:'#5c7468'});
 door(p,P,'v',d/2,4,10,24,{col:'#79988b'});
 slab(p,P,0,26,18,32,0,2,['#c5c3a3','#b0b299','#a2ab97']);
 slab(p,P,0,26,18,35,0,1,['#c9c7a7','#b4b79b','#adb19c']);
 gable(p,P,-41,-26,41,26,38,50,{tile:'#74998b',shade:'#5c827b',light:'#a2b09a',seam:true,trim:'#b7bd9e',gable:'#ddd6b0'});
 // The sign is a sprig, not a red-cross emblem: a friendly local apothecary.
 const a=P(12,30,26);p.oval(a[0],a[1],7.6,7.6,'#e2ddbc','#637f74',1);
 p.line([[a[0]-1,a[1]+4],[a[0]+1,a[1]-3.9]],'#668376',1.15);
 p.path(`M${a[0]} ${a[1]} q-4 -.5 -4.1 -3.3 q3.5 -.1 4.1 3.3ZM${a[0]+.75} ${a[1]-1} q.1 -3.4 3.9 -3.6 q-.1 3.2 -3.9 3.6Z`,'#779580');
 // Tiny canopy of the bike shelter.
 const D=iso(x+41,y-1);slab(p,D,0,-8,16,3,0,12,['#d1bd94','#cebb90','#b2a47d','#8b8668']);gable(p,D,0,-8,16,3,12,16,{tile:'#8c9b7c',shade:'#768d75',light:'#aeb488'});
 bench(p,x-27,y+23,.78);
 if(visits)pot(p,x+6,y+22,4,1,true);
 bicycle(p,x+46,y+24,.78,'#698e8b');
}
function drawLibrary(p,x,y,visits){
 const P=iso(x,y,1),w=82,d=59,h=45;
 slab(p,P,-w/2-3,-d/2-2,w/2+3,d/2+2,0,3,['#b7b395','#a49f87','#999b85']);
 slab(p,P,-w/2,-d/2,w/2,d/2,3,h-3,['#cbac8a','#c88c74','#af7d6d','#776f60']);
 brickMarks(p,P,w,d,h,61,7847);
 rail(p,P,'v',d/2,-w/2,w/2,7,'#d4b08c',2);rail(p,P,'u',w/2,-d/2,d/2,7,'#bca98b',2);
 rail(p,P,'v',d/2,-w/2,w/2,40,'#dec6a5',3);rail(p,P,'u',w/2,-d/2,d/2,40,'#cab79c',2.8);
 for(const u of [-33,-13,18])windowBox(p,P,'v',d/2,u,15,14,20,{frame:'#695d55',trim:'#dbba95',warm:true});
 for(const v of [-22,1])windowBox(p,P,'u',w/2,v,14,16,21,{frame:'#695d55',trim:'#d8b995'});
 for(const u of [-40,-18,3,39])post(p,P,u,d/2+.1,3,37,'#d4a687',2.5);
 gable(p,P,-41,-29,41,29,45,65,{tile:'#566f73',shade:'#425f67',light:'#829294',trim:'#cbb89a',gable:'#cfb18e'});
 // A projecting entrance tower, reading-room dormer, and old copper spire.
 const T=iso(x+5,y+13,1);slab(p,T,-13,-12,13,12,0,61,['#cfb593','#daba94','#c3a287','#786e60']);
 rail(p,T,'v',12,-13,13,42,'#e5cfaa',3);rail(p,T,'u',13,-12,12,42,'#dbc5a1',3);
 door(p,T,'v',12,-7,15,24,{col:'#715c4d',trim:'#e2c9a2'});
 windowBox(p,T,'v',12,-6,30,12,9,{trim:'#e0c6a2',frame:'#847865'});
 // Clock facade is round in elevation, elliptical in projection.
 const a=T(0,12.7,51); p.oval(a[0],a[1],6,6.5,'#f1dcaf','#846e59',1);
 p.line([[a[0]-2.5,a[1]-.6],a,[a[0]+.4,a[1]-4]],'#6a6757',.9);
 slab(p,T,-15,-14,15,14,60,2.2,['#b5bea7','#b3aa89','#a19981','#827a69']);
 let tip=T(-1,0,90);p.poly([T(-15,-14,62),T(15,-14,62),tip], '#80938a','#64756f');p.poly([T(15,-14,62),T(15,14,62),tip],'#647f7a','#617570');p.poly([T(15,14,62),T(-15,14,62),tip],'#7f9b87','#687c73');
 p.line([tip,T(-1,0,98)],'#706b5f',.85);p.poly([T(-1,0,96),T(9,0,96),T(3,0,93),T(-1,0,93)],'#ae715a');
 for(let k=0;k<3;k++)slab(p,T,-11-k,13+k*2,11+k,16+k*2,0,3.2-k,['#dbccab','#c3b699','#bbb092']);
 const bx=x-39,by=y+20;
 const B=iso(bx,by,.75);slab(p,B,-6,-4,6,4,0,14,['#bda585','#b79c76','#a48e74','#796e5c']);
 windowBox(p,B,'v',4,-4,6,8,6,{frame:'#826c55',trim:'#bca782',glass:'#cfbb8a'});
 gable(p,B,-7,-5,7,5,14,18,{tile:'#77918a',shade:'#6b807a',light:'#9ba294'});
 if(visits)bookStack(p,bx+6,by+4,visits);
 pot(p,x+22,y+34,4.8,3,false);
}
function vegCrate(p,P,a,b,width=12,h=4.3,kind=0){
 slab(p,P,a,b,a+width,b+6,0,h,['#c5a272','#a78963','#927d63','#847760']);
 rail(p,P,'v',b+6,a,a+width,1.4,'#786b58',.8);
 const r=rng(390+Math.round(a*55+b*98));const colors=[['#cc8356','#e7b061'],['#7e9b70','#a0ad77'],['#c07867','#d29672'],['#e2c37e','#ead19a']][((kind%4)+4)%4];
 for(let i=0;i<12;i++){let f=a+1+r()*(width-2),g=b+.9+r()*4.6;p.oval(...P(f,g,h+.8),1.2,1.3,colors[i%2]);}
}
function shop(p,x,y,s,color,k){
 const P=iso(x,y,s),w=36,d=25,h=25;
 // Dim shelves in the back under the canvas, bins of produce toward the quay.
 for(const u of [-w/2,w/2])for(const v of [-d/2,d/2])post(p,P,u,v,0,h,'#86775b',1.75);
 slab(p,P,-w/2,-d/2,w/2,d/2,2,8,['#bb9d78','#ae8d69','#a08766','#7a725a']);
 for(let i=0;i<4;i++){let a=-w/2+1+i*8.8;slab(p,P,a,d/2-6,a+8,d/2,10,2,['#ceac77','#b99767','#aa8c64']);const r=rng(287+i*59+k*7);for(let j=0;j<6;j++){let cc=[['#b36d4c','#dd925d'],['#819966','#acb37d'],['#d2a75f','#d9c381'],['#b17564','#c48c73']][(i+k)%4][j%2];p.oval(...P(a+r()*7.9,d/2-r()*5,12.5),1.3,1.4,cc);}}
 const crest=33,edge=23,cream='#eee0b6',count=7;
 for(let i=0;i<count;i++){let a=-w/2-2+(w+4)*i/count,b=-w/2-2+(w+4)*(i+1)/count;let c=i%2?cream:color;
 p.poly([P(a,-d/2-2,edge+1),P(b,-d/2-2,edge+1),P(b,0,crest),P(a,0,crest)],i%2?'#dfd3ad':c,'#b9ab88',.34);
 p.poly([P(a,0,crest),P(b,0,crest),P(b,d/2+4,edge),P(a,d/2+4,edge)],c,'#b4a285',.34);
 let mid=(a+b)/2;p.poly([P(a,d/2+4,edge),P(b,d/2+4,edge),P(b,d/2+4,edge-2),P(mid,d/2+4,edge-3.4),P(a,d/2+4,edge-2)],c,'#9c8d72',.4);}
 p.line([P(-w/2-3,0,crest),P(w/2+3,0,crest)],'#9b8a6e',1);
 vegCrate(p,P,11,17,10,3,1+k);vegCrate(p,P,-15,17,8,3,2+k);
}
function drawMarket(p,x,y,visits){
 const P=iso(x,y,.98);
 p.poly([P(-57,-39),P(53,-39),P(65,25),P(49,39),P(-49,43),P(-62,12)],'#c3bb93');
 // Long stripes open the silhouette even when the artwork is thumb-sized.
 shop(p,x-32,y-14,.97,'#8aa595',1);
 shop(p,x+25,y-16,1.01,'#cb855e',0);
 shop(p,x-4,y+5,1.02,'#d7ad64',2);
 const D=iso(x+47,y+4,.9);
 vegCrate(p,D,-4,0,13,4,0);vegCrate(p,D,7,-7,13,4,3);vegCrate(p,D,10,3,11,3.7,visits?0:1);
 canopyCord(p,[x-66,y-27],[x+50,y-21],9);
 const A=iso(x-43,y+8);slab(p,A,-4,-2,4,2,0,9,['#bd9871','#d0b38b','#aa8c68','#8b775e']);
 p.line([A(-2,2,6),A(2,2,6)],'#efe0ba',.7);p.line([A(-2,2,4),A(1,2,4)],'#efe0ba',.7);
}
function glassHouse(p,x,y,s){
 const P=iso(x,y,s),w=34,d=20,h=14,peak=24;
 slab(p,P,-w/2,-d/2,w/2,d/2,0,2,['#c1b89a','#aba789','#aba789','#888b73']);
 slab(p,P,-w/2,-d/2,w/2,d/2,2,h-2,['#b5ccc1','#a6c3b4','#95b6a8','#738b7d']);
 gable(p,P,-w/2,-d/2,w/2,d/2,h,peak,{tile:'#b1ccc1',shade:'#94b4a7',light:'#d1d9bf',trim:'#d6d1ae',seam:true,gable:'#c0cdb4'});
 for(let u=-17;u<=17;u+=8.5)post(p,P,u,d/2+.4,2,12,'#d1ceb0',1.25);
 for(let v=-10;v<=10;v+=7)post(p,P,17,v,2,12,'#c4c6a6',1.1);
 rail(p,P,'v',10,-17,17,7,'#d0ceb3',.8);
 p.line([P(-10,10,3),P(-6,10,12)],'#cad6c3',1.3);p.line([P(6,10,3),P(10,10,13)],'#cad6c3',.8);
}
function gardenBed(p,P,a,b,w,d,kind,seed,bloom){
 slab(p,P,a,b,a+w,b+d,0,3.2,['#8f8567','#c09f75','#a58e6c','#8b8268']);
 const r=rng(seed),col=['#829a6c','#9fae75','#738c70','#a1a775'];
 for(let j=0;j<3;j++)for(let i=0;i<7;i++){
  let [x,y]=P(a+(i+.7)*w/7.8,b+(j+.6)*d/3.7,3.6);
  if(kind===0){p.line([[x,y],[x-1,y-4-r()*4]],'#7d8b60',.75);p.oval(x-1.3,y-3.3,1.8,1.3,'#94a674');if(bloom)p.oval(x-1.2,y-6,1.2,1.3,i%3===0?'#d59a73':'#c78271');}
  else if(kind===1){p.oval(x,y-1.6,2.5,1.75,col[(i+j)%4]);p.line([[x-.3,y-.5],[x+.4,y-3]],'#aeb78a',.7);}
  else{p.line([[x,y],[x-.8,y-4],[x-.2,y-5.1]],'#87985f',1.15);p.line([[x-.2,y-1],[x+1.4,y-3.5]],'#a7ac6f',1);}
 }
}
function drawGarden(p,x,y,visits){
 const P=iso(x,y,.98);
 p.poly([P(-55,-40),P(50,-40),P(56,36),P(-52,39)],'#a4af7e');
 // Back fence earlier than the vegetables, foreground pickets later.
 fence(p,P,'v',-35,-49,48,11);fence(p,P,'u',-48,-35,31,11);
 glassHouse(p,x-17,y-10,.97);
 for(const [a,b,w,d,k] of [[4,-29,38,10,0],[4,-12,38,12,1],[-36,13,34,11,2],[5,5,38,11,0],[4,22,34,9,2]])gardenBed(p,P,a,b,w,d,k,a*14+b*43,!!visits);
 fence(p,P,'u',50,-34,29,7.8);fence(p,P,'v',34,16,50,7.8);fence(p,P,'v',34,-49,-23,7.8);
 const A=P(-39,1);p.oval(A[0],A[1],6,2.2,'#929578');p.poly([[A[0]-5,A[1]],[A[0]-6,A[1]-9],[A[0]+6,A[1]-9],[A[0]+5,A[1]]],'#9b8669','#797c67',.6);p.oval(A[0],A[1]-9,6,2.1,'#86a6a3','#7b8776',.7);
 const B=P(-11,23);p.line([[B[0],B[1]+2],[B[0]+3,B[1]-13]],'#9b8764',1.5);p.path(`M${B[0]} ${B[1]+1}l-3 -1q-1 4 1.5 5q3 -.3 3 -4Z`,'#7c8877');
 shrub(p,x+28,y+23,5.8,87,!!visits);
}
function fence(p,P,side,pos,min,max,h){
 const f=(a,z)=>side==='v'?P(a,pos,z):P(pos,a,z);
 for(const hh of [h*.34,h*.74])p.line([f(min,hh),f(max,hh)],'#ac9b74',1.4);
 for(let a=min;a<=max;a+=6.7)p.line([f(a,0),f(a,h)],'#b9aa81',1.85);
}
function pot(p,x,y,h,seed,flowers){
 p.path(`M${x-h*.55} ${y-h} h${h*1.1} l${-h*.2} ${h} h${-h*.68}Z`,'#b48663','#8e7c60',.55);shrub(p,x,y-h,h*.95,seed,flowers);
}
function bench(p,x,y,sc=1){
 const P=iso(x,y,sc);for(const u of [-8,8])for(const v of [-2.7,2.7])post(p,P,u,v,0,4,'#777a68',1.3);
 slab(p,P,-11,-2.7,11,2.7,4,1.2,['#ba9c72','#a68965','#887d61','#7f7962']);
 for(const u of [-8,8])post(p,P,u,-3.3,4,6,'#7d7d69',1.1);rail(p,P,'v',-3.3,-10,10,8.4,'#b2966e',2.2);
}
function bicycle(p,x,y,s=1,col='#a77159'){
 const ox=x,oy=y;const a=(a,b)=>[ox+a*s,oy+b*s];
 p.oval(...a(-5,0),3.5*s,3.5*s,null,'#6f7567',.85);p.oval(...a(5,1),3.5*s,3.5*s,null,'#6f7567',.85);
 p.line([a(-5,0),a(-1.6,-3.8),a(1,.5),a(-5,0),a(1,.5),a(3.1,-4.6),a(-1.6,-3.8)],col,1.1);p.line([a(5,1),a(2.9,-5.6),a(4.5,-6.1)],'#65746a',1);
 p.line([a(-1.6,-3.8),a(-2,-5.5),a(-3,-5.7)],'#6e705f',1.1);
}
function bookStack(p,x,y,n){let s=iso(x,y,.8);for(let i=0;i<Math.min(n+1,4);i++){let off=i%2*.8;slab(p,s,-3+off,-2,3+off,2,i*1.05,1.05,[i%2?'#ba7961':'#7e9d92','#e4cf9f','#9a9678']);}}
function canopyCord(p,a,b,sag=5){
 const c=[(a[0]+b[0])/2,(a[1]+b[1])/2+sag*2];
 p.path(`M${a}Q${c} ${b}`,null,'#8c8268',.8);
 const color=['#c37d64','#d7b779','#89a592','#dfcc9d'];
 for(let i=1;i<11;i++){
 let t=i/11,x=(1-t)*(1-t)*a[0]+2*(1-t)*t*c[0]+t*t*b[0],y=(1-t)*(1-t)*a[1]+2*(1-t)*t*c[1]+t*t*b[1];
 p.poly([[x-2.6,y],[x+2.6,y+.2],[x+.9,y+4.5+(i%3)]],color[i%4]);}
}
// Cubic-free islands and sloping banks stay legible on a small field map.
const NORTH_BANK='M-160 300 C-60 310 31 366 109 385 S247 455 349 449 C430 447 444 421 523 419 C603 418 624 441 697 460 C801 492 839 477 920 456 S1056 435 1160 454';
const SOUTH_BANK='M-160 370 C-53 389 20 420 83 448 S241 513 339 515 C434 522 472 484 535 486 C612 483 633 512 701 535 C801 568 867 551 939 531 S1060 511 1160 520';
const RIVER=NORTH_BANK+' L1160 520 C1060 511 1012 508 939 531 S801 568 701 535 C633 512 612 483 535 486 C472 484 434 522 339 515 C241 513 146 476 83 448 S-53 389 -160 370Z';
function sky(p,state){
 const {ctx,turn}=p,pal=COLORS[turn],rain=state.weather==='rain';ctx.save();
 const grad=ctx.createLinearGradient(0,-45,0,153);
 grad.addColorStop(0,rain&&turn!==3?mix(pal.sky0,'#a6b4b7',.45):pal.sky0);grad.addColorStop(.77,pal.sky1);grad.addColorStop(1,pal.sky2);ctx.fillStyle=grad;ctx.fillRect(-1200,-900,3400,1090);
 if(turn===3){
  const rr=rng(3726);ctx.fillStyle='#ddd4bb';for(let i=0;i<85;i++){const x=-40+rr()*1100,y=rr()*95,rad=.38+rr()*.61;ctx.globalAlpha=rain?.25:.42+rr()*.52;ctx.beginPath();ctx.arc(x,y,rad,0,7);ctx.fill();}
  ctx.globalAlpha=.85;ctx.fillStyle='#e6d7ad';ctx.beginPath();ctx.arc(821,38,12,0,6.3);ctx.fill();ctx.globalAlpha=1;
 } else if(!rain){
  const [sx,sy,rr]=[[173,54,20],[793,33,16],[866,68,23]][turn],g=ctx.createRadialGradient(sx,sy,rr*.88,sx,sy,rr*4);
  g.addColorStop(0,'#ffdf9b66');g.addColorStop(1,'#ffdf9b00');ctx.fillStyle=g;ctx.fillRect(sx-rr*4,sy-rr*4,rr*8,rr*8);
  ctx.fillStyle=turn===2?'#f3c18a':'#f4e0b3';ctx.beginPath();ctx.arc(sx,sy,rr,0,Math.PI*2);ctx.fill();
 }
 // Light hangs inside a thin band of haze, not in front of the rooftops.
 const rr=rng(321);for(let i=0;i<(rain?27:15);i++){
  const x=rr()*1130-65,y=rr()*81+5,w=20+rr()*99;
  ctx.fillStyle=turn===3?'#adaba51b':(rain?'#c3c7b473':'#f8e8c44f');
  ctx.beginPath();ctx.moveTo(x,y);
  ctx.bezierCurveTo(x+w*.13,y-1,x+w*.17,y-6,x+w*.24,y-5);ctx.bezierCurveTo(x+w*.39,y-9,x+w*.45,y-4,x+w*.56,y-4);
  ctx.bezierCurveTo(x+w*.68,y-8,x+w*.8,y-4,x+w*.86,y-1);ctx.quadraticCurveTo(x+w,y-1,x+w,y+1);ctx.quadraticCurveTo(x+w*.32,y+4,x,y+1);ctx.fill();
 }
 function range(d,fill){ctx.fillStyle=fill;ctx.fill(new Path2D(d));}
 range('M-500 112L-110 82 Q-45 66 43 76T186 75Q247 74 288 57T379 65Q443 87 486 80T573 77Q639 87 676 73T777 68Q870 81 911 71T1030 67Q1100 69 1500 91V188H-500Z',pal.far);
 range('M-500 132L-65 109Q13 103 75 81Q103 71 134 80T174 90Q217 92 254 102Q293 107 348 88T424 85Q477 100 520 97Q601 105 660 97T749 82Q777 83 825 93T929 94Q983 78 1071 94L1500 115V190H-500Z',pal.mid);
 range('M-500 141L-110 117Q-20 105 68 112Q127 116 189 110Q211 104 263 111T339 117Q376 117 442 109T540 118Q588 122 664 113T773 108Q810 108 864 117T1000 108L1500 128V169H-500Z',pal.near);
 // A distant settlement is details at half the contrast of the actual village.
 const villages=[[10,110,1],[117,111,2],[367,112,3],[521,117,4],[809,108,5],[964,111,6]];
 for(let [xx,yy,ss] of villages){const vr=rng(884+ss);for(let i=0;i<9;i++){
  let xx1=xx+vr()*63,yy1=yy+vr()*5,w=4+vr()*5,h=2+vr()*3;
  ctx.fillStyle=mix(pal.near,pal.sky1,.45);ctx.fillRect(xx1,yy1-h,w,h);
  ctx.fillStyle=mix(pal.near,pal.sky1,.14);ctx.beginPath();ctx.moveTo(xx1-1,yy1-h);
  ctx.lineTo(xx1+w*.5,yy1-h-2.5);ctx.lineTo(xx1+w+1,yy1-h);ctx.fill();
 }}
 ctx.restore();
}
function terrain(p,state){
 const {ctx,turn}=p,pal=COLORS[turn],rr=rng(29087);
 const terrainMask=new Path2D('M-1200 151Q-150 121 38 129T217 130Q315 116 405 127Q516 139 634 127T800 126Q927 135 1076 119L2200 150V1400H-1200Z');
 let grad=ctx.createLinearGradient(0,121,0,570);grad.addColorStop(0,mix(pal.ground,pal.sky2,.45));grad.addColorStop(.48,pal.ground);grad.addColorStop(1,pal.shore);
 ctx.fillStyle=grad;ctx.fill(terrainMask);ctx.save();ctx.clip(terrainMask);
 // Hedged fields high above the inhabited strip.
 const fields=['M-120 186L45 136L154 132L12 190Z','M41 184L164 134L299 133L163 170Z','M520 160L660 129L704 129L593 153Z','M748 163L862 132L1030 128L1020 168Z','M853 192L940 161L1150 163L1160 210Z'];
 for(let i=0;i<fields.length;i++){ctx.fillStyle=mix(pal.ground,pal.near,.12+(i%3)*.06);ctx.fill(new Path2D(fields[i]));}
 ctx.strokeStyle=mix(pal.ground,pal.near,.25);ctx.lineWidth=.68;for(let i=0;i<60;i++){let x=rr()*1100-50,y=131+rr()*44;let w=5+rr()*29;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+w,y-1.5);ctx.stroke();}
 // Soft contour strokes keep the ground pictorial, never a flat digital colour.
 for(let i=0;i<1250;i++){let x=-120+rr()*1240,y=rr()*550+122,dx=1+rr()*8;ctx.strokeStyle=rr()<.55?mix(pal.ground,pal.near,.13):mix(pal.ground,pal.light,.21);ctx.lineWidth=.55+rr()*.4;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y-dx*.17);ctx.stroke();}
 for(let i=0;i<42;i++){let x=rr()*1180-85,y=128+rr()*15;let hh=4+rr()*8;let cc=mix(pal.near,pal.ground,.39);ctx.fillStyle=cc;ctx.beginPath();ctx.moveTo(x-hh*.35,y);ctx.quadraticCurveTo(x-1,y-hh-2,x+1,y-hh);ctx.quadraticCurveTo(x+hh*.3,y-hh*.3,x+hh*.35,y);ctx.fill();}
 ctx.restore();
 const path=(d,w)=>{ctx.strokeStyle=mix(pal.ground,pal.pen,.17);ctx.lineWidth=w+2.5;ctx.stroke(new Path2D(d));ctx.strokeStyle=mix(pal.light,pal.shore,.34);ctx.lineWidth=w;ctx.stroke(new Path2D(d));};
 // Footpaths share one plaza, but each takes a slightly different line to it.
 path('M-170 287C-54 303 38 342 121 322S196 278 248 274C304 268 364 305 440 300S552 249 617 253C695 256 770 308 874 301S993 286 1143 287',19);
 p.path('M342 129Q351 161 370 189L379 194Q357 161 345 129Z',mix(pal.light,pal.shore,.46));
 path('M374 193Q380 202 391 210C416 231 464 245 481 272S481 307 458 324C432 347 420 372 450 394S529 408 573 429',14);
 path('M180 272Q186 282 211 282',7);path('M433 234Q454 247 477 248',7);path('M716 279Q736 289 757 289',7);
 path('M65 369C133 384 243 373 275 362S384 347 421 345',13);
 path('M402 376C443 386 494 359 544 360S652 407 708 420S833 448 925 430Q1055 400 1170 423',14);
 path('M574 427Q610 402 622 380Q642 354 690 349Q747 343 772 309',12);
 path('M491 513Q486 555 428 574T332 647',14);
 // Cobbles/dry grass as sparse horizontal brush marks; they never compete with labels.
 for(const [sx,sy,n] of [[427,301,28],[329,362,18],[568,421,20],[495,399,12],[706,300,10],[477,535,15]]){
  for(let i=0;i<n;i++){const x=sx+(rr()-.5)*28,y=sy+(rr()-.5)*8;p.line([[x,y],[x+1.7+rr()*2,y-.2]],'#baa98a',.77);}}
}
function river(p,state){
 const {ctx,turn}=p,pal=COLORS[turn],riverPath=new Path2D(RIVER),rr=rng(20117);
 ctx.save();ctx.clip(riverPath);const grad=ctx.createLinearGradient(0,392,0,530);
 grad.addColorStop(0,pal.water0);grad.addColorStop(1,pal.water1);ctx.fillStyle=grad;ctx.fillRect(-400,257,1800,480);
 for(let i=0;i<1450;i++){let x=rr()*1350-150,y=285+rr()*280,w=1.8+rr()*16;
 ctx.strokeStyle=i%5===0?mix(pal.water0,pal.near,.2):mix(pal.water1,pal.light,.16+rr()*.28);ctx.lineWidth=.45+rr()*.55;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+w*.38,y-.65,x+w,y-.75);ctx.stroke();}
 // Little interrupted reflected stripes on the river edge, as if block-printed.
 ctx.lineWidth=5;ctx.strokeStyle=mix(pal.water0,pal.near,.20);ctx.stroke(new Path2D(NORTH_BANK));ctx.restore();
 ctx.strokeStyle=mix(pal.water0,pal.pen,.39);ctx.lineWidth=2;ctx.stroke(new Path2D(NORTH_BANK));
 ctx.strokeStyle=mix(pal.light,pal.shore,.37);ctx.lineWidth=1.7;ctx.stroke(new Path2D(SOUTH_BANK));
}
function pier(p,x,y,s){
 const P=iso(x,y,s);
 for(const u of [-5,6])for(const v of [-1,21])post(p,P,u,v,-2,4.4,'#867d64',1.8);
 slab(p,P,-5,-4,6,24,1.8,1.8,['#caad7d','#ae926b','#948567','#83795f']);
 for(let v=-2;v<25;v+=3.6)p.line([P(-5,v,3.7),P(6,v,3.7)],'#9b896b',.73);
}
function boatshed(p,x,y,s=1){
 const P=iso(x,y,s);
 slab(p,P,-17,-10,17,10,1,18,['#b09d78','#b29d78','#9d8f70','#817e67']);
 for(let u=-14;u<16;u+=4)post(p,P,u,10,1,18,'#a18e6f',.75);
 door(p,P,'v',10,-8,9,14,{col:'#73877b',trim:'#b3a27e'});
 gable(p,P,-17,-10,17,10,19,28,{tile:'#89978a',shade:'#718679',light:'#a1ab93',seam:true,trim:'#c2b192'});
}
function bridge(p,state){
 const ax=489,ay=510,bx=581,by=424,width=26;
 const center=(t,height=0,across=0)=>[ax+(bx-ax)*t+across,ay+(by-ay)*t+across*.23-height];
 const rise=t=>5+8*Math.sin(Math.PI*t);
 function section(t,side=1,top=true){return center(t,top?rise(t):4.2*Math.sin(Math.PI*t)-2.7+8.5*Math.abs(Math.sin(3*Math.PI*t)),side*width/2);}
 // Three stone barrel arches; negative space under each one is actual river.
 for(const side of [-1,1]){
  let pts=[];for(let j=0;j<=60;j++)pts.push(section(j/60,side));
  for(let j=60;j>=0;j--)pts.push(section(j/60,side,false));
  p.poly(pts,side===1?'#aeaa91':'#999e8c','#7f8c7e',.8);
 }
 const deck=[];for(let j=0;j<=50;j++)deck.push(section(j/50,-1));for(let j=50;j>=0;j--)deck.push(section(j/50,1));
 p.poly(deck,'#d6c9a6','#8f9681',.7);
 for(let i=1;i<25;i++){const t=i/25;p.line([section(t,-1),section(t,1)],i%3?'#c1b799':'#b3ac93',.62);}
 for(const side of [-1,1]){
  let foot=[],cornice=[];for(let j=0;j<=45;j++){
   let t=j/45,v=side*width/2;foot.push(center(t,rise(t)+.7,v));cornice.push(center(t,rise(t)+3.3,v));}
  p.poly([...foot,...cornice.reverse()],'#bcb99f','#939c86',.6);
  for(let i=0;i<=7;i++){
   let t=i/7,sideX=side*width/2,pt=center(t,rise(t)+3,sideX);let ht=(i===0||i===7?8:4.5);
   p.poly([[pt[0]-1.8,pt[1]-.1],[pt[0]-1.7,pt[1]-ht],[pt[0]+1.4,pt[1]-ht-.2],[pt[0]+1.7,pt[1]-.7]],'#c6c2a6','#89957f',.65);
  }
 }
 const curve=[];for(let j=0;j<=66;j++){let a=section(j/66,1,false);curve.push([a[0],a[1]-.75]);}
 p.line(curve,'#d2c5a4',1.55);
 for(let i=1;i<=21;i++){let t=i/22,aa=section(t,1,false);p.line([[aa[0],aa[1]-1],[aa[0]-.5,aa[1]-2.6]],'#979982',.52);}
 if(state.flags?.includes('handcart'))cart(p,575,425,.83,true);
}
function cart(p,x,y,s,loaded=false){
 const P=iso(x,y,s);for(const u of [-6,6]){const a=P(u,0);p.oval(a[0],a[1]-1,2.3*s,3.3*s,'#a48a67','#6d7565',.85);}
 slab(p,P,-7,-3,7,3,2.5,2.1,['#c0a071','#a49068','#967e63','#827b61']);
 p.line([P(6,2,3),P(14,2,5)],'#917d61',1.2);p.line([P(6,-2,3),P(14,-2,5)],'#917d61',1.2);
 if(loaded){slab(p,P,-4,-2,2,2,4.6,3.5,['#d3be94','#bdab88','#b5a07e']);p.line([P(-1,2.1,4.6),P(-1,2.1,8.3)],'#986c83',1.2);}
}
function table(p,x,y,s=1,flags=[],late=false){
 const P=iso(x,y,s),big=flags.includes('table_out'),w=big?37:26,d=12;
 for(const u of [1-w/2,w/2-1])for(const v of [-d/2+.8,d/2-.8])post(p,P,u,v,0,6.6,'#8a795d',1.3);
 slab(p,P,-w/2,-d/2,w/2,d/2,6.6,1.2,['#c29c71','#ac8c65','#968267','#857961']);
 if(!big)p.line([P(0,-6,7.9),P(0,6,7.9)],'#a38666',1);
 if(flags.includes('blue_bowls')||late)for(let k=0;k<4;k++){
   let [sx,sy]=P(-w/2+4+k*(w-8)/3,k%2?3:-3,8);p.oval(sx,sy,2.2,1.08,'#e9dcbc',flags.includes('blue_bowls')?'#70969c':'#a29a80',.72);
 }
 const xs=[-w*.34,0,w*.34];for(let i=0;i<xs.length;i++)for(let j of [-1,1]){const Q=iso(...P(xs[i],j*11),s*.7);for(let u of [-2.7,2.7])post(p,Q,u,0,0,4,'#8f7f65',1);slab(p,Q,-3,-2.7,3,2.7,4,1,['#b59c72','#a18965','#968369']);}
 if(flags.includes('garden_chives')||late){const [sx,sy]=P(0,0,8);p.oval(sx,sy,3.3,1.4,'#d1c499');for(let i=0;i<5;i++)p.line([[sx-2+i*.8,sy],[sx-.8+i*.8,sy-1.4]],'#7b966e',.55);}
}
function boat(p,x,y,s=1,shade=false){
 // Hull tapers to two sharp ends and sits comfortably inside a quiet eddy.
 let P=(u,v)=>[x+u*s,y+v*s];
 p.path(`M${P(-15,-2)}Q${P(-8,4.8)} ${P(7,4.4)}Q${P(14,4.3)} ${P(18,-.8)}Q${P(2,-5.1)} ${P(-15,-2)}Z`,shade?'#7d887a':'#ad8d67','#777c68',.8);
 p.path(`M${P(-15,-2)}Q${P(0,-9.4)} ${P(18,-.8)}Q${P(10,1.8)} ${P(-15,-2)}Z`,'#b39c78','#817f66',.67);
 p.line([P(-4,-4),P(-4,.4)],'#8c826a',1.4);p.line([P(5,-3.8),P(5,.9)],'#8c826a',1.4);
 p.line([P(4,-5.6),P(10,3.6)],'#b89d73',1.15);
}
function lamp(p,x,y,h,lit){
 p.oval(x+2,y+.6,3.7,1.1,'#a5aa86');
 p.line([[x,y],[x+.3,y-h+3],[x+1.5,y-h+1.5],[x+5.3,y-h+1.3]],'#778174',1.55);
 p.path(`M${x+2.4} ${y-h+3.6}l1.9 -2.6 2.7 2.6 -1 3.7 -2 0Z`,lit?'#f1bc76':'#dfd4a4','#808273',.65);
 if(lit){
 const a=x+4.7,b=y-h+4.5,g=p.ctx.createRadialGradient(a,b,.6,a,b,h*.65);
 g.addColorStop(0,'#ffce8088');g.addColorStop(.23,'#ffbf6955');g.addColorStop(1,'#ffbf6900');p.ctx.fillStyle=g;p.ctx.fillRect(a-h,b-h,h*2,h*2);
 p.ctx.fillStyle='#ffe4a1';p.ctx.fillRect(a-.85,b-1.2,1.7,2.2);}
}
function cattails(p,x,y,s,seed=1){
 const r=rng(seed);
 for(let i=0;i<10;i++){let dx=(r()-.5)*s*2,dy=r()*s*.27,hh=s*(.65+r()*1.4),slant=(r()-.5)*s*.38,sx=x+dx,sy=y+dy;
 p.path(`M${sx} ${sy} q${slant*1.5} ${-hh*.62} ${slant} ${-hh}`,null,i%2?'#8d976e':'#a1a87b',.8);
 if(i%4===0)p.line([[sx+slant,sy-hh],[sx+slant*1.03,sy-hh-s*.23]],'#9f8c68',1.5);}
}
function riverStones(p,x,y,s,seed){
 const r=rng(seed);for(let i=0;i<6;i++){let dx=(r()-.5)*22*s,dy=(r()-.5)*6*s,w=(1.3+r()*3)*s; p.oval(x+dx,y+dy,w,w*.42,i%2?'#b8baa0':'#a6ae99','#93a48e',.44);}
}
function cottage(p,x,y,s,seed){
 const P=iso(x,y,s),r=rng(seed),w=23+r()*12,d=17+r()*10,h=14+r()*5;
 slab(p,P,-w/2,-d/2,w/2,d/2,0,h,['#d5c6a4','#dbcaab','#c0b899','#989b81']);
 windowBox(p,P,'v',d/2,-w/2+4.5,6,6.5,6,{frame:'#8d9783',trim:'#cfbd99',dark:true});
 door(p,P,'v',d/2,3,6.5,11,{col:'#929d86',trim:'#c9b995'});
 gable(p,P,-w/2,-d/2,w/2,d/2,h,h+9+r()*4,{tile:seed%3?'#929e8c':'#b29279',shade:seed%3?'#829582':'#a18470',light:'#a8b09a',trim:'#c3bba0',gable:'#d0bf9f'});
}
function clothAwning(p,x,y,sz,seed){
 const r=rng(seed);const P=iso(x,y,sz);let w=23,h=16;
 for(let u of [-w/2,w/2])for(let v of [-5,6])post(p,P,u,v,0,h+(v<0?2:0),'#9c8a6c',1.1);
 p.poly([P(-w/2,-5,h+2),P(w/2,-5,h+2),P(w/2,7,h-1),P(-w/2,7,h-1)],'#d7c49a','#ac9978',.65);
 for(let j=0;j<4;j++){let a=-w/2+1+r()*20;p.line([P(a,-5,h+2),P(a,6,h-1)],'#c6ad85',.7);}
}
function groundShadow(p,x,y,w,d,turn){
 const offset=[[-11,7],[-4,4],[14,6],[1,2]][turn];
 p.ctx.save();p.ctx.globalAlpha=turn===3?.15:.22;
 p.ctx.fillStyle=COLORS[turn].pen;const P=iso(x+offset[0],y+offset[1]);
 p.poly([P(-w/2-2,-d/2),P(w/2+7,-d/2),P(w/2+7,d/2+6),P(-w/2,d/2+6)],COLORS[turn].pen);p.ctx.restore();
}
function noodleCounter(p,x,y){
 const P=iso(x,y,.9);slab(p,P,-13,-4,13,4,0,8,['#bb9771','#b2916b','#a88967','#8e8068']);
 p.poly([P(-13,-4,8.1),P(13,-4,8.1),P(13,4,8.1),P(-13,4,8.1)],'#e2d6ae');
 for(let i=0;i<5;i++){const [sx,sy]=P(-9+i*4,i%2?1:-1,9.4);p.oval(sx,sy,1.75,1.18,'#ebdfc2','#7b9ca1',.6);}
}
function addNeigh(scene,p,state){
 const {flags,locations,day,turn}=state,lit=turn>1,add=(y,draw)=>scene.push({y,draw});
 const trees=[
 [-17,199,39,0],[16,205,47,2],[79,211,50,0],[120,189,26,1],[177,166,31,2],[244,174,35,2],[257,179,35,0],
 [317,197,51,0],[346,201,42,2],[363,180,33,0],[404,164,28,2],[511,160,39,0],[556,177,39,0],[596,193,49,1],
 [619,207,53,2],[636,199,32,2],[663,174,32,0],[798,173,40,0],[829,191,44,2],[850,204,52,1],[945,199,35,0],
 [1009,187,35,1],[1054,217,49,0],[92,255,61,0],[133,246,47,2],[50,288,52,0],[-7,278,61,1],
 [268,281,39,2],[292,270,42,1],[523,259,39,2],[619,285,40,0],[827,295,45,2],[888,286,54,0],[976,286,56,0],
 [1022,334,60,3],[929,338,48,0],[-4,348,68,3],[64,350,49,0],[134,360,50,3],[179,340,46,0],
 [233,383,37,2],[418,375,32,2],[619,361,45,0],[853,390,46,0],[886,401,40,2],[998,427,68,3],
 [82,386,26,1],[213,411,33,3],[405,435,40,3],[612,430,26,2],[809,468,45,3],[920,449,49,3],
 [39,497,54,0],[81,530,64,3],[128,546,54,2],[234,560,44,1],[277,573,43,3],[367,547,38,2],
 [608,562,42,3],[747,573,62,3],[829,595,62,0],[981,581,45,2],[1021,556,68,0]];
 trees.forEach(([x,y,h,k],i)=>add(y,()=>tree(p,x,y,h,k,186+i*13)));
 for(const [x,y,sc,seed] of [[29,177,.68,22],[104,164,.67,41],[148,162,.65,51],[278,158,.72,59],[397,151,.57,90],[574,157,.59,81],[678,161,.71,5],[877,178,.76,11],[911,180,.72,20],[1020,192,.82,211],[59,242,.85,31],[867,240,.76,289],[982,257,.85,711]])
  add(y,()=>cottage(p,x,y,sc,seed));
 const hedge=(x,y,w,seed)=>{for(let j=0;j<w;j+=8){const dx=x+j,dy=y+Math.sin(j*.09)*1.3;add(dy,()=>shrub(p,dx,dy,5.8,seed+j));}};
 hedge(250,245,34,88);hedge(565,243,41,91);hedge(774,219,41,93);hedge(366,278,38,15);hedge(879,362,66,37);
 // A few dry stone/garden walls create outdoor rooms next to each destination.
 for(const [x,y,u,v,l] of [[237,268,-10,4,24],[520,231,-4,-6,22],[795,269,-8,4,36],[900,365,-5,0,29]]){
  add(y,()=>{const P=iso(x,y);slab(p,P,u,v,u+l,v+3,0,4.2,['#c7c4a3','#b8b89b','#aab295','#969d82']);for(let j=0;j<l;j+=5){p.line([P(u+j,v+3.1,2.2),P(u+j+.3,v+3.1,4.1)],'#a1a78b',.5);}});
 }
 const landmarks=[
 ['home',75,53,drawHome],['clinic',83,52,drawClinic],['library',82,59,drawLibrary],['market',96,60,drawMarket],['garden',102,77,drawGarden]];
 landmarks.forEach(([id,w,d,fn])=>{let {x,y}=PLACES[id];add(y-1,()=>groundShadow(p,x,y,w,d,turn));add(y,()=>fn(p,x,y,locations[id]||0));});
 // Small details echo choices rather than measuring performance. The alternative
 // to lending the big table is *two* little tables, never an empty/vacant spot.
 if(day>1||flags.includes('table_out')||flags.includes('blue_bowls'))add(419,()=>table(p,548,417,.97,flags,day===3));
 if(day===3)add(416,()=>{canopyCord(p,[505,393],[557,385],9);p.line([[505,393],[505,411]],'#8a8064',1.25);p.line([[557,385],[557,410]],'#8a8064',1.25);});
 if(flags.includes('quiet_corner'))add(419,()=>bench(p,651,418,.77));
 if(flags.includes('picture_route')||flags.includes('folded_map'))add(304,()=>signpost(p,448,302,.85));
 if(flags.includes('dry_noodles'))add(251,()=>{const P=iso(481,251,.8);slab(p,P,-3,-2,3,2,0,4,['#dbbc92','#b37e5f','#ae866b']);});
 if(flags.includes('garden_chives'))add(416,()=>{const P=iso(653,416,.7);vegCrate(p,P,0,0,9,3,1);});
 add(391,()=>noodleCounter(p,351,390));add(397,()=>bench(p,371,395,.77));
 add(298,()=>signpost(p,169,298,.8));add(311,()=>bench(p,813,310,.85));
 for(const [x,y,h] of [[245,279,21],[473,249,20],[744,297,22],[365,392,20],[661,412,17],[583,425,21],[490,509,20],[410,311,19],[875,431,18]])add(y,()=>lamp(p,x,y,h,lit));
 add(413,()=>pier(p,172,419,.9));add(404,()=>boatshed(p,155,405,.85));
 add(452,()=>pier(p,914,454,1));add(444,()=>boatshed(p,935,442,.85));
 add(549,()=>clothAwning(p,167,548,.91,92));add(548,()=>cart(p,195,548,.94,true));add(535,()=>bench(p,349,534,.93));add(574,()=>bench(p,699,573,1));
 add(491,()=>bridge(p,state));add(430,()=>boat(p,174,435,.9));add(476,()=>boat(p,901,475,.82,true));
 for(const [x,y,s] of [[43,386,5],[80,397,5],[265,446,5],[319,450,3.8],[627,437,5],[690,464,4],[862,471,4],[1002,457,6],[42,432,4],[146,483,5],[304,518,5],[405,516,3.8],[595,501,5],[819,556,6],[945,536,5]]){
  add(y,()=>{cattails(p,x,y,s,Math.round(x+y));riverStones(p,x+s,y,s*.18,Math.round(x));});
 }
}
function signpost(p,x,y,s=1){p.line([[x,y],[x,y-13*s]],'#8b7e62',1.6*s);p.poly([[x-4*s,y-12*s],[x+5*s,y-12*s],[x+8*s,y-10*s],[x+5*s,y-8.7*s],[x-4*s,y-8.7*s]],'#d4b785','#8d866a',.55);}
function mainScene(ctx,state){
 const p=pen(ctx,state.turn);ctx.lineCap='round';ctx.lineJoin='round';
 sky(p,state);terrain(p,state);river(p,state);
 let scene=[];addNeigh(scene,p,state);scene.sort((a,b)=>a.y-b.y);for(let e of scene)e.draw();
}
// The relief drawing above is the registered master map. Four original painted
// plates, made from that geometry, retain the same paths/architecture as the
// hours pass. Only one decoding promise per plate is shared by mounted maps.
// With images blocked or offline-before-install, the relief drawing still plays.
const PLATE_NAMES=['dawn','day','dusk','night'],plates=new Map();
function requestPlate(turn){
 const previous=plates.get(turn);if(previous)return previous;
 const image=new Image();image.decoding='async';const record={image:null,promise:null};let finish;
 record.promise=new Promise(resolve=>{finish=resolve;});plates.set(turn,record);
 image.onload=()=>{record.image=image;finish(image);};image.onerror=()=>{finish(null);};
 image.src=new URL('./assets/world-river'+PLATE_NAMES[turn]+'.webp',import.meta.url).href;
 return record;
}
function paintedExtras(ctx,state){
 const p=pen(ctx,state.turn),flags=state.flags,has=(f)=>flags.includes(f),supper=state.day>1||has('table_out')||has('blue_bowls'),
  here=[532,388],late=state.day===3&&state.turn>=2;
 const sun=(x,y,rx,ry,al=.25)=>{ctx.save();ctx.globalAlpha=al;ctx.fillStyle='#273834';ctx.beginPath();ctx.ellipse(x,y,rx,ry,-.17,0,Math.PI*2);ctx.fill();ctx.restore();};
 if(supper){
  sun(here[0]+2,here[1]+2,22,6,.25);
  table(p,...here,1.28,flags,late);
  if(has('wash_rota')||has('fold_tables')){
   const P=iso(...here,1.28);const a=P(3,0,8.55),b=P(5.6,0,8.55),c=P(5.6,2.7,8.55),d=P(3,2.7,8.55);
   p.poly([a,b,c,d],'#eddbc0','#9c9474',.34);
  }
  if(late){for(const x of [here[0]-7,here[0]+8]){const y=here[1]-12;
   const g=ctx.createRadialGradient(x,y,.7,x,y,12);g.addColorStop(0,'#ffd4859c');g.addColorStop(1,'#ffb85d00');ctx.fillStyle=g;ctx.fillRect(x-12,y-12,24,24);
   p.line([[x,y+3],[x,y+.6]],'#efd4a1',.95);ctx.fillStyle='#ffedb8';ctx.beginPath();ctx.ellipse(x,y,.6,1.25,0,0,7);ctx.fill();
  }}
 }
 if(has('quiet_corner')||has('bench_angle')){sun(643,417,5,1.5,.22);bench(p,641,415,.70);}
 if(has('handcart')||has('books_home')){sun(598,402,9,2,.22);cart(p,595,402,.94,true);if(has('books_home'))bookStack(p,595,399,2);}
 if(has('picture_route')||has('folded_map')||has('map_at_turn')){signpost(p,472,291,.8);const p1=iso(472,291,.7);p.poly([p1(-2,0,9),p1(3,0,9),p1(3,0,12),p1(-2,0,12)],'#ede0b9');}
 if(has('dry_noodles')||has('jars_ready')||has('jars_delivered')){const P=iso(439,250,.74);
  for(let i=0;i<2;i++){const [x,y]=P(i*3,0,0);p.oval(x,y-.6,1.7,.6,'#887b64');p.poly([[x-1.45,y-.6],[x-1.45,y-3.1],[x+1.45,y-3.1],[x+1.45,y-.6]],'#c4a47b','#8d8573',.37);p.oval(x,y-3.1,1.48,.55,'#cb7f5a');}}
 if(has('garden_chives')||has('chives_pocket')){const P=iso(651,417,.62);vegCrate(p,P,0,0,8,3,1);}
 if(has('blue_bowls')||has('bowl_marks')){const P=iso(353,388,.63);slab(p,P,-5,-2,3,1,0,4,['#c0a477','#a9916e','#8d7f62']);
  for(let k=0;k<3;k++){const [x,y]=P(-3+k*2.4,0,4.5);p.oval(x,y,1.2,.59,'#e3d6b1','#65929a',.44);}}
 if(has('low_lamp')||has('quiet_lantern')){const x=572,y=388;p.path(`M${x-2} ${y-1}l1 -2 3 .5 .8 2 -2 .4Z`,'#d7b78a','#907f66',.5);}
 if(has('sunset_sketch')||has('sister_solo')){const P=iso(234,284,.65);
  p.line([P(-3,0),P(0,-1,10),P(3,0)],'#806c51',.85);p.poly([P(-3,0,3),P(3,0,3),P(3,-1,8),P(-3,-1,8)],'#e7d6ae','#a99373',.36);
 }
 if(state.weather==='rain'){
  ctx.save();
  const g=ctx.createLinearGradient(0,0,0,550);
  g.addColorStop(0,state.turn===3?'#53617448':'#939cae54');g.addColorStop(.5,state.turn===3?'#40576b2b':'#6b828d23');g.addColorStop(1,'#72848819');ctx.fillStyle=g;ctx.fillRect(-250,-100,1500,800);
  for(const [x,y,w] of [[303,281,8],[448,297,11],[503,367,6],[582,400,5],[630,414,10],[900,305,6],[164,306,6],[741,300,5],[458,515,5]]){
   ctx.globalAlpha=.28;p.oval(x,y,w,1.5,'#c6d7d0');ctx.globalAlpha=.37;p.line([[x-w*.45,y+.1],[x+w*.7,y-.4]],'#e8ead9',.63);}
  ctx.restore();
 }
}
const WATER_TOP=[[0,355],[95,388],[195,419],[290,442],[402,441],[468,428],[527,422],[598,434],[680,456],[756,467],[810,470],[893,461],[960,454],[1000,447]];
const WATER_BOTTOM=[[0,425],[70,474],[143,497],[232,505],[324,506],[394,511],[466,507],[526,506],[600,508],[685,530],[776,542],[870,534],[942,522],[1000,529]];
function coastY(a,x){for(let i=1;i<a.length;i++)if(x<=a[i][0]){let u=(x-a[i-1][0])/(a[i][0]-a[i-1][0]);return a[i-1][1]+(a[i][1]-a[i-1][1])*u;}return a[a.length-1][1];}
function touchWater(x,y){return x>=0&&x<=1000&&y>coastY(WATER_TOP,x)+3&&y<coastY(WATER_BOTTOM,x)-3;}
function wetMarks(ctx,t,turn){
 const pal=COLORS[turn],r=rng(5741);ctx.save();
 for(let i=0;i<26;i++){
  const x=r()*994+3,yy=coastY(WATER_TOP,x),y=yy+4+(coastY(WATER_BOTTOM,x)-yy-8)*r();
  if(x>431&&x<596&&Math.abs((x-462)*-.87+516-y)<25)continue;
  let xx=x+1.3*Math.sin(t*.2+i),width=2.6+Math.sin(t*.37+i*.72)*1.4;
  ctx.globalAlpha=.17+.18*(1+Math.sin(t*.56+i))*.5;ctx.lineWidth=.65;ctx.strokeStyle=turn>=2?'#fed3a4':pal.light;
  ctx.beginPath();ctx.moveTo(xx-width,y);ctx.quadraticCurveTo(xx,y+.55,xx+width,y-.1);ctx.stroke();
 }ctx.restore();
}
function waterEcho(ctx,point,age,reduced){
 const x=point.x,y=point.y;if(age<0||age>2.15)return;
 ctx.save();const pale=point.turn<2?'#f7efe1':'#f2d9a2';ctx.lineCap='round';
 for(let i=0;i<3;i++){
  let u=reduced?.54:(age-i*.18)/1.70;if(u<=0||u>=1)continue;let k=1-(1-u)**2,w=(2+12*k)*(1-.13*i),h=w*.31;
  ctx.globalAlpha=(1-u)**1.2*(.82-i*.12);ctx.lineWidth=.85-i*.12;ctx.strokeStyle=pale;
  ctx.beginPath();ctx.ellipse(x,y,w,h,-.06,Math.PI*.08,Math.PI*.87);ctx.stroke();
  ctx.beginPath();ctx.ellipse(x,y,w,h,-.06,Math.PI*1.09,Math.PI*1.79);ctx.stroke();
 }
 ctx.restore();
}

// Ambient lives follow authored paths, not a random motion simulation. Segments
// stop at actual benches, shopfronts and the bridge approaches.
const WALKS=[
 [[142,317],[165,304],[193,292],[222,294],[254,288]],
 [[268,283],[301,281],[339,287],[389,296],[428,299],[460,295]],
 [[430,245],[454,249],[474,260],[483,276],[477,289]],
 [[493,275],[528,265],[558,257],[580,254]],
 [[262,370],[287,379],[318,389],[351,395],[378,396]],
 [[442,377],[474,373],[504,367],[525,365],[550,365]],
 [[583,388],[599,401],[627,415],[666,425],[699,429]],
 [[466,509],[484,476],[513,444],[547,423],[574,410]],
 [[375,561],[395,553],[421,541],[443,522]],
 [[684,274],[711,283],[746,296],[773,300],[805,305]]
];
const PEOPLE=[
 ['#ac745d','#6f8273','#b59872'],['#688a88','#5f706b','#d2ae80'],['#bb935b','#746b62','#b78b67'],['#929b72','#6e7968','#c7aa82'],
 ['#a78084','#737e74','#b98f70'],['#7a8c9d','#6f7162','#c2a77b'],['#c3a780','#837665','#af8c68'],['#ac7f64','#718174','#cba77f'],
 ['#97a5a3','#7b7c70','#c5a883'],['#b3a172','#827c69','#c1a47b']
];
function routePos(points,phase){
 // Smooth turnarounds with a moment of stillness at either end.
 const u=phase%2,raw=u<=1?u:2-u,frac=Math.max(0,Math.min(1,(raw-.08)/.83)),
 running=frac>0&&frac<1;let lengths=[],all=0;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],l=Math.hypot(a[0]-b[0],a[1]-b[1]);all+=l;lengths.push(l);}
 let seek=all*frac;for(let i=0;i<lengths.length;i++){
  if(seek<=lengths[i]||i===lengths.length-1){const f=seek/lengths[i],a=points[i],b=points[i+1];return {x:a[0]+(b[0]-a[0])*f,y:a[1]+(b[1]-a[1])*f,dir:Math.sign(b[0]-a[0])*(u<=1?1:-1),running};}
  seek-=lengths[i];
 }return {x:points[0][0],y:points[0][1],dir:1,running:false};
}
function person(p,x,y,sc,col,dir,stride,style=0,rain=false){
 const U=(dx,dy)=>[x+dx*sc,y+dy*sc],s=sc;
 p.ctx.save();p.ctx.globalAlpha=.27;p.ctx.fillStyle='#293532';p.ctx.beginPath();p.ctx.ellipse(x+s*.8,y+.25*s,3*s,1.05*s,0,0,7);p.ctx.fill();p.ctx.restore();
 p.line([U(-.8,-3.7),U(-.75-stride*1.1,0)],col[1],1.25*s);
 p.line([U(.5,-3.6),U(.8+stride*.95,-.2)],col[1],1.25*s);
 const bob=Math.abs(stride)*.24;
 p.path(`M${U(-.85,-8.3+bob)}Q${U(-2.15,-7.4+bob)} ${U(-1.7,-5)}L${U(-2.05,-3.3)}Q${U(-.3,-2.65)} ${U(1.75,-3.4)}L${U(1.2,-7.3+bob)}Q${U(.8,-8.3+bob)} ${U(-.85,-8.3+bob)}Z`,col[0],null);
 p.line([U(dir*.4,-7+bob),U(dir*(1.45+stride*.55),-4.9+bob)],col[2],.75*s);
 p.oval(...U(dir*.1,-9.1+bob),1.55*s,1.85*s,col[2]);p.path(`M${U(-1.5,-9.4+bob)}Q${U(-1.4,-12+bob)} ${U(.4,-11+bob)}Q${U(2,-10.9+bob)} ${U(1.5,-9.6+bob)}L${U(.2,-10+bob)}Z`,'#6d675b');
 if(style%4===0){p.oval(...U(0,-10.55+bob),2.45*s,.64*s,'#c5ab77');p.oval(...U(-.3,-11.08+bob),1.38*s,.92*s,'#c3a774');}
 if(style%4===2){const [sx,sy]=U(-1.8*dir,-4.7);p.poly([[sx-1.1*s,sy],[sx+.9*s,sy],[sx+1.2*s,sy+2.4*s],[sx-1.55*s,sy+2.4*s]],'#c1a67b','#8c856c',.4);}
 if(rain){p.line([U(2,-4),U(1.5,-13.5)],'#8a806d',.6*s);p.path(`M${U(-3.5,-12.1)}Q${U(-1,-17.5)} ${U(2,-16.1)}Q${U(5,-15.7)} ${U(6,-12.5)}Q${U(4,-13.5)} ${U(2.8,-12.7)}Q${U(1.3,-13.8)} ${U(0,-12.55)}Q${U(-1.6,-13.25)} ${U(-3.5,-12.1)}Z`,style%2?'#b39271':'#91a8a4','#7f8b7d',.5);}
}
function birds(p,t,turn){
 if(turn===3)return;for(let i=0;i<4;i++){
  let x=634+i*9+Math.sin(t*.07+i*.2)*13,y=65+(i%2)*4+Math.sin(t*.11+i)*2,wing=Math.sin(t*2.1+i)*1.05;
  p.path(`M${x-3.05} ${y-1.4-wing}q2.3 -.1 3.1 1.6q1.4 -2.3 3.4 -1.95`,null,'#929c91',.78);
 }
}
function reflections(p,t,turn){
 const ctx=p.ctx,pal=COLORS[turn];ctx.save();ctx.clip(new Path2D(RIVER));
 for(let i=0;i<22;i++){const baseX=(i*97+62)%1000,baseY=381+(i*43)%128,xx=baseX+Math.sin(t*.3+i)*3;
 ctx.globalAlpha=.19+.19*(.5+.5*Math.sin(t*.7+i));let w=4.5+5*(.5+.5*Math.sin(t*.51+i*3));ctx.beginPath();ctx.moveTo(xx,baseY);ctx.quadraticCurveTo(xx+w*.45,baseY+.75,xx+w,baseY-.13);ctx.strokeStyle=pal.light;ctx.lineWidth=.9;ctx.stroke();}
 if(turn>=2){for(const [x,y] of [[583,431],[490,492],[875,465]])for(let i=0;i<6;i++){let w=(5.5-i*.7)*(1+.22*Math.sin(t*1.8+i));ctx.strokeStyle='#e5ba7b';ctx.globalAlpha=.38-i*.031;ctx.lineWidth=1.25-i*.11;ctx.beginPath();ctx.moveTo(x-w*.5+Math.sin(i*7+t)*1.6,y+i*2);ctx.lineTo(x+w*.5,y+i*2);ctx.stroke();}}
 ctx.restore();
}
function smoke(p,t,turn){
 const ctx=p.ctx;ctx.save();for(const [sx,sy,sz] of [[209,190,.72],[344,348,.48]]){
  for(let i=0;i<5;i++){let f=(t*.13+i/5)%1,rx=(.7+f*2.5)*sz,xx=sx+(Math.sin(f*4+t*.1)*2.5+4*f)*sz;
   ctx.globalAlpha=(1-f)*.33;ctx.fillStyle=turn===3?'#c0b8a6':'#f7eee0';ctx.beginPath();ctx.ellipse(xx,sy-f*17*sz,rx,rx*.8,0,0,7);ctx.fill();}}
 ctx.restore();
}
function cat(p,x,y,dir,walk){
 const u=(dx,dy)=>[x+dx*dir,y+dy],col='#706f61';p.oval(...u(0,-2),2.65,1.35,col);
 p.oval(...u(2.4,-3.1),1.35,1.3,col);p.poly([u(1.3,-3.9),u(1.5,-5.1),u(2.4,-4.15),u(3.25,-5),u(3.5,-3.8)],col);
 p.line([u(-2.1,-2.1),u(-3.9,-2.6),u(-4.4,-4)],col,.9);
 p.line([u(-1.4,-1.45),u(-1.3-walk*.6,0)],col,.74);p.line([u(1,-1.5),u(1.6+walk*.5,.05)],col,.74);
}
function ambient(ctx,state,t,motion=true,painted=false){
 const p=pen(ctx,state.turn),{turn,weather,flags,day}=state,rain=weather==='rain',rr=rng(8490);
 if(painted)wetMarks(ctx,t,turn);else reflections(p,t,turn);birds(p,t,turn);smoke(p,t,turn);
 let count=[6,9,7,3][turn];const order=[];
 for(let i=0;i<count;i++){
  const index=(i+turn)%10,phase=(t*(.017+i*.0017)+.22+i*.389)%2,pt=routePos(WALKS[index],phase);
  const stride=pt.running&&motion?Math.sin(t*(5.2+i*.11)+i*.9):0;
  order.push({y:pt.y,f:()=>person(p,pt.x,pt.y,pt.y<300?1.04:1.16,PEOPLE[index],pt.dir,stride,index,rain)});
 }
 if(day===3&&turn>=2){for(let i=0;i<4;i++){const y=(painted?386:419)+(i%2)*6,x=(painted?515:533)+i*8;order.push({y,f:()=>person(p,x,y,1.03,PEOPLE[(i+2)%10],i%2?1:-1,0,i,false)});}}
 const cp=routePos([[176,304],[190,295],[203,292]],(t*.046+1.1)%2);order.push({y:cp.y,f:()=>cat(p,cp.x,cp.y,cp.dir,Math.sin(t*4.5))});
 order.sort((a,b)=>a.y-b.y);order.forEach(o=>o.f());
 if(turn===3&&!rain){for(let i=0;i<12;i++){
 let x=(i<7?677:380)+rr()*46+Math.sin(t*.36+i)*2,y=(i<7?386:435)+rr()*15+Math.cos(t*.4+i)*1.1,alpha=.16+.45*(1+Math.sin(t*1.2+i*6))*.5;ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle='#edda92';ctx.beginPath();ctx.arc(x,y,.65+rr()*.49,0,6.3);ctx.fill();ctx.restore();}}
 if(rain){
 ctx.save();for(let i=0;i<48;i++){
 const xx=-110+rr()*1220,yy=rr()*610,speed=23+rr()*18,y=96+((yy+t*speed)%510),x=xx-(y%80)*.06;
 ctx.beginPath();ctx.strokeStyle=turn===3?'#d5dfd066':'#eef4e076';ctx.lineWidth=.55;ctx.moveTo(x,y);ctx.lineTo(x-1.2,y+4+i%3);ctx.stroke();}
 ctx.restore();
 }
}
function normalState(raw={}){const r=raw||{};return {day:Math.max(1,Math.min(3,Math.floor(+r.day||1))),turn:Math.max(0,Math.min(3,Math.floor(+r.turn||0))),weather:['clear','breeze','rain'].includes(r.weather)?r.weather:'clear',flags:Array.isArray(r.flags)?r.flags.filter(x=>typeof x==='string'):[],locations:r.locations&&typeof r.locations==='object'?r.locations:{},selected:KEYS.includes(r.selected)?r.selected:null};}
function mountCSS(){
 if(document.querySelector('link[data-world-ink]'))return;
 const el=document.createElement('link');el.rel='stylesheet';el.href=new URL('./world.css',import.meta.url).href;el.dataset.worldInk='';document.head.append(el);
}
const SHORT={home:'家',clinic:'诊所',library:'借阅室',market:'面摊',garden:'菜圃',bridge:'石桥'};
const LONG={home:'家',clinic:'小镇诊所',library:'街角借阅室',market:'菜市面摊',garden:'河边菜圃',bridge:'旧石桥'};
const ACCENTS={home:'#ab6d53',clinic:'#53827c',library:'#9c7955',market:'#b47648',garden:'#6b8559',bridge:'#6e8090'};
/**
 * Mount one responsive scene. Mounts are independent; the host owns size and
 * the player's progress, while this module owns only presentation.
 */
export function mountWorld(container,opts={}){
 if(!container?.appendChild)throw new TypeError('mountWorld requires a container');
 mountCSS();const onSelect=typeof opts.onSelect==='function'?opts.onSelect:()=>{},interactive=opts.interactive!==false;
 const root=document.createElement('div'),stage=document.createElement('div'),land=document.createElement('canvas'),air=document.createElement('canvas');
 root.className='world-atlas';stage.className='world-stage';land.className='world-land';air.className='world-air';
 land.setAttribute('aria-hidden','true');air.setAttribute('aria-hidden','true');stage.append(land,air);root.append(stage);container.append(root);
 if(!interactive)root.setAttribute('aria-hidden','true');
 const bg=land.getContext('2d',{alpha:false}),fx=air.getContext('2d');
 if(!bg||!fx){root.remove();throw new Error('Canvas 2D unavailable');}
 let state=normalState(),selected=null,lastKey='',geom=null,lastArt=null,painted=false,echoes=[],echoTimer=0,dead=false,timer=0,raf=0,seen=true,alive=true,lastT=0,clockBase=performance.now();
 const med=matchMedia('(prefers-reduced-motion: reduce)'),pins=new Map();
 const color=()=>COLORS[state.turn];
 function chosen(id){if(!dead&&interactive&&KEYS.includes(id))onSelect(id);}
 if(interactive){
  const nav=document.createElement('div');nav.className='world-pins';nav.setAttribute('role','group');nav.setAttribute('aria-label','地图地点');stage.append(nav);
  for(const id of KEYS){const button=document.createElement('button');button.type='button';button.className='world-map-pin';button.dataset.place=id;button.style.setProperty('--pin-accent',ACCENTS[id]);
   button.setAttribute('aria-label','前往'+LONG[id]);button.setAttribute('aria-pressed','false');
   const flag=document.createElement('span'),dot=document.createElement('i'),txt=document.createElement('b');flag.className='world-pin-paper';dot.setAttribute('aria-hidden','true');txt.textContent=SHORT[id];flag.append(dot,txt);button.append(flag);
   button.addEventListener('click',e=>{e.stopPropagation();chosen(id);});
   button.addEventListener('keydown',e=>{const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),dy=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');if(!dx&&!dy)return;const a=PLACES[id];let next=null,best=Infinity;
    for(const k of KEYS){if(k===id)continue;const b=PLACES[k],vx=b.lx-a.lx,vy=b.ly-a.ly,dot=vx*dx+vy*dy,dist=Math.hypot(vx,vy);if(dot<=0)continue;const rank=dist*(2-dot/dist)**2;if(rank<best){best=rank;next=k;}}
    if(next){e.preventDefault();pins.get(next)?.focus({preventScroll:true});}
   });
   nav.append(button);pins.set(id,button);
  }
 }
 function layout(){
  if(dead)return;const w=root.clientWidth,h=root.clientHeight;if(!w||!h){geom=null;stop();return;}
  const dpr=Math.min(2,Math.max(1,window.devicePixelRatio||1));
  const ratio=w/h;
  // Keep the atlas full bleed while always retaining all six destinations.
  // A modest vertical projection adjustment avoids huge letterboxes on phones;
  // the picture's landmark cores never fall outside even the 320px view.
  const safeW=Math.min(1000,Math.max(744,600*ratio)),safeH=Math.min(600,Math.max(466,1000/ratio)),
   sx=w/safeW,sy=h/safeH,cx=ratio<1.66?491:500,cy=299,x=w/2-cx*sx,y=h/2-cy*sy;
  const newGeom={w,h,dpr,sx,sy,x:Math.min(0,Math.max(w-1000*sx,x)),y:Math.min(0,Math.max(h-600*sy,y))};
  if(geom&&['w','h','dpr','sx','sy','x','y'].every(k=>geom[k]===newGeom[k]))return;
  geom=newGeom;for(const el of [land,air]){el.width=Math.max(1,Math.round(w*dpr));el.height=Math.max(1,Math.round(h*dpr));}
  setPins();
  paintStill();paintAir(lastT);applyFocus();start();
 }
 function setPins(){if(!geom)return;const g=geom;
  for(const [id,b] of pins){const d=PLACES[id],xy=painted?({home:[196,292],clinic:[469,259],library:[739,299],market:[337,397],garden:[714,426],bridge:[517,481]}[id]):[d.lx,d.ly];
   const half=Math.max(22,b.offsetWidth/2);b.style.left=Math.max(half,Math.min(g.w-half,g.x+xy[0]*g.sx))+'px';b.style.top=Math.max(22,Math.min(g.h-22,g.y+xy[1]*g.sy))+'px';}
 }
 function transform(ctx){const g=geom;ctx.setTransform(g.dpr*g.sx,0,0,g.dpr*g.sy,g.dpr*g.x,g.dpr*g.y);}
 function paintStill(){if(!geom||dead)return;
  bg.setTransform(1,0,0,1,0,0);bg.globalAlpha=1;bg.fillStyle=color().ground;bg.fillRect(0,0,land.width,land.height);transform(bg);const found=plates.get(state.turn)?.image;if(found)lastArt=found;const art=lastArt;let changed=painted!==!!art;painted=!!art;
  if(art){bg.drawImage(art,0,0,SIZE.w,SIZE.h);paintedExtras(bg,state);}else mainScene(bg,state);
  if(changed)setPins();
 }
 function paintAir(t){if(!geom||dead)return;fx.setTransform(1,0,0,1,0,0);fx.clearRect(0,0,air.width,air.height);transform(fx);ambient(fx,state,t,!med.matches,painted);const now=performance.now()/1000;echoes=echoes.filter(x=>now-x.at<2.15);for(const e of echoes)waterEcho(fx,e,now-e.at,med.matches);}
 function stop(){clearTimeout(timer);cancelAnimationFrame(raf);timer=0;raf=0;}
 const canRun=()=>!dead&&geom&&alive&&seen&&!document.hidden&&!med.matches;
 function start(){if(!canRun()||timer||raf)return;const delay=state.turn===3?90:73;
  timer=window.setTimeout(()=>{timer=0;if(!canRun())return;raf=requestAnimationFrame((now)=>{raf=0;if(!canRun())return;lastT=Math.max(0,(now-clockBase)/1000);paintAir(lastT);start();});},delay);
 }
 function applyFocus(){for(const [id,b] of pins)b.setAttribute('aria-pressed',String(id===selected));
  if(!geom)return;const g=geom,z=selected&&!med.matches?1.025:1,q=PLACES[selected];stage.style.transformOrigin=q?(g.x+q.x*g.sx)+'px '+(g.y+q.y*g.sy)+'px':'50% 50%';stage.style.transform='scale('+z+')';
 }
 function focus(id){selected=KEYS.includes(id)?id:null;applyFocus();}
 function scenePoint(ev){
  if(!interactive||!geom)return null;const rect=stage.getBoundingClientRect();let px=(ev.clientX-rect.left)*geom.w/rect.width,py=(ev.clientY-rect.top)*geom.h/rect.height;
  return {x:(px-geom.x)/geom.sx,y:(py-geom.y)/geom.sy};
 }
 function hit(ev){const pt=scenePoint(ev);if(!pt)return null;const {x,y}=pt;let match=null,score=1;
  for(const id of KEYS){const a=PLACES[id];const oy=id==='bridge'?-12:id==='garden'?-8:id==='market'?-13:-25;
   let v;
   if(painted&&id==='bridge')v=(segmentDistance(x,y,[462,510],[578,406])/19)**2;
   else {const xy=painted?({home:[202,241],clinic:[470,213],library:[739,229],market:[340,354],garden:[709,373]}[id]):null;v=((x-(xy?xy[0]:a.x))/a.rx)**2+((y-(xy?xy[1]:a.y+oy))/a.ry)**2;}if(v<score){score=v;match=id;}}
  return match;
 }
 let press=null;
 function down(e){if(e.button!==0)return;press={x:e.clientX,y:e.clientY};}
 function click(e){if(e.target!==land&&e.target!==air&&e.target!==stage&&e.target!==root)return;
  if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>12){press=null;return;}press=null;const id=hit(e);if(id){chosen(id);return;}
  const pt=scenePoint(e);if(pt&&touchWater(pt.x,pt.y)){echoes.push({...pt,at:performance.now()/1000-.035,turn:state.turn});if(echoes.length>4)echoes=echoes.slice(-4);paintAir(lastT);
   if(med.matches){clearTimeout(echoTimer);echoTimer=setTimeout(()=>{echoes=[];paintAir(lastT);},620);}
  }
 }
 function hover(e){if(e.pointerType==='mouse'&&interactive)land.style.cursor=hit(e)?'pointer':'default';}
 if(interactive){stage.addEventListener('pointerdown',down);stage.addEventListener('click',click);land.addEventListener('pointermove',hover);}
 function draw(next={}){const ns=normalState(next);const key=JSON.stringify([ns.turn,ns.day,ns.weather,ns.flags,KEYS.map(k=>ns.locations[k]||0)]);
  state=ns;root.dataset.phase=String(state.turn);const thisTurn=ns.turn;const record=requestPlate(thisTurn);
  if(key!==lastKey&&!record.image)record.promise.then(ready=>{if(ready&&!dead&&state.turn===thisTurn){paintStill();paintAir(lastT);}});
  root.dataset.weather=state.weather;
  if(key!==lastKey){lastKey=key;paintStill();paintAir(lastT);}
  if(next&&Object.hasOwn(next,'selected'))focus(next.selected);
  layout();start();
 }
 const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(layout):null;ro?.observe(container);if(!ro)window.addEventListener('resize',layout);
 const io=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(es=>{seen=es.some(e=>e.isIntersecting);if(seen)start();else stop();}):null;io?.observe(root);
 const onVis=()=>document.hidden?stop():start(),onMotion=()=>{stop();applyFocus();paintAir(lastT);start();};
 document.addEventListener('visibilitychange',onVis);med.addEventListener?.('change',onMotion);
 draw({});
 return {draw,focus,setActive(value){alive=!!value;if(alive)start();else stop();},destroy(){
  if(dead)return;dead=true;stop();clearTimeout(echoTimer);ro?.disconnect();io?.disconnect();if(!ro)window.removeEventListener('resize',layout);
  document.removeEventListener('visibilitychange',onVis);med.removeEventListener?.('change',onMotion);root.remove();pins.clear();
 }};
}
