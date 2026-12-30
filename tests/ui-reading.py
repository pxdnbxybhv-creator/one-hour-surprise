#!/usr/bin/env python3
"""Measure the real reading surface with large type, keyboard input and replay.
Usage: python tests/ui-reading.py --browser /path/to/chromium [--mode reflow|lifecycle]
No game-engine state is injected. Reports are written to --out, never the save.
"""
from __future__ import annotations
import argparse, contextlib, json, pathlib, os, random, sys, threading, time
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
def host():
    h=ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(ROOT)))
    threading.Thread(target=h.serve_forever,daemon=True).start()
    return h,"http://127.0.0.1:%d/"%h.server_port
def ui(p,action,scope=None):
    if scope is None and p.locator("dialog[open]").count(): scope=p.locator("dialog[open]")
    target=(scope if scope is not None else p).locator('[data-action="'+action+'"]').filter(visible=True).first
    target.click()
def saved(p):
    return p.evaluate('()=>JSON.parse(localStorage.getItem("afterglow-town.itinerary.v1")).moves')
def visible_regions(p,what):
    return p.evaluate("""(what)=>{
      const root=document.querySelector('dialog[open]')||document.body;
      const br=root.getBoundingClientRect();
      const inputs=root.querySelectorAll('h1,h2,h3,p,button,a,summary,.res,.mast-brand,.mast-actions,.place');
      const o=[];
      for(const el of inputs){
       if(el.closest('[hidden],.sr-only,.skip:not(:focus)')||!el.checkVisibility?.({checkOpacity:false,checkVisibilityCSS:true}))continue;
       const b=el.getBoundingClientRect();if(b.width<1||b.height<1)continue;
       const text=el.textContent.trim().slice(0,42);
       if(b.left < br.left-1.5 || b.right > br.right+1.5 || (el.scrollWidth>el.clientWidth+2 && getComputedStyle(el).overflowX!=='auto'))o.push({role:el.tagName,text,box:[Math.round(b.left),Math.round(b.right)],contents:[el.scrollWidth,el.clientWidth]});
      }
      return {what,viewport:[innerWidth,innerHeight],root:document.documentElement.scrollWidth,
      sheet:!!document.querySelector('dialog[open]'),strays:o,focus:document.activeElement?.tagName};
    }""",what)
def reflow(browser,root_url,out):
    # Use a user stylesheet instead of pinching the viewport. Twice the text in
    # the same CSS width is the case most likely to make an authored button clip.
    report=[]
    for w,h,percent in [(320,568,100),(320,568,160),(320,568,200),(390,844,200),(520,320,180),(834,1194,160),(1194,834,200),(1440,900,100)]:
        c=browser.new_context(viewport={"width":w,"height":h},reduced_motion="reduce",service_workers="block")
        p=c.new_page();p.set_default_timeout(6000)
        try:
            p.goto(root_url,wait_until="load")
            p.add_style_tag(content=f"html{{font-size:{percent}%!important}}")
            p.wait_for_function("!document.getElementById('startBtn').disabled")
            frames=[visible_regions(p,"cover")]
            ui(p,"help");frames.append(visible_regions(p,"help"));p.keyboard.press("Escape")
            ui(p,"start");p.wait_for_function("document.querySelectorAll('#places button').length===6")
            frames.append(visible_regions(p,"map"))
            p.locator('#places [data-location="library"]').click()
            frames.append(visible_regions(p,"event"))
            first=p.locator('dialog[open] .choice:not(:disabled)').first
            first.focus();p.keyboard.press("Space")
            assert len(saved(p))==1
            frames.append(visible_regions(p,"receipt"))
            ui(p,"continue");ui(p,"journal")
            p.locator(".journal-stats summary").click()
            frames.append(visible_regions(p,"open ledger"))
            if any(x["root"]>w+1 or x["strays"] for x in frames):
                p.screenshot(path=str(out/f"reflow-{w}-{percent}.png"))
            report.append({"w":w,"h":h,"font":percent,"screens":frames})
        finally:c.close()
    return report
