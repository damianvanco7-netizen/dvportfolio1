// Render existing motion without resizing its layout or repainting unchanged media.
const motionRenderer = Object.freeze({
  surfaceTransform(pose, scale = 1) {
    return `perspective(${pose.perspective}px) translate3d(${pose.x}px, ${pose.top}px, ${pose.z}px) rotateY(${pose.rotation}rad) scale(${scale})`;
  },
  createFramePainter(media, draw) {
    const video = media.tagName === 'VIDEO';
    const frameCallbacks = video && typeof media.requestVideoFrameCallback === 'function';
    let dirty = true;
    let callback = null;
    let lastFrame = null;
    let disposed = false;
    const invalidate = () => { dirty = true; };
    const events = video ? ['loadeddata', 'seeked'] : ['load'];
    events.forEach(type => media.addEventListener(type, invalidate));
    return {
      paint() {
        if (disposed) return false;
        if (video) {
          if (media.readyState < 2 || !media.videoWidth) return false;
          if (frameCallbacks) {
            if (callback === null && !media.paused && !media.ended) {
              callback = media.requestVideoFrameCallback(() => { callback = null; dirty = true; });
            }
          } else {
            const frame = media.getVideoPlaybackQuality?.().totalVideoFrames ?? media.currentTime;
            if (frame !== lastFrame) dirty = true;
            lastFrame = frame;
          }
        } else if (!media.complete || !media.naturalWidth) return false;
        if (!dirty) return false;
        draw();
        dirty = false;
        return true;
      },
      dispose() {
        disposed = true;
        if (callback !== null) media.cancelVideoFrameCallback?.(callback);
        callback = null;
        events.forEach(type => media.removeEventListener(type, invalidate));
      },
    };
  },
});
