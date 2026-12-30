#!/usr/bin/env python3
"""Freeze a deterministic, scope-limited offline cache from public release files."""
from pathlib import Path
import hashlib, json
root=Path(__file__).resolve().parents[1]
files=[]
for p in root.iterdir():
    if p.is_file() and p.suffix in {'.html','.css','.js','.webmanifest','.json'} and p.name not in {'sw.js','package.json','package-lock.json'}: files.append(p)
for p in (root/'assets').rglob('*'):
    if p.is_file() and p.suffix.lower() in {'.svg','.webp','.png','.jpg','.jpeg','.woff','.woff2','.ttf','.otf','.mp3','.wav','.ogg'}: files.append(p)
files.sort(key=lambda p:p.relative_to(root).as_posix())
sha=hashlib.sha256(Path(__file__).read_bytes())
for p in files:
    sha.update(p.relative_to(root).as_posix().encode()+b'\0');sha.update(p.read_bytes())
version=sha.hexdigest()[:16]
paths=['./']+['./'+p.relative_to(root).as_posix() for p in files]
if 'index.html' not in {p.name for p in files}: raise SystemExit('No index.html yet')
code='''/* Generated for this version of 灯火之间. Scope-limited asset cache; no analytics. */
const PREFIX='lantern-hours-';
const CACHE=PREFIX+VERSION_PLACEHOLDER;
const PATHS=PATHS_PLACEHOLDER;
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
'''.replace('VERSION_PLACEHOLDER',json.dumps(version)).replace('PATHS_PLACEHOLDER',json.dumps(paths,ensure_ascii=False))
(root/'sw.js').write_text(code,encoding='utf-8')
print(f'Offline manifest includes {len(paths)} URLs, {sum(p.stat().st_size for p in files)/1024:.1f} KiB, build {version}')