def lifecycle(browser,root_url,out,n):
    # Reopen & destroy the post-game widgets repeatedly on legitimately played
    # sessions, detecting leaked object URLs, leftover components, double-spend,
    # broken focus targets, and unexpected OffscreenCanvas / Blob failures.
    c=browser.new_context(viewport={"width":834,"height":1194},reduced_motion="reduce",service_workers="block")
    c.add_init_script("""(()=>{
      const make=URL.createObjectURL.bind(URL),drop=URL.revokeObjectURL.bind(URL);
      const living=new Set();
      URL.createObjectURL=blob=>{const u=make(blob);living.add(u);return u};
      URL.revokeObjectURL=u=>{living.delete(u);return drop(u)};
      window.__livingUrls=()=>[...living];
    })()""")
    p=c.new_page();p.set_default_timeout(8000)
    errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(root_url,wait_until="load");ui(p,"start");runs=[]
    rng=random.Random(54321)
    for run in range(n):
        slate=[]
        for i in range(12):
            if rng.random()<.20:
                ui(p,"rest");ui(p,"confirm-rest");slate.append("rest")
            else:
                avail=p.locator('#places [data-empty="false"]')
                e=avail.nth(rng.randrange(avail.count()))
                e.click();q=p.locator('dialog[open] .choice:not(:disabled)')
                e=q.nth(rng.randrange(q.count()));slate.append(e.get_attribute("data-choice"));e.click()
            assert len(saved(p))==i+1
            ui(p,"continue")
        title=p.locator("#sheetTitle").inner_text()
        # Cancellation while the painter is working, then normal PNG creation.
        ui(p,"postcard");p.keyboard.press("Escape");assert not p.locator('dialog[open]').count()
        ui(p,"ending");ui(p,"postcard");pic=p.locator(".postcard-preview")
        pic.wait_for();p.wait_for_function("document.querySelector('.postcard-preview')?.naturalWidth>0")
        sizes=pic.evaluate("i=>[i.naturalWidth,i.naturalHeight]");assert min(sizes)>=800
        assert len(p.evaluate("__livingUrls()")) == 1
        ui(p,"ending");assert len(p.evaluate("__livingUrls()"))==0
        # There may be one hidden <dialog>, but previous panels must be gone.
        for j in range(2):
            p.locator(".memory-fold summary").click()
            p.locator("#memoryThreads .lt-memory").wait_for()
            ui(p,"journal");assert p.locator(".ledger-entry").count()==12
            assert not p.locator(".lt-memory").count()
            ui(p,"ending")
        nodes=p.locator("*").count()
        runs.append({"run":run+1,"title":title,"moves":slate,"png":sizes,"domNodes":nodes,"urlsAfterClose":len(p.evaluate("__livingUrls()"))})
        if run+1<n:
            ui(p,"replay");ui(p,"confirm-replay");assert saved(p)==[]
    c.close()
    assert not errors,errors
    return runs
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--browser",default=os.environ.get("CHROMIUM"))
    ap.add_argument("--mode",choices=["reflow","lifecycle"],default="reflow")
    ap.add_argument("--runs",type=int,default=3)
    ap.add_argument("--out",default="/tmp/afterglow-ui-reading")
    a=ap.parse_args();out=pathlib.Path(a.out);out.mkdir(parents=True,exist_ok=True)
    srv,url=host()
    try:
        with sync_playwright() as s:
            b=s.chromium.launch(executable_path=a.browser,args=["--no-sandbox","--disable-dev-shm-usage"])
            data=reflow(b,url,out) if a.mode=="reflow" else lifecycle(b,url,out,a.runs)
            b.close()
        fp=out/(a.mode+".json");fp.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
        if a.mode=="reflow":
            for row in data:
                bad=[(x['what'],x['root'],len(x['strays'])) for x in row['screens'] if x['root']>row['w']+1 or x['strays']]
                print(row['w'],row['font'],bad or "clean")
        else:print(data)
        print("Report:",fp)
    finally:srv.shutdown()
if __name__=="__main__":main()
