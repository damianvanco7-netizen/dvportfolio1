const t = siteLanguage.text;
let pageBackground = getComputedStyle(document.documentElement).backgroundColor;
const gallery = document.querySelector('.gallery');
const cursorX = document.querySelector('#cursor-x');
const cursorY = document.querySelector('#cursor-y');
const time = document.querySelector('#bratislava-time');
const projectIndicator = document.querySelector('.project-indicator');
const casePage = document.querySelector('.case-page');
const aboutPage = document.querySelector('.about-page');
const caseInfo = document.querySelector('.case-info');
const caseInfoToggle = document.querySelector('[data-case-info]');
const caseIntro = document.querySelector('.case-intro');
const caseMedia = document.querySelector('.case-media');
const caseContent = document.querySelector('.case-media-content');
const caseControls = [...document.querySelectorAll('.case-controls .round-button')];
const caseMessage = document.querySelector('.case-message');
const siteHeader = document.querySelector('.site-header');
const menuToggle = document.querySelector('.mobile-menu-toggle');
const mobileLayout = matchMedia('(max-width: 600px)');
const mobilePointer = matchMedia('(hover: none) and (pointer: coarse)');
const usesMobileScroll = () => mobileLayout.matches || mobilePointer.matches;
const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Bratislava', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: "shortOffset", hour12: false,
});

let pointerFrame = 0;
let pointer = { x: 56, y: 124 };
window.addEventListener('pointermove', (event) => {
  if (mobileLayout.matches || event.pointerType === 'touch' || document.hidden) return;
  pointer = { x: Math.round(event.clientX), y: Math.round(event.clientY) };
  if (pointerFrame) return;
  pointerFrame = requestAnimationFrame(() => {
    cursorX.textContent = `x${pointer.x}`;
    cursorY.textContent = `y${pointer.y}`;
    pointerFrame = 0;
  });
}, { passive: true });

function updateTime() {
  const now = new Date();
  const formatted = timeFormatter.format(now);
  time.dateTime = now.toISOString();
  time.textContent = `${t('Bratislava Time,')} ${formatted}`;
}
updateTime();
setInterval(updateTime, 1000);

function createProjectMarker() {
  const marker = document.createElement('i');
  marker.className = 'project-marker';
  marker.setAttribute('aria-hidden', 'true');
  return marker;
}

function animateVerticalStrokes(animate, strokes, { appearing, duration, delay = 0, stagger = 18 }) {
  const full = { clipPath: 'inset(0 0 0% 0)' };
  const erased = { clipPath: 'inset(0 0 100% 0)' };
  for (const [index, stroke] of [...strokes].entries()) {
    animate(stroke, appearing ? [erased, full] : [full, erased], {
      duration,
      delay: delay + (index % 3) * stagger,
      easing: 'cubic-bezier(.33, 0, .18, 1)',
    });
  }
}

const galleryMotionEase = t => t ** 3 * (20 - 45 * t + 36 * t ** 2 - 10 * t ** 3);

function numberTrackPose(hidden, scrollTransform = '') {
  return {
    transform: `${scrollTransform} translate3d(${-horizontalStep * hidden}px, 0, 0)`,
    filter: `blur(${8 * hidden}px)`,
    opacity: 1 - hidden,
  };
}

function animateNumberTrack(animate, { appearing, duration, delay = 0 }) {
  // Move the entire tape by one column, relative to the selected project's
  // scroll position. Cancelling the animation restores that exact position.
  const restingTransform = numberTrack.style.transform || 'translate3d(0, 0, 0)';
  const frames = Array.from({ length: 81 }, (_, index) => {
    const t = index / 80;
    const flow = galleryMotionEase(t);
    const hidden = appearing ? 1 - flow : flow;
    return {
      offset: t,
      ...numberTrackPose(hidden, restingTransform),
    };
  });
  animate(numberTrack, frames, { duration, delay, easing: 'linear' });
}

function measureProjectListFold() {
  return { bounds: projectList.getBoundingClientRect(), transform: getComputedStyle(projectList).transform };
}

function projectListFoldPose(fold, scrollTransform, foldOrigin) {
  const smoothFold = value => {
    const t = Math.max(0, Math.min(1, value));
    return t * t * t * (10 - 15 * t + 6 * t * t);
  };
  return {
    opacity: 1 - smoothFold((fold - .32) / .68),
    transform: `${scrollTransform} perspective(1200px) rotateY(${fold * 86}deg) skewY(${-.6 * Math.sin(Math.PI * fold) ** 2}deg)`,
    transformOrigin: foldOrigin,
    filter: `blur(${10 * smoothFold((fold - .12) / .88) ** 2}px)`,
    backfaceVisibility: 'hidden',
  };
}

function animateProjectListFold(animate, { appearing, duration, layout = measureProjectListFold() }) {
  // Use the same continuous fold for About and cases. Preserve the active
  // project's scroll translation, with the hinge on the tape's left edge.
  const listBounds = layout.bounds;
  const listTransform = layout.transform;
  const scrollTransform = listTransform === 'none' ? '' : listTransform;
  const foldOrigin = `0px ${window.innerHeight / 2 - listBounds.top}px`;
  const frames = Array.from({ length: 81 }, (_, index) => {
    const t = index / 80;
    const flow = galleryMotionEase(t);
    const fold = appearing ? 1 - flow : flow;
    return {
      offset: t,
      ...projectListFoldPose(fold, scrollTransform, foldOrigin),
    };
  });
  animate(projectList, frames, {
    duration: duration * (appearing ? .84 : .92),
    delay: appearing ? duration * .16 : 0,
    easing: 'linear',
  });
}

// Both text tracks and the 3D rotor use the same unrounded animation progress.
const projectList = document.querySelector('.project-list');
const numberTrack = document.querySelector('.column-labels');
const selectionMarker = document.querySelector('.gallery-selection-marker');
const preview = document.querySelector('.project-preview');
const rotor = preview.querySelector('.project-rotor');
const status = document.querySelector('.gallery-status');
const galleryMessage = document.querySelector('.gallery-message');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let projects = [];
let projectButtons = [];
let numberButtons = [];
let indicatorDots = [];
let lastProject = 0;
let contentSignature = '';
let loadingProjects = false;
let reloadQueued = false;
let caseProjectId = null;
let caseAnchorRoute = '';
let caseAnchorCleanup = null;
let caseSignature = '';
let caseVideos = [];
let caseOpening = null;
let casePreparation = null;
let caseWarmTimer = 0;
let casePreparedImages = [];
const caseMediaCleanups = new Set();
const caseAssets = caseMediaLoader.create();
let aboutTransition = null;
let galleryEntrance = null;
let galleryEntranceAttempted = false;
const caseCurtainHeroEnd = .6;
const caseMediaUpgrades = new Set();
let projectsReady = false;
const caseScrollPositions = new Map();
const visibleCaseVideos = new Set();
let caseInfoAnimation = null;
let caseInfoBlurAnimation = null;
const caseContrastCanvas = document.createElement('canvas');
caseContrastCanvas.width = caseContrastCanvas.height = 12;
const caseContrastContext = caseContrastCanvas.getContext('2d', { willReadFrequently: true });
const unreadableCaseMedia = new WeakSet();
let caseContrastTimer = 0;
let caseContrastFrame = 0;
let caseContrastLastPaint = 0;
let caseContrastGeometry = null;
history.scrollRestoration = 'manual';

let activeProject = 0;
let progress = 0;
let verticalStep = 147;
const projectGap = 64;
const previewGap = 32;
const previewBottomGap = 64;
let projectColumnLayout = { rowStep: 90, numberSpace: 31, previewSpace: 0 };
let horizontalStep = 359;
let previewDepth = 0;
let compositionWidth = 0;
let resizeFrame = 0;
let viewportResizeTimer = 0;
let layoutViewportWidth = document.documentElement.clientWidth;
let transitionFrame = 0;
let transitionTarget = null;
let stepVelocity = 0;
let touchGesture = null;
let suppressClickUntil = 0;
let experience = { ...experienceDefaults };
let smoothFrame = 0;
let smoothTarget = 0;
let smoothPosition = 0;
let caseSmoothFrame = 0;
let caseSmoothPosition = 0;
let caseSmoothTarget = 0;
let caseSmoothPainted = 0;
let snapTimer = 0;
const wheelGesture = galleryState.createWheelGesture();
const previewMediaCache = new Map();
const previewPlayPending = new WeakSet();
const boundaryTolerance = galleryState.boundaryTolerance;

const cubeFaces = Array.from({ length: 4 }, (_, slot) => {
  const face = slot === 0 ? rotor.querySelector('.project-face') : document.createElement('button');
  if (slot !== 0) {
    face.className = 'project-face';
    face.type = 'button';
    rotor.append(face);
  }
  face.dataset.slot = String(slot);
  face.addEventListener('click', () => openProject(Number(face.dataset.projectIndex)));
  return face;
});
// Keep the resting preview clickable even when WebKit's 3D hit testing skips
// a recycled face after multiple turns. Face clicks still choose that face.
preview.addEventListener('click', () => {
  if (casePage.hidden) openProject(galleryState.cube(progress, projects.length).frontIndex);
});

function createMedia(media, title, expanded = false, existing = null) {
  const element = existing || document.createElement(media?.type === 'video' ? 'video' : 'img');
  const source = media ? (expanded ? media.display : media.preview) : '/assets/project-placeholder.svg';
  if (element.tagName === 'VIDEO') {
    element.controls = false;
    element.muted = true;
    element.loop = true;
    element.playsInline = true;
    element.disablePictureInPicture = expanded;
    element.disableRemotePlayback = expanded;
    element.preload = expanded ? 'metadata' : 'auto';
    if (media.poster) element.poster = media.poster;
    element.setAttribute('aria-label', title);
    if (expanded) {
      element.dataset.source = existing?.getAttribute('src') || source;
    }
    else if (!existing) element.src = source;
    if (!expanded && !element.hasAttribute('data-preview-managed')) {
      element.dataset.previewManaged = 'true';
      let videoFrame = 0;
      const revealFrame = () => {
        if (element.readyState < 2 || videoFrame) return;
        if (element.requestVideoFrameCallback) {
          videoFrame = element.requestVideoFrameCallback(() => {
            videoFrame = 0;
            element.dataset.previewReady = 'true';
          });
        } else element.dataset.previewReady = 'true';
      };
      for (const event of ['loadeddata', 'playing']) element.addEventListener(event, revealFrame);
      for (const event of ['waiting', 'emptied', 'error']) element.addEventListener(event, () => {
        delete element.dataset.previewReady;
      });
      element.addEventListener('pause', () => {
        if (videoFrame) element.cancelVideoFrameCallback(videoFrame);
        videoFrame = 0;
        // iOS may discard a paused video's composited texture. Keep the poster
        // visible on its next turn until playback presents a fresh frame.
        if (element.poster) delete element.dataset.previewReady;
      });
      revealFrame();
    }
  } else {
    element.alt = title;
    element.decoding = 'async';
    if (expanded) {
      element.loading = 'lazy';
      if (!existing && media?.images?.length) {
        element.sizes = '(max-width: 600px) 100vw, (max-width: 1228px) calc(100vw - 48px), 1180px';
        element.srcset = media.images.map(image => `${image.url} ${image.width}w`).join(', ');
      }
    }
    if (!existing) element.src = expanded && media?.images?.length ? media.images.at(-1).url : source;
  }
  if (!expanded) {
    delete element.dataset.casePoster;
    delete element.dataset.caseReady;
    const updateCrop = () => {
      const width = element.videoWidth || element.naturalWidth || media?.width;
      const height = element.videoHeight || element.naturalHeight || media?.height;
      element.dataset.crop = width && height && width < height ? 'top' : 'center';
    };
    updateCrop();
    element.addEventListener(element.tagName === 'VIDEO' ? 'loadedmetadata' : 'load', updateCrop, { once: true });
  }
  if (expanded && media?.width && media?.height) {
    element.width = media.width;
    element.height = media.height;
  }
  if (!existing) element.addEventListener('error', () => {
    if (element.dataset.failed || element.dataset.disposed) return;
    element.dataset.failed = 'true';
    if (media && element.getAttribute('src') !== media.original) {
      element.removeAttribute('srcset');
      element.src = media.original;
    }
    else if (element.tagName === 'IMG') element.src = '/assets/project-placeholder.svg';
  });
  return element;
}

function preparePreviewMedia(project) {
  const signature = JSON.stringify(project.cover);
  let record = previewMediaCache.get(project.id);
  // A cover carried into a case belongs to that case until it returns. Never
  // steal that live node while preparing the gallery's return face.
  if (record?.signature === signature && !record.media.dataset.disposed
    && (!record.media.isConnected || record.media.closest('.project-face'))) return record;
  const media = createMedia(project.cover, project.title);
  const poster = project.cover?.poster ? new Image() : null;
  if (poster) {
    poster.src = project.cover.poster;
    poster.decode().catch(() => {});
  }
  if (media.tagName === 'IMG') media.decode().catch(() => {});
  record = { signature, media, poster };
  previewMediaCache.set(project.id, record);
  return record;
}

function preparePreviewNeighbors(position) {
  const wanted = new Set();
  for (const center of [Math.floor(position), transitionTarget]) {
    if (center === null) continue;
    for (let index = Math.max(0, center - 3); index <= Math.min(lastProject, center + 3); index++) {
      wanted.add(projects[index].id);
      preparePreviewMedia(projects[index]);
    }
  }
  for (const [id, record] of previewMediaCache) {
    if (wanted.has(id) || record.media.isConnected) continue;
    if (record.media.tagName === 'VIDEO') {
      record.media.pause();
      record.media.dataset.disposed = 'true';
      record.media.removeAttribute('src');
      record.media.load();
    }
    previewMediaCache.delete(id);
  }
}

function syncPreviewVideos() {
  for (const face of cubeFaces) {
    const video = face.querySelector('video');
    if (!video) continue;
    const sectionVisible = aboutPage.hidden || (aboutTransition?.turn && face.closest('.about-turn') && face.style.opacity !== '0');
    const playing = sectionVisible && !face.hidden && face.getAttribute('aria-hidden') === 'false'
      && !document.hidden && !gallery.hidden && casePage.hidden && !caseInfo.open && !reducedMotion.matches;
    if (playing && video.paused && !previewPlayPending.has(video)) {
      previewPlayPending.add(video);
      video.play().catch(() => {}).finally(() => previewPlayPending.delete(video));
    }
    else if (!playing && !video.paused) video.pause();
  }
}

function renderCube(position) {
  if (projects.length) preparePreviewNeighbors(position);
  const cube = galleryState.cube(position, projects.length);
  preview.dataset.rotation = String(cube.rotation);
  rotor.style.transform = reducedMotion.matches
    ? 'none'
    : `translateZ(${-previewDepth}px) rotateX(${cube.rotation}deg)`;

  for (const geometry of cube.faces) {
    const face = cubeFaces[geometry.slot];
    const index = geometry.index;
    const flatFallback = reducedMotion.matches;
    face.hidden = index === null || (flatFallback && index !== activeProject);
    if (face.hidden) {
      face.tabIndex = -1;
      face.setAttribute('aria-hidden', 'true');
      delete face.dataset.projectIndex;
      continue;
    }
    const project = projects[index];
    if (face.dataset.projectIndex !== String(index)) {
      face.dataset.projectIndex = String(index);
      face.querySelector('video')?.pause();
      const prepared = preparePreviewMedia(project);
      face.replaceChildren(prepared.media);
      // An independent decoded poster remains under the video even when Safari
      // drops its playback surface during a 3D turn or waits for another frame.
      face.style.backgroundImage = project.cover?.poster ? `url("${project.cover.poster}")` : '';
      face.setAttribute('aria-label', t(`Open project ${String(index + 1).padStart(2, '0')}: ${project.title}`));
    }
    face.style.transform = flatFallback
      ? 'none'
      : `rotateX(${geometry.rotation}deg) translateZ(${previewDepth}px)`;
    face.style.setProperty('--face-shade', flatFallback ? '0' : String(geometry.shade));
    const visible = flatFallback || geometry.visible;
    face.setAttribute('aria-hidden', String(!visible));
    face.style.pointerEvents = visible ? 'auto' : 'none';
    face.tabIndex = index === (flatFallback ? activeProject : cube.frontIndex) ? 0 : -1;
  }
  syncPreviewVideos();
}

