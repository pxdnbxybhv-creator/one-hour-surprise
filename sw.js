/* Generated for this version of 灯火之间. Scope-limited asset cache; no analytics. */
const PREFIX='lantern-hours-';
const CACHE=PREFIX+"1c81cc925bf7ca33";
const PATHS=["./", "./ambience.js", "./app.js", "./art.js", "./assets/art-cover-800.webp", "./assets/art-cover.webp", "./assets/art-ending-800.webp", "./assets/art-ending-bridge-800.webp", "./assets/art-ending-bridge.webp", "./assets/art-ending-clinic-800.webp", "./assets/art-ending-clinic.webp", "./assets/art-ending-garden-800.webp", "./assets/art-ending-garden.webp", "./assets/art-ending-home-800.webp", "./assets/art-ending-home.webp", "./assets/art-ending-library-800.webp", "./assets/art-ending-library.webp", "./assets/art-ending-market-800.webp", "./assets/art-ending-market.webp", "./assets/art-ending-rest-800.webp", "./assets/art-ending-rest.webp", "./assets/art-ending.webp", "./assets/art-fold-guide.svg", "./assets/art-portrait-bridge.svg", "./assets/art-portrait-bridge.webp", "./assets/art-portrait-clinic.svg", "./assets/art-portrait-clinic.webp", "./assets/art-portrait-garden.svg", "./assets/art-portrait-garden.webp", "./assets/art-portrait-home.svg", "./assets/art-portrait-home.webp", "./assets/art-portrait-library.svg", "./assets/art-portrait-library.webp", "./assets/art-portrait-market.svg", "./assets/art-portrait-market.webp", "./assets/art-share.jpg", "./assets/lantern-180.png", "./assets/lantern-192.png", "./assets/lantern-512.png", "./assets/lantern-mark.svg", "./assets/lantern-serif-bold.woff2", "./assets/lantern-serif-regular.woff2", "./assets/sound-bird.mp3", "./assets/sound-night.mp3", "./assets/sound-rain.mp3", "./assets/sound-river.mp3", "./assets/world-riverdawn.webp", "./assets/world-riverday.webp", "./assets/world-riverdusk.webp", "./assets/world-rivernight.webp", "./engine.js", "./index.html", "./manifest.webmanifest", "./offline.js", "./pocketbook.js", "./postcard.js", "./share.js", "./story.js", "./styles.css", "./threads.css", "./threads.js", "./world.css", "./world.js"];
const urls=new Set(PATHS.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install', e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // Use a new build query to avoid browser or CDN HTTP-cache reuse of old assets.
  try{
    for(let i=0;i<PATHS.length;i+=6){
      await Promise.all(PATHS.slice(i,i+6).map(async path=>{
        const key=new URL(path,self.registration.scope), fetchURL=new URL(key);
        fetchURL.searchParams.set('__lantern_build',CACHE.slice(PREFIX.length));
        const response=await fetch(fetchURL,{cache:'reload'});
        if(!response.ok)throw new Error('Unable to cache '+path);
        await cache.put(key.href,response);
      }));
    }
  }catch(err){await caches.delete(CACHE);throw err;}
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);u.search=''; u.hash='';
  if(!urls.has(u.href))return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    try{
      const response=await fetch(e.request,{cache:'no-cache'});
      if(response.ok&&response.type==='basic'){await cache.put(u.href,response.clone());return response;}
      // A transient CDN 404/5xx during a deployment must not discard a good local copy.
      if(response.status===404||response.status>=500){const hit=await cache.match(u.href);if(hit)return hit;}
      return response;
    }catch(err){const hit=await cache.match(u.href);if(hit)return hit;throw err;}
  })());
});
