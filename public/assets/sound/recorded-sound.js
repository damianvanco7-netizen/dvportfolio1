// Recorded voices use native source endings and AudioParam envelopes. Decoding
// and caching belong to the caller; a retired voice can never start late.
function recordedGraph(context, destination, onEnded = () => {}) {
  const output = context.createGain();
  output.gain.value = 0;
  output.connect(destination);
  let source = null, disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (source) {
      source.onended = null;
      try { source.stop(); } catch { /* A source may already have ended. */ }
      source.disconnect();
    }
    output.disconnect();
    try { onEnded(); } catch { /* Completion observers cannot retain a graph. */ }
  }
  return {
    output,
    get source() { return source; },
    get disposed() { return disposed; },
    start(recording) {
      if (disposed) return null;
      const buffer = recording?.buffer;
      if (!buffer || !Number.isFinite(buffer.duration) || buffer.duration <= 0) throw new Error('Invalid sound buffer');
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(output);
      source.onended = dispose;
      source.start(context.currentTime);
      return source;
    },
    dispose,
  };
}

function loadInto(graph, load, ready) {
  // Starting the callback in a microtask catches synchronous fetch/cache errors
  // and lets callers store the returned voice before onEnded can run.
  Promise.resolve().then(() => graph.disposed ? null : load())
    .then(recording => { if (!graph.disposed) ready(recording); })
    .catch(() => graph.dispose());
}

export function createRecordedInterfaceVoice(context, destination, load, kind = 'click', onEnded = () => {}) {
  const graph = recordedGraph(context, destination, onEnded);
  loadInto(graph, load, recording => {
    const source = graph.start(recording);
    const now = context.currentTime, duration = recording.buffer.duration;
    const gain = kind === 'hover' ? .35 : kind === 'transition' ? .65 : .55;
    const attack = Math.min(.012, duration * .2), release = Math.min(.045, duration * .25);
    graph.output.gain.setValueAtTime(0, now);
    graph.output.gain.linearRampToValueAtTime(gain, now + attack);
    graph.output.gain.setValueAtTime(gain, now + duration - release);
    graph.output.gain.linearRampToValueAtTime(0, now + duration);
    // The file plays in full at its original pitch; its envelope only softens
    // the beginning and end instead of truncating a long uploaded cue.
    source.stop(now + duration);
  });
  return { dispose: graph.dispose };
}
