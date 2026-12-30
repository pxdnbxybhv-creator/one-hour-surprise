#!/usr/bin/env python3
"""Spoiler QA: play the letter witnesses through the real page and read the ending.
Needs Python Playwright, Node, and a local Chromium. Optional --url for deployed Pages.
By default checks a representative route in each art family; --all checks all 24.
Each browser context begins blank and a whole 12-stop itinerary is clicked into it.
"""
import argparse,contextlib,json,os,runpy,subprocess,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE=Path(__file__).resolve().parent
# Reuse the QA group's local static-site server with authentic project URL prefix.
serve=runpy.run_path(str(BASE/'qa-browser.py'))['local_site']

def one(browser,url,route,idx):
    viewport=({'width':390,'height':844} if idx%3==0 else {'width':1194,'height':834} if idx%3==1 else {'width':1280,'height':760})
    ctx=browser.new_context(viewport=viewport,device_scale_factor=1,locale='zh-CN',reduced_motion='reduce',service_workers='block')
    try:
        pg=ctx.new_page();pg.set_default_timeout(6000);errors=[]
        pg.on('pageerror',lambda e:errors.append(str(e)))
        assert pg.goto(url,wait_until='load').ok
        pg.locator('#startBtn').click()
        dl=pg.locator('dialog[open]')
        for n,step in enumerate(route['steps']):
            if step['where'] is None:
                pg.locator('button[data-action="rest"]').click()
                dl.locator('button[data-action="confirm-rest"]').click()
            else:
                pg.locator('#places [data-location="'+step['where']+'"]').click()
                choice=dl.locator('button[data-choice="'+step['choice']+'"][data-event="'+step['event']+'"]')
                assert choice.locator('b').inner_text()==step['label'],(route['title'],n)
                assert choice.is_enabled()
                choice.click()
            assert dl.locator('.receipt-text').inner_text()==step['outcome'],(route['title'],n,'receipt')
            dl.locator('[data-action="continue"]').click()
        actual=dl.locator('#sheetTitle').inner_text()
        assert actual==route['title'],(actual,route['title'])
        assert dl.locator('.ending-body').inner_text()==route['body']
        assert dl.locator('.ending-lines p').all_text_contents()==route['epilogue']
        assert len(set(route['epilogue']))==len(route['epilogue'])
        art=dl.locator('img.ending-art')
        assert art.get_attribute('alt')
        assert not errors,errors
        # A full day-specific history can be read again, and no time advances.
        dl.locator('[data-action="journal"]').click()
        entries=dl.locator('.ledger-entry').all_text_contents();assert len(entries)==12
        for item,text in zip(route['steps'],entries):assert item['outcome'] in text
        print('OK',actual,route['artKey'],f"{viewport['width']}×{viewport['height']}",flush=True)
    finally:ctx.close()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--all',action='store_true')
    ap.add_argument('--url');ap.add_argument('--browser',default=os.environ.get('CHROMIUM_PATH'))
    args=ap.parse_args()
    routes=json.loads(subprocess.check_output(['node',str(BASE/'story-letters.mjs'),'--json'],text=True))
    if not args.all:
        seen=set();routes=[r for r in routes if not (r['artKey'] in seen or seen.add(r['artKey']))]
    with (contextlib.nullcontext(args.url) if args.url else serve()) as url,sync_playwright() as p:
        binary=args.browser or (str(Path('/tmp/chromium')) if Path('/tmp/chromium').is_file() else p.chromium.executable_path)
        browser=p.chromium.launch(executable_path=binary,args=['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader'])
        try:
            for i,route in enumerate(routes):one(browser,url,route,i)
        finally:browser.close()
    print(f"Validated {len(routes)} complete letters, {len(routes)*12} genuine stops.",flush=True)
if __name__=='__main__':main()
