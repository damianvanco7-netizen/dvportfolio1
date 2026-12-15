import { createRecordedInterfaceVoice } from './recorded-sound.js?v=dv3';
import { soundDefaults } from './defaults.js?v=dv3';

// V2 recordings, envelopes and mix. Only interface cues: no ambient/scroll audio.
const SLOTS = ['hover', 'click', 'transition'];
const TARGETS = 'a[href], button, summary, [role="tab"], .project-preview';
const EXCLUDED = '.experience-panel, input, textarea, select, [contenteditable="true"]';
const TRANSITIONS = '.site-header a, .site-header [data-section], .project-preview, .project[aria-current="true"], [data-case-back]';
const volume = value => Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 100;

export function createSiteSound(win = window, doc = document) {
  let settings = soundDefaults, context = null, master = null, limiter = null;
  let unlocked = false, destroyed = false, pageHidden = false, generation = 0;
  let lastHover = -Infinity, lastClick = -Infinity;
  const channels = {}, recordings = new Map(), effects = new Set();
  const wanted = () => !destroyed && !pageHidden && doc.visibilityState !== 'hidden'
    && settings.enabled && settings.interactions && settings.volume > 0;
  function mix() {
    if (!context) return;
    for (const [param, level] of [[master.gain, settings.volume / 100 * .65],
      ...SLOTS.map(kind => [channels[kind].gain, settings.volumes[kind] / 100])]) {
      param.cancelScheduledValues(context.currentTime);
      param.setTargetAtTime(level, context.currentTime, .025);
    }
  }
  function load(url) {
    if (recordings.has(url)) return recordings.get(url).promise;
    const ctx = context, controller = new AbortController();
    const entry = { controller, ready: false, promise: null };
    entry.promise = win.fetch(url, { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error('Audio unavailable'); return response.arrayBuffer(); })
      .then(bytes => ctx.decodeAudioData(bytes))
      .then(buffer => {
        if (controller.signal.aborted || destroyed || context !== ctx || !buffer.duration
          || buffer.length * buffer.numberOfChannels * 4 > 64 * 1024 * 1024) throw new Error('Audio unavailable');
        entry.ready = true;
        return { buffer };
      });
    entry.promise.catch(() => {});
    recordings.set(url, entry);
    return entry.promise;
  }
  function stop() {
    generation++;
    for (const voice of [...effects]) voice.dispose();
    for (const [url, entry] of recordings) {
      if (!entry.ready) { entry.controller.abort(); recordings.delete(url); }
    }
    if (!context || context.state === 'closed') return;
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.value = 0;
    context.suspend().then(() => { if (wanted()) activate(); }).catch(() => {});
  }
  async function activate(fromGesture = false) {
    if (!wanted() || (!unlocked && !fromGesture && !win.navigator?.userActivation?.isActive)) return false;
    const stamp = generation;
    try {
      if (!context || context.state === 'closed') {
        const AudioContext = win.AudioContext || win.webkitAudioContext;
        if (!AudioContext) return false;
        context = new AudioContext({ latencyHint: 'interactive' });
        master = context.createGain(); master.gain.value = 0;
        limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -8; limiter.knee.value = 12; limiter.ratio.value = 8;
        limiter.attack.value = .003; limiter.release.value = .25;
        master.connect(limiter); limiter.connect(context.destination);
        for (const kind of SLOTS) {
          channels[kind] = context.createGain();
          channels[kind].gain.value = settings.volumes[kind] / 100;
          channels[kind].connect(master);
        }
      }
      const ctx = context;
      if (ctx.state !== 'running') await ctx.resume();
      if (context !== ctx || stamp !== generation || !wanted()) return false;
      unlocked = true;
      mix();
      for (const kind of SLOTS) if (settings.files[kind]) load(settings.files[kind].url).catch(() => {});
      return true;
    } catch { return false; }
  }
  function cue(kind) {
    const file = settings.files[kind];
    if (!wanted() || context?.state !== 'running' || !file || !settings.volumes[kind]) return;
    if (effects.size >= 4) {
      if (kind === 'hover') return;
      ([...effects].find(voice => voice.kind === 'hover') || effects.values().next().value).dispose();
    }
    let voice;
    voice = createRecordedInterfaceVoice(context, channels[kind], () => load(file.url), kind, () => effects.delete(voice));
    voice.kind = kind;
    effects.add(voice);
  }
  function play(kind, fromGesture = false) {
    if (context?.state === 'running') cue(kind);
    else activate(fromGesture).then(ok => { if (ok) cue(kind); });
  }
  function targetFor(event) {
    if (event.target?.closest?.(EXCLUDED)) return null;
    const target = event.target?.closest?.(TARGETS);
    const actionableCurrent = target?.matches?.('.brand, .project, .project-face');
    if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true'
      || target.closest('[hidden], [inert]') || (!actionableCurrent && (target.hasAttribute('aria-current')
      || target.getAttribute('aria-selected') === 'true'))) return null;
    return target;
  }
  function hover(event) {
    if (!wanted() || event.pointerType !== 'mouse' || !win.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const target = targetFor(event), now = win.performance.now();
    if (!target || target.contains(event.relatedTarget) || now - lastHover < 110) return;
    lastHover = now;
    cue('hover');
  }
  function click(event) {
    if (!event.isTrusted || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || !targetFor(event)) return;
    const now = win.performance.now();
    if (now - lastClick < 70) return;
    lastClick = now;
    play(event.target.closest(TRANSITIONS) ? 'transition' : 'click', true);
  }
  function gesture(event) {
    if (!event.isTrusted || (event.type === 'keydown' && (event.repeat || event.metaKey || event.ctrlKey))) return;
    if (!unlocked || context?.state !== 'running') activate(true);
  }
  function visibility() { if (!wanted()) stop(); else activate(); }
  function hide() { pageHidden = true; stop(); }
  function show() { pageHidden = false; visibility(); }
  const listeners = [
    [doc, 'pointerover', hover, { passive: true }], [doc, 'click', click, true],
    [doc, 'pointerup', gesture, { passive: true }], [doc, 'touchend', gesture, { passive: true }],
    [doc, 'keydown', gesture, true], [doc, 'visibilitychange', visibility],
    [win, 'pagehide', hide], [win, 'pageshow', show],
  ];
  listeners.forEach(([target, type, handler, options]) => target.addEventListener(type, handler, options));
  return {
    configure(value = {}) {
      if (destroyed) return;
      const next = {
        enabled: value.enabled !== false, interactions: value.interactions !== false,
        volume: volume(value.volume),
        volumes: Object.fromEntries(SLOTS.map(kind => [kind, volume(value.volumes?.[kind])])),
        files: Object.fromEntries(SLOTS.map(kind => {
          const file = value.files?.[kind];
          return [kind, file && /^(?:\/media\/[a-f0-9]{32}|\/assets\/sound\/[a-f0-9]{32}\.wav)$/.test(file.url) ? { ...file } : null];
        })),
      };
      if (JSON.stringify(next) === JSON.stringify(settings)) return;
      generation++;
      for (const voice of [...effects]) if (settings.files[voice.kind]?.url !== next.files[voice.kind]?.url) voice.dispose();
      settings = next;
      const keep = new Set(SLOTS.map(kind => settings.files[kind]?.url));
      for (const [url, entry] of recordings) if (!keep.has(url)) { entry.controller.abort(); recordings.delete(url); }
      if (!wanted()) stop();
      else if (context?.state === 'running') mix();
      else activate();
    },
    transition() { play('transition'); },
    destroy() {
      destroyed = true;
      stop();
      listeners.forEach(([target, type, handler, options]) => target.removeEventListener(type, handler, options));
      const ctx = context; context = null;
      ctx?.close().catch(() => {});
      recordings.clear();
      Object.values(channels).forEach(channel => channel.disconnect());
      master?.disconnect(); limiter?.disconnect();
    },
  };
}
