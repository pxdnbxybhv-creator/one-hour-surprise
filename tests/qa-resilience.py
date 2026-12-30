#!/usr/bin/env python3
"""Real-browser edge cases at a project's subpath. See qa-browser.py for primary 12-turn flows.
A controlled-origin bad local save or denied storage is injected only in the recovery
tests; no valid action or reached ending is injected. Does not touch any user save."""
from pathlib import Path
import argparse
import contextlib
import importlib.util
import json
import os
import sys
import traceback
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('qa_browser',Path(__file__).with_name('qa-browser.py'))
qa=importlib.util.module_from_spec(spec);spec.loader.exec_module(qa)
from playwright.sync_api import sync_playwright
SKEY='afterglow-town.itinerary.v1'

def tap(page,action):
    # Scope to top layer when open so a same-named button behind a modal stays untouched.
    d=page.locator('dialog[open]')
    where=d if d.count() else page
    b=where.locator('[data-action="'+action+'"]:visible:not(:disabled)').first
    b.wait_for(state="visible",timeout=8000)
    qa.click(b,True)
def action_normal(page,loc='home',choice_index=0):
    option=page.locator('#places button[data-location="'+loc+'"]');qa.click(option,True)
    ch=page.locator('dialog[open] button[data-choice]:not(:disabled)').nth(choice_index)
    word=ch.locator('b').inner_text();qa.click(ch,True)
    assert page.locator('dialog[open] h2').inner_text()==word
    tap(page,'continue')
    return word

