(() => {
  const root = document.documentElement;
  const drawer = document.querySelector('.site-header');
  const toggle = document.querySelector('.mobile-drawer-toggle');
  const closeButton = document.querySelector('.mobile-drawer-close');
  const backdrop = document.querySelector('.mobile-drawer-backdrop');
  if (!drawer || !toggle || !closeButton || !backdrop) return;

  // Match the existing mobile-only header breakpoint, including phone landscape.
  const mobile = matchMedia('(max-width: 700px), (max-width: 900px) and (max-height: 500px)');
  const hasModal = () => !!document.querySelector('dialog[open]');
  let opened = false;
  let gesture = null;
  let ignoreClickUntil = 0;

  function resetGesture() {
    document.removeEventListener('touchmove', onTouchMove);
    if (gesture?.dragging) {
      root.classList.remove('mobile-drawer-dragging');
      drawer.style.removeProperty('transform');
      backdrop.style.removeProperty('opacity');
    }
    gesture = null;
  }

  function setOpen(value, restoreFocus = true) {
    opened = value && mobile.matches;
    root.classList.toggle('mobile-drawer-open', opened);
    toggle.setAttribute('aria-expanded', String(opened));
    drawer.inert = mobile.matches && !opened;
    if (opened) {
      drawer.setAttribute('role', 'dialog');
      drawer.setAttribute('aria-modal', 'true');
      drawer.setAttribute('aria-labelledby', 'mobile-drawer-title');
      window.dispatchEvent(new Event('portfolio:drawer-open'));
      closeButton.focus({ preventScroll: true });
    } else {
      drawer.removeAttribute('role');
      drawer.removeAttribute('aria-modal');
      drawer.removeAttribute('aria-labelledby');
      if (restoreFocus && mobile.matches) toggle.focus({ preventScroll: true });
    }
  }

  function syncViewport() {
    resetGesture();
    setOpen(false, false);
  }
  root.classList.add('mobile-drawer-ready');
  syncViewport();
  mobile.addEventListener('change', syncViewport);

  toggle.addEventListener('click', () => { if (!hasModal()) setOpen(true); });
  closeButton.addEventListener('click', () => setOpen(false));
  backdrop.addEventListener('click', () => setOpen(false));

  // Close before the existing contact-terminal handler runs; keep its behaviour.
  drawer.addEventListener('click', event => {
    if (!opened || !event.target.closest('a[href^="#"]')) return;
    setOpen(false);
  }, true);
  document.querySelector('#contact-terminal')?.addEventListener('close', () => {
    if (mobile.matches && !opened && (document.activeElement === document.body ||
        drawer.contains(document.activeElement))) toggle.focus({ preventScroll: true });
  });

  document.querySelector('footer a[href="#top"]')?.addEventListener('click', event => {
    if (!mobile.matches) return;
    event.preventDefault();
    window.scrollTo({ top: 0 });
  });

  document.addEventListener('keydown', event => {
    if (!opened || hasModal()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === 'Tab') {
      const controls = [closeButton, ...drawer.querySelectorAll('nav a[href], .theme-option:not(:disabled)')];
      // The visual order is title, links, then theme (the old desktop DOM places theme first).
      const ordered = [controls[0], ...controls.slice(1).filter(el => el.matches('a')),
        ...controls.slice(1).filter(el => el.matches('button'))];
      const index = ordered.indexOf(document.activeElement);
      const next = index < 0 ? (event.shiftKey ? ordered.length - 1 : 0) :
        (index + (event.shiftKey ? -1 : 1) + ordered.length) % ordered.length;
      event.preventDefault();
      ordered[next].focus();
    }
  });

  document.addEventListener('touchstart', event => {
    if (!mobile.matches || hasModal() || root.classList.contains('boot-intro-active') ||
        event.touches.length !== 1) { resetGesture(); return; }
    const touch = event.touches[0];
    const target = event.target;
    // A rightward swipe can start anywhere on the page, not just at the edge.
    // Native controls and genuinely scrollable horizontal regions retain their gestures.
    if (!opened) {
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
      for (let node = target; node && node !== document.body; node = node.parentElement) {
        const overflow = getComputedStyle(node).overflowX;
        if ((overflow === 'auto' || overflow === 'scroll') && node.scrollWidth > node.clientWidth + 2) return;
      }
    }
    if (opened && !drawer.contains(target) && target !== backdrop) return;
    gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY,
      start: performance.now(), dx: 0, dragging: false, wasOpen: opened };
    // Only intercept motion while deciding whether the touch is a horizontal drawer gesture.
    document.addEventListener('touchmove', onTouchMove, { passive: false });
  }, { passive: true });

  function onTouchMove(event) {
    if (!gesture) return;
    if (event.touches.length !== 1) { resetGesture(); return; }
    const touch = event.touches[0];
    if (touch.identifier !== gesture.id) { resetGesture(); return; }
    const dx = touch.clientX - gesture.x;
    const dy = touch.clientY - gesture.y;
    if (!gesture.dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { resetGesture(); return; }
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
      if ((gesture.wasOpen && dx > 0) || (!gesture.wasOpen && dx < 0)) { resetGesture(); return; }
      if (!event.cancelable) { resetGesture(); return; }
      gesture.dragging = true;
      root.classList.add('mobile-drawer-dragging');
    }
    if (event.cancelable) event.preventDefault();
    gesture.dx = dx;
    const width = drawer.getBoundingClientRect().width || 320;
    const progress = Math.max(0, Math.min(1, (gesture.wasOpen ? 1 : 0) + dx / width));
    // Update the two composited elements, not inherited variables on the entire page.
    drawer.style.transform = 'translate3d(' + ((progress - 1) * 100) + '%,0,0)';
    backdrop.style.opacity = String(progress);
  }

  document.addEventListener('touchend', event => {
    if (!gesture || !Array.from(event.changedTouches).some(touch => touch.identifier === gesture.id)) return;
    if (!gesture.dragging) { resetGesture(); return; }
    if (event.cancelable) event.preventDefault();
    const distance = Math.abs(gesture.dx);
    const velocity = distance / Math.max(1, performance.now() - gesture.start);
    const directed = gesture.wasOpen ? gesture.dx < 0 : gesture.dx > 0;
    // A swipe starting near the right side has less room to travel.
    const available = Math.max(0, window.innerWidth - gesture.x);
    const threshold = gesture.wasOpen ? 95 : Math.max(24, Math.min(95, available * .55));
    const flickThreshold = Math.min(36, threshold);
    const commit = directed && (distance >= threshold || (distance >= flickThreshold && velocity > .45));
    const next = commit ? !gesture.wasOpen : gesture.wasOpen;
    ignoreClickUntil = performance.now() + 350;
    resetGesture();
    setOpen(next, commit);
  }, { passive: false });

  document.addEventListener('touchcancel', resetGesture, { passive: true });
  document.addEventListener('click', event => {
    // Suppress a synthetic tap following a completed horizontal drag.
    if (performance.now() < ignoreClickUntil && event.detail !== 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
})();
