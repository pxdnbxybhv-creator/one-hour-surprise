/** Optional field-recording soundscape and synthesized fallback. No music or external requests. */
export function createAmbience() {
  let ac = null, bus = null, layers = [], timer = null, enabled = false, dead = false;
  let session = 0, scene = {day:1,turn:0,weather:''}, loading=false, controller=null, birdBuffer=null;
  const natural=Object.create(null);
  const FIELD_FILES={river:'sound-river.mp3',rain:'sound-rain.mp3',night:'sound-night.mp3',bird:'sound-bird.mp3'};
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  const rng=(a,b)=>a+Math.random()*(b-a);
  const hide=()=>{ if(document.hidden) {clearTimeout(timer);timer=null; if(ac?.state==='running') ac.suspend().catch(()=>{});} };
  const show=()=>{if(!document.hidden&&enabled&&!dead&&ac){ac.resume().catch(()=>{}); schedule();}};
  const visibility=()=>{document.hidden?hide():show()};
  if(typeof document!=='undefined')document.addEventListener('visibilitychange',visibility);
  function makeNoise(seconds=5,kind='pink') {
    const rate=ac.sampleRate, n=Math.floor(rate*seconds), buffer=ac.createBuffer(1,n,rate), data=buffer.getChannelData(0);
    let a=0,b=0,c=0, brown=0;
    for(let i=0;i<n;i++) {
      const white=Math.random()*2-1;
      a=.99886*a+white*.0555179;b=.99332*b+white*.0750759;c=.969*c+white*.1538520;
      brown=clamp(brown+white*.025,-1,1)*.998;
      let v=kind==='brown'?brown:kind==='white'?white:(a+b+c+white*.19)*.32;
      // gentle zero-to-zero seams hide the looping boundary.
      const e=Math.min(1,i/(rate*.045),(n-1-i)/(rate*.045));
      data[i]=v*Math.max(0,e);
    }
    return buffer;
  }
  function layer(kind,filterType,hz,q=0.4) {
    const s=ac.createBufferSource();s.buffer=makeNoise(kind==='white'?7:11,kind);s.loop=true;
    const f=ac.createBiquadFilter();f.type=filterType;f.frequency.value=hz;f.Q.value=q;
    const g=ac.createGain();g.gain.value=0;s.connect(f);f.connect(g);g.connect(bus);s.start(ac.currentTime+rng(0,.08),rng(0,2));
    return {s,f,g};
  }
  function initialize() {
    if(ac||!Ctx||dead)return !!ac;
    try {
      ac=new Ctx({latencyHint:'playback'});bus=ac.createGain();bus.gain.value=0;
      const compressor=ac.createDynamicsCompressor();compressor.threshold.value=-21;compressor.knee.value=21;compressor.ratio.value=3;
      bus.connect(compressor);compressor.connect(ac.destination);
      layers=[layer('pink','bandpass',560,.55),layer('brown','lowpass',290,.6),layer('white','bandpass',1700,.7),layer('pink','bandpass',4550,1.1)];
      return true;
    }catch(e){ac=null;layers=[];return false;}
  }
  // Rebuild the loop so its final 500ms blends into the first 500ms; no hard click.
  function smoothLoop(buffer) {
    const n=buffer.length, k=Math.min(Math.floor(buffer.sampleRate*.50),Math.floor(n/6));
    if(k<1)return buffer;
    const out=ac.createBuffer(buffer.numberOfChannels,n-k,buffer.sampleRate);
    for(let ch=0;ch<out.numberOfChannels;ch++){
      const src=buffer.getChannelData(ch), dst=out.getChannelData(ch);
      dst.set(src.subarray(k,n-k));
      for(let j=0;j<k;j++){const t=(j+1)/k;dst[n-2*k+j]=src[n-k+j]*(1-t)+src[j]*t;}
    }
    return out;
  }
  function mountSample(key,buffer){
    if(!ac||dead)return;
    if(key==='bird'){birdBuffer=buffer;return;}
    const source=ac.createBufferSource(), gain=ac.createGain();source.buffer=smoothLoop(buffer);source.loop=true;
    gain.gain.value=0;source.connect(gain);gain.connect(bus);source.start(ac.currentTime,rng(0,source.buffer.duration*.65));
    natural[key]={source,gain};mix();
  }
  function loadField(){
    if(loading||!ac||dead)return;loading=true;controller=new AbortController();const context=ac;
    Promise.allSettled(Object.entries(FIELD_FILES).map(async([key,file])=>{
      const url=new URL('./assets/'+file,import.meta.url);
      const res=await fetch(url,{signal:controller.signal});if(!res.ok)throw Error('field recording unavailable');
      const buffer=await context.decodeAudioData(await res.arrayBuffer());
      if(!dead&&context===ac)mountSample(key,buffer);
    })).catch(()=>{});
  }
  function birdcall(){
    if(!birdBuffer||!ac||!enabled||dead||ac.state!=='running')return false;
    try{
      const s=ac.createBufferSource(),g=ac.createGain(),t=ac.currentTime,dur=Math.min(birdBuffer.duration,rng(2.2,4.4));
      s.buffer=birdBuffer;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(rng(.13,.17),t+.18);g.gain.setTargetAtTime(0,t+Math.max(.3,dur-.36),.09);
      s.connect(g);g.connect(bus);s.start(t,rng(0,Math.max(.001,birdBuffer.duration-dur)),dur);s.onended=()=>{s.disconnect();g.disconnect()};return true;
    }catch{return false;}
  }
  function level(node,target,tau=.25){if(ac&&node){const t=ac.currentTime;node.cancelScheduledValues(t);node.setTargetAtTime(target,t,tau);}}
  function mix() {
    if(!ac||!layers.length)return;
    const turn=clamp(Number(scene.turn)||0,0,3), night=turn===3, rain=/雨|rain|drizzle|storm/i.test(String(scene.weather||''));
    level(layers[0].g.gain,enabled&&!natural.river?(night?.055:.09):0,.55); // synth fallback
    level(layers[1].g.gain,enabled?(night?.055:.067):0,.7); // wind
    level(layers[2].g.gain,enabled&&!natural.rain?(rain?.10:.016):0,.45); // eaves and rain fallback
    level(layers[3].g.gain,enabled&&!natural.night?(night?.019:.004):0,.6); // night insect bed fallback
    level(natural.river?.gain.gain,enabled?(night?.21:rain?.25:.34):0,.65);
    level(natural.rain?.gain.gain,enabled&&rain?.34:0,.6);
    level(natural.night?.gain.gain,enabled&&night&&!rain?.24:0,.65);
    level(layers[2].f.frequency,rain?2270:1300,.45);
    level(bus.gain,enabled?.60:0,.11);
  }
  function chirp(from,to,duration,delay=0,vol=.017) {
    if(!ac||ac.state!=='running'||dead||!enabled)return;
    try{
      const t=ac.currentTime+delay, o=ac.createOscillator(), f=ac.createBiquadFilter(), g=ac.createGain();
      o.type='sine';o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+duration*.5);o.frequency.exponentialRampToValueAtTime(from*.88,t+duration);
      f.type='bandpass';f.frequency.value=(from+to)/2;f.Q.value=1.7;
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+duration*.21);g.gain.exponentialRampToValueAtTime(.00015,t+duration);
      o.connect(f);f.connect(g);g.connect(bus);o.start(t);o.stop(t+duration+.012);o.onended=()=>{o.disconnect();f.disconnect();g.disconnect();};
    }catch(e){}
  }
  function schedule() {
    clearTimeout(timer);timer=null;
    if(!enabled||dead||!ac||(typeof document!=='undefined'&&document.hidden))return;
    timer=setTimeout(()=>{
      if(!enabled||dead)return;
      const turn=clamp(Number(scene.turn)||0,0,3), rain=/雨|rain|drizzle|storm/i.test(String(scene.weather||''));
      if(turn<3&&!rain&&Math.random()>.13){
        if(birdcall()){schedule();return;}
        const bird=rng(2100,3350), n=Math.random()<.60?2:1+Math.floor(rng(1,4));
        for(let j=0;j<n;j++)chirp(bird*rng(.93,1.12),bird*rng(1.13,1.55),rng(.065,.16),j*rng(.14,.27),rng(.012,.024));
      }else if(turn===3&&!rain&&!natural.night){
        // brief irregular distant insect calls, entirely nonmusical.
        const pitch=rng(4150,5600); for(let j=0;j<3;j++)chirp(pitch,pitch*rng(.99,1.022),rng(.027,.055),j*rng(.045,.08),rng(.003,.006));
      }
      schedule();
    }, rng(turnDelay(),turnDelay()+4000));
  }
  function turnDelay(){return Number(scene.turn)===3?2200:birdBuffer?6800:2700;}
  async function setEnabled(value) {
    if(dead)return false;
    enabled=!!value;const mySession=++session;
    if(enabled) {
      if(!initialize()){enabled=false;return false;}
      try{await ac.resume();}catch(e){if(mySession===session)enabled=false;return false;}
      if(mySession!==session||dead)return enabled;
      mix();loadField();schedule();return enabled;
    }
    mix();clearTimeout(timer);timer=null;
    if(ac){setTimeout(()=>{if(mySession===session&&!enabled&&ac&&!dead)ac.suspend().catch(()=>{});},300);}
    return false;
  }
  return {
    setEnabled,update(state){scene={day:state?.day??1,turn:state?.turn??0,weather:state?.weather??''};mix();},
    get enabled(){return enabled;},get supported(){return !!Ctx;},
    destroy(){dead=true;enabled=false;session++;controller?.abort();clearTimeout(timer);timer=null;if(typeof document!=='undefined')document.removeEventListener('visibilitychange',visibility);if(ac){for(const {s,f,g} of layers){try{s.stop();s.disconnect();f.disconnect();g.disconnect();}catch(e){}} for(const {source,gain} of Object.values(natural)){try{source.stop();source.disconnect();gain.disconnect();}catch{}} ac.close().catch(()=>{});}layers=[];ac=null;}
  };
}