function setActiveProject(index) {
  activeProject = index;
  gallery.dataset.activeProject = String(index);
  projectButtons.forEach((button, buttonIndex) => {
    const selected = buttonIndex === index;
    for (const control of [button, numberButtons[buttonIndex]]) {
      control.tabIndex = selected ? 0 : -1;
      if (selected) control.setAttribute('aria-current', 'true');
      else control.removeAttribute('aria-current');
    }
  });
  indicatorDots.forEach((dot, dotIndex) => {
    dot.dataset.active = String(dotIndex === index);
  });
  const project = projects[index];
  const indicatorLabel = t(project ? `Project ${index + 1} of ${projects.length}: ${project.title}` : 'No projects');
  projectIndicator.setAttribute('aria-label', indicatorLabel);
  projectIndicator.title = indicatorLabel;
  if (!project) { status.textContent = ''; return; }
  status.textContent = `${String(index + 1).padStart(2, '0')} — ${project.title}, ${siteLanguage.category(project.category)}`;
  warmSelectedCase(project);
}

function caseOpeningMedia(project) {
  const width = mobileLayout.matches ? document.documentElement.clientWidth
    : Math.min(1180, document.documentElement.clientWidth - 48);
  const viewport = casePaintViewport();
  const scale = Math.max(1, width / (preview.getBoundingClientRect().width || width));
  return { width, files: caseMediaLoader.openingMedia(project, width, (viewport.bottom - viewport.top) * scale) };
}

function warmSelectedCase(project) {
  clearTimeout(caseWarmTimer);
  caseWarmTimer = setTimeout(() => {
    if (gallery.hidden || !casePage.hidden || !aboutPage.hidden || document.hidden || projects[activeProject] !== project) return;
    if (galleryEntrance || siteLoader.active) { warmSelectedCase(project); return; }
    const { files, width } = caseOpeningMedia(project);
    caseAssets.warm(files, width);
  }, 180);
}

function cancelCasePreparation() {
  casePreparation = null;
  preview.removeAttribute('aria-busy');
}

function prepareCaseOpening(index, project, options) {
  if (casePreparation?.project === project) return;
  cancelCasePreparation();
  clearTimeout(caseWarmTimer);
  const pending = { project };
  casePreparation = pending;
  preview.setAttribute('aria-busy', 'true');
  const { files, width } = caseOpeningMedia(project);
  caseAssets.wait(files, width).then(ready => {
    if (casePreparation !== pending) return;
    cancelCasePreparation();
    if (gallery.hidden || projects[index] !== project) return;
    // A broken/timed-out asset must not trap navigation or rotate a blank face.
    // In that exceptional case use the regular case view with its retry/fallback.
    openProject(index, { ...options, prepared: true, animate: ready });
  });
}

function renderComposition(position = progress) {
  const next = Math.max(0, Math.min(lastProject, position));
  // Move small, persistent number layers instead of rerasterizing one long
  // strip when its offscreen labels enter/leave the paint window. Keep their
  // fractional positions tied to the same progress as the titles and cube.
  numberButtons.forEach((button, index) => {
    const offset = (index - next) * horizontalStep;
    const left = compositionWidth / 2 + offset;
    const visibility = left > -2 * horizontalStep && left < compositionWidth + horizontalStep ? 'visible' : 'hidden';
    button.style.transform = `translate3d(${offset}px, 0, 0)`;
    if (button.style.visibility !== visibility) button.style.visibility = visibility;
  });
  projectList.style.transform = `translate3d(0, ${-next * projectColumnLayout.rowStep}px, 0)`;
  projectButtons.forEach((button, index) => {
    const relative = index - next;
    const offset = galleryState.projectColumnOffset(relative, projectColumnLayout)
      - relative * projectColumnLayout.rowStep;
    // Keep the list's own transform free for the page-fold transitions.
    button.parentElement.style.transform = `translate3d(0, ${offset}px, 0)`;
  });

  // A direction reversal inside a gap must not select an unvisited project.
  const reached = galleryState.reachedProject(progress, next);
  if (reached !== null && reached !== activeProject) setActiveProject(reached);
  progress = next;
  renderCube(next);
}

function measureComposition() {
  if (gallery.hidden || caseOpening || aboutTransition || galleryEntrance) return;
  const destination = transitionTarget ?? (galleryState.scrollMode(experience, usesMobileScroll()) === 'smooth' ? progress : Math.round(progress));
  cancelTransition();
  cancelSmooth();
  compositionWidth = gallery.clientWidth;
  if (!preview.hidden) {
    // Measure the resting layout, independently of the scroll transforms.
    gallery.style.removeProperty('--composition-top');
    preview.style.removeProperty('--preview-shift-y');
    const compositionTop = preview.parentElement.getBoundingClientRect().top;
    const bounds = preview.getBoundingClientRect();
    const header = siteHeader.getBoundingClientRect();
    const minimumTop = !mobileLayout.matches && numberTrack.offsetLeft < header.right + 12
      ? header.bottom - compositionTop + 16 : 16;
    const titleOffset = parseFloat(getComputedStyle(gallery).getPropertyValue('--title-offset'));
    const titleHeight = projectButtons[0]?.offsetHeight || 26;
    const faceBleed = Math.max(0, -parseFloat(getComputedStyle(cubeFaces[0]).top) || 0);
    const clearance = titleOffset + titleHeight + previewGap + faceBleed;
    const defaultPreviewTop = bounds.top - compositionTop;
    const previewTop = Math.max(defaultPreviewTop, minimumTop + clearance);
    // Anchor the active block to the visible face: a fixed 32px gap, including
    // the half-pixel edge overlap, rather than a minimum gap to a separate row.
    const columnTop = previewTop - clearance;
    gallery.style.setProperty('--composition-top', `${columnTop}px`);
    preview.style.setProperty('--preview-shift-y', `${previewTop - defaultPreviewTop}px`);
    // Preserve the wheel/smooth-scroll input distance independently of the
    // column's new compact rows and the reserved space around the active one.
    const projectSpacing = previewTop - (columnTop + titleOffset);
    const baseStep = Math.ceil(projectSpacing * 3);
    const previewBottomFromTitle = projectSpacing + bounds.height + faceBleed;
    const firstRowBelow = Math.max(1, Math.ceil(previewBottomFromTitle / baseStep));
    verticalStep = Math.max(baseStep, Math.ceil((previewBottomFromTitle + previewGap) / firstRowBelow));
    projectColumnLayout = {
      rowStep: titleHeight + projectGap,
      numberSpace: titleOffset,
      previewSpace: bounds.height + 2 * faceBleed + previewGap + previewBottomGap - projectGap,
    };
    gallery.style.setProperty('--project-step', `${projectColumnLayout.rowStep}px`);
    gallery.style.setProperty('--project-width', `${bounds.width / 2 - (mobileLayout.matches ? 3 : 0)}px`);
  }
  if (projects.length > 1) {
    // Transforms now carry each number independently. Measure the unscaled
    // column width, not their previous animated positions (also after resize).
    horizontalStep = numberButtons[0].getBoundingClientRect().width + 9;
  }
  previewDepth = preview.getBoundingClientRect().height / 2;
  preview.style.perspective = `${Math.max(700, preview.getBoundingClientRect().width * 2.4)}px`;
  renderComposition(destination);
  setActiveProject(Math.min(lastProject, Math.round(destination)));
}

function finishGalleryEntrance(index = 0) {
  const entrance = galleryEntrance;
  if (!entrance) return;
  siteLoader.revealMarks(1);
  galleryEntrance = null;
  cancelAnimationFrame(entrance.frame);
  entrance.animations.forEach(animation => animation.cancel());
  for (const [element, style] of entrance.styles) {
    if (style === null) element.removeAttribute('style');
    else element.setAttribute('style', style);
  }
  delete gallery.dataset.entering;
  gallery.inert = false;
  renderComposition(index);
  setActiveProject(index);
  measureComposition();
  for (const [control, inert] of entrance.navigation) control.inert = inert;
  if (reloadQueued && !loadingProjects) { reloadQueued = false; loadProjects(); }
}

function prepareEntryMedia(sources) {
  let settled = 0;
  let timer;
  const tasks = [document.fonts.ready, ...[...new Set(sources.filter(Boolean))].map(source => {
    const image = new Image();
    image.src = source;
    return image.decode();
  })];
  // Count completed prerequisites, not an invented byte percentage. A failed
  // cover can use its existing media fallback; it must not trap the loading screen.
  const ready = Promise.all(tasks.map(task => task.catch(() => {}).then(() => {
    siteLoader.progress(60 + 38 * ++settled / tasks.length);
  })));
  return Promise.race([ready, new Promise(resolve => { timer = setTimeout(resolve, 900); })])
    .finally(() => clearTimeout(timer));
}

const entryCoverSource = cover => cover?.type === 'video' ? cover.poster : cover?.preview;

function startGalleryEntrance({ preview: studioPreview = false } = {}) {
  studioPreview = studioPreview && document.documentElement.hasAttribute('data-studio-stage');
  if (galleryEntranceAttempted && !studioPreview) return false;
  galleryEntranceAttempted = true;
  // Only a fresh visit to Work gets the entrance automatically. The studio's
  // loader scene can explicitly replay it without reloading the document.
  if (reducedMotion.matches || (document.documentElement.hasAttribute('data-studio-stage') && !studioPreview)
    || gallery.hidden || !aboutPage.hidden || !casePage.hidden || !projects.length) return false;
  cancelTransition();
  cancelSmooth();
  const entrance = galleryEntrance = {
    frame: 0, animations: [],
    styles: [preview, projectList, numberTrack].map(element => [element, element.getAttribute('style')]),
    navigation: [siteHeader, document.querySelector('.skip-link')]
      .filter(Boolean).map(control => [control, control.inert]),
  };
  // Keep navigation inert through both loader preparation and the full 3D
  // entrance. Unlock only after the final composition has been restored.
  for (const [control] of entrance.navigation) control.inert = true;
  const first = Math.min(3, lastProject);
  const duration = 1800;
  gallery.dataset.entering = 'preparing';
  gallery.inert = true;
  renderComposition(first);
  setActiveProject(first);
  const listTop = projectList.getBoundingClientRect().top + first * projectColumnLayout.rowStep;
  const hingeY = window.innerHeight / 2 - listTop;
  const previewTransform = getComputedStyle(preview).transform;
  const phase = (time, delay) => Math.max(0, Math.min(1, (time - delay) / (1 - delay)));
  const paint = time => {
    const flow = galleryMotionEase(time);
    siteLoader.revealMarks(flow);
    // One position drives all three tracks. Apply the fold after that frame's
    // translation, instead of freezing the titles in a separate WAAPI transform.
    const position = first * (1 - flow);
    renderComposition(position);
    preview.style.transform = `${previewTransform} scale(${.22 + .78 * flow})`;
    preview.style.opacity = String(Math.min(1, time / .12));
    Object.assign(projectList.style, projectListFoldPose(
      1 - galleryMotionEase(phase(time, .16)),
      `translate3d(0, ${-position * projectColumnLayout.rowStep}px, 0)`,
      `0px ${hingeY + position * projectColumnLayout.rowStep}px`,
    ));
    Object.assign(numberTrack.style, numberTrackPose(1 - galleryMotionEase(phase(time, .22))));
  };
  paint(0);

  // Warm the four covers before the first turn, without starting extra video
  // decoders. Video posters keep the reveal filled while playback becomes ready.
  prepareEntryMedia(projects.slice(0, first + 1).map(project => entryCoverSource(project.cover))).then(async () => {
    // A replay/reset can cancel this preview while its media promise settles.
    // Do not let an old run complete the loader belonging to a newer replay.
    if (studioPreview && galleryEntrance !== entrance) return;
    // Only the counter leaves first. The red edge marks retract on the same
    // eased progress as the rectangle's scale and turn.
    // Complete loading even if a resize has already settled the entrance.
    await siteLoader.complete({ followEntrance: true });
    if (galleryEntrance !== entrance) { siteLoader.revealMarks(1); return; }
    gallery.dataset.entering = 'playing';
    animateVerticalStrokes((element, frames, options) => {
      entrance.animations.push(element.animate(frames, { fill: 'both', ...options }));
    }, gallery.querySelectorAll('.project-marker, .gallery-selection-marker'), {
      appearing: true, duration: duration * .44, delay: duration * .4,
    });
    const started = performance.now();
    const tick = now => {
      const time = Math.min(1, (now - started) / duration);
      paint(time);
      if (time < 1) entrance.frame = requestAnimationFrame(tick);
      else finishGalleryEntrance();
    };
    entrance.frame = requestAnimationFrame(tick);
  });
  return true;
}

function goToProject(index, instant = false, fromWheel = false) {
  cancelCasePreparation();
  finishGalleryEntrance(Math.round(progress));
  cancelSmooth();
  const target = Math.max(0, Math.min(lastProject, Math.round(index)));
  if (!instant && transitionTarget === target) return;
  const velocity = stepVelocity;
  cancelTransition();
  const from = progress;
  const to = target;
  const finish = () => {
    renderComposition(to);
    setActiveProject(target);
    transitionFrame = 0;
    transitionTarget = null;
    stepVelocity = 0;
    gallery.dataset.transitioning = 'false';
  };
  if (instant || reducedMotion.matches || Math.abs(to - from) * verticalStep < .5) {
    finish();
    return;
  }
  transitionTarget = target;
  gallery.dataset.transitioning = 'true';
  if (!usesMobileScroll() && experience.mode !== 'smooth') {
    let position = from;
    let previousTime = performance.now();
    stepVelocity = velocity * (to - from) > 0 ? velocity : 0;
    const animate = now => {
      const duration = experience.stepperDuration ?? 720;
      const motion = galleryState.stepMotion(position, stepVelocity, to,
        Math.min(64, now - previousTime), duration);
      previousTime = now;
      position = motion.position;
      stepVelocity = motion.velocity;
      // One shared position drives the number strip, titles and 3D face.
      const pixelScale = Math.max(verticalStep, horizontalStep, 1);
      if (Math.abs(to - position) * pixelScale < .1
        && Math.abs(stepVelocity) * duration * pixelScale < 1) {
        finish();
        return;
      }
      renderComposition(position);
      transitionFrame = requestAnimationFrame(animate);
    };
    transitionFrame = requestAnimationFrame(animate);
    return;
  }
  const started = performance.now();
  const duration = Math.min(850, galleryState.stepDuration + Math.max(0, Math.abs(to - from) - 1) * 90);
  const animate = now => {
    const elapsed = Math.min(1, (now - started) / duration);
    const eased = fromWheel ? 1 - (1 - elapsed) ** 3
      : elapsed < .5 ? 4 * elapsed ** 3 : 1 - (-2 * elapsed + 2) ** 3 / 2;
    renderComposition(from + (to - from) * eased);
    if (elapsed < 1) transitionFrame = requestAnimationFrame(animate);
    else finish();
  };
  transitionFrame = requestAnimationFrame(animate);
}

function cancelTransition() {
  cancelAnimationFrame(transitionFrame);
  transitionFrame = 0;
  transitionTarget = null;
  stepVelocity = 0;
  gallery.dataset.transitioning = 'false';
}

function cancelSmooth() {
  cancelAnimationFrame(smoothFrame);
  clearTimeout(snapTimer);
  smoothFrame = 0;
  snapTimer = 0;
}

function queueSoftSnap() {
  clearTimeout(snapTimer);
  if (usesMobileScroll() || !experience.snapEnabled || touchGesture || experience.mode !== 'smooth') return;
  snapTimer = setTimeout(() => {
    const target = galleryState.snapTarget(progress, experience.snapRadius);
    if (target !== null) goToProject(target);
  }, experience.snapDelay);
}

function moveSmooth(target) {
  cancelTransition();
  clearTimeout(snapTimer);
  smoothTarget = Math.max(0, Math.min(lastProject * verticalStep, target));
  if (reducedMotion.matches) {
    renderComposition(smoothTarget / verticalStep);
    queueSoftSnap();
    return;
  }
  if (smoothFrame) return;
  smoothPosition = progress * verticalStep;
  let previousTime = performance.now();
  const animate = now => {
    smoothPosition = galleryState.smoothPosition(smoothPosition, smoothTarget,
      Math.min(64, now - previousTime), experience.smoothDuration);
    previousTime = now;
    const settled = Math.abs(smoothTarget - smoothPosition) < .25;
    renderComposition((settled ? smoothTarget : smoothPosition) / verticalStep);
    if (!settled) smoothFrame = requestAnimationFrame(animate);
    else {
      smoothFrame = 0;
      queueSoftSnap();
    }
  };
  smoothFrame = requestAnimationFrame(animate);
}

