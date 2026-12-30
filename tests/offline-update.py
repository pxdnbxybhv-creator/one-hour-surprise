#!/usr/bin/env python3
"""Test revision rollover, transient asset failure, and unrelated origin cache preservation."""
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
with TemporaryDirectory(prefix='lantern-cache-update-') as work:
    root=Path(work)/'one-hour-surprise';copytree(ROOT,root,ignore=lambda p,n: [v for v in n if v in {'__pycache__','.git','notes'} or v.endswith(('.pyc','.log'))]);
    def rebuild():run(['python3',str(root/'tests'/'build-offline.py')],check=True)
    rebuild();server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=work));Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/one-hour-surprise/'
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox']);ctx=browser.new_context();page=ctx.new_page();page.goto(base);page.wait_for_function("navigator.serviceWorker.controller!==null",timeout=20000)
        cache1=page.evaluate("async()=>{await caches.open('unrelated-test');return (await caches.keys()).find(n=>n.startsWith('lantern-hours-'))}")
        # Simulate CDN temporarily failing a published script. The already-cached response must remain available.
        restore=root/'threads.js';text=restore.read_text();restore.unlink()
        resp=page.evaluate("async()=>{const r=await fetch('./threads.js?verify=1');return [r.status,(await r.text()).includes('mountThreads')];}");assert resp==[200,True],resp
        restore.write_text(text)
        # Ship a new marker with an otherwise real release; build new content-addressed manifest.
        html=root/'index.html';html.write_text(html.read_text().replace('</head>','<meta name="offline-qa-revision" content="phase-two"></head>'));rebuild()
        page.evaluate("async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()}")
        for _ in range(200):
            keys=page.evaluate('caches.keys()')
            if cache1 not in keys and any(k.startswith('lantern-hours-') for k in keys):break
            page.wait_for_timeout(100)
        assert cache1 not in keys and 'unrelated-test' in keys, keys
        cached=page.evaluate("async()=>{const k=(await caches.keys()).find(x=>x.startsWith('lantern-hours-'));return await (await (await caches.open(k)).match('./')).text()}");assert 'offline-qa-revision' in cached,'updated cache held stale page'
        ctx.set_offline(True);page.goto(base+'?updated=1',wait_until='domcontentloaded');page.wait_for_function("document.querySelector('meta[name=offline-qa-revision]')?.content==='phase-two'",timeout=15000)
        assert page.locator('#startBtn').is_enabled()
        print('PASS: transient 404 falls back to good cached script; update activates/cleans old version only; new offline entry verified; unrelated cache preserved')
        browser.close()
    server.shutdown()
