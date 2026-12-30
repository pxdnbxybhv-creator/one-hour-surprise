#!/usr/bin/env python3
"""Test the actually played cross-location memory graph, layout, and keyboard controls."""
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/threads.js'
route=[('home','lend'),('clinic','offer'),('bridge','take'),('library','walk'),('home','match'),('market','rota'),('library','load'),('clinic','label'),('market','far'),('home','walk'),('clinic','wait'),('bridge','meet')]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/tmp/chromium', args=['--no-sandbox'])
    for width,height in [(1280,800),(1194,834),(390,844)]:
        page=b.new_page(viewport={'width':width,'height':height},device_scale_factor=1)
        page.goto(url);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        # Browser real engine path; only select a legal actual event and choice each step.
        output=page.evaluate('''async route=>{const e=await import('./engine.js'), t=await import('./threads.js');let s=e.createGame();for(const [place,choiceEnd] of route){const ev=e.listEvents(s,place)[0];if(!ev)throw Error('missing '+place);const c=ev.choices.find(c=>c.id.endsWith('-'+choiceEnd));if(c&&e.canChoose(s,ev.id,c.id).ok)s=e.choose(s,ev.id,c.id);else{const legal=ev.choices.find(c=>e.canChoose(s,ev.id,c.id).ok);s=legal?e.choose(s,ev.id,legal.id):e.rest(s);}}if(!s.finished)throw Error('not finished');document.body.replaceChildren();document.body.style.margin='12px';document.body.style.fontFamily='system-ui'; const host=document.createElement('main');host.style.maxWidth='850px';host.style.margin='auto';document.body.append(host);window.memory=t.mountThreads(host,s);window.state=s;window.edges=t.memoryConnections(s);return {edges:edges.length,history:s.history.length};}''',route)
        page.wait_for_selector('link[data-thread-css]',state='attached');page.wait_for_function("document.querySelector('.lt-memory').getBoundingClientRect().width>20 && document.querySelectorAll('.lt-lines path').length===edges.length")
        assert output['history']==12 and output['edges']>=5,output
        assert page.locator('.lt-node').count()==12
        assert page.locator('.lt-node[aria-pressed=true]').count()==1
        page.locator('.lt-node').first.click();assert '第一日' in page.locator('.lt-detail-meta').inner_text()
        page.locator('.lt-node').nth(7).focus();page.keyboard.press('Enter');assert '第二日' in page.locator('.lt-detail-meta').inner_text()
        assert page.evaluate('document.body.scrollWidth<=window.innerWidth+1')
        page.screenshot(path=f'/tmp/lantern-threads-{width}.png',full_page=True)
        assert not errors,errors
        page.evaluate('memory.destroy()');assert not page.locator('.lt-memory').count()
        print(f'PASS {width}x{height}: 12 actual actions, {output["edges"]} causal connections, mouse and keyboard, no horizontal clipping')
        page.close()
    b.close()
server.shutdown()
