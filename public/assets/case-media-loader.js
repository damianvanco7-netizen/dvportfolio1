// Decode the incoming face before it rotates into view. These small images are
// also the first painted case pixels; full-resolution media replaces them later.
const caseMediaLoader = Object.freeze({
  openingMedia(project, width, height) {
    const media = project.caseMedia.filter(file => file.type !== 'file');
    let covered = 0, count = 0;
    while (count < media.length && covered < height) {
      const file = media[count++];
      covered += width * (file.width > 0 && file.height > 0 ? file.height / file.width : .75);
    }
    // One more item covers the small overscan as the face grows and uncrops.
    return media.slice(0, Math.min(media.length, count + 1));
  },
  source(file, width) {
    if (file.type === 'video') return file.poster || '';
    const target = Math.max(480, Math.min(960, width));
    return (file.images?.find(image => image.width >= target) || file.images?.at(-1))?.url
      || file.preview || file.display || '';
  },
  create({ createImage = () => new Image(), limit = 16, timeout = 12000 } = {}) {
    const records = new Map();
    const source = (file, width) => caseMediaLoader.source(file, width);
    const prepare = (file, width, priority = 'low') => {
      const url = source(file, width);
      if (!url) return null;
      let record = records.get(url);
      if (record && !record.failed) {
        if (priority === 'high') record.image.fetchPriority = 'high';
        records.delete(url);
        records.set(url, record);
        return record;
      }
      const image = createImage();
      image.decoding = 'async';
      image.loading = 'eager';
      image.fetchPriority = priority;
      record = { image, ready: false, failed: false, promise: null };
      records.set(url, record);
      image.src = url;
      record.promise = image.decode().then(() => {
        record.ready = image.complete && image.naturalWidth > 0;
        record.failed = !record.ready;
        return record.ready;
      }).catch(() => { record.failed = true; return false; });
      while (records.size > limit) records.delete(records.keys().next().value);
      return record;
    };
    return {
      warm(files, width) { files.forEach(file => prepare(file, width)); },
      ready(files, width) { return files.every(file => records.get(source(file, width))?.ready); },
      async wait(files, width) {
        let timer;
        const ready = Promise.all(files.map(file => prepare(file, width, 'high')?.promise || false))
          .then(results => results.every(Boolean));
        try {
          return await Promise.race([ready, new Promise(resolve => { timer = setTimeout(() => resolve(false), timeout); })]);
        } finally { clearTimeout(timer); }
      },
      take(file, width) {
        const url = source(file, width), record = records.get(url);
        if (!record?.ready || record.image.isConnected) return null;
        records.delete(url);
        return record.image;
      },
    };
  },
});
