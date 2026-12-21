#!/usr/bin/env python3
"""Exercise Home notes against a real Jekyll destination in Chrome."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4197')
parser.add_argument('--evidence', required=True)
parser.add_argument('--local-assets', action='store_true')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
out = Path(args.evidence)
out.mkdir(parents=True, exist_ok=True)
results = []
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    for width, height in [(1440, 1000), (390, 844)]:
        for theme in ['light', 'dark']:
            context = browser.new_context(viewport={'width': width, 'height': height}, has_touch=width < 1000)
            context.add_init_script(f"localStorage.setItem('theme', '{theme}'); window.noteShifts=[]; new PerformanceObserver(l=>l.getEntries().forEach(e=>{{if(!e.hadRecentInput) noteShifts.push(e.value)}})).observe({{type:'layout-shift', buffered:true}})")
            page = context.new_page()
            if args.local_assets:
                for name, mime in [('js/home-notes.js', 'text/javascript'), ('css/home-notes.css', 'text/css')]:
                    page.route(f'**/{name}*', lambda route, _request=None, source=root/name, content_type=mime: route.fulfill(path=str(source), content_type=content_type))
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(args.url, wait_until='domcontentloaded')
            page.wait_for_selector('[role="button"][data-home-note]')
            page.evaluate('document.fonts.ready')
            page.evaluate(f"document.documentElement.dataset.theme='{theme}'")
            initial = page.locator('.personal-intro').bounding_box()
            ledger = page.locator('.ledger-head').bounding_box()
            shifts = page.evaluate('noteShifts')
            assert sum(shifts) == 0, shifts
            for ident in ['song', 'cosmos']:
                trigger = page.locator(f'[data-home-note="{ident}"]')
                panel = page.locator(f'#home-note-{ident}')
                if width > 1000:
                    # Deliberately use the paragraph edge, not the marked text.
                    point = trigger.evaluate('''el => {
                      const paragraph = el.closest('p').getBoundingClientRect();
                      const candidates = [...el.closest('p').querySelectorAll('[data-home-note]')];
                      const d = (r,x,y) => Math.max(r.left-x,0,x-r.right)**2 + Math.max(r.top-y,0,y-r.bottom)**2;
                      let best = null;
                      for(let x=paragraph.left+4;x<paragraph.right-4;x+=12) for(let y=paragraph.top+4;y<paragraph.bottom-4;y+=12) {
                        const scores=candidates.map(item=>({item,score:Math.min(...[...item.getClientRects()].map(r=>d(r,x,y)))})).sort((a,b)=>a.score-b.score);
                        if(scores[0].item===el && (!best || scores[0].score>best.score)) best={x,y,score:scores[0].score};
                      }
                      return best;
                    }''')
                    assert point['score'] > 400, point
                    page.mouse.move(point['x'], point['y'])
                    panel.wait_for(state='visible')
                    box = panel.bounding_box()
                    col = page.locator('.personal-intro').bounding_box()
                    assert panel.get_attribute('data-placement') == 'cursor-phi'
                    assert box['x'] >= 0 and box['x'] + box['width'] <= width
                    assert box['y'] >= 0 and box['y'] + box['height'] <= height
                    assert page.locator('.home-note-leader').is_visible()
                    assert ' L ' in page.locator('.home-note-leader path').get_attribute('d')
                    assert page.locator('.personal-intro').bounding_box() == initial
                    assert page.locator('.ledger-head').bounding_box() == ledger
                    # Moving away leaves the reference open without pinning the card.
                    page.mouse.move(col['x'] - 20, point['y'])
                    page.mouse.move(box['x'] + box['width'] - 5, box['y'] + 60)
                    page.wait_for_timeout(850)
                    assert panel.is_visible(), {'id': ident, 'box': box, 'point': point, 'active': page.locator('[aria-expanded="true"][data-home-note]').all_text_contents()}
                else:
                    trigger.tap()
                    panel.wait_for(state='visible')
                    rect = trigger.bounding_box()
                    box = panel.bounding_box()
                    assert rect['y'] >= 0 and rect['y'] + rect['height'] < box['y']
                    assert box['y'] + box['height'] <= height
                    assert not page.locator('.home-note-leader').is_visible()
                assert panel.locator('a').first.is_visible()
                page.screenshot(path=str(out / f'{width}-{theme}-{ident}.png'))
                page.keyboard.press('Escape')
                assert not panel.is_visible()
                assert trigger.evaluate('el=>el===document.activeElement')
                # Outside pointer dismisses a keyboard-opened note.
                page.keyboard.press('Tab')
                trigger.focus()
                assert panel.is_visible()
                page.locator('.site-head').click(position={'x': 2, 'y': 2})
                assert not panel.is_visible()
            # Intentional hover still switches between the remaining paragraphs.
            if width > 1000:
                for ident in ['song', 'cosmos', 'song', 'cosmos']:
                    trigger = page.locator(f'[data-home-note="{ident}"]')
                    rect = trigger.evaluate('el=>el.getClientRects()[0].toJSON()')
                    page.mouse.move(rect['left'] + 3, rect['top'] + rect['height'] / 2)
                    page.locator(f'#home-note-{ident}').wait_for(state='visible')
                    assert page.locator(f'#home-note-{ident}').is_visible(), {'switch': ident, 'active': page.locator('[aria-expanded="true"][data-home-note]').all_text_contents(), 'rect': rect}
                    assert page.locator('.home-note:visible').count() == 1
                page.keyboard.press('Escape')
            else:
                page.locator('[data-home-note="cosmos"]').tap()
                panel = page.locator('#home-note-cosmos')
                panel.evaluate("el=>{el.style.fontSize='30px';const fixture=document.createElement('p');fixture.textContent='스크롤 검증용 내용. '.repeat(40);el.insertBefore(fixture,el.lastElementChild)}")
                assert panel.evaluate('el=>el.scrollHeight>el.clientHeight')
                panel.locator('a').focus()
                panel.locator('a').scroll_into_view_if_needed()
                assert panel.locator('a').is_visible()
                assert page.evaluate('document.activeElement.textContent') == '『코스모스』 리뷰 읽기'
                page.keyboard.press('Escape')
            assert page.evaluate('document.documentElement.scrollWidth-innerWidth') == 0
            # Real keyboard activation enters the note; Tab reaches the source link.
            page.locator('[data-home-note="song"]').focus()
            page.keyboard.press('Enter')
            assert page.locator('#home-note-song .home-note-close').evaluate('el=>el===document.activeElement')
            page.keyboard.press('Tab')
            assert page.locator('#home-note-song a').first.evaluate('el=>el===document.activeElement')
            page.keyboard.press('Escape')
            assert not errors, errors
            results.append({'width': width, 'theme': theme, 'layout_shift': sum(shifts), 'errors': errors, 'notes': 2})
            context.close()
    context = browser.new_context(java_script_enabled=False, reduced_motion='reduce', viewport={'width': 390, 'height': 844})
    page = context.new_page()
    page.goto(args.url)
    assert page.locator('a[data-home-note]').count() == 2
    for ident in ['song', 'cosmos']:
        page.locator(f'[data-home-note="{ident}"]').click()
        assert page.locator(f'#home-note-{ident}').is_visible()
        assert page.url.endswith(f'#home-note-{ident}')
    page.screenshot(path=str(out / '390-no-js.png'))
    results.append({'no_js': 'both anchor targets and source links accessible'})
    browser.close()
(out / 'browser-results.json').write_text(json.dumps(results, ensure_ascii=False, indent=2))
print(json.dumps(results, ensure_ascii=False, indent=2))
