#!/usr/bin/env python3
"""Verify the real Pages subpath remains playable after a complete initial load and disconnection."""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from tempfile import TemporaryDirectory
from shutil import copytree
from subprocess import run
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
with TemporaryDirectory(prefix='lantern-offline-') as work:
    root=Path(work)/'one-hour-surprise';copytree(ROOT,root,ignore=lambda p,n: [v for v in n if v in {'__pycache__','.git','notes'} or v.endswith(('.pyc','.log'))]);
    run(['python3',str(root/'tests'/'build-offline.py')],check=True)
    (Path(work)/'other').mkdir();(Path(work)/'other'/'index.html').write_text('Other project')
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=work));Thread(target=server.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{server.server_port}/one-hour-surprise/'
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox']);ctx=browser.new_context(viewport={'width':1194,'height':834});page=ctx.new_page()
        errs=[];page.on('pageerror',lambda err:errs.append(str(err)))
        page.goto(base);page.wait_for_function("!document.querySelector('#startBtn').disabled")
        page.wait_for_function("navigator.serviceWorker.controller!==null",timeout=20000)
        keys=page.evaluate("async()=>{const names=await caches.keys();const c=await caches.open(names.find(n=>n.startsWith('lantern-hours-')));return (await c.keys()).map(x=>x.url)}")
        assert any('story.js' in k for k in keys) and any('sound-bird.mp3' in k for k in keys),keys
        other=ctx.new_page();other.goto(base+'../other/');assert other.evaluate('navigator.serviceWorker.controller===null');other.close()
        # Disconnect all network. Query-string navigation must resolve to the cached scoped path.
        ctx.set_offline(True);page.goto(base+'?offline=1',wait_until='domcontentloaded');page.wait_for_function("!document.querySelector('#startBtn').disabled")
        page.locator('#startBtn').click();page.wait_for_function("!document.querySelector('#game').hidden && document.querySelectorAll('#places button').length===6")
        page.locator('#places [data-location="home"]').click()
        if page.locator('button[data-open-event]').count():page.locator('button[data-open-event]').first.click()
        page.locator('button[data-choice]:not([disabled])').first.click()
        page.wait_for_function("document.querySelector('#sheet').open && document.querySelector('#sheetTitle').textContent.length>0")
        assert '还可停步 3' in page.locator('#turnText').inner_text(),page.locator('#turnText').inner_text()
        page.locator('button[data-action="continue"]').click()
        page.reload(wait_until='domcontentloaded');page.wait_for_function("!document.querySelector('#startBtn').disabled")
        assert '接着' in page.locator('#startBtn').inner_text()
        page.locator('#startBtn').click();page.wait_for_function("document.querySelector('#turnText').textContent.includes('3')")
        page.locator('[data-action="sound"]').click();page.wait_for_function("document.querySelector('[data-action=sound]').getAttribute('aria-pressed')==='true'")
        assert not errs,errs
        print(f'PASS: {len(keys)} cached, scoped away from other sites; real offline page reload/action/save/resume/audio via Pages-like subpath')
        browser.close()
    server.shutdown()
