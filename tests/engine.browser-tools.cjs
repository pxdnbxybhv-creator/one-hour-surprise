'use strict';
// Developer-only. One loopback server with a Pages-style subpath, no external
// files or services. Browser configuration never ships to the player.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'), prefix='/afterglow-town/';
const MIME={'.html':'text/html;charset=utf-8','.js':'text/javascript','.svg':'image/svg+xml','.css':'text/css','.webp':'image/webp','.png':'image/png','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.json':'application/json','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.woff':'font/woff','.woff2':'font/woff2','.txt':'text/plain;charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg'};
exports.startSite=async function(input){
 if(input){const u=new URL(input);if(!['127.0.0.1','localhost','[::1]'].includes(u.hostname))throw Error('use only a local development address');
   return {url:u,close:async()=>{}};}
 const server=http.createServer(async(req,res)=>{
   try{const href=new URL(req.url,'http://localhost').pathname;
     if(!href.startsWith(prefix)){res.writeHead(404).end();return;}
     const bare=decodeURIComponent(href.slice(prefix.length))||'index.html';
     if(bare.startsWith('/')||bare.includes('..')||!MIME[path.extname(bare)]){res.writeHead(404).end();return;}
     const data=await fs.promises.readFile(path.join(root,bare));
     res.writeHead(200,{'Content-Type':MIME[path.extname(bare)],'Cache-Control':'no-store'}).end(data);
   }catch{res.writeHead(404).end();}
 });
 await new Promise((resolve,reject)=>{server.on('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {url:new URL('http://127.0.0.1:'+server.address().port+prefix),close:async()=>{server.closeAllConnections?.();await new Promise(r=>server.close(r));}};
};
exports.launch=async function(){
 const {chromium}=require('playwright');
 const executablePath=process.env.CHROMIUM_PATH || undefined;
 return chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
};
