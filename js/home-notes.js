(() => {
  'use strict'
  const intro = document.querySelector('.personal-intro')
  const notes = document.querySelector('.home-notes')
  if (!intro || !notes) return
  const narrow = matchMedia('(max-width:1000px)')
  const triggers = [...intro.querySelectorAll('[data-home-note]')]
  const panels = [...notes.querySelectorAll('.home-note')]
  const panelFor = trigger => document.getElementById(trigger.getAttribute('aria-controls'))
  const clamp = (value,min,max) => Math.max(min,Math.min(value,max))
  triggers.forEach(anchor => {
    anchor.setAttribute('aria-controls',anchor.hash.slice(1))
    anchor.setAttribute('role','button')
    anchor.setAttribute('tabindex','0')
    anchor.setAttribute('aria-expanded','false')
    anchor.setAttribute('aria-haspopup','dialog')
    anchor.removeAttribute('href')
  })
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  const path = document.createElementNS(svg.namespaceURI,'path')
  svg.classList.add('home-note-leader')
  svg.setAttribute('aria-hidden','true')
  svg.append(path)
  svg.style.display = 'none'
  document.body.append(svg)
  let active = null
  let pinned = false
  let frame = 0
  let switchTimer
  let pending = null
  let restore = false
  function cancelSwitch() { clearTimeout(switchTimer); pending = null }
  function pin() {
    if (!active) return
    pinned = true
    panelFor(active).setAttribute('data-pinned','')
    cancelSwitch()
  }
  function schedulePlace() {
    if (frame) return
    frame = requestAnimationFrame(() => { frame = 0; place() })
  }
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let cursor = null;
  let fragmentIndex = null;
  let lastPosition = null;

  function resetCursorConnector(selected = true) {
    if (selected) cursor = null;
    fragmentIndex = null;
    lastPosition = null;
  }

  function trackCursor(event) {
    if (event.pointerType !== 'mouse' || !event.isTrusted) return;

    cursor = {
      x: event.clientX,
      y: event.clientY,
      target: event.target
    };

    if (active && !pinned && !narrow.matches) {
      schedulePlace();
    }
  }

  document.addEventListener('pointermove', trackCursor, {capture: true, passive: true});
  document.addEventListener('pointerout',event => {
    if (active && !pinned && !narrow.matches && event.pointerType === 'mouse' && event.relatedTarget === null) dismiss()
  })
  reducedMotion.addEventListener('change', schedulePlace);

  function cursorFragment(trigger, tracking) {
    const rects = Array.from(trigger.getClientRects())
      .filter(rect => rect.width && rect.height);

    if (!rects.length) return null;

    if (tracking) {
      const { x, y, target } = cursor;

      if (trigger.contains(target)) {
        const hit = rects.findIndex(rect =>
          x >= rect.left && x <= rect.right &&
          y >= rect.top && y <= rect.bottom
        );

        if (hit !== -1) fragmentIndex = hit;
      }

      if (fragmentIndex === null) {
        let nearest = Infinity;

        rects.forEach((rect, index) => {
          const dx = x - clamp(x, rect.left, rect.right);
          const dy = y - clamp(y, rect.top, rect.bottom);
          const distance = dx * dx + dy * dy;

          if (distance < nearest) {
            nearest = distance;
            fragmentIndex = index;
          }
        });
      }
    }

    return rects[Math.min(fragmentIndex ?? 0, rects.length - 1)];
  }

  function place() {
    if (!active || narrow.matches) {
      svg.style.display = 'none';
      path.removeAttribute('d');
      return;
    }

    const panel = panelFor(active);
    if (!panel || !active.isConnected || !panel.isConnected) {
      path.removeAttribute('d');
      return;
    }

    const paragraph = active.closest('p');
    const paragraphBox = paragraph.getBoundingClientRect();
    const offscreen = paragraphBox.bottom <= 0 || paragraphBox.top >= innerHeight || paragraphBox.right <= 0 || paragraphBox.left >= innerWidth;
    const lineHeight = parseFloat(getComputedStyle(paragraph).lineHeight);
    const padding = Math.min(96, Number.isFinite(lineHeight) ? lineHeight * 3 : 72);
    if (offscreen || (!pinned && cursor && distance(paragraphBox,cursor.x,cursor.y) > padding ** 2)) {
      dismiss(panel.contains(document.activeElement));
      return;
    }

    const tracking = !pinned && !reducedMotion.matches && cursor !== null;
    const fragment = cursorFragment(active, tracking);

    if (!fragment) {
      path.removeAttribute('d');
      return;
    }

    const inset = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(300, Math.max(0, vw - inset * 2));

    panel.dataset.placement = tracking ? 'cursor-phi' : 'margin-direct';
    panel.style.width = `${width}px`;
    panel.style.maxHeight = `${Math.max(0, Math.min(420, vh - inset * 2))}px`;

    const height = panel.getBoundingClientRect().height;
    const maxLeft = Math.max(inset, vw - width - inset);
    const maxTop = Math.max(inset, vh - height - inset);

    let left, top, endX;

    if (pinned && lastPosition?.trigger === active) {
      left = clamp(lastPosition.left, inset, maxLeft);
      top = clamp(lastPosition.top, inset, maxTop);
      endX = clamp(lastPosition.endX, fragment.left, fragment.right);
    } else if (tracking) {
      const { x: cursorX, y: cursorY } = cursor;
      const bounds = intro.getBoundingClientRect();
      const right = vw - bounds.right >= bounds.left;
      const desiredLeft = right ? cursorX + 14 : cursorX - width - 14;
      const desiredTop = Math.max(fragment.bottom + 14, cursorY + 12);

      left = clamp(desiredLeft, inset, maxLeft);
      top = clamp(desiredTop, inset, maxTop);
      endX = clamp(cursorX, fragment.left, fragment.right);
    } else {
      const bounds = intro.getBoundingClientRect();
      const right = vw - bounds.right >= bounds.left;

      left = clamp(
        right ? bounds.right + 24 : bounds.left - width - 24,
        inset,
        maxLeft
      );
      top = clamp(paragraphBox.top, inset, maxTop);
      endX = right ? fragment.right : fragment.left;
    }

    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;

    lastPosition = { trigger: active, left, top, endX };

    const startX = endX <= left + width / 2 ? left : left + width;
    const endY = fragment.bottom + 3;

    svg.style.display = '';
    svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    path.setAttribute('d', `M ${startX} ${top} L ${endX} ${endY}`);
  }

  function dismiss(returnFocus = false) {
    cancelSwitch()
    if (!active) return
    const previous = active
    resetCursorConnector()
    panels.forEach(panel => { panel.hidden = true; panel.removeAttribute('data-pinned') })
    triggers.forEach(trigger => trigger.setAttribute('aria-expanded','false'))
    active = null
    pinned = false
    svg.style.display = 'none'
    if (returnFocus) {
      restore = true
      previous.focus({preventScroll:true})
      restore = false
    }
  }
  panels.forEach(panel => {
    panel.hidden = true
    panel.setAttribute('role','dialog')
    panel.tabIndex = -1
    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'home-note-close'
    close.textContent = '닫기'
    close.addEventListener('click',() => dismiss(true))
    panel.prepend(close)
    panel.addEventListener('click',pin)
    panel.addEventListener('focusin',pin)
  })
  notes.dataset.enhanced = ''
  function open(trigger,selected = false) {
    cancelSwitch()
    const selectedPanel = panelFor(trigger)
    panels.forEach(panel => {
      panel.hidden = panel !== selectedPanel
      panel.toggleAttribute('data-pinned',selected && panel === selectedPanel)
    })
    triggers.forEach(item => item.setAttribute('aria-expanded',String(item === trigger)))
    resetCursorConnector(selected)
    active = trigger
    pinned = selected
    place()
    if (selected && narrow.matches) {
      trigger.scrollIntoView({block:'start',behavior:'instant'})
      requestAnimationFrame(() => {
        const r = trigger.getBoundingClientRect(), top = panelFor(trigger).getBoundingClientRect().top
        if (r.bottom > top-16) window.scrollBy(0,r.bottom-top+24)
      })
    }
  }
  function distance(rect,x,y) {
    return Math.max(rect.left-x,0,x-rect.right)**2+Math.max(rect.top-y,0,y-rect.bottom)**2
  }
  intro.addEventListener('pointermove',event => {
    if (event.pointerType !== 'mouse' || narrow.matches || pinned) return
    const paragraph = event.target.closest('p')
    const candidates = paragraph ? [...paragraph.querySelectorAll('[data-home-note]')] : []
    if (!candidates.length) { cancelSwitch(); return }
    const nearest = candidates.reduce((best,item) => {
      const score = Math.min(...[...item.getClientRects()].map(r => distance(r,event.clientX,event.clientY)))
      return !best || score < best.score ? {item,score} : best
    },null)
    if (!active) { open(nearest.item); return }
    if (nearest.item === active) { cancelSwitch(); return }
    if (pending !== nearest.item) {
      cancelSwitch()
      pending = nearest.item
      switchTimer = setTimeout(() => open(nearest.item),180)
    }
  })
  intro.addEventListener('pointerleave',cancelSwitch)
  intro.addEventListener('focusin',event => {
    if (!restore && event.target.matches('[data-home-note]')) open(event.target,true)
  })
  triggers.forEach(trigger => {
    trigger.addEventListener('keydown',event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); trigger.click() }
    })
    trigger.addEventListener('click',() => {
      open(trigger,true)
      panelFor(trigger).querySelector('.home-note-close').focus({preventScroll:true})
    })
  })
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape' && active) { event.preventDefault(); dismiss(true) }
  })
  document.addEventListener('pointerdown',event => {
    if (active && !event.target.closest('.home-note, [data-home-note]')) dismiss()
  })
  document.addEventListener('focusin',event => {
    if (active && !event.target.closest('.home-note, [data-home-note]')) dismiss()
  })
  window.addEventListener('scroll',schedulePlace,{passive:true})
  window.addEventListener('resize',schedulePlace)
  new ResizeObserver(schedulePlace).observe(intro)
  panels.forEach(panel => new ResizeObserver(schedulePlace).observe(panel))
  const initial = triggers.find(trigger => `#${trigger.getAttribute('aria-controls')}` === location.hash)
  if (initial) open(initial,true)
})()