window.addEventListener('experiencechange', event => {
  const modeChanged = experience.mode !== event.detail.mode;
  experience = { ...event.detail };
  if (!experience.caseSmoothEnabled) cancelCaseSmooth();
  // Desktop edits are stored, but cannot interrupt or change a mobile gesture.
  if (usesMobileScroll() || !casePage.hidden || galleryEntrance) return;
  wheelGesture.reset();
  clearTimeout(snapTimer);
  if (modeChanged) {
    cancelSmooth();
    cancelTransition();
    if (experience.mode !== 'smooth') goToProject(Math.round(progress));
  }
  gallery.dataset.scrollMode = experience.mode;
});
gallery.dataset.scrollMode = galleryState.scrollMode(experience, usesMobileScroll());

function closeMobileMenu(restoreFocus = false) {
  siteHeader.dataset.menuOpen = 'false';
  siteUtilities.syncMenu(false);
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.textContent = t('menu');
  if (restoreFocus) menuToggle.focus({ preventScroll: true });
}
menuToggle.addEventListener('click', () => {
  const open = menuToggle.getAttribute('aria-expanded') !== 'true';
  if (open) {
    const buttons = [...siteHeader.querySelectorAll('.navigation .nav-item, .site-utilities .utility-button')];
    const delays = buttons.map(() => Math.random() * 32);
    const firstDelay = Math.min(...delays);
    buttons.forEach((button, index) => {
      button.style.setProperty('--menu-duration', `${Math.round((340 + Math.random() * 80) / 1.5)}ms`);
      button.style.setProperty('--menu-delay', `${Math.round(delays[index] - firstDelay)}ms`);
    });
  }
  siteHeader.dataset.menuOpen = String(open);
  siteUtilities.syncMenu(open);
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.textContent = t(open ? 'close' : 'menu');
});
siteHeader.querySelector('.navigation').addEventListener('click', event => {
  if (event.target.closest('button, a')) closeMobileMenu();
});
window.addEventListener('pointerdown', event => {
  if (!siteHeader.contains(event.target)) closeMobileMenu();
});
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    closeMobileMenu(true);
    event.preventDefault();
  }
});
function syncScrollDevice() {
  touchGesture = null;
  wheelGesture.reset();
  closeMobileMenu();
  gallery.dataset.scrollMode = galleryState.scrollMode(experience, usesMobileScroll());
  measureComposition();
}
mobileLayout.addEventListener('change', syncScrollDevice);
mobilePointer.addEventListener('change', syncScrollDevice);

function stepProject(direction) {
  if (projects.length < 2) return;
  // Reverse from the moving face, not from several wheel ticks ahead.
  const reversing = transitionTarget !== null && (transitionTarget - progress) * direction < 0;
  const origin = reversing ? (direction < 0 ? Math.floor(progress) + 1 : Math.ceil(progress) - 1)
    : transitionTarget ?? Math.round(progress);
  goToProject(galleryState.stepTarget(origin, direction, projects.length), false, true);
}

function galleryDocumentLocked() {
  return !gallery.hidden && !document.body.dataset.view && !caseOpening && !aboutTransition
    && !document.querySelector('dialog[open]') && (window.visualViewport?.scale ?? 1) <= 1.01;
}

function pinGalleryDocument() {
  // Safari keeps an expanded paint area beneath its bars. Cancel native pan
  // offsets without changing that area or the scroll position of a case turn.
  if (galleryDocumentLocked() && (window.scrollX || window.scrollY)) window.scrollTo(0, 0);
}

window.addEventListener('touchmove', event => {
  // Block a native pan before the project swipe threshold is reached, including
  // gestures starting on the menu or empty edges outside .gallery.
  if (galleryDocumentLocked() && event.touches.length === 1 && event.cancelable
    && !event.target.closest?.('.experience-panel')) event.preventDefault();
}, { capture: true, passive: false });
for (const type of ['scroll', 'resize', 'pageshow']) {
  window.addEventListener(type, pinGalleryDocument, { passive: true });
}
window.visualViewport?.addEventListener('resize', pinGalleryDocument, { passive: true });

// The same two sections are accessible from every project and either About face.
function turnSection({ fromLogo = false } = {}) {
  if (caseOpening || !casePage.hidden || aboutTransition || galleryEntrance || aboutCarousel.entering || siteLoader.active) return;
  if (!fromLogo) window.dispatchEvent(new CustomEvent('dv:section-turn'));
  brandLogo.spinOnce();
  if (aboutPage.hidden) openAbout();
  else closeAbout();
}

// The shared faces must be restored before moving the About carousel.
// Preserve distinct follow-up gestures in order. Wheel inertia is filtered
// before this point and never enters the queue.
function navigateGesture(axis, direction) {
  if (siteLoader.active || caseOpening || !casePage.hidden || document.querySelector('dialog[open]')) return;
  if (aboutTransition) {
    aboutTransition.gestures.push({ axis, direction });
    return;
  }
  if (galleryEntrance) finishGalleryEntrance();
  aboutCarousel.settleEntrance();
  if (!aboutPage.hidden) {
    if (axis === 'x') aboutCarousel.stepBack();
    else aboutCarousel.step(direction);
  } else if (axis === 'x') turnSection();
  else stepProject(direction);
}

window.addEventListener('wheel', event => {
  if (event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')
    || event.target.closest?.('.experience-panel')) return;
  if (!casePage.hidden && !caseOpening) return;
  event.preventDefault();
  if (caseOpening || siteLoader.active) return;

  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
  const shiftWheel = event.shiftKey && !event.deltaX;
  const dx = (shiftWheel ? event.deltaY : event.deltaX) * unit;
  const dy = shiftWheel ? 0 : event.deltaY * unit;
  const gesture = wheelGesture.push(dx, dy, event.timeStamp, event.deltaMode !== 0);
  if (!gesture) return;

  if (gesture.axis === 'y' && aboutPage.hidden && !galleryEntrance && !aboutTransition && !usesMobileScroll()
    && experience.mode === 'smooth') {
    moveSmooth((smoothFrame ? smoothTarget : progress * verticalStep) + gesture.delta * experience.smoothSensitivity);
  } else if (gesture.step) {
    navigateGesture(gesture.axis, Math.sign(gesture.delta));
  }
}, { passive: false });

window.addEventListener('keydown', event => {
  if ((caseOpening || aboutTransition || galleryEntrance || aboutCarousel.entering || siteLoader.active) && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) {
    event.preventDefault();
    return;
  }
  if (caseOpening && event.key === 'Escape') { finishCaseOpening(); return; }
  if (aboutTransition && event.key === 'Escape') { finishAboutTransition(); return; }
  if (galleryEntrance && event.key === 'Escape') { finishGalleryEntrance(); return; }
  if (!casePage.hidden || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')
    || event.target.closest?.('.experience-panel, input, textarea, select, [contenteditable="true"]')) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    if (!event.repeat) navigateGesture('x', 1);
    return;
  }
  if (gallery.hidden) return;
  const direction = { ArrowDown: 1, ArrowUp: -1, PageDown: 1, PageUp: -1, ' ': event.shiftKey ? -1 : 1 }[event.key];
  if (event.key === ' ' && event.target.closest?.('button, a')) return;
  if (!direction && !['Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  if (event.repeat) return;
  if (direction) stepProject(direction);
  else goToProject(event.key === 'Home' ? 0 : lastProject);
});

// One recognizer covers the gallery, both About faces and the turns between
// them. Capture only after a drag so a tap still activates the original link.
window.addEventListener('pointerdown', event => {
  suppressClickUntil = 0;
  touchGesture = null;
  if (!event.isPrimary || event.button !== 0 || event.ctrlKey || event.metaKey
    || (window.visualViewport?.scale ?? 1) > 1.01 || !casePage.hidden || caseOpening || siteLoader.active
    || document.querySelector('dialog[open]')
    || event.target.closest?.('.experience-panel, input, select, textarea, [contenteditable="true"]')) return;
  if (event.pointerType === 'mouse' && event.target.closest?.('.site-header, .instruments, a')) return;
  cancelSmooth();
  touchGesture = { id: event.pointerId, x: event.clientX, y: event.clientY, fired: false };
}, { passive: true });

function recognizeSwipe(event) {
  const swipe = touchGesture;
  if (!swipe || swipe.id !== event.pointerId || swipe.fired) return;
  const dx = swipe.x - event.clientX, dy = swipe.y - event.clientY;
  const released = event.type === 'pointerup';
  const axis = galleryState.gestureAxis(dx, dy, released ? 10 : 16);
  if (!axis || (window.visualViewport?.scale ?? 1) > 1.01) return;
  swipe.fired = true;
  if (event.cancelable) event.preventDefault();
  if (!released) {
    // An interrupted contact can disappear before Safari grants capture.
    try { document.body.setPointerCapture(event.pointerId); } catch { /* window still gets moves */ }
  }
  navigateGesture(axis, Math.sign(axis === 'x' ? dx : dy));
}
window.addEventListener('pointermove', recognizeSwipe, { passive: false });
window.addEventListener('pointerup', event => {
  if (event.pointerId !== touchGesture?.id) return;
  recognizeSwipe(event);
  if (touchGesture?.fired) suppressClickUntil = performance.now() + 400;
  touchGesture = null;
}, { passive: false });
window.addEventListener('pointercancel', event => {
  if (event.pointerId === touchGesture?.id) touchGesture = null;
});
function resetGestureInput() {
  wheelGesture.reset();
  touchGesture = null;
  suppressClickUntil = 0;
  if (aboutTransition) aboutTransition.gestures.length = 0;
}
window.addEventListener('blur', resetGestureInput);
document.addEventListener('visibilitychange', resetGestureInput);
window.addEventListener('dragstart', event => { if (touchGesture) event.preventDefault(); });
window.addEventListener('click', event => {
  // Also reject synthetic/keyboard activation; a navigation click must not
  // settle the entrance early via goToProject(). Block before target handlers.
  if ((galleryEntrance && event.target.closest?.('.site-header, .gallery, .skip-link'))
    || (aboutCarousel.entering && event.target.closest?.('.site-header, .about-page, .skip-link'))) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (event.detail && performance.now() < suppressClickUntil) {
    event.preventDefault();
    event.stopPropagation();
  }
}, { capture: true });
window.addEventListener('resize', () => {
  const width = document.documentElement.clientWidth;
  const widthChanged = width !== layoutViewportWidth;
  layoutViewportWidth = width;
  clearTimeout(viewportResizeTimer);
  // Safari's toolbar resizes must not cancel a gallery swipe or a section turn.
  // Measure once the viewport and the current motion have both settled.
  if (mobileLayout.matches && !widthChanged) {
    const settle = () => {
      viewportResizeTimer = 0;
      if (document.hidden) return;
      if (caseOpening || aboutTransition || galleryEntrance || transitionFrame || smoothFrame || touchGesture) {
        viewportResizeTimer = setTimeout(settle, 160);
        return;
      }
      aboutCarousel.resize();
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(measureComposition);
    };
    viewportResizeTimer = setTimeout(settle, 160);
    return;
  }
  finishGalleryEntrance();
  finishAboutTransition();
  aboutCarousel.resize();
  finishCaseOpening();
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(measureComposition);
});

document.querySelectorAll('a[href="#work"], [data-gallery-link]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    closeMobileMenu();
    if (!aboutPage.hidden) { closeAbout(); return; }
    goToProject(0);
    if (link.classList.contains('skip-link')) gallery.focus({ preventScroll: true });
  });
});

// The live gallery media is carried into the first frame of a single masked tape.
// Only transform and clip-path change during flight; layout is measured once.
function captureCaseOpening(index, project) {
  if (reducedMotion.matches || gallery.hidden) return null;
  const face = cubeFaces.find(face => face.dataset.projectIndex === String(index));
  const media = face?.querySelector('img, video');
  if (!media || (media.tagName === 'VIDEO' ? media.readyState < 2 : !media.naturalWidth)) return null;
  const from = preview.getBoundingClientRect();
  const aspect = media.tagName === 'VIDEO' ? media.videoWidth / media.videoHeight : media.naturalWidth / media.naturalHeight;
  if (!from.width || !from.height || !Number.isFinite(aspect)) return null;
  return { from, aspect, cropTop: aspect < 1, mode: experience.caseTransitionMode || 'lift',
    face, media, project, frame: 0, animations: [], figure: null, overlay: null };
}

function returnCaseCover(opening) {
  const media = opening.media;
  caseVideoObserver.unobserve(media);
  visibleCaseVideos.delete(media);
  caseVideos = caseVideos.filter(video => video !== media);
  media.classList.remove('case-video-resident', 'case-video-upgrade');
  media.removeAttribute('aria-hidden');
  opening.face.querySelector('video')?.pause();
  opening.face.replaceChildren(createMedia(opening.project.cover, opening.project.title, false, media));
}

function finishCaseOpening({ focus = true, upgrade = true, returnToGallery = true } = {}) {
  const opening = caseOpening;
  if (!opening) return;
  cancelAnimationFrame(opening.frame);
  opening.animations.forEach(animation => animation.cancel());
  opening.unfold?.dispose();
  opening.curtain?.dispose();
  opening.contentSlide?.dispose();
  opening.coverReturn?.dispose();
  opening.turn?.dispose();
  for (const property of ['transform', 'clip-path', 'will-change', 'z-index', 'opacity']) caseMedia.style.removeProperty(property);
  for (const property of ['transform', 'transform-origin', 'will-change']) caseContent.style.removeProperty(property);
  if (opening.closing) {
    returnCaseCover(opening);
    opening.overlay?.remove();
  } else if (opening.overlay) {
    opening.media.pause?.();
    opening.face.append(opening.media);
    opening.overlay.remove();
  }
  caseOpening = null;
  delete document.body.dataset.caseOpening;
  gallery.hidden = true;
  gallery.inert = false;
  siteHeader.inert = false;
  casePage.inert = false;
  if (opening.closing) {
    if (returnToGallery) showGallery(opening.project.id);
    if (returnToGallery && reloadQueued && !loadingProjects) { reloadQueued = false; loadProjects(); }
    return;
  }
  if (focus && !casePage.hidden) document.querySelector('#case-title').focus({ preventScroll: true });
  syncPreviewVideos();
  syncCaseVideos();
  if (upgrade && opening.figure && !opening.overlay) {
    if (opening.media.tagName === 'VIDEO') upgradeCaseVideo(opening.figure, opening.media, opening.project.cover, opening.project.title);
    else upgradeCaseImage(opening.media, opening.project.cover);
  }
  if (upgrade) upgradePreparedCaseImages();
  if (reloadQueued && !loadingProjects) { reloadQueued = false; loadProjects(); }
}

