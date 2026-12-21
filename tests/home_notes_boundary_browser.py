#!/usr/bin/env python3
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='https://currenjin.github.io/')
parser.add_argument('--local-assets', action='store_true')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    for width, height in [(1440, 940), (1280, 460)]:
        page = browser.new_page(viewport={'width': width, 'height': height})
        if args.local_assets:
            for asset, mime in [('js/home-notes.js', 'text/javascript'), ('css/home-notes.css', 'text/css')]:
                page.route(f'**/{asset}*', lambda route, request=None, a=asset, m=mime: route.fulfill(path=str(root/a), content_type=m))
        page.goto(args.url, wait_until='domcontentloaded', timeout=12000)
        page.evaluate('document.fonts.ready')
        page.locator('[data-home-note=cosmos][aria-controls]').wait_for()
        page.evaluate("document.addEventListener('pointermove', e=>window.trustedMove=e.isTrusted, true)")
        intro = page.locator('.personal-intro p').first
        panels = page.locator('.home-note:not([hidden])')

        def point(note, edge=None):
            return page.locator(f'[data-home-note={note}]').evaluate('''(e, edge)=>{
                const rs=[...e.getClientRects()], r=edge?rs.at(-1):rs[0];
                return [edge?r.right+edge:r.left+r.width/2,r.top+r.height/2];
            }''', edge)

        def shown():
            return panels.evaluate_all('els=>els.map(e=>e.id)')

        def wait(note):
            page.wait_for_function('(id)=>document.querySelector(".home-note:not([hidden])")?.id===id', arg=f'home-note-{note}', timeout=3000)

        def hidden():
            page.wait_for_function("!document.querySelector('.home-note:not([hidden])')", timeout=2200)
            assert not page.locator('.home-note-leader').is_visible()

        page.mouse.move(*point('cosmos'))
        wait('cosmos')
        assert page.evaluate('window.trustedMove')
        page.mouse.wheel(0, 570)
        page.wait_for_function('window.scrollY > 500', timeout=3500)
        hidden()
        page.wait_for_timeout(220)
        assert not shown()
        page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
        page.wait_for_function('window.scrollY === 0')
        page.mouse.move(*point('cosmos',2))
        wait('cosmos')
        panel = page.locator('#home-note-cosmos')
        assert panel.evaluate('e=>getComputedStyle(e).pointerEvents') == 'none'
        box = panel.bounding_box()
        assert page.evaluate('([x,y])=>!document.elementFromPoint(x,y)?.closest(".home-note")',[box['x']+20,box['y']+35])
        page.mouse.move(*point('song'))
        wait('song')
        page.mouse.move(*point('cosmos'), steps=16)
        wait('cosmos')
        page.mouse.move(*point('song'), steps=16)
        wait('song')
        r = intro.bounding_box()
        padding = intro.evaluate('e=>Math.min(96,3*parseFloat(getComputedStyle(e).lineHeight))')
        near = r['x']+r['width']+padding-1
        far = r['x']+r['width']+padding+1
        page.mouse.move(near,r['y']+r['height']/2)
        page.wait_for_timeout(250)
        assert shown()==['home-note-song']
        page.mouse.move(far,r['y']+r['height']/2)
        hidden()
        page.mouse.move(near,r['y']+r['height']/2)
        page.wait_for_timeout(250)
        assert not shown(), 'retention region must not trigger a closed note'
        page.locator('[data-home-note=cosmos]').click()
        wait('cosmos')
        assert panel.evaluate('e=>getComputedStyle(e).pointerEvents') != 'none'
        panel.get_by_role('link',name='『코스모스』 리뷰 읽기').hover()
        assert shown()==['home-note-cosmos']
        page.mouse.move(5,height-20)
        assert shown()==['home-note-cosmos'], 'pinned note should ignore pointer distance'
        page.mouse.wheel(0,570)
        page.wait_for_function('window.scrollY > 500', timeout=3500)
        hidden()
        page.close()
print('PASS: desktop wheel, exit-only radius, hit testing, wrapped word switching, click pin and links; 1440x940 and 1280x460')
