#!/usr/bin/env python3
"""Check the Home note connector geometry and non-pointer fallbacks in Chrome."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from threading import Thread
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
target = parser.add_mutually_exclusive_group(required=True)
target.add_argument('--site')
target.add_argument('--url')
parser.add_argument('--local-assets', action='store_true')
parser.add_argument('--evidence', required=True)
args = parser.parse_args()
out = Path(args.evidence)
out.mkdir(parents=True, exist_ok=True)
root = Path(__file__).resolve().parents[1]
server = None
if args.site:
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=args.site))
    Thread(target=server.serve_forever, daemon=True).start()
    args.url = f'http://127.0.0.1:{server.server_port}/'


def straight(leader):
    data = leader.locator('path').get_attribute('d')
    assert re.fullmatch(r'M [-\d.e]+ [-\d.e]+ L [-\d.e]+ [-\d.e]+', data or ''), data
    return [float(value) for value in data.split() if value not in ('M', 'L')]


def frame(page):
    page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')


results = []
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome')
        for width, height in [(1440, 1000), (1060, 1000), (1001, 844), (390, 844)]:
            for theme in ('light', 'dark'):
                context = browser.new_context(viewport={'width': width, 'height': height}, has_touch=width <= 1000, reduced_motion='no-preference')
                context.add_init_script(f'localStorage.setItem("theme","{theme}")')
                page = context.new_page()
                page.set_default_timeout(7000)
                if args.local_assets:
                    for name, mime in [('js/home-notes.js', 'text/javascript'), ('css/home-notes.css', 'text/css')]:
                        page.route(f'**/{name}*', lambda route, _request=None, source=root/name, content_type=mime: route.fulfill(path=str(source), content_type=content_type))
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(args.url, wait_until='domcontentloaded')
                page.locator('[data-home-note][aria-controls]').first.wait_for()
                page.evaluate('document.fonts.ready')
                leader = page.locator('.home-note-leader')
                assert page.locator('.personal-intro > p').count() == 3
                credits = page.locator('.home-inspiration:not([data-home-elsewhere])')
                assert credits.locator('a').all_text_contents() == ['Phi Institute of Design', 'Apple', 'pgLang', 'John Grib', 'Bionic Reading']
                assert credits.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)') == 13
                for ident in ('song', 'cosmos'):
                    trigger = page.locator(f'[data-home-note="{ident}"]')
                    panel = page.locator(f'#home-note-{ident}')
                    if width > 1000:
                        rect = trigger.evaluate('e=>[...e.getClientRects()].sort((a,b)=>b.width-a.width)[0].toJSON()')
                        page.mouse.move(rect['left']+rect['width']*.2, rect['top']+4)
                        panel.wait_for(state='visible')
                        frame(page)
                        first = straight(leader)
                        page.mouse.move(rect['left']+rect['width']*.8, rect['top']+4, steps=10)
                        frame(page)
                        second = straight(leader)
                        assert second[0] != first[0] and second[2] != first[2], (first, second)
                        assert abs(second[3]-rect['bottom']-3) < 1.1
                        box = panel.bounding_box()
                        assert second[1] == box['y']
                        assert min(abs(second[0]-box['x']), abs(second[0]-box['x']-box['width'])) < 1.1
                        page.mouse.move(box['x']+44, box['y']+50)
                        frame(page)
                        assert panel.bounding_box() != box
                        assert panel.get_attribute('data-placement') == 'cursor-phi'
                        trigger.click()
                        fixed = straight(leader), panel.bounding_box()
                        panel.locator('a').first.hover()
                        frame(page)
                        assert (straight(leader), panel.bounding_box()) == fixed
                        x, y, w, h = (fixed[1][key] for key in ('x', 'y', 'width', 'height'))
                        assert 0 <= x and x+w <= width and 0 <= y and y+h <= height
                    else:
                        trigger.tap()
                        panel.wait_for(state='visible')
                        assert not leader.is_visible()
                        rect, box = trigger.bounding_box(), panel.bounding_box()
                        assert rect['y']+rect['height'] < box['y']
                    assert panel.locator('a').first.is_visible()
                    page.screenshot(path=str(out/f'{width}-{theme}-{ident}.png'))
                    page.keyboard.press('Escape')
                    assert not panel.is_visible()
                    assert trigger.evaluate('e=>e===document.activeElement')
                if width > 1000:
                    page.emulate_media(reduced_motion='reduce')
                    page.mouse.move(rect['left']+rect['width']*.5, rect['top']+4)
                    panel.wait_for(state='visible')
                    frame(page)
                    fixed = straight(leader), panel.bounding_box()
                    paragraph = trigger.locator('..').bounding_box()
                    page.mouse.move(paragraph['x']-12, paragraph['y']+paragraph['height']/2)
                    frame(page)
                    after = straight(leader), panel.bounding_box()
                    assert after == fixed, (width, theme, fixed, after)
                assert page.evaluate('document.documentElement.scrollWidth-innerWidth') == 0
                assert not errors, errors
                results.append({'width': width, 'theme': theme, 'notes': ['song', 'cosmos']})
                context.close()
        browser.close()
finally:
    if server:
        server.shutdown()
        server.server_close()
(out/'results.json').write_text(json.dumps(results, indent=2))
print(json.dumps(results, ensure_ascii=False))