function createCaseUnfold(opening, bounds, firstHeight) {
  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => { const t = clamp(value); return t ** 3 * (10 - 15 * t + 6 * t ** 2); };
  // A quicker release followed by a longer settling tail, with no velocity
  // or acceleration discontinuity when a panel reaches the flat position.
  const flow = value => { const t = clamp(value); return t ** 3 * (20 - 45 * t + 36 * t ** 2 - 10 * t ** 3); };
  const mix = (a, b, t) => a + (b - a) * t;
  const flatCurtain = opening.mode === 'lift-curtain';
  // At depth, fold the viewport where it is; never fly back through the tape.
  const localReturn = opening.closing && window.scrollY > 80;
  const top = localReturn ? Math.max(0, bounds.top) : bounds.top;
  const contentOffset = localReturn ? top - bounds.top : 0;
  const width = bounds.width;
  const frontHeight = width * opening.from.height / opening.from.width;
  const initialScale = opening.from.width / width;
  const coverScale = Math.max(opening.from.width / opening.aspect, opening.from.height)
    / Math.max(width / opening.aspect, firstHeight);
  const initialContentScale = coverScale / initialScale;
  const sources = [...caseContent.children].flatMap(figure => {
    const media = figure.querySelector(':scope > img, :scope > video:not(.case-video-upgrade)');
    if (!media) return [];
    const rect = media.getBoundingClientRect();
    if (!rect.width || !rect.height) return [];
    return [{ media, x: rect.left - bounds.left, y: rect.top - bounds.top, width: rect.width, height: rect.height }];
  });
  // One real media item per face. At depth, retain the visible part of the
  // first item and its following neighbors instead of scrolling to the cover.
  const anchorIndex = localReturn ? Math.max(0, sources.findIndex(source => source.y + source.height > contentOffset)) : 0;
  const segments = sources.slice(anchorIndex).map((source, index) => {
    const crop = localReturn && index === 0 ? Math.max(0, contentOffset - source.y) : 0;
    const height = source.height - crop;
    return { source, crop, height, canvasHeight: index === 0 ? Math.max(frontHeight, height) : height };
  }).filter(segment => segment.height > 0);
  const stage = document.createElement('div');
  stage.className = 'case-unfold';
  stage.setAttribute('aria-hidden', 'true');
  const sheet = document.createElement('div');
  sheet.className = 'case-unfold-sheet';
  sheet.style.width = `${width}px`;
  stage.append(sheet);
  const basePixelRatio = Math.min(window.devicePixelRatio || 1, 1.5, 1600 / width);
  const remainingHeight = segments.slice(1).reduce((sum, segment) => sum + segment.canvasHeight, 0);
  const panels = [];
  for (const [index, segment] of segments.entries()) {
    const { height, canvasHeight } = segment;
    // Preserve cover detail while bounding the total canvas memory for long cases.
    const pixelRatio = Math.min(basePixelRatio, Math.sqrt((index ? 4000000 : 2000000)
      / (width * (index ? remainingHeight : canvasHeight))));
    const panel = document.createElement('div');
    panel.className = 'case-unfold-panel';
    panel.style.height = `${height}px`;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * pixelRatio);
    canvas.height = Math.ceil(canvasHeight * pixelRatio);
    canvas.style.height = `${canvasHeight}px`;
    const front = document.createElement('div');
    front.className = 'case-unfold-front';
    front.append(canvas);
    const shade = document.createElement('div');
    shade.className = 'case-unfold-shade';
    const back = document.createElement('div');
    back.className = 'case-unfold-back';
    panel.append(back, front, shade);
    sheet.append(panel);
    panels.push({ ...segment, panel, shade, canvas, pixelRatio, context: canvas.getContext('2d') });
  }
  document.body.append(stage);
  caseMedia.style.opacity = '0';
  const ready = media => media.tagName === 'VIDEO' ? media.readyState >= 2 && media.videoWidth > 0 : media.complete && media.naturalWidth > 0;
  function paint(position) {
    const heroEnd = panels.length > 1 ? caseCurtainHeroEnd : 1;
    const heroPosition = flatCurtain ? clamp(position / heroEnd) : position;
    const curtainPosition = flatCurtain && heroEnd < 1 ? clamp((position - heroEnd) / (1 - heroEnd)) : position;
    const reveal = flow(heroPosition);
    const scale = mix(initialScale, 1, reveal);
    const bend = Math.sin(Math.PI * reveal) ** 2;
    const depth = flatCurtain ? 0 : Math.min(28, width * .03) * bend;
    sheet.style.transform = `translate3d(${mix(opening.from.x, bounds.left, reveal)}px, ${mix(opening.from.y, top, reveal)}px, ${depth}px) scale3d(${scale}, ${scale}, ${scale})`;
    const textureScale = localReturn ? 1 : mix(coverScale, 1, reveal) / scale;
    const coverOpacity = localReturn ? 1 - ease(heroPosition / .36)
      : opening.overlay ? 1 - ease(position / .55) : 0;
    let hingeY = 0, hingeZ = 0, angle = flatCurtain ? 0 : -3.5 * bend;
    panels.forEach((part, index) => {
      // Angles accumulate in one inward direction: 0, -90, -180, -270 degrees
      // when closed. Each face inherits the preceding hinge instead of
      // alternating its tilt as an accordion would.
      const delay = Math.min(index * .075, .24);
      const foldTime = clamp(((flatCurtain ? curtainPosition : position) - delay) / (1 - delay));
      const foldProgress = flow(foldTime);
      const flex = 3 * Math.sin(Math.PI * foldProgress) ** 2;
      if (index && !flatCurtain) angle -= 90 * (1 - foldProgress) + flex;
      const height = index === 0
        ? localReturn ? mix(frontHeight, part.height, reveal)
          : mix(frontHeight / initialContentScale, part.height, reveal) * textureScale
        : part.height;
      part.panel.style.height = `${height}px`;
      part.panel.style.transform = `translate3d(0, ${hingeY}px, ${hingeZ}px) rotateX(${angle}deg)`;
      if (flatCurtain && index) part.panel.style.clipPath = `inset(0 0 ${(1 - foldProgress) * 100}% 0)`;
      part.shade.style.opacity = String(Math.abs(Math.sin(angle * Math.PI / 180)) * .16);
      hingeY += height * Math.cos(angle * Math.PI / 180);
      hingeZ += height * Math.sin(angle * Math.PI / 180);
      const ctx = part.context;
      // Keep each live front ready as it turns into view. Backface culling
      // exposes the solid inner surface while a face is still folded inward.
      if (!ctx) return;
      const pixelRatio = part.pixelRatio;
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = pageBackground;
      ctx.fillRect(0, 0, width, part.canvasHeight);
      const source = part.source;
      if (ready(source.media)) {
        const itemScale = index === 0 ? localReturn ? Math.max(1, height / part.height) : textureScale : 1;
        const itemY = localReturn ? -part.crop * itemScale
          : index === 0 && !opening.cropTop ? (height - source.height * itemScale) / 2 : 0;
        ctx.drawImage(source.media, (width - source.width * itemScale) / 2,
          itemY, source.width * itemScale, source.height * itemScale);
      }
      if (index === 0 && coverOpacity > 0 && ready(opening.media)) {
        const mediaWidth = opening.media.videoWidth || opening.media.naturalWidth;
        const mediaHeight = opening.media.videoHeight || opening.media.naturalHeight;
        const fit = Math.max(width / mediaWidth, height / mediaHeight);
        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        ctx.globalAlpha = coverOpacity;
        ctx.fillStyle = pageBackground;
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(opening.media, (width - mediaWidth * fit) / 2,
          opening.cropTop ? 0 : (height - mediaHeight * fit) / 2, mediaWidth * fit, mediaHeight * fit);
      }
    });
  }
  return { paint, dispose() { stage.remove(); } };
}

function createCaseCurtain(opening) {
  const [hero, ...following] = [...caseContent.children];
  const heroEnd = following.length ? caseCurtainHeroEnd : 1;
  const bounds = hero.getBoundingClientRect();
  const layers = [...hero.children].filter(element => element.matches('img, video, .case-cover-overlay'));
  const styles = new Map([hero, ...layers, ...following].map(element => [element, element.getAttribute('style')]));
  hero.style.zIndex = '2';
  hero.style.willChange = 'transform, clip-path';
  for (const layer of layers) {
    layer.style.transformOrigin = `50% ${opening.cropTop ? 0 : bounds.height / 2}px`;
    layer.style.willChange = 'transform';
  }
  following.forEach(figure => { figure.style.willChange = 'clip-path'; });
  return {
    paint(position) {
      const heroPosition = Math.min(1, position / heroEnd);
      const curtainPosition = heroEnd < 1 ? Math.max(0, (position - heroEnd) / (1 - heroEnd)) : 0;
      const frame = galleryState.caseRevealFrame(opening.from, bounds, heroPosition,
        opening.aspect, bounds.height, opening.cropTop, 'lift-sync');
      hero.style.transform = `translate3d(${frame.x}px, ${frame.y}px, 0)`;
      hero.style.clipPath = `inset(${frame.insetY}px ${frame.insetX}px ${frame.insetBottom}px)`;
      layers.forEach(layer => { layer.style.transform = `scale(${frame.scale})`; });
      following.forEach((figure, index) => {
        const delay = Math.min(index * .08, .3);
        const t = Math.max(0, Math.min(1, (curtainPosition - delay) / (1 - delay)));
        const reveal = t ** 3 * (10 - 15 * t + 6 * t ** 2);
        // Each media stays at its final position: only its lower crop edge moves.
        figure.style.clipPath = `inset(0 0 ${(1 - reveal) * 100}% 0)`;
      });
    },
    dispose() {
      for (const [element, style] of styles) {
        if (style === null) element.removeAttribute('style');
        else element.setAttribute('style', style);
      }
    },
  };
}

function caseContentSlideOffset(firstHeight, reveal) {
  return -Math.min(firstHeight, window.innerHeight * .3, 240) * (1 - reveal);
}

function createCaseContentSlide(firstHeight) {
  const [cover, ...following] = [...caseContent.children];
  const styles = new Map([cover, ...following].map(element => [element, element.getAttribute('style')]));
  // The opaque cover masks the tape as it slides out from behind its lower
  // edge. Keep the native figures in place and move every following item by
  // the same amount, so their seams and live media players remain intact.
  cover.style.zIndex = '1';
  cover.style.backgroundColor = 'var(--page-bg)';
  following.forEach(figure => {
    figure.style.zIndex = '0';
    figure.style.willChange = 'transform';
  });
  return {
    paint(reveal) {
      const offset = caseContentSlideOffset(firstHeight, reveal);
      following.forEach(figure => {
        figure.style.transform = `translate3d(0, ${offset}px, 0)`;
      });
    },
    dispose() {
      for (const [element, style] of styles) {
        if (style === null) element.removeAttribute('style');
        else element.setAttribute('style', style);
      }
    },
  };
}

function casePaintViewport() {
  if (!mobileLayout.matches) return { top: 0, bottom: window.innerHeight };
  // The gallery includes overscan beyond 100lvh for Safari's bottom chrome and
  // safe area. Both the crop AND its outer stage must use these extended bounds;
  // a viewport-height stage would still cut off an otherwise expanded mask.
  const bounds = gallery.getBoundingClientRect();
  return { top: Math.min(0, bounds.top), bottom: Math.max(window.innerHeight, bounds.bottom) };
}

function createCaseCoverReturn(opening, bounds, firstHeight) {
  const viewport = casePaintViewport();
  const documentOffset = mobileLayout.matches ? window.scrollY : 0;
  const top = Math.max(viewport.top, bounds.top);
  const height = Math.min(bounds.bottom, viewport.bottom) - top;
  const width = bounds.width;
  const finalScale = opening.from.width / width;
  const coverHeight = opening.from.height / finalScale;
  const canvasHeight = Math.max(height, coverHeight);
  // Keep the same 16:9 cover crop as the gallery. The parent width scales
  // these pixels together with the container; the tape's height only clips.
  const mediaWidth = opening.media.videoWidth || opening.media.naturalWidth;
  const mediaHeight = opening.media.videoHeight || opening.media.naturalHeight;
  const coverFit = Math.max(width / mediaWidth, coverHeight / mediaHeight);
  const coverX = (width - mediaWidth * coverFit) / 2;
  const coverY = opening.cropTop ? 0 : (coverHeight - mediaHeight * coverFit) / 2;
  // Run the opening geometry backwards around the currently visible tape.
  // Its 16:9 cover is independent of viewport height and document scroll.
  const to = { x: bounds.left, y: top, width, height };
  const view = { height: viewport.bottom, scrollOffset: 0 };
  const frameAt = position => galleryState.caseRevealFrame(opening.from, to, position,
    opening.from.width / opening.from.height, coverHeight, false, 'lift-sync', view);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5, 1600 / width);
  const sources = [...caseContent.children].flatMap(figure => {
    const media = figure.querySelector(':scope > img, :scope > video:not(.case-video-upgrade)');
    if (!media) return [];
    const rect = media.getBoundingClientRect();
    return [{ media, x: rect.left - bounds.left, y: rect.top - top, width: rect.width, height: rect.height }];
  });
  const stage = document.createElement('div');
  stage.className = 'case-cover-return';
  stage.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * pixelRatio);
  canvas.height = Math.ceil(canvasHeight * pixelRatio);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  stage.append(canvas);
  document.body.append(stage);
  caseMedia.style.opacity = '0';
  const ready = media => media.tagName === 'VIDEO'
    ? media.readyState >= 2 && media.videoWidth > 0 : media.complete && media.naturalWidth > 0;
  return {
    paint(position) {
      const frame = frameAt(position);
      const close = 1 - frame.revealProgress;
      const w = width - frame.insetX * 2;
      const h = height - frame.insetY - frame.insetBottom;
      const scale = w / width;
      const logicalHeight = h / scale;
      stage.style.left = `${bounds.left + frame.x + frame.insetX}px`;
      stage.style.top = `${documentOffset + top + frame.y + frame.insetY}px`;
      stage.style.width = `${w}px`;
      stage.style.height = `${h}px`;
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.fillStyle = pageBackground;
      ctx.fillRect(0, 0, width, canvasHeight);
      // Tuck the visible tape underneath the cover by the same small offset
      // used on opening, without travelling back to the start of the case.
      const offset = caseContentSlideOffset(firstHeight, frame.revealProgress);
      for (const source of sources) {
        const y = source.y + offset;
        if (!ready(source.media) || !source.width || !source.height || y > logicalHeight || y + source.height < 0) continue;
        ctx.drawImage(source.media, source.x, y, source.width, source.height);
      }
      if (close > 0 && ready(opening.media)) {
        const slide = -Math.min(70, coverHeight * .12) * frame.revealProgress;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width, coverHeight * close);
        ctx.clip();
        ctx.fillRect(0, 0, width, coverHeight);
        ctx.drawImage(opening.media, coverX, coverY + slide,
          mediaWidth * coverFit, mediaHeight * coverFit);
        ctx.restore();
      }
    },
    dispose() { stage.remove(); },
  };
}