def scenario(browser,url,name,out=None):
    opts=dict(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2,
              locale='zh-CN',reduced_motion='reduce',timezone_id='Asia/Shanghai')
    if name=='noscript': opts['java_script_enabled']=False
    ctx=browser.new_context(**opts)
    page=ctx.new_page();page.set_default_timeout(5000)
    report={'case':name,'passed':False,'error':None,'observations':{},'pageErrors':[]}
    page.on('pageerror',lambda exc:report['pageErrors'].append(str(exc)))
    try:
        if name=='denied-storage':
            ctx.add_init_script("""Object.defineProperty(window,'localStorage',{
                get(){throw new DOMException('Storage disabled by user','SecurityError');},configurable:true});""")
        if name in ['broken-save','future-save']:
            # Isolated origin; only the starting string is corrupt, subsequent saves are normal.
            initial='this is not json' if name=='broken-save' else json.dumps({'v':999,'seed':17,'moves':[]})
            ctx.add_init_script("if(!sessionStorage.getItem('qa-initial')){localStorage.setItem("+json.dumps(SKEY)+","+json.dumps(initial)+");sessionStorage.setItem('qa-initial','1')}")
        response=page.goto(url,wait_until='load')
        if name!='noscript': page.wait_for_function('()=>!!document.querySelector("[data-action=start]")&&!document.querySelector("[data-action=start]").disabled', timeout=6000)
        assert response and response.status==200
        if name=='noscript':
            assert page.locator('noscript').inner_text() or page.locator('body').inner_text().find('JavaScript')>=0
            text=page.locator('body').inner_text();assert 'JavaScript' in text
            report['observations']['notice']='明确提示需要 JavaScript'
        elif name in ['denied-storage','broken-save','future-save']:
            foot=page.locator('#coverFoot').inner_text()
            assert ('不能保存' in foot) if name=='denied-storage' else ('旧手记' in foot)
            tap(page,'start');word=action_normal(page)
            tap(page,'journal');assert page.locator('.ledger-entry').count()==1
            assert word in page.locator('.ledger-entry').inner_text()
            report['observations'].update(initialNotice=foot,firstReceipt=word)
            if name!='denied-storage':
                page.reload(wait_until='load');tap(page,'start');tap(page,'journal')
                assert page.locator('.ledger-entry').count()==1
                report['observations']['recovered']=True
        elif name=='offline':
            # A normal first visit is required so that the real service worker installs.
            # The assertion fails rather than pretending that browser memory is offline support.
            page.wait_for_function("()=>navigator.serviceWorker?.getRegistrations().then(rs=>rs.length>0)",timeout=8000)
            details=page.evaluate("""async()=>{const r=await Promise.race([navigator.serviceWorker.ready,
                new Promise((_,bad)=>setTimeout(()=>bad(Error('Worker install timeout')),11000))]);
                return {scope:r.scope, script:r.active.scriptURL,cacheKeys:await caches.keys()};}""")
            assert details['scope'].endswith('/afterglow-town/'), 'worker scope must be project-local'
            # Reload online first only if the first navigation is uncontrolled.
            if not page.evaluate("()=>!!navigator.serviceWorker.controller"): page.reload(wait_until='load')
            page.wait_for_function("()=>!!navigator.serviceWorker.controller",timeout=6000)
            tap(page,'start');word=action_normal(page,'library')
            ctx.set_offline(True)
            resp=page.reload(wait_until='load',timeout=10000);assert resp and resp.ok and resp.from_service_worker
            tap(page,'start');assert page.locator('#game').is_visible()
            # Try a never opened character image, the map, and the remainder of the real game.
            for t,loc in enumerate(['clinic','garden','bridge','market','rest','library','home','garden','clinic','market','bridge']):
                if loc=='rest':
                    tap(page,'rest');tap(page,'confirm-rest');tap(page,'continue')
                    continue
                locbutton=page.locator('#places [data-location="'+loc+'"]')
                assert locbutton.count()==1
                # Cannot spend a second step at a used location on the same day; use another open one.
                if locbutton.get_attribute('data-empty')!='false':
                    locbutton=page.locator('#places [data-empty="false"]').first
                qa.click(locbutton,True)
                img=page.locator('dialog[open] img.portrait')
                page.wait_for_function("""()=>[...document.querySelectorAll('dialog[open] img.portrait')]
                   .every(i=>i.complete&&i.naturalWidth>0)""",timeout=3000)
                ch=page.locator('dialog[open] button[data-choice]:not(:disabled)').first
                qa.click(ch,True);tap(page,'continue')
            report['observations']['ending']=page.locator('dialog[open] h2').inner_text()
            tap(page,'journal');assert page.locator('.ledger-entry').count()==12
            report['observations']['serviceWorker']=details;ctx.set_offline(False)
        elif name=='rotate':
            tap(page,'start')
            qa.click(page.locator('#places [data-location="garden"]'),True)
            text=page.locator('dialog[open] h2').inner_text()
            captures=[]
            for w,h in [(844,390),(390,844),(1194,834),(834,1194),(320,568),(390,844)]:
                page.set_viewport_size(dict(width=w,height=h));page.wait_for_timeout(90)
                assert text==page.locator('dialog[open] h2').inner_text(),'open conversation survives orientation'
                sc=page.evaluate(qa.JS_SCAN)
                assert not sc['hScroll'],(w,h)
                good=next((b for b in sc['buttons'] if b['choice'] and not b['disabled']),None)
                assert good,'enabled decision survives orientation'
                captures.append({'size':[w,h],'title':text,'firstChoice':good['name']})
            ch=page.locator('dialog[open] button[data-choice]:not(:disabled)').first;qa.click(ch,True);tap(page,'continue')
            tap(page,'journal');assert len(page.locator('.ledger-entry').all())==1
            report['observations']['rotation']=captures
        elif name=='keyboard':
            page.set_viewport_size(dict(width=1194,height=834))
            start=page.locator('[data-action=start]');start.focus();page.keyboard.press('Enter')
            place=page.locator('#places [data-location=library]');place.focus();page.keyboard.press('Enter')
            assert page.locator('dialog[open] h2').count()==1
            for _ in range(12):
                page.keyboard.press('Tab')
                active=page.evaluate("()=>[document.activeElement.tagName,!!document.activeElement.closest('dialog[open]')]")
                assert active[0]=='BODY' or active[1],active
            page.keyboard.press('Escape')
            assert not page.locator('dialog[open]').count()
            assert place.evaluate('e=>e===document.activeElement'),'Escape returns to the source control'
            page.keyboard.press('Enter');first=page.locator('dialog[open] [data-choice]:not(:disabled)').first
            first.focus();word=first.locator('b').inner_text();page.keyboard.press('Space')
            assert page.locator('dialog[open] h2').inner_text()==word
            report['observations'].update(focusRestored=True,choice=word)
        else:raise ValueError(name)
        assert not report['pageErrors'],report['pageErrors']
        report['passed']=True
    except Exception as exc:
        report['error']=str(exc) or type(exc).__name__;report['trace']=traceback.format_exc(limit=5)
        if out:
          try: page.screenshot(path=str(out/(name+'.png')),scale='css')
          except Exception:pass
    finally:
        ctx.close()
    print(name,'PASS' if report['passed'] else 'FAIL',report.get('error') or '',flush=True)
    return report

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--cases',default='noscript,broken-save,future-save,denied-storage,rotate,keyboard,offline')
    ap.add_argument('--browser',default=os.environ.get('CHROMIUM_PATH'))
    ap.add_argument('--out',type=Path)
    ns=ap.parse_args()
    if ns.out:ns.out.mkdir(parents=True,exist_ok=True)
    with qa.local_site() as url,sync_playwright() as p:
        exe=ns.browser or ('/tmp/chromium' if Path('/tmp/chromium').is_file() else p.chromium.executable_path)
        b=p.chromium.launch(executable_path=exe,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        rs=[scenario(b,url,n,ns.out) for n in ns.cases.split(',')]
        b.close()
    if ns.out:(ns.out/'report.json').write_text(json.dumps(rs,ensure_ascii=False,indent=2))
    return int(not all(r['passed'] for r in rs))
if __name__=='__main__':raise SystemExit(main())
