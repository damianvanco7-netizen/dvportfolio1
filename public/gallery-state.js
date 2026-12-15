// Scroll boundaries and cube geometry are independent of the DOM.
const galleryState = Object.freeze({
  boundaryTolerance: 0.001,
  stepDuration: 480,
  projectColumnOffset(relative, { rowStep, numberSpace, previewSpace }) {
    const spread = value => {
      const t = Math.max(0, Math.min(1, value));
      return t * t * t * (10 - 15 * t + 6 * t * t);
    };
    // Reserve room for the preview below the active title and for the number
    // row above it. The same continuous curve works forwards and backwards;
    // no row is reindexed or teleported when the active project changes.
    return relative * rowStep + previewSpace * spread(relative) - numberSpace * spread(-relative);
  },
  caseTurnFrame(from, to, progress, connected, sourcePerspective = 1100) {
    const t = Math.max(0, Math.min(1, progress));
    const flow = t ** 3 * (20 - 45 * t + 36 * t ** 2 - 10 * t ** 3);
    const angle = flow * Math.PI / 2;
    const anchorY = from.y + from.height / 2;
    const destinationPerspective = Math.max(1100, to.width * 3);
    if (connected) {
      // Two adjacent faces of one solid. Their common vertical edge stays
      // identical in 3D even when the case is taller or slightly wider.
      const perspective = sourcePerspective + (destinationPerspective - sourcePerspective) * flow;
      const cameraX = from.x + from.width / 2 + (to.x + to.width / 2 - from.x - from.width / 2) * flow;
      const depth = (to.width + (from.width - to.width) * flow) / 2;
      const pose = (bounds, x, z, rotation) => ({
        cameraX, cameraY: anchorY, perspective, left: -bounds.width / 2,
        top: bounds.y - anchorY, x, z, rotation, origin: '50% 50%',
        facing: Math.cos(rotation) * (perspective - z) - Math.sin(rotation) * x > .001,
      });
      return {
        cover: pose(from, Math.sin(angle) * to.width / 2, Math.cos(angle) * to.width / 2 - depth, angle),
        tape: pose(to, -Math.cos(angle) * from.width / 2, Math.sin(angle) * from.width / 2 - depth, angle - Math.PI / 2),
      };
    }
    // On desktop the wider case opens at its own right edge, independently of
    // the smaller cover. Perspective is anchored at each hinge, so it cannot drift.
    const pose = (bounds, rotation, perspective) => ({
      cameraX: bounds.x + bounds.width, cameraY: anchorY, perspective,
      left: -bounds.width, top: bounds.y - anchorY, x: 0, z: 0,
      rotation, origin: '100% 50%', facing: Math.cos(rotation) > .000001,
    });
    return {
      cover: pose(from, angle, sourcePerspective),
      tape: pose(to, angle - Math.PI / 2, destinationPerspective),
    };
  },
  caseTurnExpandFrame(from, to, progress, sourcePerspective = 1100, view = null) {
    const turnEnd = .72;
    const expansionStart = .36;
    const t = Math.max(0, Math.min(1, progress));
    // Expansion picks up the last part of the turn instead of starting from
    // rest after it. The outgoing face keeps its original width throughout.
    const expansionTime = Math.max(0, (t - expansionStart) / (1 - expansionStart));
    const expansion = expansionTime ** 3 * (20 - 45 * expansionTime + 36 * expansionTime ** 2 - 10 * expansionTime ** 3);
    const initialScale = from.width / to.width;
    const scale = initialScale + (1 - initialScale) * expansion;
    // At depth, scale around the currently visible part of the tape, not its
    // offscreen cover. Back can shrink and turn without travelling to page top.
    const smallTop = from.y + (to.y - Math.max(0, to.y)) * initialScale;
    const tapeBounds = {
      x: from.x + (to.x - from.x) * expansion,
      y: smallTop + (to.y - smallTop) * expansion,
      width: to.width * scale,
      height: to.height * scale,
    };
    const startTop = Math.min(to.height, Math.max(0, -to.y));
    const startBottom = Math.min(to.height, startTop + from.height / initialScale);
    const finalTop = view ? Math.min(to.height, Math.max(0, view.top - to.y)) : 0;
    const finalBottom = view ? Math.min(to.height, Math.max(finalTop, view.bottom - to.y)) : to.height;
    // Reveal a cover-sized window into the whole tape. Target the paint viewport
    // so a very long case cannot exhaust the crop in the first few frames.
    const tapeCrop = {
      top: (startTop + (finalTop - startTop) * expansion) * scale,
      bottom: Math.max(0, (to.height - startBottom - (finalBottom - startBottom) * expansion) * scale),
    };
    return {
      ...this.caseTurnFrame(from, tapeBounds, Math.min(1, t / turnEnd), true, sourcePerspective),
      tapeBounds, tapeScale: scale, tapeCrop,
    };
  },
  caseRevealFrame(from, to, progress, mediaAspect = to.width / to.height, firstMediaHeight = to.height, cropTop = false, mode = 'lift', view = null) {
    if (![from.width, from.height, to.width, to.height, mediaAspect, firstMediaHeight].every(value => Number.isFinite(value) && value > 0)) return null;
    const t = Math.max(0, Math.min(1, progress));
    const mix = (a, b, amount) => a + (b - a) * amount;
    const coverScale = Math.max(from.width / mediaAspect, from.height) / Math.max(to.width / mediaAspect, firstMediaHeight);
    const ease = value => value * value * (3 - 2 * value);
    if (mode === 'center') {
      const reveal = ease(t);
      const centerY = from.y + from.height / 2 - to.y;
      // A stationary aperture opens equally above and below its original center.
      // Its final bounds include the entire tape, even below the viewport.
      const halfHeight = mix(from.height / 2, Math.max(centerY, to.height - centerY, from.height / 2), reveal);
      const initialContentY = from.y - to.y - (cropTop ? 0 : (firstMediaHeight * coverScale - from.height) / 2);
      return {
        x: (from.x + from.width / 2 - to.x - to.width / 2) * (1 - reveal), y: 0,
        insetX: (to.width - mix(from.width, to.width, reveal)) / 2,
        insetY: centerY - halfHeight, insetBottom: to.height - centerY - halfHeight,
        scale: mix(coverScale, 1, reveal), contentY: initialContentY * (1 - reveal),
      };
    }
    // Asymmetric curves give the lift a gentle landing and the reveal a longer
    // settling tail. Both have zero velocity and acceleration at their ends,
    // so the sequential phases meet without a sudden change in acceleration.
    // Give the lift a small head start. Crop and scale stay locked together,
    // and all three motions still settle at the same end of the timeline.
    const simultaneous = mode === 'lift-sync';
    const liftTime = simultaneous ? t : Math.min(1, t / .36);
    const revealTime = simultaneous ? Math.max(0, (t - .08) / .92) : Math.max(0, (t - .36) / .64);
    const travel = liftTime ** 3 * (20 - 45 * liftTime + 36 * liftTime ** 2 - 10 * liftTime ** 3);
    const reveal = simultaneous
      ? revealTime ** 3 * (20 - 45 * revealTime + 36 * revealTime ** 2 - 10 * revealTime ** 3)
      : revealTime ** 3 * (35 - 105 * revealTime + 126 * revealTime ** 2 - 70 * revealTime ** 3 + 15 * revealTime ** 4);
    const width = mix(from.width, to.width, reveal);
    const insetX = (to.width - width) / 2;
    const initialTop = cropTop ? 0 : (firstMediaHeight - from.height) / 2;
    const insetY = initialTop * (1 - reveal);
    let insetBottom = (to.height - initialTop - from.height) * (1 - reveal);
    if (simultaneous && view) {
      // Interpolating toward the full tape height reveals the viewport much
      // too early on long cases. Grow to the full paint area, including the
      // content beneath browser bars. Keep the same limit at t=1 so the mask
      // has no discontinuity on its final frame (or first reverse frame).
      // The scroll offset also keeps the reverse flight continuous mid-case.
      const visibleHeight = Math.min(to.height, Math.max(0, view.height - to.y + view.scrollOffset));
      const apertureHeight = mix(from.height, visibleHeight, reveal);
      insetBottom = to.height - insetY - apertureHeight;
    }
    const x = mix(from.x + from.width / 2, to.x + to.width / 2, travel) - to.x - to.width / 2;
    const y = mix(from.y, to.y, travel) - to.y - insetY;
    return { x, y, insetX, insetY, insetBottom, scale: mix(coverScale, 1, reveal), revealProgress: reveal };
  },
  stepMotion(position, velocity, target, elapsed, duration) {
    // Exact critically damped motion: starts from rest, settles without a
    // bounce, and carries velocity when another gesture changes the target.
    const time = Math.max(0, elapsed);
    const frequency = 10 / duration;
    const offset = position - target;
    const impulse = velocity + frequency * offset;
    const decay = Math.exp(-frequency * time);
    const next = target + (offset + impulse * time) * decay;
    if ((target - position) * (target - next) < 0) return { position: target, velocity: 0 };
    return { position: next, velocity: (velocity - frequency * impulse * time) * decay };
  },
  smoothPosition(position, target, elapsed, duration) {
    // Time-based damping feels the same at 30, 60 and 120 Hz.
    return target + (position - target) * Math.exp(-4 * Math.max(0, elapsed) / duration);
  },
  snapTarget(position, radius) {
    const nearest = Math.round(position);
    return Math.abs(position - nearest) <= radius + this.boundaryTolerance ? nearest : null;
  },
  stepTarget(progress, direction, projectCount) {
    return Math.max(0, Math.min(projectCount - 1, Math.round(progress) + Math.sign(direction)));
  },
  scrollMode(settings, mobile) {
    return mobile ? 'stepper' : settings.mode;
  },
  // Wait for a meaningful displacement before picking an axis. The first
  // packet from a trackpad is often just a pixel on the wrong axis.
  gestureAxis(dx, dy, threshold) {
    const x = Math.abs(dx), y = Math.abs(dy);
    if (Math.max(x, y) < threshold) return null;
    if (Math.max(x, y) < threshold * 2 && Math.max(x, y) < Math.min(x, y) * 1.25) return null;
    return x > y ? 'x' : 'y';
  },
  createWheelGesture() {
    let lastTime = -Infinity;
    let x = 0, y = 0, burst = null;

    function reset() {
      x = y = 0;
      burst = null;
      lastTime = -Infinity;
    }

    function push(dx, dy, now, discrete = false) {
      if (!Number.isFinite(dx) || !Number.isFinite(dy) || (!dx && !dy)) return null;
      const gap = now - lastTime;
      // Reparenting the live video during a section turn can stall the next
      // wheel event. Keep that same sideways stroke from undoing the turn.
      // Axis changes and reversals do not need to wait for the gap.
      if (gap > (burst?.axis === 'x' ? 280 : 105)) reset();
      lastTime = now;

      if (burst) {
        const { axis, direction, last, peak, low, started } = burst;
        const delta = axis === 'x' ? dx : dy;
        const other = axis === 'x' ? dy : dx;
        const speed = Math.abs(delta);
        // Accumulate reversals and cross-axis changes separately from the
        // old gesture. Incidental drift must not flip the section.
        if (delta * direction > 0 && Math.abs(other) < speed * 1.6) {
          x = y = 0;
          const elapsed = now - started;
          // A wheel emits equal, spaced ticks. A trackpad usually ramps up
          // and then trails off; don't turn back on that horizontal tail.
          const notch = axis === 'y' && (discrete || (speed >= 10 && Math.abs(last - speed) < .1 && gap >= 35));
          const freshImpulse = elapsed >= (axis === 'x' ? 280 : 85)
            && low <= peak * .65 && speed >= Math.max(7, low * 1.7);
          const held = axis === 'y' && elapsed >= 320 && speed >= Math.max(2, peak * .8);
          if (!notch && !freshImpulse && !held) {
            burst.last = speed;
            burst.peak = Math.max(peak, speed);
            burst.low = speed > peak ? speed : Math.min(low, speed);
            return { axis, delta, step: false };
          }
          burst = null;
        }
      }

      x += dx;
      y += dy;
      const axis = galleryState.gestureAxis(x, y, discrete ? 1 : 10);
      if (!axis) return null;
      const delta = axis === 'x' ? x : y;
      const speed = Math.abs(axis === 'x' ? dx : dy);
      burst = { axis, direction: Math.sign(delta), started: now, peak: speed, low: speed, last: speed };
      x = y = 0;
      return { axis, delta, step: true };
    }
    return { push, reset };
  },
  reachedProject(previous, next) {
    const tolerance = this.boundaryTolerance;
    if (next > previous) {
      const reached = Math.floor(next + tolerance);
      return reached > Math.floor(previous + tolerance) ? reached : null;
    }
    if (next < previous) {
      const reached = Math.max(0, Math.ceil(next - tolerance));
      return reached < Math.ceil(previous - tolerance) ? reached : null;
    }
    return null;
  },
  cube(progress, projectCount) {
    const position = Math.max(0, Math.min(projectCount - 1, progress));
    const base = Math.floor(position);
    const rotation = position * 90;
    const faces = Array.from({ length: 4 }, (_, slot) => {
      // Recycle only the back of the cube, so visible artwork never jumps.
      const first = base - 1;
      const index = first + ((slot - first) % 4 + 4) % 4;
      const facing = Math.cos((rotation - slot * 90) * Math.PI / 180);
      return {
        slot,
        index: index >= 0 && index < projectCount ? index : null,
        rotation: -slot * 90,
        visible: facing > 0.0001,
        shade: (1 - Math.max(0, facing)) * 0.18,
      };
    });
    return { rotation, frontIndex: Math.round(position), faces };
  },
});