function createCaseTurn(opening, bounds) {
  const from = opening.from;
  const viewport = casePaintViewport();
  const scrollOffset = window.scrollY;
  const expanding = opening.mode === 'turn-expand';
  const connected = mobileLayout.matches;
  const sourcePerspective = parseFloat(getComputedStyle(preview).perspective) || 1100;
  const savedStyle = caseMedia.getAttribute('style');
  const savedContentStyle = caseContent.getAttribute('style');
  const overlayStyle = opening.overlay?.getAttribute('style');
  const stage = document.createElement('div');
  stage.className = 'case-turn';
  stage.setAttribute('aria-hidden', 'true');
  stage.inert = true;
  Object.assign(stage.style, {
    top: `${viewport.top + scrollOffset}px`, width: `${document.documentElement.clientWidth}px`,
    height: `${viewport.bottom - viewport.top}px`,
  });
  const surface = rect => {
    const camera = document.createElement('div');
    camera.className = 'case-turn-camera';
    const plane = document.createElement('div');
    plane.className = 'case-turn-plane';
    plane.style.width = `${rect.width}px`;
    plane.style.height = `${rect.height}px`;
    plane.style.left = `${-rect.width / (connected || expanding ? 2 : 1)}px`;
    plane.style.top = '0';
    plane.style.transformOrigin = connected || expanding ? '50% 0' : '100% 0';
    camera.append(plane);
    stage.append(camera);
    return { camera, plane };
  };
  const cover = surface(from);
  const tape = surface(bounds);
  const canvas = document.createElement('canvas');
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.ceil(from.width * pixelRatio);
  canvas.height = Math.ceil(from.height * pixelRatio);
  const context = canvas.getContext('2d');
  if (!context) return null;
  cover.plane.append(canvas);
  const coverPainter = motionRenderer.createFramePainter(opening.media, () => {
    const media = opening.media;
    const width = media.videoWidth || media.naturalWidth;
    const height = media.videoHeight || media.naturalHeight;
    const fit = Math.max(from.width / width, from.height / height);
    context.setTransform(canvas.width / from.width, 0, 0, canvas.height / from.height, 0, 0);
    context.fillStyle = pageBackground;
    context.fillRect(0, 0, from.width, from.height);
    context.drawImage(media, (from.width - width * fit) / 2,
      opening.cropTop ? 0 : (from.height - height * fit) / 2, width * fit, height * fit);
  });

  // Keep the document height and current scroll position while the actual tape
  // occupies the rotating face. No second set of images or video decoders.
  const placeholder = document.createElement('div');
  placeholder.setAttribute('aria-hidden', 'true');
  Object.assign(placeholder.style, { width: `${bounds.width}px`, height: `${bounds.height}px`, margin: '0 auto' });
  caseMedia.before(placeholder);
  document.body.append(stage);
  const playing = [...caseMedia.querySelectorAll('video')].filter(video => !video.paused);
  if (tape.plane.moveBefore) tape.plane.moveBefore(caseMedia, null);
  else tape.plane.append(caseMedia);
  Object.assign(caseMedia.style, {
    position: 'absolute', left: '0', top: '0', width: `${bounds.width}px`,
    margin: '0', transform: 'none', willChange: 'auto', clipPath: 'none', zIndex: '0',
  });
  // The fixed-size outer face is the single animated layer. Do not allocate
  // additional full-length GPU layers for the same tape inside it.
  Object.assign(caseContent.style, { transform: 'none', willChange: 'auto' });
  // A separately chosen cover belongs to the outgoing face, not over the tape.
  if (opening.overlay) opening.overlay.style.opacity = '0';
  playing.forEach(video => video.play().catch(() => {}));

  function paintSurface(surface, pose, scale = 1) {
    if (surface.facing !== pose.facing) {
      surface.facing = pose.facing;
      surface.plane.style.visibility = pose.facing ? 'visible' : 'hidden';
      surface.plane.style.opacity = pose.facing ? '1' : '0';
    }
    if (!pose.facing) return;
    surface.camera.style.transform = `translate3d(${pose.cameraX}px, ${pose.cameraY - viewport.top}px, 0)`;
    surface.plane.style.transform = motionRenderer.surfaceTransform(pose, scale);
    surface.plane.style.setProperty('--turn-shade', String((1 - Math.max(0, Math.cos(pose.rotation))) * .16));
  }
  return {
    paint(position) {
      const frame = expanding
        ? galleryState.caseTurnExpandFrame(from, bounds, position, sourcePerspective, viewport)
        : galleryState.caseTurnFrame(from, bounds, position, connected, sourcePerspective);
      if (expanding) {
        tape.plane.style.clipPath = `inset(${frame.tapeCrop.top / frame.tapeScale}px 0 ${frame.tapeCrop.bottom / frame.tapeScale}px)`;
      }
      paintSurface(cover, frame.cover);
      paintSurface(tape, frame.tape, frame.tapeScale ?? 1);
      if (frame.cover.facing) coverPainter.paint();
    },
    dispose() {
      coverPainter.dispose();
      const playing = [...caseMedia.querySelectorAll('video')].filter(video => !video.paused);
      if (placeholder.parentNode.moveBefore) placeholder.parentNode.moveBefore(caseMedia, placeholder);
      else placeholder.before(caseMedia);
      placeholder.remove();
      if (savedStyle === null) caseMedia.removeAttribute('style');
      else caseMedia.setAttribute('style', savedStyle);
      if (savedContentStyle === null) caseContent.removeAttribute('style');
      else caseContent.setAttribute('style', savedContentStyle);
      if (opening.overlay) {
        if (overlayStyle === null) opening.overlay.removeAttribute('style');
        else opening.overlay.setAttribute('style', overlayStyle);
      }
      stage.remove();
      playing.forEach(video => video.play().catch(() => {}));
    },
  };
}

function animateCaseOpening() {
  const opening = caseOpening;
  const figure = caseContent.firstElementChild;
  if (!opening || !figure) { finishCaseOpening(); return; }
  opening.figure = figure;
  const bounds = caseMedia.getBoundingClientRect();
  const scrollOffset = opening.closing ? window.scrollY : 0;
  const to = { x: bounds.x, y: bounds.y + scrollOffset, width: bounds.width, height: bounds.height };
  const firstHeight = figure.getBoundingClientRect().height;
  const coverAbove = opening.closing && opening.mode === 'lift-sync' && bounds.top + firstHeight <= 0;
  const view = { height: casePaintViewport().bottom, scrollOffset };
  const frameAt = position => galleryState.caseRevealFrame(opening.from, to, position, opening.aspect, firstHeight, opening.cropTop, opening.mode, view);
  if (!frameAt(0)) { finishCaseOpening(); return; }
  // Capture the speed once so a settings refresh cannot jump an active flight.
  const speed = experience.caseTransitionSpeed ?? 1;
  const timingScale = 1 / speed;
  const duration = 900 * timingScale;
  const animate = (element, frames, options) => {
    opening.animations.push(element.animate(frames, {
      fill: 'both', ...options, duration: options.duration * timingScale, delay: (options.delay || 0) * timingScale,
    }));
  };
  const animateInterface = (element, appearing, origin = '50% 50%') => {
    const visible = { opacity: 1, transform: 'scale(1)', filter: 'blur(0px)', transformOrigin: origin };
    const hidden = { opacity: 0, transform: 'scale(.82)', filter: 'blur(8px)', transformOrigin: origin };
    // Sample each control once; even the latest one settles within 900 ms.
    const itemDuration = 260 + Math.random() * 120;
    const itemDelay = appearing ? 440 + Math.random() * 80 : Math.random() * 120;
    animate(element, appearing ? [hidden, visible] : [visible, hidden],
      { duration: itemDuration, delay: itemDelay, easing: 'cubic-bezier(.4, 0, .2, 1)' });
  };
  // Fold titles as one sheet, using the same motion as the About transition.
  // The wrapper applies the case speed to the complete fold and its reverse.
  animateProjectListFold(animate, { appearing: opening.closing, duration: 900 });
  animateNumberTrack(animate, {
    appearing: opening.closing, duration: 520, delay: opening.closing ? 340 : 0,
  });
  animateVerticalStrokes(animate, gallery.querySelectorAll('.project-marker, .gallery-selection-marker'), {
    appearing: opening.closing, duration: 300, delay: opening.closing ? 480 : 0,
  });
  for (const element of document.querySelectorAll('.site-header .brand, .site-header .nav-item, .mobile-menu-toggle, .instruments > *')) {
    animateInterface(element, opening.closing);
  }
  animateInterface(document.querySelector('.site-footer'), opening.closing, '0% 50%');
  animateInterface(document.querySelector('.case-caption'), !opening.closing, '0% 50%');
  animateInterface(caseIntro, !opening.closing, '50% 0%');
  for (const element of document.querySelectorAll('.case-controls .round-button')) {
    animateInterface(element, !opening.closing);
  }
  const turning = ['turn', 'turn-expand'].includes(opening.mode);
  if (opening.overlay && !turning) {
    const heroEnd = opening.mode === 'lift-curtain' && caseContent.children.length > 1 ? caseCurtainHeroEnd : 1;
    animate(opening.overlay, opening.closing ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }],
      { duration: 140, delay: opening.closing ? 900 * (1 - heroEnd) : 900 * heroEnd - 140 });
  }
  caseMedia.style.willChange = 'transform, clip-path';
  caseMedia.style.zIndex = '2';
  caseContent.style.willChange = 'transform';
  caseContent.style.transformOrigin = `50% ${opening.mode === 'center' || opening.cropTop ? 0 : firstHeight / 2}px`;
  if (turning) opening.turn = createCaseTurn(opening, bounds);
  if (opening.mode === 'unfold') opening.unfold = createCaseUnfold(opening, bounds, firstHeight);
  if (!coverAbove && opening.mode === 'lift-sync' && caseContent.children.length > 1) {
    opening.contentSlide = createCaseContentSlide(firstHeight);
  }
  if (coverAbove) opening.coverReturn = createCaseCoverReturn(opening, bounds, firstHeight);
  if (opening.mode === 'lift-curtain') {
    if (opening.closing && scrollOffset > 80) opening.unfold = createCaseUnfold(opening, bounds, firstHeight);
    else opening.curtain = createCaseCurtain(opening);
  }
  const paint = position => {
    if (opening.turn) { opening.turn.paint(position); return; }
    if (opening.coverReturn) { opening.coverReturn.paint(position); return; }
    if (opening.unfold) { opening.unfold.paint(position); return; }
    if (opening.curtain) { opening.curtain.paint(position); return; }
    const frame = frameAt(position);
    opening.contentSlide?.paint(frame.revealProgress);
    // Return from the user's current position in the tape without a scroll jump.
    const scrollProgress = opening.mode === 'lift-sync' ? frame.revealProgress
      : opening.mode === 'lift' ? position ** 3 * (10 - 15 * position + 6 * position ** 2) : position;
    caseMedia.style.transform = `translate3d(${frame.x}px, ${frame.y + scrollOffset * (1 - scrollProgress)}px, 0)`;
    caseMedia.style.clipPath = `inset(${frame.insetY}px ${frame.insetX}px ${frame.insetBottom}px)`;
    caseContent.style.transform = `translateY(${frame.contentY || 0}px) scale(${frame.scale})`;
  };
  paint(opening.closing ? 1 : 0);
  const started = performance.now();
  const tick = now => {
    const position = Math.min(1, (now - started) / duration);
    paint(opening.closing ? 1 - position : position);
    if (position < 1) opening.frame = requestAnimationFrame(tick);
    else finishCaseOpening();
  };
  opening.frame = requestAnimationFrame(tick);
  // Reparenting a video can pause it in Safari; resume the same decoder/time.
  if (opening.media.tagName === 'VIDEO') opening.media.play().catch(() => {});
}

function startCaseClosing() {
  cancelCaseSmooth();
  if (caseOpening?.closing) return true;
  finishCaseOpening({ focus: false, upgrade: false });
  const project = projects.find(project => project.id === caseProjectId);
  const figure = caseContent.firstElementChild;
  if (reducedMotion.matches || !project || !figure) return false;
  // Keep the currently painted decoder in place throughout the return flight.
  caseMediaUpgrades.forEach(dispose => dispose());
  const index = projects.indexOf(project);
  // Mobile gallery stays absolute: align it with this scroll position without
  // introducing a fullscreen fixed layer or scrolling the case back to top.
  gallery.style.setProperty('--gallery-scroll-offset', `${window.scrollY}px`);
  gallery.hidden = false;
  document.body.dataset.caseOpening = 'true';
  progress = activeProject = index;
  measureComposition();
  const face = cubeFaces.find(face => face.dataset.projectIndex === String(index));
  const sameCover = figure.dataset.mediaKey === project.cover?.key;
  const media = (sameCover ? figure : face)?.querySelector('img, video');
  if (!media || (media.tagName === 'VIDEO' ? media.readyState < 2 : !media.naturalWidth)) {
    gallery.hidden = true;
    delete document.body.dataset.caseOpening;
    return false;
  }
  const aspect = media.tagName === 'VIDEO' ? media.videoWidth / media.videoHeight : media.naturalWidth / media.naturalHeight;
  let overlay = null;
  if (!sameCover) {
    overlay = document.createElement('div');
    overlay.className = 'case-cover-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.append(media);
    figure.append(overlay);
  }
  caseOpening = {
    closing: true, from: preview.getBoundingClientRect(), aspect, cropTop: aspect < 1,
    mode: casePage.dataset.transitionMode || experience.caseTransitionMode || 'lift',
    face, media, project, frame: 0, animations: [], figure, overlay,
  };
  gallery.inert = siteHeader.inert = casePage.inert = true;
  animateCaseOpening();
  return true;
}

// Keep the existing pixels on screen until the larger image has decoded.
function upgradeCaseImage(current, file) {
  if (!file?.images?.length || !current.isConnected) return;
  const next = createMedia(file, current.alt, true);
  next.loading = 'eager';
  let cancelled = false;
  const dispose = () => { cancelled = true; caseMediaUpgrades.delete(dispose); };
  caseMediaUpgrades.add(dispose);
  next.decode().then(() => {
    if (cancelled || !current.isConnected) return;
    // Swap the decoded node itself. Changing src/srcset on the painted image
    // can briefly clear its texture in WebKit, even with a warm HTTP cache.
    next.decoding = 'sync';
    current.replaceWith(next);
  }).catch(() => {}).finally(dispose);
}

function upgradePreparedCaseImages() {
  const prepared = casePreparedImages.splice(0);
  for (const { element, file } of prepared) upgradeCaseImage(element, file);
}

function installCasePoster(figure, video, file) {
  if (!file.poster) return;
  figure.style.backgroundImage = `url("${file.poster}")`;
  figure.style.backgroundSize = '100% 100%';
  figure.style.backgroundRepeat = 'no-repeat';
  video.dataset.casePoster = 'true';
  const events = new AbortController();
  let frame = 0, fallbackFrame = 0;
  const hide = () => {
    if (frame) video.cancelVideoFrameCallback?.(frame);
    cancelAnimationFrame(fallbackFrame);
    frame = fallbackFrame = 0;
    delete video.dataset.caseReady;
  };
  const reveal = () => {
    if (video.readyState < 2 || frame || fallbackFrame) return;
    const painted = () => { frame = fallbackFrame = 0; video.dataset.caseReady = 'true'; };
    if (video.requestVideoFrameCallback) frame = video.requestVideoFrameCallback(painted);
    else fallbackFrame = requestAnimationFrame(painted);
  };
  for (const type of ['loadeddata', 'playing', 'seeked']) video.addEventListener(type, reveal, { signal: events.signal });
  for (const type of ['emptied', 'error', 'pause']) video.addEventListener(type, hide, { signal: events.signal });
  const dispose = () => {
    events.abort();
    if (frame) video.cancelVideoFrameCallback?.(frame);
    cancelAnimationFrame(fallbackFrame);
    caseMediaCleanups.delete(dispose);
  };
  caseMediaCleanups.add(dispose);
  if (video.readyState >= 2 && video.dataset.previewReady === 'true') video.dataset.caseReady = 'true';
  reveal();
}

// Both decoders remain mounted during a short handoff. Removing the old video
// before the new one has painted causes a black flash, even after canplay.
function upgradeCaseVideo(figure, current, file, title) {
  if (!current.isConnected || current.getAttribute('src') === file.display) return;
  const next = createMedia(file, current.getAttribute('aria-label') || title, true);
  next.className = 'case-video-upgrade';
  const events = new AbortController();
  let committed = false, alignments = 0, fade = null, paintFrame = 0;
  const dispose = () => {
    clearTimeout(timeout);
    cancelAnimationFrame(paintFrame);
    fade?.cancel();
    events.abort();
    caseMediaUpgrades.delete(dispose);
    if (!committed) {
      next.dataset.disposed = 'true';
      next.pause();
      next.removeAttribute('src');
      next.load();
      next.remove();
    }
  };
  const timeout = setTimeout(dispose, 8000);
  caseMediaUpgrades.add(dispose);
  const align = () => {
    if (!current.isConnected) { dispose(); return; }
    alignments++;
    next.currentTime = Number.isFinite(next.duration) && next.duration > 0 ? current.currentTime % next.duration : current.currentTime;
    next.play().then(prepareHandoff).catch(dispose);
  };
  const commit = () => {
    if (events.signal.aborted || !current.isConnected || !caseVideos.includes(current)) { dispose(); return; }
    const visible = visibleCaseVideos.delete(current);
    if (current.paused) next.pause();
    current.dataset.disposed = 'true';
    current.pause();
    caseVideoObserver.unobserve(current);
    caseVideos = caseVideos.filter(video => video !== current);
    // Keep the painted decoder in the same compositing/positioning layer.
    figure.style.aspectRatio = `${next.videoWidth} / ${next.videoHeight}`;
    next.className = 'case-video-resident';
    current.remove();
    caseVideos.push(next);
    if (visible) visibleCaseVideos.add(next);
    caseVideoObserver.observe(next);
    current.removeAttribute('src');
    current.load();
    committed = true;
    dispose();
    syncCaseVideos();
  };
  const prepareHandoff = () => {
    if (fade || paintFrame || events.signal.aborted || next.seeking || next.readyState < 2) return;
    if (!current.isConnected) { dispose(); return; }
    if (Math.abs(next.currentTime - current.currentTime) > .1 && alignments < 3) { align(); return; }
    if (current.paused) next.pause();
    // Let the mounted video enter the compositor while the old frame remains.
    paintFrame = requestAnimationFrame(() => {
      paintFrame = requestAnimationFrame(() => {
        paintFrame = 0;
        if (events.signal.aborted) return;
        fade = next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: 'both' });
        fade.finished.then(commit).catch(() => {});
      });
    });
  };
  next.addEventListener('loadedmetadata', align, { once: true, signal: events.signal });
  next.addEventListener('seeked', prepareHandoff, { signal: events.signal });
  next.addEventListener('error', dispose, { signal: events.signal });
  current.addEventListener('pause', () => next.pause(), { signal: events.signal });
  current.addEventListener('play', () => { if (next.readyState >= 2) next.play().catch(() => {}); }, { signal: events.signal });
  next.preload = 'auto';
  next.src = file.display;
  figure.append(next);
}

