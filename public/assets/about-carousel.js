// Two adjacent faces of the same solid: portrait, then information.
// The gallery has its own scroll settings; About always turns one page per gesture.
const aboutCarousel = (() => {
  const page = document.querySelector('.about-page');
  const deck = page.querySelector('.about-deck');
  const rotor = page.querySelector('.about-rotor');
  const faces = [...page.querySelectorAll('.about-face')];
  const slides = [...page.querySelectorAll('[data-about-page]')];
  const buttons = [...page.querySelectorAll('[data-about-target]')];
  const bars = buttons.map(button => button.firstElementChild);
  const status = page.querySelector('.about-status');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const wheel = galleryState.createWheelStepper({ singleStep: true });
  const pointers = new Set();
  const entryPage = 1; // Open About on the information face.
  let position = entryPage;
  let target = entryPage;
  let selected = -1;
  let frame = 0;
  let gesture = null;
  let suppressClickUntil = 0;
  let idleFrame = 0;
  let manuallyControlled = false;
  let captured = false;
  let entrance = null;
  let depth = 188.5;
  let perspective = 1100;

  const available = () => !page.hidden && !entrance && !siteLoader.active && !document.body.hasAttribute('data-about-opening')
    && !document.querySelector('dialog[open]');

  const documentLocked = () => !page.hidden && document.body.dataset.view === 'about'
    && !document.querySelector('dialog[open]') && (window.visualViewport?.scale ?? 1) <= 1.01;

  function pinDocument() {
    // Cancel a restored offset or residual momentum on entry/toolbar changes.
    // Do not lock the visual viewport while the user is zoomed in.
    if (documentLocked() && (window.scrollX || window.scrollY)) window.scrollTo(0, 0);
  }

  // Safari may start a native pan before pointermove crosses the swipe threshold.
  // Cover the header and empty edges as well as the carousel, but keep pinch zoom.
  window.addEventListener('touchmove', event => {
    if (documentLocked() && event.touches.length === 1 && event.cancelable) event.preventDefault();
  }, { capture: true, passive: false });
  for (const type of ['scroll', 'resize', 'pageshow']) {
    window.addEventListener(type, pinDocument, { passive: true });
  }

  function resetBars() {
    bars.forEach(bar => bar.style.setProperty('--about-countdown', '1'));
  }

  function stopAutoplay(reset = true) {
    cancelAnimationFrame(idleFrame);
    idleFrame = 0;
    bars.forEach(bar => delete bar.dataset.counting);
    if (reset) resetBars();
  }

  const canAutoplay = () => available() && !captured && !manuallyControlled
    && !document.hidden && !reducedMotion.matches && !frame && !gesture && !pointers.size
    && !slides[target].matches(':focus-within, :hover')
    && !document.querySelector('.site-header[data-menu-open="true"]');

  function startIdleCountdown() {
    if (frame || captured) { stopAutoplay(false); return; }
    stopAutoplay();
    if (!canAutoplay()) return;
    // Allow time to read the bio. The portrait keeps its original short timer.
    const idleDuration = target === entryPage ? 30000 : 3000;
    const deadline = performance.now() + idleDuration;
    const bar = bars[target];
    // The timer is linear; only the handoff between active bars is eased.
    bar.dataset.counting = 'true';
    const tick = now => {
      idleFrame = 0;
      if (!canAutoplay()) { stopAutoplay(); return; }
      const remaining = Math.max(0, (deadline - now) / idleDuration);
      bar.style.setProperty('--about-countdown', String(remaining));
      if (remaining > 0) idleFrame = requestAnimationFrame(tick);
      else goTo((target + 1) % slides.length, { announce: false });
    };
    idleFrame = requestAnimationFrame(tick);
  }

  function noteActivity(event) {
    if (page.hidden || manuallyControlled) return;
    if (event.buttons) stopAutoplay();
    else startIdleCountdown();
  }

  function paint() {
    const settled = Number.isInteger(position);
    rotor.toggleAttribute('data-settled', settled);
    rotor.style.transform = settled ? 'none'
      : `translateZ(calc(-1 * var(--about-depth))) rotateY(${-position * 90}deg)`;
    faces.forEach((face, index) => {
      const facing = Math.cos((index - position) * Math.PI / 2);
      // Safari can composite transformed text/backdrop filters through a hidden
      // backface. Cull the entire front surface, including its child layers.
      // Use the perspective camera, so edge-on faces disappear at the right angle.
      const visible = facing * (perspective + depth) > depth;
      face.style.visibility = visible ? '' : 'hidden';
      face.style.opacity = visible ? '1' : '0';
      face.style.setProperty('--about-shade', String((1 - Math.max(0, facing)) * .16));
    });
    const current = Math.round(position);
    if (current === selected) return;
    selected = current;
    slides.forEach((slide, index) => {
      if (index !== current && slide.contains(document.activeElement)) buttons[current].focus({ preventScroll: true });
      slide.inert = index !== current;
      slide.setAttribute('aria-hidden', String(index !== current));
    });
    buttons.forEach((button, index) => {
      if (index === current) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    resetBars();
  }

  function releaseEntrance() {
    if (!entrance) return;
    siteLoader.revealMarks(1);
    const navigation = entrance.navigation;
    entrance = null;
    delete page.dataset.entering;
    for (const [control, inert] of navigation) control.inert = inert;
  }

  function finishEntrance() {
    if (!entrance?.playing || position !== entryPage) return;
    releaseEntrance();
    if (!page.hidden) page.focus({ preventScroll: true });
  }

  function goTo(index, { immediate = false, announce = true, manual = false } = {}) {
    const next = Math.max(0, Math.min(slides.length - 1, index));
    if (manual) {
      manuallyControlled = true;
      stopAutoplay();
    }
    if (!immediate && next === target && (frame || position === target)) return;
    // Keep the depleted red bar until the incoming face becomes active.
    stopAutoplay(false);
    cancelAnimationFrame(frame);
    frame = 0;
    target = next;
    if (immediate || reducedMotion.matches) {
      position = target;
      paint();
      finishEntrance();
      if (announce) status.textContent = siteLanguage.text(`${target + 1} of ${slides.length} — ${target ? 'Information' : 'Portrait'}`);
      startIdleCountdown();
      return;
    }
    const from = position;
    const started = performance.now();
    const duration = 620 * Math.max(.65, Math.abs(target - from));
    const tick = now => {
      const t = Math.min(1, (now - started) / duration);
      // Smooth acceleration and a longer landing, without a spring overshoot.
      const eased = t ** 3 * (20 - 45 * t + 36 * t ** 2 - 10 * t ** 3);
      if (entrance?.playing) siteLoader.revealMarks(eased);
      position = from + (target - from) * eased;
      paint();
      if (t < 1) frame = requestAnimationFrame(tick);
      else {
        frame = 0;
        finishEntrance();
        if (announce) status.textContent = siteLanguage.text(`${target + 1} of ${slides.length} — ${target ? 'Information' : 'Portrait'}`);
        startIdleCountdown();
      }
    };
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    const width = deck.getBoundingClientRect().width;
    if (!width) return;
    // Transform layout dimensions, never the rotating bounding box.
    depth = width / 2;
    perspective = width * 3;
    deck.style.setProperty('--about-depth', `${depth}px`);
    deck.style.setProperty('--about-perspective', `${perspective}px`);
    deck.style.setProperty('--about-content-scale', String(width / 377));
    if (!captured) paint();
  }
  new ResizeObserver(resize).observe(deck);

  buttons.forEach(button => button.addEventListener('click', () => {
    if (!available()) return;
    wheel.reset();
    goTo(Number(button.dataset.aboutTarget), { manual: true });
  }));

  function step(direction) {
    goTo((target + direction + slides.length) % slides.length, { manual: true });
  }

  function scroll(delta) {
    if (!available()) return;
    // Start from the middle so either direction works on both sides of the card.
    const next = wheel.push(delta, performance.now(), 1, 3);
    if (next !== null) step(next - 1);
  }

  window.addEventListener('keydown', event => {
    if (!available() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
      || event.target.closest?.('input, textarea, select, [contenteditable="true"], .site-header')) return;
    if (event.key === ' ' && event.target.closest?.('button, a')) return;
    const direction = { ArrowDown: 1, PageDown: 1,
      ArrowUp: -1, PageUp: -1, ' ': event.shiftKey ? -1 : 1 }[event.key];
    if (!direction && !['Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (event.repeat) return;
    wheel.reset();
    if (direction) step(direction);
    else goTo(event.key === 'Home' ? 0 : slides.length - 1, { manual: true });
  });

  window.addEventListener('pointerdown', event => {
    if (!available()) return;
    stopAutoplay();
    if (event.pointerType === 'touch') pointers.add(event.pointerId);
    if (pointers.size > 1) { gesture = null; return; }
    if (event.button !== 0 || event.ctrlKey || event.metaKey || (window.visualViewport?.scale ?? 1) > 1.01
      || event.target.closest?.('button, a, .site-header, .instruments')) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, fired: false };
  }, { passive: true });
  window.addEventListener('pointermove', event => {
    if (!available() || !gesture || event.pointerId !== gesture.id) return;
    if (gesture.fired) { if (event.cancelable) event.preventDefault(); return; }
    const dx = gesture.x - event.clientX, dy = gesture.y - event.clientY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    gesture.fired = true;
    if (event.cancelable) event.preventDefault();
    page.setPointerCapture(event.pointerId);
    suppressClickUntil = performance.now() + 500;
    wheel.reset();
    if (Math.abs(dx) > Math.abs(dy)) {
      manuallyControlled = true;
      stopAutoplay();
      page.dispatchEvent(new CustomEvent('dv:about-back'));
      return;
    }
    step(Math.sign(dy));
  }, { passive: false });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, event => {
    pointers.delete(event.pointerId);
    if (gesture?.id === event.pointerId) {
      if (gesture.fired) suppressClickUntil = performance.now() + 500;
      gesture = null;
      if (page.hasPointerCapture(event.pointerId)) page.releasePointerCapture(event.pointerId);
    }
    startIdleCountdown();
  }, { passive: true });
  page.addEventListener('dragstart', event => event.preventDefault());
  page.addEventListener('click', event => {
    if (!event.detail || performance.now() >= suppressClickUntil) return;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) goTo(target, { immediate: true, announce: false });
    else startIdleCountdown();
  });
  for (const type of ['pointermove', 'keydown', 'wheel']) {
    window.addEventListener(type, noteActivity, { passive: true, capture: true });
  }
  document.addEventListener('visibilitychange', startIdleCountdown);
  // Resume only once the shared section turn, menu, or dialog has finished.
  const idleObserver = new MutationObserver(startIdleCountdown);
  idleObserver.observe(document.body, { attributes: true, attributeFilter: ['data-about-opening'] });
  idleObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-site-loading'] });
  idleObserver.observe(document.querySelector('.site-header'), { attributes: true, attributeFilter: ['data-menu-open'] });
  document.querySelectorAll('dialog').forEach(dialog => {
    idleObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  });

  return Object.freeze({
    get entering() { return Boolean(entrance); },
    scroll,
    showInfo() { if (available()) goTo(entryPage, { manual: true }); },
    enter({ reset = true, intro = false } = {}) {
      releaseEntrance();
      captured = false;
      if (reset) manuallyControlled = false;
      wheel.reset();
      pinDocument();
      resize();
      if (intro && !reducedMotion.matches) {
        entrance = {
          playing: false,
          navigation: [page, document.querySelector('.site-header'), document.querySelector('.skip-link')]
            .filter(Boolean).map(control => [control, control.inert]),
        };
        for (const [control] of entrance.navigation) control.inert = true;
        page.dataset.entering = 'preparing';
      }
      goTo(entrance ? 0 : reset ? entryPage : target, { immediate: true, announce: false });
    },
    playEntrance() {
      if (!entrance || entrance.playing || page.hidden || siteLoader.active) return;
      entrance.playing = true;
      page.dataset.entering = 'playing';
      // Reuse the normal adjacent-face turn, easing and Safari face culling.
      goTo(entryPage, { announce: false });
    },
    leave() {
      releaseEntrance();
      stopAutoplay();
      captured = false;
      cancelAnimationFrame(frame);
      frame = 0;
      gesture = null;
      pointers.clear();
      wheel.reset();
    },
    captureFaces() {
      // Keep both adjoining faces and the visible angle, even if back is pressed
      // during a page turn. Replacing the portrait with information breaks the solid.
      cancelAnimationFrame(frame);
      frame = 0;
      captured = true;
      stopAutoplay();
      return {
        faces: slides,
        position,
        resume() {
          captured = false;
          if (position !== target) goTo(target, { announce: false });
          else startIdleCountdown();
        },
      };
    },
    resize,
  });
})();
