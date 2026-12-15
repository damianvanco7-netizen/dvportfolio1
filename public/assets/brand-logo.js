// Extrude the original SVG outline into a solid, without a WebGL dependency.
const brandLogo = (() => {
  // Flattened perimeter of symbol.svg (131 × 151) for the side walls only.
  // Both faces use the original Bézier curves as a mask.
  const points = [
    [48.12, 130.73], [55.14, 122.16], [59.23, 112.04], [52.59, 118.89], [44.95, 123.76],
    [37.50, 125.54], [34.20, 124.92], [31.38, 123.10], [29.43, 120.32], [28.62, 117.15],
    [29.75, 110.65], [33.64, 105.72], [36.53, 104.20], [39.91, 103.76], [40.30, 112.36],
    [42.62, 114.44], [46.11, 114.60], [52.11, 110.32], [56.27, 104.08], [46.95, 103.71],
    [46.99, 90.93], [53.69, 90.54], [49.79, 84.18], [44.78, 79.15], [38.80, 75.53],
    [32.00, 73.44], [26.15, 74.03], [22.12, 77.83], [21.52, 83.60], [22.71, 86.42],
    [25.21, 88.05], [34.74, 88.90], [32.56, 94.17], [28.46, 97.70], [23.38, 99.37],
    [18.02, 99.80], [12.77, 98.80], [8.00, 96.21], [2.14, 88.89], [0.01, 80.02],
    [1.71, 71.07], [4.03, 67.04], [7.35, 63.54], [12.61, 60.10], [18.30, 57.96],
    [24.22, 57.09], [30.15, 57.45], [35.89, 58.98], [41.24, 61.64], [45.99, 65.41],
    [49.92, 70.22], [57.09, 80.62], [53.18, 67.89], [48.38, 55.93], [45.80, 47.53],
    [44.98, 39.86], [45.69, 32.76], [47.72, 26.06], [54.86, 13.21], [64.66, 0.00],
    [75.04, 13.23], [82.18, 26.33], [84.10, 33.15], [84.68, 40.31], [83.73, 47.93],
    [81.08, 56.15], [72.07, 81.38], [83.63, 65.74], [92.07, 59.64], [101.95, 57.15],
    [112.07, 58.22], [121.25, 62.81], [125.76, 67.22], [128.71, 72.32], [129.99, 77.95],
    [129.53, 83.97], [127.46, 89.54], [123.98, 94.26], [119.18, 97.73], [113.22, 99.55],
    [106.99, 99.46], [101.49, 97.51], [97.25, 93.74], [94.82, 88.15], [100.07, 88.62],
    [105.05, 88.19], [106.99, 86.83], [108.14, 84.48], [108.42, 79.43], [105.82, 75.26],
    [101.00, 73.33], [93.02, 74.68], [86.01, 78.24], [80.27, 83.64], [76.12, 90.53],
    [82.32, 90.71], [82.30, 103.59], [73.14, 103.66], [77.89, 110.61], [81.25, 113.20],
    [85.12, 114.72], [88.27, 113.70], [90.04, 111.24], [89.04, 104.01], [95.23, 105.36],
    [99.46, 109.54], [101.43, 115.70], [101.09, 118.85], [99.47, 121.76], [95.46, 124.60],
    [90.61, 125.50], [85.62, 124.63], [81.17, 122.15], [70.13, 111.92], [71.80, 117.34],
    [74.41, 122.03], [81.22, 130.53], [75.74, 134.28], [71.44, 138.85], [65.13, 150.18],
    [57.93, 138.70], [53.45, 134.24],
  ];
  const widthAtRest = 30;
  const heightAtRest = widthAtRest * 151 / 131;
  function create() {
    const element = document.createElement('span');
    element.className = 'brand-model';
    const faces = [false, true].map(front => {
      const face = document.createElement('span');
      face.className = `brand-face brand-face-${front ? 'front' : 'back'}`;
      element.append(face);
      return face;
    });
    const sides = points.map(([x, y], index) => {
      const next = points[(index + 1) % points.length];
      const dx = next[0] - x, dy = next[1] - y;
      const side = document.createElement('span');
      side.className = 'brand-side';
      const shade = Math.round(35 + 45 * Math.max(0, (dy * .35 - dx * .7) / Math.hypot(dx, dy)));
      side.style.background = `var(--brand-side, linear-gradient(0deg, rgb(${shade} ${shade} ${shade}), #181818))`;
      element.append(side);
      return side;
    });
    // Keep the vector faces and edges at their actual display size.
    function resize(width = widthAtRest, height = width * 151 / 131) {
      const sx = width / 131, sy = height / 151;
      const depth = 5 * Math.min(width / widthAtRest, height / heightAtRest);
      element.style.width = `${width}px`;
      element.style.height = `${height}px`;
      element.style.transformOrigin = `50% 50% ${-depth / 2}px`;
      faces[0].style.transform = `translateZ(${-depth}px) rotateY(180deg) scaleX(-1)`;
      faces[1].style.transform = 'translateZ(0px)';
      sides.forEach((side, index) => {
        const [x, y] = points[index], next = points[(index + 1) % points.length];
        const dx = (next[0] - x) * sx, dy = (next[1] - y) * sy;
        const length = Math.hypot(dx, dy);
        // Overlap adjacent planes slightly so Safari's separate antialiasing
        // of each face cannot leave transparent seams in the solid.
        const seam = .35;
        side.style.width = `${length + seam * 2}px`;
        side.style.height = `${depth + seam * 2}px`;
        side.style.transform = `translate3d(${x * sx - dx / length * seam}px, ${y * sy - dy / length * seam}px, ${-depth - seam}px) rotateZ(${Math.atan2(dy, dx)}rad) rotateX(90deg)`;
      });
    }
    resize();
    return { element, resize, front: faces[1] };
  }
  const brand = document.querySelector('.brand');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const turnDuration = 16000;
  let scene = null;
  let model = null;
  let spin = null;
  let clickSpin = null;
  let held = false;
  function syncRotation() {
    if (!model) return;
    if (reducedMotion.matches) {
      clickSpin?.cancel();
      clickSpin = null;
      spin?.cancel();
      spin = null;
      return;
    }
    if (!spin) spin = model.animate([
      { transform: 'rotateY(0deg)' }, { transform: 'rotateY(360deg)' },
    ], { duration: turnDuration, iterations: Infinity, easing: 'linear' });
    const hiddenInCase = document.body.dataset.view === 'case' && !document.body.hasAttribute('data-case-opening');
    const paused = held || document.hidden || hiddenInCase;
    if (paused || clickSpin) spin.pause();
    else spin.play();
    if (clickSpin) {
      if (paused) clickSpin.pause();
      else clickSpin.play();
    }
  }
  function spinOnce() {
    if (!model || reducedMotion.matches || clickSpin) return;
    syncRotation();
    const time = Number(spin.currentTime) || 0;
    const rotation = (time / turnDuration * 360) % 360;
    spin.pause();
    // Start at the current angle, then hand the identical orientation back to
    // the slow rotation. The cell's shape and navigation do not wait for this.
    const animation = clickSpin = model.animate([
      { transform: `rotateY(${rotation}deg)` },
      { transform: `rotateY(${rotation + 360}deg)` },
    ], { duration: 480, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' });
    animation.onfinish = () => {
      if (clickSpin !== animation) return;
      spin.currentTime = time + turnDuration;
      clickSpin = null;
      animation.cancel();
      syncRotation();
    };
    syncRotation();
  }
  function pause() {
    held = true;
    const time = Number(spin?.currentTime) || 0;
    if (spin) { spin.pause(); spin.currentTime = time; }
    return (time / turnDuration * 360) % 360;
  }
  function resume(rotation) {
    held = false;
    syncRotation();
    if (spin && Number.isFinite(rotation)) spin.currentTime = rotation / 360 * turnDuration;
  }
  function capture() {
    if (!model || !scene) return null;
    const rotation = pause();
    const bounds = scene.getBoundingClientRect();
    // A rotating bounding box changes width: use the untransformed geometry.
    return { x: bounds.x + model.offsetLeft, y: bounds.y + model.offsetTop,
      width: model.offsetWidth, height: model.offsetHeight, rotation,
      originX: scene.clientWidth / 2 - model.offsetLeft,
      originY: scene.clientHeight / 2 - model.offsetTop };
  }
  if (brand) {
    scene = document.createElement('span');
    scene.className = 'brand-scene';
    scene.setAttribute('aria-hidden', 'true');
    model = create().element;
    scene.append(model);
    brand.append(scene);
    brand.dataset.dimensional = 'true';
    document.addEventListener('visibilitychange', syncRotation);
    new MutationObserver(syncRotation).observe(document.body, {
      attributes: true, attributeFilter: ['data-view', 'data-case-opening'],
    });
    reducedMotion.addEventListener('change', syncRotation);
    syncRotation();
  }
  return Object.freeze({ create, capture, pause, resume, spinOnce });
})();