// Smooth only desktop wheel input. Keep the actual document scroll position so
// fixed controls, lazy media, history and the closing transition stay aligned.
function cancelCaseSmooth() {
  cancelAnimationFrame(caseSmoothFrame);
  caseSmoothFrame = 0;
  caseSmoothPosition = caseSmoothTarget = caseSmoothPainted = window.scrollY;
}

function usesCaseSmooth() {
  return !casePage.hidden && !casePage.inert && !caseOpening && !aboutTransition
    && !document.hidden && !usesMobileScroll() && !reducedMotion.matches
    && experience.caseSmoothEnabled && (window.visualViewport?.scale ?? 1) <= 1.01;
}

function caseScrollLimit() {
  const scroller = document.scrollingElement;
  return Math.max(0, scroller.scrollHeight - scroller.clientHeight);
}

window.addEventListener('wheel', event => {
  if (!usesCaseSmooth()) return;
  if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey || event.shiftKey
    || Math.abs(event.deltaY) <= Math.abs(event.deltaX)
    || event.target.closest?.('.experience-panel, dialog, input, textarea, select, [contenteditable="true"]')) {
    cancelCaseSmooth();
    return;
  }
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? document.documentElement.clientHeight : 1;
  const delta = event.deltaY * unit * (experience.caseSmoothSensitivity ?? 1);
  if (!Number.isFinite(delta) || !delta) return;
  // Reverse from what is on screen, without having to consume the old tail.
  if (!caseSmoothFrame || delta * (caseSmoothTarget - caseSmoothPosition) < 0) {
    caseSmoothPosition = caseSmoothTarget = caseSmoothPainted = window.scrollY;
  }
  caseSmoothTarget = Math.max(0, Math.min(caseScrollLimit(), caseSmoothTarget + delta));
  if (!caseSmoothFrame && Math.abs(caseSmoothTarget - window.scrollY) < .25) return;
  event.preventDefault();
  if (caseSmoothFrame) return;
  let previousTime = performance.now();
  const animate = now => {
    if (!usesCaseSmooth()) { cancelCaseSmooth(); return; }
    caseSmoothTarget = Math.max(0, Math.min(caseScrollLimit(), caseSmoothTarget));
    caseSmoothPosition = galleryState.smoothPosition(caseSmoothPosition, caseSmoothTarget,
      Math.min(64, now - previousTime), experience.caseSmoothDuration ?? 480);
    previousTime = now;
    const settled = Math.abs(caseSmoothTarget - caseSmoothPosition) < .25;
    window.scrollTo(0, settled ? caseSmoothTarget : caseSmoothPosition);
    caseSmoothPainted = window.scrollY;
    if (settled) cancelCaseSmooth();
    else caseSmoothFrame = requestAnimationFrame(animate);
  };
  caseSmoothFrame = requestAnimationFrame(animate);
}, { passive: false });

// Native input and browser navigation always take over immediately. Touch is
// never intercepted; resizing into the mobile layout also drops any inertia.
window.addEventListener('scroll', () => {
  if (caseSmoothFrame && Math.abs(window.scrollY - caseSmoothPainted) > 1) cancelCaseSmooth();
}, { passive: true });
for (const type of ['pointerdown', 'touchstart', 'resize', 'popstate']) {
  window.addEventListener(type, cancelCaseSmooth, { passive: true });
}
window.addEventListener('keydown', event => {
  if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) cancelCaseSmooth();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelCaseSmooth(); });
mobileLayout.addEventListener('change', cancelCaseSmooth);
mobilePointer.addEventListener('change', cancelCaseSmooth);
reducedMotion.addEventListener('change', cancelCaseSmooth);

const caseVideoObserver = new IntersectionObserver(entries => {
  for (const { target: video, isIntersecting } of entries) {
    if (!video.isConnected) continue;
    if (isIntersecting) {
      if (!video.getAttribute('src')) video.src = video.dataset.source;
      visibleCaseVideos.add(video);
    } else visibleCaseVideos.delete(video);
  }
  syncCaseVideos();
}, { rootMargin: '120px 0px' });
let caseScrollFrame = 0;

function stopCaseControlContrast() {
  clearTimeout(caseContrastTimer);
  cancelAnimationFrame(caseContrastFrame);
  caseContrastTimer = caseContrastFrame = 0;
  caseContrastGeometry = null;
}

function requestCaseControlContrast(refreshGeometry = true) {
  if (refreshGeometry) caseContrastGeometry = null;
  if (!mobileLayout.matches || casePage.hidden || document.hidden || caseOpening) {
    stopCaseControlContrast();
    return;
  }
  if (caseContrastTimer || caseContrastFrame) return;
  // Sample only a tiny patch beneath each control, at most ten times a second.
  caseContrastTimer = setTimeout(() => {
    caseContrastTimer = 0;
    caseContrastFrame = requestAnimationFrame(updateCaseControlContrast);
  }, Math.max(0, 100 - (performance.now() - caseContrastLastPaint)));
}

function updateCaseControlContrast(now) {
  caseContrastFrame = 0;
  if (!mobileLayout.matches || casePage.hidden || document.hidden || caseOpening) return;
  caseContrastLastPaint = now;
  // Moving video pixels do not move layout. Cache the geometry until an actual
  // scroll/resize/media change, and batch every read before changing button colors.
  if (!caseContrastGeometry) {
    caseContrastGeometry = {
      layers: [...caseContent.children].flatMap(figure => {
        const media = figure.querySelector(':scope > img, :scope > video:not(.case-video-upgrade)');
        return media ? [{ media, bounds: media.getBoundingClientRect() }] : [];
      }),
      controls: caseControls.filter(control => !control.hidden).map(control => ({ control, bounds: control.getBoundingClientRect() })),
    };
  }
  const { layers, controls } = caseContrastGeometry;
  let moving = false;
  for (const { control, bounds } of controls) {
    if (!bounds.width || !bounds.height) continue;
    // Focus the sample on the label and its immediate backdrop.
    const patch = { left: bounds.left + 8, top: bounds.top + 8,
      width: bounds.width - 16, height: bounds.height - 16 };
    const drawn = [];
    let brightness = 0;
    try {
      caseContrastContext.fillStyle = pageBackground;
      caseContrastContext.fillRect(0, 0, 12, 12);
      for (const layer of layers) {
        const { media, bounds: box } = layer;
        if (box.right <= patch.left || box.left >= patch.left + patch.width
          || box.bottom <= patch.top || box.top >= patch.top + patch.height) continue;
        const video = media.tagName === 'VIDEO';
        const width = video ? media.videoWidth : media.naturalWidth;
        const height = video ? media.videoHeight : media.naturalHeight;
        moving ||= video && !media.paused && !media.ended;
        // A readable light surface is the fallback for not-yet-decoded or
        // cross-origin media; never let a tainted canvas break navigation.
        if (!width || !height || (video && media.readyState < 2) || unreadableCaseMedia.has(media)) {
          caseContrastContext.fillStyle = '#000';
          caseContrastContext.fillRect((box.left - patch.left) / patch.width * 12,
            (box.top - patch.top) / patch.height * 12, box.width / patch.width * 12, box.height / patch.height * 12);
          continue;
        }
        const scale = Math.min(box.width / width, box.height / height);
        const left = box.left + (box.width - width * scale) / 2;
        const top = box.top + (box.height - height * scale) / 2;
        const x = Math.max(left, patch.left), y = Math.max(top, patch.top);
        const w = Math.min(left + width * scale, patch.left + patch.width) - x;
        const h = Math.min(top + height * scale, patch.top + patch.height) - y;
        if (w <= 0 || h <= 0) continue;
        drawn.push(media);
        caseContrastContext.drawImage(media, (x - left) / scale, (y - top) / scale, w / scale, h / scale,
          (x - patch.left) / patch.width * 12, (y - patch.top) / patch.height * 12,
          w / patch.width * 12, h / patch.height * 12);
      }
      const pixels = caseContrastContext.getImageData(0, 0, 12, 12).data;
      for (let i = 0; i < pixels.length; i += 4) {
        brightness += .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2];
      }
      brightness /= 144 * 255;
      if (caseInfo.open && !caseInfo.hasAttribute('data-closing')) brightness = brightness * .65 + .35;
    } catch {
      drawn.forEach(media => unreadableCaseMedia.add(media));
      // Reset the canvas origin-clean flag after a cross-origin draw.
      caseContrastCanvas.width = 12;
    }
    // Separate enter/exit thresholds keep moving footage from flickering.
    const dark = brightness < (control.dataset.backdrop === 'dark' ? .62 : .48);
    const backdrop = dark ? 'dark' : 'light';
    if (control.dataset.backdrop !== backdrop) control.dataset.backdrop = backdrop;
  }
  if (moving) requestCaseControlContrast(false);
}

for (const type of ['load', 'loadeddata', 'seeked', 'play', 'pause']) {
  caseContent.addEventListener(type, requestCaseControlContrast, true);
}
window.addEventListener('resize', requestCaseControlContrast, { passive: true });
window.visualViewport?.addEventListener('resize', requestCaseControlContrast, { passive: true });
window.visualViewport?.addEventListener('scroll', requestCaseControlContrast, { passive: true });
mobileLayout.addEventListener('change', requestCaseControlContrast);

function syncCaseVideos() {
  for (const video of caseVideos) {
    const visible = !casePage.hidden && !document.hidden && visibleCaseVideos.has(video)
      && (!caseOpening || Boolean(caseOpening.unfold || caseOpening.contentSlide || caseOpening.coverReturn || caseOpening.turn) || ['unfold', 'lift-curtain'].includes(caseOpening.mode) || video === caseOpening.media);
    if (visible) {
      if (video.paused) video.play().catch(() => {});
    } else if (!visible && !video.paused) {
      video.pause();
    }
  }
  requestCaseControlContrast();
}

function clearCaseMedia() {
  casePreparedImages = [];
  caseMediaCleanups.forEach(dispose => dispose());
  caseAnchorCleanup?.();
  caseAnchorRoute = '';
  cancelCaseSmooth();
  stopCaseControlContrast();
  caseControls.forEach(control => delete control.dataset.backdrop);
  caseMediaUpgrades.forEach(dispose => dispose());
  caseVideoObserver.disconnect();
  visibleCaseVideos.clear();
  for (const video of caseVideos) {
    video.dataset.disposed = 'true';
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  caseVideos = [];
  caseContent.replaceChildren();
}

function enterCaseView() {
  cancelCaseSmooth();
  finishAboutTransition({ focus: false, returnToGallery: false });
  cancelAnimationFrame(caseScrollFrame);
  cancelTransition();
  cancelSmooth();
  touchGesture = null;
  wheelGesture.reset();
  closeMobileMenu();
  aboutPage.hidden = true;
  aboutCarousel.leave();
  syncPrimaryNavigation();
  document.querySelector('.experience-panel')?.setAttribute('hidden', '');
  gallery.hidden = !caseOpening;
  gallery.inert = Boolean(caseOpening);
  siteHeader.inert = Boolean(caseOpening);
  casePage.inert = Boolean(caseOpening);
  if (caseOpening) document.body.dataset.caseOpening = 'true';
  casePage.hidden = false;
  document.body.dataset.view = 'case';
  syncPreviewVideos();
}

function renderCaseDescription() {
  const project = projects.find(project => project.id === caseProjectId);
  if (!project) return;
  const select = caseInfo.querySelector('[name="language"]');
  const { language, blocks } = projectData.description(project, select.value);
  for (const [index, file] of project.caseMedia.filter(item => item.type !== 'file').entries()) {
    const alt = file.alt?.[language];
    if (!alt) continue;
    const element = caseContent.children[index]?.querySelector(':scope > img, :scope > video');
    if (element) {
      element.lang = language;
      element.setAttribute(file.type === 'image' ? 'alt' : 'aria-label', alt);
    }
  }
  const description = caseInfo.querySelector('.case-description');
  description.lang = language;
  select.value = language;
  description.replaceChildren();
  let list = null;
  for (const block of blocks) {
    const listTag = { bullet: 'ul', ordered: 'ol' }[block.type];
    if (!listTag) list = null;
    else if (list?.localName !== listTag) {
      list = document.createElement(listTag);
      description.append(list);
    }
    const paragraph = document.createElement(listTag ? 'li' : block.type === 'heading' ? 'h2' : 'p');
    for (const run of block.children || []) {
      let content = document.createTextNode(run.text || '');
      for (const [mark, tag] of [['bold', 'strong'], ['italic', 'em'], ['underline', 'u']]) {
        if (!run[mark]) continue;
        const wrapper = document.createElement(tag);
        wrapper.append(content);
        content = wrapper;
      }
      const href = projectData.descriptionLink(run.href);
      if (href) {
        const link = document.createElement('a');
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.append(content);
        content = link;
      }
      paragraph.append(content);
    }
    if (block.type === 'client' || block.type === 'website') paragraph.dataset.fact = block.type;
    (list || description).append(paragraph);
  }
  // Keep the readable introduction separate from the media strip. The 3D
  // opening transition moves that strip and assumes every child is a figure.
  const story = caseIntro.querySelector('.case-story');
  story.replaceChildren(...Array.from(description.children, child => child.cloneNode(true)));
  const year = document.createElement('p');
  year.textContent = siteLanguage.category(project.year);
  caseIntro.querySelector('.case-facts').replaceChildren(
    ...story.querySelectorAll('[data-fact="client"]'), year, ...story.querySelectorAll('[data-fact="website"]'),
  );
  caseIntro.lang = language;
  caseIntro.hidden = !story.textContent.trim();
  if (!description.textContent.trim()) description.textContent = language === 'sk'
    ? 'Popis zatiaľ nie je dostupný.' : 'No description available.';
}

function renderCaseInfo(project) {
  document.querySelector('#case-info-title').textContent = project.title;
  caseInfo.querySelector('.case-meta').textContent = [siteLanguage.category(project.category), siteLanguage.category(project.year)].filter(Boolean).join(' · ');
  caseInfo.querySelector('.case-attachments').replaceChildren(...project.media.filter(media => media.type === 'file').map(media => {
    const link = document.createElement('a');
    link.href = media.original;
    link.textContent = media.name;
    link.download = media.name;
    return link;
  }));
  caseInfo.querySelector('[name="language"]').value = sitePreferences.get().language;
  renderCaseDescription();
}

function openProject(index = activeProject, { navigate = true, restoreScroll = false, prepared = false, animate = true } = {}) {
  const project = projects[index];
  if (!project) return;
  if (navigate && !prepared && !gallery.hidden && !reducedMotion.matches) {
    prepareCaseOpening(index, project, { navigate, restoreScroll });
    return;
  }
  cancelCasePreparation();
  const signature = JSON.stringify(project);
  if (!casePage.hidden && caseProjectId === project.id && caseSignature === signature) return;
  finishCaseOpening({ focus: false, upgrade: false, returnToGallery: false });
  const sameProject = caseProjectId === project.id;
  const scroll = sameProject ? window.scrollY : restoreScroll ? caseScrollPositions.get(project.id) || 0 : 0;
  if (gallery.hidden) { progress = index; setActiveProject(index); }
  else goToProject(index, true);
  caseOpening = navigate && animate ? captureCaseOpening(index, project) : null;
  casePage.dataset.transitionMode = caseOpening?.mode || experience.caseTransitionMode || 'lift';
  if (navigate && projectData.casePath(project)) {
    history.replaceState({ ...history.state, portfolioView: 'gallery', projectId: project.id }, '');
    history.pushState({ portfolioView: 'case', fromGallery: true, projectId: project.id }, '', projectData.casePath(project));
  }
  enterCaseView();
  if (!sameProject) caseInfo.close();
  caseProjectId = project.id;
  caseSignature = signature;
  casePage.dataset.projectId = project.id;
  document.title = `${project.title} — Damian Vanco`.toLowerCase();
  document.querySelector('#case-title').textContent = project.title;
  document.querySelector('.case-category').textContent = siteLanguage.category(project.category);
  document.querySelector('[data-case-info]').hidden = false;
  clearCaseMedia();
  const media = project.caseMedia.filter(file => file.type !== 'file');
  const { files: entryFiles, width: entryWidth } = caseOpeningMedia(project);
  const entryKeys = new Set(entryFiles.map(file => file.key));
  caseContent.replaceChildren(...media.map((file, index) => {
    const figure = document.createElement('figure');
    const carried = index === 0 && caseOpening && file.key === project.cover?.key ? caseOpening.media : null;
    if (carried) delete caseOpening.face.dataset.projectIndex;
    const decoded = !carried && file.type === 'image' ? caseAssets.take(file, entryWidth) : null;
    const label = file.alt?.[sitePreferences.get().language] || `${project.title} — ${index + 1}`;
    const element = createMedia(file, label, true, carried || decoded);
    if (decoded) casePreparedImages.push({ element, file });
    figure.dataset.mediaKey = file.key;
    const mediaNumber = project.mediaLinks[file.key];
    if (mediaNumber) figure.id = `media-${mediaNumber}`;
    if (element.tagName === 'IMG' && entryKeys.has(file.key)) {
      element.loading = 'eager';
      element.fetchPriority = 'high';
    }
    if (element.tagName === 'VIDEO') {
      caseVideos.push(element);
      installCasePoster(figure, element, file);
    }
    figure.append(element);
    return figure;
  }));
  if (caseOpening && media[0]?.key !== project.cover?.key && caseContent.firstElementChild) {
    // A custom CMS order can place a different file first. Keep the actual
    // cover through the flight, then reveal that first file without reordering it.
    const overlay = document.createElement('div');
    overlay.className = 'case-cover-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.append(caseOpening.media);
    caseContent.firstElementChild.append(overlay);
    caseOpening.overlay = overlay;
  }
  caseVideos.forEach(video => caseVideoObserver.observe(video));
  caseMessage.hidden = media.length > 0;
  caseMessage.querySelector('p').textContent = t('Project media will appear here.');
  caseMessage.querySelector('button').hidden = true;
  renderCaseInfo(project);
  if (!sameProject && !caseOpening) document.querySelector('#case-title').focus({ preventScroll: true });
  window.scrollTo(0, scroll);
  if (caseOpening) animateCaseOpening();
  else {
    upgradePreparedCaseImages();
    caseScrollFrame = requestAnimationFrame(() => window.scrollTo(0, scroll));
  }
  requestCaseControlContrast();
}

function showGallery(projectId = history.state?.projectId || caseProjectId) {
  cancelCasePreparation();
  finishGalleryEntrance();
  finishAboutTransition({ focus: false, returnToGallery: false });
  finishCaseOpening({ focus: false, upgrade: false, returnToGallery: false });
  cancelAnimationFrame(caseScrollFrame);
  if (caseProjectId) caseScrollPositions.set(caseProjectId, window.scrollY);
  caseInfo.close();
  clearCaseMedia();
  casePage.hidden = true;
  aboutPage.hidden = true;
  aboutCarousel.leave();
  syncPrimaryNavigation();
  closeMobileMenu();
  caseProjectId = null;
  caseSignature = '';
  gallery.hidden = false;
  gallery.style.removeProperty('--gallery-scroll-offset');
  delete document.body.dataset.view;
  brandLogo.resume();
  document.title = t('Damian Vanco — Work').toLowerCase();
  window.scrollTo(0, 0);
  const index = projects.findIndex(project => project.id === projectId);
  if (index >= 0) progress = activeProject = index;
  measureComposition();
  gallery.focus({ preventScroll: true });
}

function showCaseMessage(message, retry = false) {
  finishCaseOpening({ focus: false, upgrade: false, returnToGallery: false });
  enterCaseView();
  caseInfo.close();
  clearCaseMedia();
  caseProjectId = null;
  caseSignature = '';
  delete casePage.dataset.projectId;
  caseIntro.hidden = true;
  document.title = t('Project — Damian Vanco').toLowerCase();
  document.querySelector('#case-title').textContent = t('work');
  document.querySelector('.case-category').textContent = '';
  document.querySelector('[data-case-info]').hidden = true;
  caseMessage.querySelector('p').textContent = t(message);
  caseMessage.querySelector('button').hidden = !retry;
  caseMessage.hidden = false;
}

function scrollToCaseMedia(mediaKey) {
  const figure = [...caseContent.children].find(item => item.dataset.mediaKey === mediaKey);
  if (!figure) return;
  caseAnchorCleanup?.();
  const events = new AbortController();
  let frame = 0;
  const align = () => {
    frame = 0;
    if (!figure.isConnected || casePage.hidden || caseOpening) return;
    cancelCaseSmooth();
    const top = window.scrollY + figure.getBoundingClientRect().top;
    window.scrollTo(0, Math.max(0, top));
  };
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(align);
  };
  // Intrinsic media dimensions reserve the tape's layout. Follow any late font
  // or metadata adjustment, but stop as soon as the visitor takes control.
  const observer = new ResizeObserver(schedule);
  observer.observe(caseContent);
  const cleanup = () => {
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    observer.disconnect();
    events.abort();
    if (caseAnchorCleanup === cleanup) caseAnchorCleanup = null;
  };
  const timeout = setTimeout(cleanup, 5000);
  caseAnchorCleanup = cleanup;
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(type, cleanup, { passive: true, signal: events.signal });
  }
  schedule();
}

