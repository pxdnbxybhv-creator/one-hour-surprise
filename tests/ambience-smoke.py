#!/usr/bin/env python3
"""Browser checks of optional Foley, including rapid toggle and disposal."""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--autoplay-policy=user-gesture-required'])
    page=b.new_page()
    page.add_init_script("""(() => {window.audioStats={sources:0,decode:0};const C=window.AudioContext||window.webkitAudioContext;if(C){const src=C.prototype.createBufferSource;C.prototype.createBufferSource=function(){window.audioStats.sources++;return src.call(this)};const dec=C.prototype.decodeAudioData;C.prototype.decodeAudioData=function(...a){return dec.apply(this,a).then(b=>{window.audioStats.decode++;return b})}}})()""")
    responses=[];page.on('response',lambda res:responses.append((res.url,res.status)))
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/ambience.js')
    page.evaluate("""async()=>{ const {createAmbience}=await import('./ambience.js'); window.a=createAmbience(); document.body.innerHTML='<button id=start>Enable</button>'; document.querySelector('#start').onclick=async()=>{await a.setEnabled(true);document.querySelector('#start').textContent=String(a.enabled);}; }""")
    assert page.evaluate('a.supported') and not page.evaluate('a.enabled')
    page.click('#start');page.wait_for_function("document.querySelector('#start').textContent==='true'")
    assert page.evaluate('a.enabled')
    page.wait_for_function('audioStats.decode === 4 && audioStats.sources >= 7',timeout=15000)
    assert len([u for u,st in responses if '/assets/sound-' in u and st==200])==4
    for state in [{'day':1,'turn':0,'weather':'rain'}, {'day':2,'turn':3,'weather':'clear'}, {'day':3,'turn':1,'weather':'breeze'}]:
        page.evaluate('(s)=>a.update(s)',state)
    page.evaluate('a.setEnabled(false)');assert not page.evaluate('a.enabled')
    page.evaluate('async()=>{const p=a.setEnabled(true);const q=a.setEnabled(false);await Promise.all([p,q]);}');assert not page.evaluate('a.enabled')
    page.evaluate('a.destroy()');assert not page.evaluate('a.setEnabled(true)')
    assert not errors,errors
    print('PASS: no autoplay, real click enables audio, all 4 field recordings decode, weather/period updates, disable, fast toggles, disposal; no exceptions')
    b.close()
server.shutdown()
