// A task-progress counter. The digits have no mask: their travel and blur remain
// visible above and below the 15px baseline, as in the loading-screen design.
const siteLoader = (() => {
  const root = document.documentElement;
  const element = document.querySelector('.site-loader');
  const counter = element.querySelector('.site-loader-counter');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const studio = root.hasAttribute('data-studio-stage');
  const marks = [...document.querySelectorAll('.registration-marks > .mark')].map(mark => {
    const fill = document.createElement('span');
    fill.className = 'loader-mark-fill';
    mark.append(fill);
    return { fill, axis: mark.matches('.mark-top, .mark-bottom') ? 'Y' : 'X' };
  });
  let active = false;
  let studioPreview = false;
  let frame = 0;
  let value = 0;
  let target = 0;
  let shown = 0;
  let startedAt = 0;
  let previousTime = 0;
  let lastDigitTime = 0;
  let completedAt = 0;
  let resolveCompletion = null;
  let completion = null;
  let exitAnimation = null;
  let markAnimations = [];
  let markMotion = null;
  let markAmount = 0;
  let followEntrance = false;
  let entranceMarksActive = false;
  const interfaceAnimations = new Set();
  const digitAnimations = new Map();
  const digitDuration = 420;
  const digitInterval = 460;
  const minimumDuration = 600;

  function paintMarks(amount) {
    markAmount = amount;
    for (const { fill, axis } of marks) fill.style.transform = `scale${axis}(${amount})`;
  }

  function revealMarks(progress) {
    if (!entranceMarksActive) return;
    const flow = reducedMotion.matches ? 1 : Math.max(0, Math.min(1, progress));
    paintMarks(1 - flow);
    if (flow === 1) entranceMarksActive = false;
  }

  function digitEase(progress) {
    return progress ** 3 * (progress * (progress * 6 - 15) + 10);
  }

  function paintGlyph(glyph, offset, opacity, blur) {
    glyph.style.transform = `translate3d(0, ${offset}px, 0) scale(${.82 + .18 * opacity})`;
    glyph.style.opacity = String(opacity);
    glyph.style.webkitFilter = glyph.style.filter = `blur(${blur}px)`;
  }

  function finishDigit(slot) {
    const motion = digitAnimations.get(slot);
    if (!motion) return;
    motion.previous?.remove();
    paintGlyph(motion.next, 0, 1, 0);
    slot.removeAttribute('data-rolling');
    digitAnimations.delete(slot);
  }

  function paintDigits(now) {
    // Keep progress, translation and blur on one clock. Short, separately
    // started glyph animations can miss their visible middle frames on iOS.
    for (const [slot, motion] of digitAnimations) {
      const progress = Math.min(1, (now - motion.started) / digitDuration);
      if (progress === 1 || reducedMotion.matches) { finishDigit(slot); continue; }
      const eased = digitEase(progress);
      paintGlyph(motion.next, 13 * (1 - eased), eased, 4 * (1 - eased));
      if (motion.previous) paintGlyph(motion.previous, -13 * eased, 1 - eased, 4 * eased);
    }
    if (markMotion) {
      const progress = reducedMotion.matches ? 1 : Math.min(1, (now - markMotion.started) / digitDuration);
      paintMarks(markMotion.from + (markMotion.to - markMotion.from) * digitEase(progress));
      if (progress === 1) markMotion = null;
    }
  }

  function draw(number, animate = true, now = performance.now()) {
    // Reserve all three places from the first paint, so 099 → 100 never shifts
    // the counter or the existing digits horizontally.
    const digits = String(number).padStart(3, '0');
    while (counter.children.length < digits.length) {
      counter.prepend(document.createElement('span'));
    }
    while (counter.children.length > digits.length) counter.firstElementChild.remove();
    [...counter.children].forEach((slot, index) => {
      slot.className = 'loader-digit';
      if (slot.dataset.digit === digits[index]) return;
      finishDigit(slot);
      const previous = slot.lastElementChild;
      const next = document.createElement('span');
      next.className = 'loader-glyph';
      next.textContent = digits[index];
      slot.dataset.digit = digits[index];
      if (animate && !reducedMotion.matches) {
        // Set the starting pose before insertion so Safari never paints the
        // new digit at its final position for a frame. Nothing clips its blur.
        paintGlyph(next, 13, 0, 4);
        slot.setAttribute('data-rolling', '');
        digitAnimations.set(slot, { previous, next, started: now });
      } else {
        previous?.remove();
      }
      slot.append(next);
    });
    // The lines follow the visible counter, including its easing and duration,
    // rather than racing ahead to the next internal preparation value.
    markMotion = animate && !reducedMotion.matches
      ? { from: markAmount, to: number / 100, started: now } : null;
    if (!markMotion) paintMarks(number / 100);
    shown = number;
    element.setAttribute('aria-valuenow', String(number));
  }

  function revealInterface() {
    if (reducedMotion.matches || (studio && !studioPreview)) return;
    const controls = [...document.querySelectorAll(
      '.site-header .brand, .site-header .nav-item, .mobile-menu-toggle, '
      + '.coordinates, .project-indicator, .utility-button, .site-footer',
    )].map(control => ({ control, style: getComputedStyle(control) }))
      .filter(({ control, style }) => style.display !== 'none' && style.visibility === 'visible'
        && control.getClientRects().length);
    for (const { control, style } of controls) {
      const base = style.transform === 'none' ? '' : style.transform;
      const origin = control.classList.contains('site-footer') ? '0% 50%' : '50% 50%';
      // Match the existing interface transitions, with a small independent
      // offset per button. Hidden mobile-menu buttons keep their own animation.
      const animation = control.animate([
        { opacity: 0, transform: `${base} scale(.82)`, filter: 'blur(8px)', transformOrigin: origin },
        { opacity: style.opacity, transform: style.transform, filter: style.filter, transformOrigin: origin },
      ], {
        duration: 260 + Math.random() * 120,
        delay: 40 + Math.random() * 100,
        easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'both',
      });
      interfaceAnimations.add(animation);
      animation.onfinish = () => { animation.cancel(); interfaceAnimations.delete(animation); };
    }
  }

  function cancel({ reveal = false, keepMarks = false } = {}) {
    active = false;
    cancelAnimationFrame(frame);
    frame = 0;
    exitAnimation?.cancel();
    exitAnimation = null;
    markAnimations.forEach(animation => animation.cancel());
    markAnimations = [];
    markMotion = null;
    entranceMarksActive = keepMarks && !reducedMotion.matches && (!studio || studioPreview);
    followEntrance = false;
    paintMarks(entranceMarksActive ? 1 : 0);
    for (const slot of digitAnimations.keys()) finishDigit(slot);
    counter.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    interfaceAnimations.forEach(animation => animation.cancel());
    interfaceAnimations.clear();
    root.removeAttribute('data-site-loading');
    // Install backwards-filled animations in the same frame that reveals the
    // page, before resolving the promise that starts the 3D entrance.
    if (reveal) revealInterface();
    resolveCompletion?.();
    resolveCompletion = null;
    completion = null;
  }

  function exit() {
    if (reducedMotion.matches) { cancel({ reveal: true }); return; }
    const keepMarks = followEntrance;
    const animation = exitAnimation = counter.animate([
      { transform: 'translateY(0)', opacity: 1, filter: 'blur(0px)' },
      { transform: 'translateY(-8px)', opacity: 0, filter: 'blur(6px)' },
    ], { duration: 180, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
    // A 3D entrance owns the line retraction after the counter leaves. Routes
    // without an entrance retain the short standalone exit.
    markAnimations = keepMarks ? [] : marks.map(({ fill, axis }) => fill.animate([
      { transform: `scale${axis}(1)` },
      { transform: `scale${axis}(0)` },
    ], { duration: 320, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'forwards' }));
    Promise.all([animation, ...markAnimations].map(item => item.finished)).then(() => {
      if (active && exitAnimation === animation) cancel({ reveal: true, keepMarks });
    }).catch(() => { /* An interrupted load clears both counter and marks. */ });
  }

  function tick(now) {
    frame = 0;
    if (!active) return;
    const elapsed = Math.min(64, now - previousTime);
    previousTime = now;
    paintDigits(now);
    // Pace the counter across the minimum duration without delaying any data
    // or media requests. Real preparation progress remains the upper bound.
    const pacedTarget = Math.min(target, 100 * Math.min(1, (now - startedAt) / minimumDuration));
    value = reducedMotion.matches ? pacedTarget : value + (pacedTarget - value) * (1 - Math.exp(-elapsed / 140));
    if (pacedTarget - value < .35) value = pacedTarget;
    const next = Math.floor(value);
    if (next !== shown && (reducedMotion.matches || now - lastDigitTime >= digitInterval)) {
      draw(next, true, now);
      lastDigitTime = now;
      if (next === 100) completedAt = now;
    }
    if (shown === 100 && now - completedAt >= (reducedMotion.matches ? 0 : digitDuration + 40)) {
      exit();
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function begin({ preview = false, paused = false } = {}) {
    if ((studio && !preview) || active) return;
    studioPreview = studio && preview;
    followEntrance = entranceMarksActive = false;
    interfaceAnimations.forEach(animation => animation.cancel());
    interfaceAnimations.clear();
    active = true;
    value = target = shown = completedAt = 0;
    startedAt = previousTime = lastDigitTime = performance.now();
    paintMarks(0);
    counter.replaceChildren();
    draw(0, false);
    root.setAttribute('data-site-loading', '');
    // The studio's reset frame holds 000 until Play/recording explicitly starts.
    if (!studioPreview || !paused) frame = requestAnimationFrame(tick);
  }

  function progress(next) {
    if (active) target = Math.max(target, Math.min(100, next));
  }

  function complete({ followEntrance: withEntrance = false } = {}) {
    if (!active) return Promise.resolve();
    if (withEntrance) followEntrance = true;
    if (!completion) completion = new Promise(resolve => { resolveCompletion = resolve; });
    progress(100);
    return completion;
  }

  // Some 3D faces explicitly restore visibility on their children. They must
  // not accept a click or keyboard activation behind the loading screen.
  window.addEventListener('click', event => {
    if (!active) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });
  window.addEventListener('keydown', event => {
    if (studioPreview && event.key === ' ') return;
    if (active && !event.ctrlKey && !event.metaKey && ['Tab', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { capture: true });

  if (studio) root.removeAttribute('data-site-loading');
  else begin();
  return Object.freeze({ get active() { return active; }, begin, progress, complete, cancel, revealMarks });
})();
