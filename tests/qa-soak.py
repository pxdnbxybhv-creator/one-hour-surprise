#!/usr/bin/env python3
"""Repeated complete games in a single real Chromium document. No injected saves.
Tracks DOM/JS listeners and object URLs after normal cleanup; emulation is not hardware measurement.
Use AFTERGLOW_QA_ROOT to target an immutable local release snapshot.
"""
import argparse, importlib.util, json, os, sys, time, traceback
from pathlib import Path
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('qa_browser',Path(__file__).with_name('qa-browser.py'))
q=importlib.util.module_from_spec(spec);spec.loader.exec_module(q)
from playwright.sync_api import sync_playwright

def run(url,p,ns):
    exe=os.getenv('CHROMIUM_PATH') or ('/tmp/chromium' if Path('/tmp/chromium').exists() else p.chromium.executable_path)
    b=p.chromium.launch(executable_path=exe,args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=b.new_context(**q.VIEWS[ns.view],locale='zh-CN',reduced_motion='reduce' if ns.reduce else 'no-preference')
    ctx.add_init_script("""window.__qaURLs={made:0,freed:0,alive:new Set()};
        const make=URL.createObjectURL.bind(URL),release=URL.revokeObjectURL.bind(URL);
        URL.createObjectURL=b=>{const u=make(b);__qaURLs.made++;__qaURLs.alive.add(u);return u;};
        URL.revokeObjectURL=u=>{if(__qaURLs.alive.delete(u))__qaURLs.freed++;return release(u);};
    """)
    page=ctx.new_page();page.set_default_timeout(12000);page.set_default_navigation_timeout(25000)
    sess=ctx.new_cdp_session(page);sess.send('Performance.enable')
    result={'view':ns.view,'requestedRuns':ns.runs,'pageErrors':[],'consoleErrors':[],'runs':[],'samples':[],'passed':False}
    page.on('pageerror',lambda e:result['pageErrors'].append(str(e)))
    page.on('console',lambda m:result['consoleErrors'].append(m.text) if m.type=='error' else None)
    saved=lambda:page.evaluate("()=>localStorage.getItem('afterglow-town.itinerary.v1')")
    title=lambda:page.locator('dialog[open] h2').inner_text()
    dialog=page.locator('dialog[open]')
    mobile=q.VIEWS[ns.view]['has_touch']
    def tap(loc):
        loc.wait_for(state='visible',timeout=10000)
        q.click(loc,mobile)
    def act(name):
        # During native dialog changes never select the inert equivalent on the map.
        root=dialog if dialog.count() else page
        loc=root.locator('[data-action="'+name+'"]:visible:not(:disabled)').first
        tap(loc)
    def sample(cycle):
        # Compare at the same empty-map state in the same document after closed overlays finish.
        page.wait_for_timeout(200)
        sess.send('HeapProfiler.collectGarbage')
        metrics={x['name']:x['value'] for x in sess.send('Performance.getMetrics')['metrics']}
        counters=sess.send('Memory.getDOMCounters')
        sample=page.evaluate("""()=>({worlds:document.querySelectorAll('.world-atlas').length,
            canvas:document.querySelectorAll('canvas').length, dialogs:document.querySelectorAll('dialog[open]').length,
            blobURLs:[__qaURLs.made,__qaURLs.freed,__qaURLs.alive.size],
            visibleThreads:document.querySelectorAll('#memoryThreads .lt-component').length,
            liveNodes:document.querySelectorAll('*').length,timeOrigin:performance.timeOrigin})""")
        sample.update(cycle=cycle,jsHeapUsedMiB=round(metrics.get('JSHeapUsedSize',0)/(1024**2),3),**counters)
        result['samples'].append(sample)
        assert sample['worlds']==1 and sample['dialogs']==0 and sample['blobURLs'][2]==0,sample
        assert json.loads(saved())['moves']==[],'replay did not clear itinerary'
        return sample
    lastletter=None
    try:
        page.goto(url);act('start');page.wait_for_selector('.world-map-pin');sample(0)
        for j in range(ns.runs):
            # Three families of choices: mostly left, mostly right, or intermittent rest.
            # Do not maximize numerical stats and do not call game methods from this test.
            decisions=[]
            for i in range(12):
                if (j+i)%9==2:
                    act('rest');act('confirm-rest');decisions.append(None)
                else:
                    avail=page.locator('#places button[data-empty="false"]')
                    n=avail.count();assert n>0,'all destinations unexpectedly unavailable'
                    dest=avail.nth((j*3+i*5+i//4)%n);loc=dest.get_attribute('data-location')
                    tap(dest);choices=dialog.locator('[data-choice]:not(:disabled)')
                    m=choices.count();assert m>0,'no legal option at '+str(loc)
                    c=choices.nth((j+i//3)%m)
                    cid=c.get_attribute('data-choice');tap(c);decisions.append([loc,cid])
                assert len(json.loads(saved())['moves'])==i+1
                # Exercise undo across an overnight and at the final move, with real visible controls.
                if (j in (0,3,7,11)) and i in (3,11):
                    pending=saved()
                    act('undo');assert len(json.loads(saved())['moves'])==i
                    if decisions[-1] is None:act('confirm-rest')
                    else:tap(dialog.locator('[data-choice="'+decisions[-1][1]+'"]'))
                    assert saved()==pending,'same redo should restore identical serialized route'
                act('continue')
            assert '最后一页' in dialog.inner_text()
            end=title();localRoute=saved()
            # Activate and dismiss three distinct overlays, including the object-URL image.
            fold=dialog.locator('details.memory-fold > summary').first;tap(fold)
            nodes=dialog.locator('#memoryThreads button.lt-node')
            if not nodes.count():nodes=dialog.locator('#memoryThreads button')
            nodes.first.wait_for(state='visible');nt=nodes.count();assert nt>=12,nt
            tap(nodes.nth((j+1)%12));tap(fold)
            act('postcard');pic=dialog.locator('#postcardResult img')
            pic.wait_for(state='visible',timeout=20000)
            assert pic.evaluate("e=>e.complete&&e.naturalWidth>0")
            art=pic.evaluate("e=>[e.naturalWidth,e.naturalHeight]")
            link=dialog.locator('#postcardResult a[download]')
            href=link.get_attribute('href');assert href.startswith('blob:') and art[0]>=800
            # Validate generated file bytes in this isolated browser. No real user's disk/download path.
            png=page.evaluate("""async u=>{const b=await (await fetch(u)).blob();const a=new Uint8Array(await b.slice(0,8).arrayBuffer());return [b.size,...a]}""",href)
            assert png[1:]==[137,80,78,71,13,10,26,10] and png[0]>1000
            act('ending');act('journal');assert dialog.locator('.ledger-entry').count()==12;act('ending')
            act('share');field=dialog.locator('#letterURL')
            page.wait_for_function("()=>!!document.querySelector('#letterURL')?.value",timeout=8000)
            here=field.input_value();assert '#letter=' in here
            # Open last run's letter after the first run. This should *not* replace localRoute.
            target,expected=lastletter or (here,end)
            currentOrigin=page.evaluate('performance.timeOrigin')
            page.goto(target,wait_until='commit')
            act('unseal');assert title()==expected,(title(),expected)
            assert '只读来信' in dialog.inner_text()
            assert not dialog.locator('[data-action=replay]').count()
            act('journal');assert dialog.locator('.ledger-entry').count()==12
            act('leave-letter');assert localRoute==saved() and currentOrigin==page.evaluate('performance.timeOrigin')
            act('start');assert title()==end
            act('replay')
            if j in (0,5):act('cancel-replay');assert title()==end;act('replay')
            act('confirm-replay');page.wait_for_selector('#world .world-map-pin')
            lastletter=(here,end)
            result['runs'].append({'n':j+1,'ending':end,'received':expected,'pngSize':png[0],'postcard':art,'decisions':decisions})
            sm=sample(j+1);assert currentOrigin==sm['timeOrigin']
            print('run',j+1,'of',ns.runs,end,'heap',sm['jsHeapUsedMiB'],'MB, DOM',sm['liveNodes'],'listeners',sm['jsEventListeners'],'URLs',sm['blobURLs'],flush=True)
            if ns.out:ns.out.write_text(json.dumps(result,ensure_ascii=False,indent=2))
        assert not result['pageErrors'],result['pageErrors']
        assert not result['consoleErrors'],result['consoleErrors']
        result['passed']=True
    except Exception as exc:
        result['error']=str(exc) or type(exc).__name__;result['trace']=traceback.format_exc(limit=7)
        print('FAIL',result['error'],flush=True)
        if ns.out:
            try:page.screenshot(path=str(ns.out.with_suffix('.png')),scale='css',timeout=14000)
            except Exception:pass
    finally:
        if ns.out:ns.out.write_text(json.dumps(result,ensure_ascii=False,indent=2))
        ctx.close();b.close()
    return result

def main():
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('--runs',type=int,default=12);a.add_argument('--view',choices=q.VIEWS,default='ipad');a.add_argument('--reduce',action='store_true');a.add_argument('--out',type=Path)
    ns=a.parse_args();assert 1<=ns.runs<=20
    with q.local_site() as url,sync_playwright() as p:r=run(url,p,ns)
    return 0 if r['passed'] else 1
if __name__=='__main__':raise SystemExit(main())
