#!/usr/bin/env python3
"""Hits the real map pins via pointer/touch and keyboard; no JS choice injection.
Boundaries, overlap and clipping are checked for the six buttons in the actual scene.
Save screenshots with --out. Does not exercise numerical game rules.
"""
import argparse, contextlib, importlib.util, json, os, sys
from pathlib import Path
sys.dont_write_bytecode=True
s=importlib.util.spec_from_file_location('qa_browser',Path(__file__).with_name('qa-browser.py'));q=importlib.util.module_from_spec(s);s.loader.exec_module(q)
from playwright.sync_api import sync_playwright

def run(browser,url,view,output):
    context=browser.new_context(**q.VIEWS[view],locale='zh-CN',reduced_motion='reduce')
    page=context.new_page();page.set_default_timeout(8000)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    result={'viewport':view,'hits':{},'keyboard':{},'passed':False}
    try:
        page.goto(url);q.click(page.locator('#startBtn'),q.VIEWS[view]['has_touch'])
        page.wait_for_selector('#world [data-place=home]',timeout=8000)
        page.locator('#world').evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
        # Infer the occupied map pin footprints using rendered CSS, not assumed design coordinates.
        rects=page.evaluate("""()=>{
          const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
          const world=rect(document.querySelector('#world'));
          const cs=[...document.querySelectorAll('#world button[data-place]')].map(e=>{
            const r=rect(e),x=r.x+r.w/2,y=r.y+r.h/2,hit=document.elementFromPoint(x,y);
            const q=e.querySelector('.world-pin-paper')||e;
            return {...r,id:e.dataset.place,name:e.getAttribute('aria-label'),visible:!!hit&&e.contains(hit),
              clip:r.x<world.x-1||r.y<world.y-1||r.x+r.w>world.x+world.w+1||r.y+r.h>world.y+world.h+1,
              visual:rect(q)};
          });
          const overlaps=[];
          for(let i=0;i<cs.length;i++)for(let j=i+1;j<cs.length;j++){
             const a=cs[i].visual,b=cs[j].visual;
             const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),
                   h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
             if(w>1 && h>1)overlaps.push({a:cs[i].id,b:cs[j].id,area:w*h});
          }
          return {world,cs,overlaps};
        }""")
        result['geometry']=rects
        assert len(rects['cs'])==6,'six independent destinations'
        assert not rects['overlaps'],rects['overlaps']
        for b in rects['cs']:
            name=b['id'];assert not b['clip'],name+' clipped by canvas mask'
            assert b['w']>=43.9 and b['h']>=43.9,name+' under 44 CSS pixels'
            pin=page.locator('#world button[data-place="'+name+'"]')
            q.click(pin,q.VIEWS[view]['has_touch'])
            pane=page.locator('dialog[open]')
            assert pane.count()==1
            choices=pane.locator('[data-event][data-choice]')
            assert choices.count()>=2, name+' points to an unexpected or empty destination'
            event=choices.first.get_attribute('data-event');result['hits'][name]=event
            assert event.startswith(name+'-'),name+' selected wrong place'
            q.click(pane.locator('[data-action=close]').first,q.VIEWS[view]['has_touch'])
        # Arrow keys are optional extras in addition to tab/enter, but when present
        # they must go to another still-interactive pin, not behind the map.
        home=page.locator('#world [data-place=home]');home.focus()
        page.keyboard.press('ArrowRight')
        focused=page.evaluate("document.activeElement.dataset.place")
        assert focused not in (None,'home'), 'ArrowRight did not move focus from westmost home'
        page.keyboard.press('Enter');assert page.locator('dialog[open]').count()==1
        result['keyboard']['rightFromHome']=focused
        page.keyboard.press('Escape')
        assert page.evaluate("document.activeElement.dataset.place")==focused
        result['passed']=not errors
        result['pageErrors']=errors
    except Exception as e:
        result['error']=str(e) or type(e).__name__
    finally:
        if output:
            output.mkdir(parents=True,exist_ok=True)
            (output/(view+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2))
        context.close()
    print(view, 'PASS' if result['passed'] else 'FAIL', len(result['hits']),'map targets',result.get('error',''),flush=True)
    return result

def main():
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('--views',default='desktop,ipad,phone,phone-landscape,ipad-portrait,narrow');a.add_argument('--out',type=Path)
    opt=a.parse_args()
    with q.local_site() as url,sync_playwright() as p:
        path=os.environ.get('CHROMIUM_PATH') or ('/tmp/chromium' if Path('/tmp/chromium').is_file() else p.chromium.executable_path)
        b=p.chromium.launch(executable_path=path,args=['--no-sandbox','--disable-dev-shm-usage'])
        rs=[run(b,url,v,opt.out) for v in opt.views.split(',')];b.close()
    return int(not all(x['passed'] for x in rs))
if __name__=='__main__':raise SystemExit(main())