function syncCaseRoute({ restoreScroll = false } = {}) {
  const route = projectData.readRoute(location.href, projects);
  if (restoreScroll || route.view !== 'gallery') cancelCasePreparation();
  if (route.canonical && route.canonical !== location.pathname + location.search + location.hash) {
    history.replaceState(history.state, '', route.canonical);
  }
  if (route.view === 'about') {
    openAbout({ navigate: false, restoreScroll });
    return;
  }
  if (route.view !== 'case') {
    if (caseOpening?.closing || aboutTransition?.closing) return;
    if (!aboutPage.hidden && restoreScroll && startAboutClosing()) return;
    if (!casePage.hidden || !aboutPage.hidden) showGallery();
    return;
  }
  if (!projectsReady) { showCaseMessage('Loading project…'); return; }
  const index = projects.findIndex(project => project.id === route.project?.id);
  if (index < 0) showCaseMessage('Project not found.');
  else {
    openProject(index, { navigate: false, restoreScroll });
    const anchorRoute = `${route.project.id}:${route.mediaKey}`;
    if (route.mediaKey && anchorRoute !== caseAnchorRoute
      && !(restoreScroll && caseScrollPositions.has(route.project.id))) {
      scrollToCaseMedia(route.mediaKey);
      caseAnchorRoute = anchorRoute;
    }
  }
}

window.addEventListener('popstate', () => syncCaseRoute({ restoreScroll: true }));
window.addEventListener('hashchange', () => syncCaseRoute());
window.addEventListener('scroll', () => {
  if (!casePage.hidden && caseProjectId) caseScrollPositions.set(caseProjectId, window.scrollY);
  requestCaseControlContrast();
}, { passive: true });
document.querySelector('[data-case-back]').addEventListener('click', event => {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (caseOpening?.closing) return;
  caseInfo.close();
  const animated = startCaseClosing();
  if (history.state?.portfolioView === 'case' && history.state.fromGallery) history.back();
  else {
    history.replaceState({ portfolioView: 'gallery', projectId: caseProjectId }, '', '/');
    if (!animated) showGallery();
  }
});
function syncCaseInfoControls() {
  const expanded = caseInfo.open && !caseInfo.hasAttribute('data-closing');
  caseInfoToggle.textContent = t(expanded ? 'close' : 'info');
  caseInfoToggle.setAttribute('aria-expanded', String(expanded));
}

function resetCaseInfoAnimation() {
  caseInfoAnimation?.cancel();
  caseInfoBlurAnimation?.cancel();
  caseInfoAnimation = null;
  caseInfoBlurAnimation = null;
  delete caseInfo.dataset.closing;
  caseInfo.inert = false;
}

function animateCaseInfo(opening) {
  // Capture the current frame before cancelling so rapid taps reverse smoothly.
  const current = getComputedStyle(caseInfo);
  const content = caseInfo.querySelector('.case-info-content');
  const blurFrom = opening && !caseInfoAnimation ? 'blur(12px)' : getComputedStyle(content).filter;
  const hidden = { opacity: 0, transform: 'translateZ(0) scale(.86)' };
  const visible = { opacity: 1, transform: 'translateZ(0) scale(1)' };
  const from = opening && !caseInfoAnimation ? hidden : {
    opacity: current.opacity, transform: current.transform,
  };
  caseInfoAnimation?.cancel();
  caseInfoBlurAnimation?.cancel();
  if (reducedMotion.matches) {
    resetCaseInfoAnimation();
    if (!opening) caseInfo.close();
    return;
  }
  const timing = {
    duration: opening ? 300 : 240,
    easing: opening ? 'cubic-bezier(.22, 1, .36, 1)' : 'cubic-bezier(.4, 0, .2, 1)',
    fill: 'both',
  };
  const animation = caseInfo.animate([from, opening ? visible : hidden], timing);
  caseInfoBlurAnimation = content.animate([{ filter: blurFrom }, { filter: opening ? 'blur(0px)' : 'blur(12px)' }], timing);
  caseInfoAnimation = animation;
  animation.onfinish = () => {
    if (caseInfoAnimation !== animation) return;
    if (!opening) caseInfo.close();
    resetCaseInfoAnimation();
  };
}

function showCaseInfo() {
  delete caseInfo.dataset.closing;
  caseInfo.inert = false;
  caseInfo.setAttribute('aria-modal', 'false');
  if (!caseInfo.open) caseInfo.show();
  animateCaseInfo(true);
  caseInfoToggle.focus({ preventScroll: true });
  syncCaseInfoControls();
  syncCaseVideos();
}

function hideCaseInfo() {
  if (!caseInfo.open || caseInfo.hasAttribute('data-closing')) return;
  caseInfo.dataset.closing = 'true';
  caseInfo.inert = true;
  animateCaseInfo(false);
  syncCaseInfoControls();
  requestCaseControlContrast();
}

caseInfoToggle.addEventListener('click', () => {
  if (caseInfo.open && !caseInfo.hasAttribute('data-closing')) hideCaseInfo();
  else showCaseInfo();
});
mobileLayout.addEventListener('change', syncCaseInfoControls);
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && caseInfo.open) {
    event.preventDefault();
    hideCaseInfo();
    caseInfoToggle.focus({ preventScroll: true });
  }
});
caseInfo.querySelector('[name="language"]').addEventListener('change', renderCaseDescription);
caseMessage.querySelector('button').addEventListener('click', loadProjects);

function renderProjects(nextProjects) {
  const previousId = projects[transitionTarget ?? activeProject]?.id;
  cancelTransition();
  cancelSmooth();
  projects = nextProjects;
  lastProject = Math.max(0, projects.length - 1);
  const preservedIndex = projects.findIndex(project => project.id === previousId);
  activeProject = preservedIndex < 0 ? Math.min(activeProject, lastProject) : preservedIndex;
  progress = activeProject;
  projectList.replaceChildren();
  numberTrack.replaceChildren();
  projectButtons = projects.map((project, index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'project';
    button.dataset.project = String(index);
    const title = document.createElement('span');
    title.textContent = project.title;
    title.title = project.title;
    const category = document.createElement('span');
    category.className = 'project-category';
    category.textContent = siteLanguage.category(project.category);
    category.title = project.category;
    button.append(title, category, createProjectMarker());
    button.addEventListener('click', () => {
      if (index === activeProject && Math.abs(progress - index) < boundaryTolerance) openProject();
      else goToProject(index);
    });
    item.append(button);
    projectList.append(item);
    return button;
  });
  numberButtons = projects.map((project, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(index + 1).padStart(2, '0');
    button.setAttribute('aria-label', t(`Show project ${button.textContent}: ${project.title}`));
    button.append(createProjectMarker());
    button.addEventListener('click', () => goToProject(index));
    numberTrack.append(button);
    return button;
  });
  projectIndicator.replaceChildren();
  indicatorDots = projects.map((project, index) => {
    const position = document.createElement('span');
    position.className = 'indicator-position';
    position.setAttribute('aria-hidden', 'true');
    position.style.setProperty('--dot-angle', `${index * 360 / projects.length}deg`);
    const dot = document.createElement('span');
    dot.className = 'indicator-dot';
    position.append(dot);
    projectIndicator.append(position);
    return dot;
  });
  for (const face of cubeFaces) delete face.dataset.projectIndex;
  preview.hidden = projects.length === 0;
  selectionMarker.hidden = projects.length === 0;
  galleryMessage.hidden = projects.length > 0;
  galleryMessage.querySelector('span').textContent = t('No projects yet.');
  galleryMessage.querySelector('button').hidden = true;
  setActiveProject(activeProject);
  measureComposition();
}

async function loadProjects() {
  if (caseOpening || aboutTransition || galleryEntrance) { reloadQueued = true; return; }
  if (loadingProjects) { reloadQueued = true; return; }
  loadingProjects = true;
  if (!projectsReady) { siteLoader.begin(); siteLoader.progress(10); }
  gallery.setAttribute('aria-busy', 'true');
  const request = new AbortController();
  const timeout = setTimeout(() => request.abort(), 12000);
  try {
    const response = await fetch('/content/projects.json', { cache: 'no-store', signal: request.signal });
    if (!response.ok) throw new Error('Could not load projects');
    siteLoader.progress(30);
    const payload = await response.json();
    clearTimeout(timeout);
    siteLoader.progress(60);
    if (caseOpening || aboutTransition || galleryEntrance) { reloadQueued = true; return; }
    const signature = JSON.stringify(payload);
    if (signature !== contentSignature) {
      renderProjects(projectData.normalize(payload));
      contentSignature = signature;
    } else {
      galleryMessage.hidden = projects.length > 0;
      galleryMessage.querySelector('span').textContent = t('No projects yet.');
      galleryMessage.querySelector('button').hidden = true;
    }
    projectsReady = true;
    syncCaseRoute();
    if (!startGalleryEntrance() && siteLoader.active) {
      const source = !aboutPage.hidden ? aboutPage.querySelector('.about-portrait img').src
        : entryCoverSource(projects.find(project => project.id === caseProjectId)?.cover || projects[0]?.cover);
      await prepareEntryMedia([source]);
      await siteLoader.complete({ followEntrance: !aboutPage.hidden && aboutCarousel.entering });
      if (!aboutPage.hidden && aboutCarousel.entering) aboutCarousel.playEntrance();
      else siteLoader.revealMarks(1);
    }
  } catch {
    siteLoader.cancel();
    if (aboutCarousel.entering) aboutCarousel.enter();
    if (!projectsReady && projectData.readRoute(location.href).view === 'case') showCaseMessage('Could not load this project. Please retry.', true);
    status.textContent = t('Projects could not be loaded. Please retry.');
    galleryMessage.querySelector('span').textContent = t('Could not load projects.');
    galleryMessage.querySelector('button').hidden = false;
    galleryMessage.hidden = false;
  } finally {
    clearTimeout(timeout);
    gallery.setAttribute('aria-busy', 'false');
    loadingProjects = false;
    if (reloadQueued) { reloadQueued = false; loadProjects(); }
  }
}

galleryMessage.querySelector('button').addEventListener('click', loadProjects);
window.addEventListener('storage', event => {
  if (event.key === 'dv-projects-updated') loadProjects();
});
window.addEventListener('focus', loadProjects);
document.addEventListener('visibilitychange', () => {
  syncPreviewVideos();
  syncCaseVideos();
  if (!document.hidden) loadProjects();
});

syncCaseRoute();
loadProjects();

measureComposition();
document.fonts.ready.then(() => { measureComposition(); aboutCarousel.resize(); });
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) { finishGalleryEntrance(); finishCaseOpening(); finishAboutTransition(); }
  aboutCarousel.resize();
  if (!gallery.hidden) goToProject(transitionTarget ?? Math.round(progress), true);
  syncCaseVideos();
});

function syncPrimaryNavigation() {
  // Button shape follows the requested destination immediately, even while the
  // outgoing page is still visible. See UI-KIT.md for shared control behavior.
  const about = !aboutPage.hidden && document.body.dataset.aboutOpening !== 'closing';
  const brand = siteHeader.querySelector('.brand');
  brand.href = about ? '/' : '/about/';
  brand.setAttribute('aria-label', t(about ? 'Damian Vanco — back to work' : 'About Damian Vanco'));
  if (about) brand.setAttribute('aria-current', 'page');
  else brand.removeAttribute('aria-current');
  for (const link of siteHeader.querySelectorAll('.navigation [data-gallery-link], .navigation [data-section="about"]')) {
    const active = link.hasAttribute('data-gallery-link') ? !about : about;
    link.classList.toggle('nav-item-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function finishAboutTransition({ focus = true, returnToGallery = true } = {}) {
  const transition = aboutTransition;
  if (!transition) return;
  cancelAnimationFrame(transition.frame);
  transition.turn?.dispose();
  delete document.body.dataset.aboutOpening;
  gallery.hidden = true;
  gallery.inert = siteHeader.inert = aboutPage.inert = false;
  transition.animations.forEach(animation => animation.cancel());
  aboutTransition = null;
  if (transition.closing && returnToGallery) {
    showGallery(transition.projectId);
  } else {
    syncPrimaryNavigation();
    aboutCarousel.resize();
    if (focus && !aboutPage.hidden) aboutPage.focus({ preventScroll: true });
    syncPreviewVideos();
  }
  if (reloadQueued && !loadingProjects) { reloadQueued = false; loadProjects(); }
  if (focus && returnToGallery) {
    for (const { axis, direction } of transition.gestures) navigateGesture(axis, direction);
  }
}

function createAboutTurn() {
  const workFace = cubeFaces.find(face => face.dataset.projectIndex === String(activeProject));
  if (!workFace || preview.hidden) return null;
  const workBounds = preview.getBoundingClientRect();
  const deck = aboutPage.querySelector('.about-deck');
  const aboutBounds = deck.getBoundingClientRect();
  if (!workBounds.width || !aboutBounds.width) return null;
  // Read the complete scene before reparenting any of its live faces.
  const workPerspective = parseFloat(getComputedStyle(preview).perspective) || 1100;
  const aboutPerspective = parseFloat(getComputedStyle(aboutPage.querySelector('.about-scene')).perspective) || 1100;
  const scrollX = window.scrollX, scrollY = window.scrollY;
  const capturedAbout = aboutCarousel.captureFaces();
  const [portraitFace, informationFace] = capturedAbout.faces;
  const totalTurns = 1 + capturedAbout.position;
  const stage = document.createElement('div');
  stage.className = 'about-turn';
  stage.setAttribute('aria-hidden', 'true');
  stage.inert = true;
  const turnRotor = document.createElement('div');
  turnRotor.className = 'about-turn-rotor';
  stage.append(turnRotor);
  document.body.append(stage);

  const mountFace = (face, bounds, transform) => {
    const anchor = document.createComment('shared about turn');
    const originalStyle = face.getAttribute('style');
    face.before(anchor);
    const plane = document.createElement('div');
    plane.className = 'about-turn-plane';
    Object.assign(plane.style, {
      left: `${-bounds.width / 2}px`, top: `${-bounds.height / 2}px`,
      width: `${bounds.width}px`, height: `${bounds.height}px`, transform,
    });
    turnRotor.append(plane);
    // Carry the actual face, including its playing video, instead of a screenshot
    // or a second media element. Restore the same node after the section turn.
    if (plane.moveBefore) plane.moveBefore(face, null);
    else plane.append(face);
    face.style.transform = 'translateZ(0)';
    return () => {
      if (anchor.parentNode.moveBefore) anchor.parentNode.moveBefore(face, anchor);
      else anchor.before(face);
      anchor.remove();
      if (originalStyle === null) face.removeAttribute('style');
      else face.setAttribute('style', originalStyle);
    };
  };
  // The front uses the work dimensions; the adjoining side uses About's own
  // dimensions. The unequal heights stay unchanged throughout the rotation.
  const restoreWork = mountFace(workFace, workBounds, `translateZ(${aboutBounds.width / 2}px)`);
  const restorePortrait = mountFace(portraitFace, aboutBounds, `rotateY(90deg) translateZ(${workBounds.width / 2}px)`);
  // Information follows the portrait instead of replacing it. Align their
  // shared edge even though work and About have different widths and heights.
  const sideOffset = (workBounds.width - aboutBounds.width) / 2;
  const restoreInformation = mountFace(informationFace, aboutBounds,
    `translateX(${sideOffset}px) rotateY(180deg) translateZ(${aboutBounds.width / 2}px)`);
  stage.style.setProperty('--about-content-scale', String(aboutBounds.width / 377));
  const mix = (a, b, t) => a + (b - a) * t;
  const faceVisibility = new Map();
  document.body.dataset.aboutTurn = 'true';
  return {
    totalTurns,
    paint(amount) {
      const position = amount * totalTurns;
      const workProgress = Math.min(1, position);
      const aboutAngle = Math.max(0, position - 1) * Math.PI / 2;
      const angle = position * Math.PI / 2;
      // During the About half of the turn these offsets reproduce its existing
      // carousel exactly, including a partially rotated page at capture time.
      const x = mix(workBounds.x + workBounds.width / 2, aboutBounds.x + aboutBounds.width / 2, workProgress)
        + sideOffset * Math.sin(aboutAngle);
      const y = mix(workBounds.y + workBounds.height / 2, aboutBounds.y + aboutBounds.height / 2, workProgress);
      const depth = position <= 1
        ? mix(aboutBounds.width, workBounds.width, workProgress) / 2
        : aboutBounds.width / 2 + sideOffset * Math.cos(aboutAngle);
      const perspective = mix(workPerspective, aboutPerspective, workProgress);
      stage.style.transform = `translate3d(${x + scrollX}px, ${y + scrollY}px, 0)`;
      // Bake the camera into the transform matrix instead of changing the
      // perspective property and invalidating the whole text surface per frame.
      turnRotor.style.transform = `perspective(${perspective}px) translateZ(${-depth}px) rotateY(${-position * 90}deg)`;
      let workVisibilityChanged = false;
      for (const [face, facing, faceDepth, shade] of [
        [workFace, Math.cos(angle), aboutBounds.width / 2, '--face-shade'],
        [portraitFace, Math.sin(angle), workBounds.width / 2, '--about-shade'],
        [informationFace, -Math.cos(angle), aboutBounds.width / 2, '--about-shade'],
      ]) {
        // Hide the entire reverse surface on every device, including composited
        // text/filter layers on iOS. There is no opaque backing behind the face.
        const visible = facing * (perspective + depth) > faceDepth;
        if (faceVisibility.get(face) !== visible) {
          faceVisibility.set(face, visible);
          face.style.visibility = visible ? '' : 'hidden';
          face.style.opacity = visible ? '1' : '0';
          if (face === workFace) workVisibilityChanged = true;
        }
        if (visible) face.style.setProperty(shade, String((1 - Math.max(0, facing)) * .16));
      }
      if (workVisibilityChanged) syncPreviewVideos();
    },
    dispose() {
      restoreWork();
      restorePortrait();
      restoreInformation();
      stage.remove();
      delete document.body.dataset.aboutTurn;
      capturedAbout.resume();
    },
  };
}

function animateAboutTransition({ closing = false } = {}) {
  const foldLayout = measureProjectListFold();
  const coordinates = document.querySelector('.coordinates');
  const coordinatesRect = coordinates.getBoundingClientRect();
  const coordinatesShift = coordinatesRect.width
    ? document.querySelector('.instruments').getBoundingClientRect().right - coordinatesRect.right : 0;
  const previewTransform = getComputedStyle(preview).transform;
  const turn = createAboutTurn();
  const transition = aboutTransition = { closing, turn, projectId: projects[activeProject]?.id, animations: [], gestures: [], frame: 0 };
  const duration = 620 + Math.max(0, (turn?.totalTurns ?? 1) - 1) * 240;
  const animate = (element, frames, options) => {
    transition.animations.push(element.animate(frames, { fill: 'both', ...options }));
  };
  const interfaceMotion = (element, appearing, origin = '50% 50%') => {
    const visible = { opacity: 1, transform: 'translateY(0px) scale(1)', filter: 'blur(0px)', transformOrigin: origin };
    const hidden = { opacity: 0, transform: 'translateY(8px) scale(.88)', filter: 'blur(8px)', transformOrigin: origin };
    animate(element, appearing ? [hidden, visible] : [visible, hidden], {
      duration: duration * (.48 + Math.random() * .16),
      delay: duration * (appearing ? .18 + Math.random() * .08 : Math.random() * .06),
      easing: 'cubic-bezier(.22, 1, .36, 1)',
    });
  };
  animateProjectListFold(animate, { appearing: closing, duration, layout: foldLayout });
  animateNumberTrack(animate, {
    appearing: closing, duration: duration * (closing ? .78 : .82),
    delay: closing ? duration * .22 : 0,
  });
  animateVerticalStrokes(animate, gallery.querySelectorAll('.project-marker, .gallery-selection-marker'), {
    appearing: closing, duration: duration * .44, delay: closing ? duration * .4 : 0,
  });
  interfaceMotion(projectIndicator, closing);
  if (!turn) {
    const previewFrames = [
      { opacity: 1, filter: 'blur(0px)', transform: previewTransform },
      { opacity: 0, filter: 'blur(10px)', transform: `${previewTransform === 'none' ? '' : previewTransform} scale(.92)` },
    ];
    animate(preview, closing ? [...previewFrames].reverse() : previewFrames,
      { duration: duration * .7, delay: closing ? duration * .18 : 0, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    interfaceMotion(aboutPage.querySelector('.about-scene'), !closing);
  }
  animateVerticalStrokes(animate, aboutPage.querySelectorAll('.about-page-bar span'), {
    appearing: !closing, duration: duration * .48,
    delay: duration * (closing ? .02 : .36), stagger: 24,
  });
  if (coordinatesRect.width) {
    const frames = [{ transform: 'translateX(0px)' }, { transform: `translateX(${coordinatesShift}px)` }];
    animate(coordinates, closing ? frames.reverse() : frames,
      { duration, easing: 'cubic-bezier(.22, 1, .36, 1)' });
  }
  turn?.paint(closing ? 1 : 0);
  const started = performance.now();
  const tick = now => {
    const t = Math.min(1, (now - started) / duration);
    const eased = t ** 3 * (20 - 45 * t + 36 * t ** 2 - 10 * t ** 3);
    turn?.paint(closing ? 1 - eased : eased);
    if (t < 1) transition.frame = requestAnimationFrame(tick);
    else finishAboutTransition();
  };
  transition.frame = requestAnimationFrame(tick);
}

function openAbout({ navigate = true, restoreScroll = false } = {}) {
  cancelCasePreparation();
  if (!aboutPage.hidden) {
    if (aboutTransition?.closing) finishAboutTransition({ returnToGallery: false });
    return;
  }
  finishCaseOpening({ focus: false, upgrade: false, returnToGallery: false });
  if (!gallery.hidden) goToProject(transitionTarget ?? Math.round(progress), true);
  const animate = navigate && !reducedMotion.matches && !gallery.hidden;
  brandLogo.resume();
  cancelTransition();
  cancelSmooth();
  cancelAnimationFrame(caseScrollFrame);
  closeMobileMenu();
  caseInfo.close();
  document.querySelector('.experience-panel')?.setAttribute('hidden', '');
  if (navigate) {
    const projectId = projects[activeProject]?.id;
    history.replaceState({ ...history.state, portfolioView: 'gallery', projectId }, '');
    history.pushState({ portfolioView: 'about', fromGallery: true, projectId }, '', '/about/');
  }
  if (!casePage.hidden) {
    if (caseProjectId) caseScrollPositions.set(caseProjectId, window.scrollY);
    clearCaseMedia();
    caseProjectId = null;
    caseSignature = '';
  }
  casePage.hidden = true;
  gallery.hidden = !animate;
  aboutPage.hidden = false;
  syncPrimaryNavigation();
  if (animate) {
    document.body.dataset.aboutOpening = 'true';
    gallery.inert = siteHeader.inert = aboutPage.inert = true;
  }
  document.body.dataset.view = 'about';
  document.title = t('Damian Vanco — About').toLowerCase();
  window.scrollTo(0, 0);
  aboutCarousel.enter({
    reset: !restoreScroll,
    intro: !navigate && !restoreScroll && siteLoader.active
      && !document.documentElement.hasAttribute('data-studio-stage'),
  });
  if (animate) animateAboutTransition();
  else aboutPage.focus({ preventScroll: true });
  syncPreviewVideos();

}

function startAboutClosing() {
  if (aboutTransition?.closing) return true;
  finishAboutTransition({ focus: false });
  if (aboutPage.hidden || reducedMotion.matches) return false;
  // Browser history can leave during the initial turn, before buttons unlock.
  aboutCarousel.leave();
  closeMobileMenu();
  document.body.dataset.aboutOpening = 'closing';
  syncPrimaryNavigation();
  gallery.style.setProperty('--gallery-scroll-offset', `${window.scrollY}px`);
  gallery.hidden = false;
  measureComposition();
  gallery.inert = siteHeader.inert = aboutPage.inert = true;
  animateAboutTransition({ closing: true });
  return true;
}

function closeAbout() {
  if (aboutTransition?.closing) return;
  const animated = startAboutClosing();
  if (history.state?.portfolioView === 'about' && history.state.fromGallery) history.back();
  else {
    history.replaceState({ portfolioView: 'gallery', projectId: projects[activeProject]?.id }, '', '/');
    if (!animated) showGallery();
  }
}

aboutPage.addEventListener('dv:about-back', () => turnSection());

siteHeader.querySelectorAll('[data-section="about"]').forEach(button => {
  button.addEventListener('click', event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (button.classList.contains('brand')) turnSection({ fromLogo: true });
    else if (aboutPage.hidden) openAbout();
    else aboutCarousel.showInfo();
  });
});

document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.addEventListener('close', () => {
    dialog.querySelectorAll('video').forEach(video => video.pause());
    if (dialog === caseInfo) { resetCaseInfoAnimation(); syncCaseInfoControls(); }
    syncPreviewVideos();
    syncCaseVideos();
  });
  const close = () => dialog === caseInfo ? hideCaseInfo() : dialog.close();
  dialog.querySelector('[data-close]').addEventListener('click', close);
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
  });
});

// Preferences update live content without remounting media or restarting motion.
function syncInterfaceLanguage() {
  updateTime();

  syncPrimaryNavigation();
  menuToggle.textContent = t(menuToggle.getAttribute('aria-expanded') === 'true' ? 'close' : 'menu');
  syncCaseInfoControls();
  setActiveProject(activeProject);
  caseInfo.querySelector('[name="language"]').value = sitePreferences.get().language;
  renderCaseDescription();
  if (!caseProjectId) document.title = t(aboutPage.hidden ? 'Damian Vanco — Work' : 'Damian Vanco — About').toLowerCase();
  for (const [index, button] of projectButtons.entries()) {
    button.querySelector('.project-category').textContent = siteLanguage.category(projects[index].category);
  }
  const project = projects.find(project => project.id === caseProjectId);
  if (project) {
    document.querySelector('.case-category').textContent = siteLanguage.category(project.category);
    caseInfo.querySelector('.case-meta').textContent = [siteLanguage.category(project.category), siteLanguage.category(project.year)].filter(Boolean).join(' · ');
  }
  for (const face of cubeFaces) {
    const index = Number(face.dataset.projectIndex), project = projects[index];
    if (project) face.setAttribute('aria-label', t(`Open project ${String(index + 1).padStart(2, '0')}: ${project.title}`));
  }
  for (const [index, button] of numberButtons.entries()) {
    const project = projects[index];
    if (project) button.setAttribute('aria-label', t(`Show project ${String(index + 1).padStart(2, '0')}: ${project.title}`));
  }
}
window.addEventListener('dv:preference-change', event => {
  if (event.detail.key === 'language') syncInterfaceLanguage();
  if (event.detail.key === 'theme') {
    pageBackground = getComputedStyle(document.documentElement).backgroundColor;
    requestCaseControlContrast();
  }
});
syncInterfaceLanguage();
