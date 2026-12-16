// Adapt the existing CMS content without coupling its storage to the new layout.
const projectData = Object.freeze({
  caseSlug(pathname) {
    const slug = pathname.match(/^\/work\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/)?.[1];
    return slug && !['list', 'visual', 'digital', 'index', 'gallery'].includes(slug) ? slug : null;
  },
  casePath(project, mediaKey = '') {
    if (typeof project?.slug !== 'string' || !project.slug) return null;
    const path = `/work/${project.slug}/`;
    if (!this.caseSlug(path)) return null;
    if (!mediaKey) return path;
    const number = project.mediaLinks?.[mediaKey];
    return Number.isSafeInteger(number) && number > 0
      ? `${path}#media-${number}` : `${path}?media=${encodeURIComponent(mediaKey)}`;
  },
  readRoute(from, projects = []) {
    const url = new URL(from, location.origin);
    const params = url.searchParams;
    const caseRef = params.get('case') || this.caseSlug(url.pathname);
    const project = projects.find(item => item.id === caseRef || item.slug === caseRef);
    const view = caseRef ? 'case'
      : (params.get('view') === 'about' || /^\/about\/?$/.test(url.pathname)) ? 'about' : 'gallery';
    const number = /^#media-([1-9]\d*)$/.exec(url.hash)?.[1];
    const mediaKey = params.get('media') || (number
      && Object.entries(project?.mediaLinks || {}).find(([, id]) => String(id) === number)?.[0]) || '';
    // Keep an unresolved legacy identifier intact until CMS data is available.
    if (caseRef && !project) return { view, caseRef, project: null, mediaKey, canonical: null };
    const canonical = new URL(project ? this.casePath(project, mediaKey) : view === 'about' ? '/about/' : '/', url);
    for (const [key, value] of params) {
      if (!['view', 'category', 'case', 'media', 'object'].includes(key)) canonical.searchParams.append(key, value);
    }
    if (!mediaKey) canonical.hash = url.hash;
    return { view, caseRef, project, mediaKey, canonical: canonical.pathname + canonical.search + canonical.hash };
  },
  description(project, language = 'en') {
    const preferred = language === 'sk' ? 'sk' : 'en';
    const other = preferred === 'en' ? 'sk' : 'en';
    const versions = project.descriptions || { en: (project.description || '').trim().split(/\n\s*\n/)
      .filter(Boolean).map(text => ({ type: 'paragraph', children: [{ text }] })) };
    const hasText = blocks => blocks?.some(block => block.children?.some(run => run.text?.trim()));
    const actual = hasText(versions[preferred]) ? preferred : hasText(versions[other]) ? other : preferred;
    return { language: actual, blocks: versions[actual] || [] };
  },
  descriptionLink(value) {
    if (typeof value !== 'string' || value.length > 2048 || /[\s\x00-\x1f\x7f]/.test(value)) return '';
    try {
      const url = new URL(value);
      return (['http:', 'https:'].includes(url.protocol) && url.hostname)
        || (url.protocol === 'mailto:' && url.pathname) ? value : '';
    } catch { return ''; }
  },
  mediaURL(value) {
    if (typeof value !== 'string' || !/^\/(?:media|assets)\//.test(value)) return '';
    try {
      const path = decodeURIComponent(value);
      return path.split('/').some(part => part.startsWith('.')) || /[\\\s?#]/.test(path) ? '' : value;
    } catch { return ''; }
  },
  normalize(payload) {
    if (!Array.isArray(payload.projects)) throw new Error('Invalid project collection');
    const categories = new Map((payload.categories || []).map(category => [category.id, category.name || category.label]));
    return payload.projects.map(project => {
      const files = (project.files || []).map(file => ({ ...file, key: `file:${file.id}` }));
      const normalizeFile = (file, isCover = false) => {
        const source = this.mediaURL(file.url);
        if (!source) return [];
        const optimized = payload.media?.[source] || {};
        const images = (optimized.images || []).filter(image => this.mediaURL(image.url) && Number.isInteger(image.width) && image.width > 0)
          .sort((a, b) => a.width - b.width);
        // A 4:3 gallery edit can have a different composition from the full-width film.
        const galleryPoster = isCover ? this.mediaURL(optimized.video?.gallery?.poster) : '';
        const poster = galleryPoster || (images.find(image => image.width >= 960) || images.at(-1))?.url || '';
        const type = file.type?.startsWith('video/') ? 'video' : file.type?.startsWith('image/') && file.type !== 'image/svg+xml' ? 'image' : 'file';
        const width = Number(optimized.width), height = Number(optimized.height);
        return [{ key: file.key, name: file.name, type, original: source, alt: file.alt,
          preview: type === 'video' ? this.mediaURL(optimized.video?.gallery?.url) || source : poster || source,
          display: type === 'video' ? this.mediaURL(optimized.video?.display?.url) || source : source,
          poster: type === 'video' ? poster : '',
          images: type === 'image' ? images : [],
          width: Number.isFinite(width) && width > 0 ? width : null,
          height: Number.isFinite(height) && height > 0 ? height : null,
        }];
      };
      const media = files.flatMap(file => normalizeFile(file));
      const customCover = project.cover && typeof project.cover.id === 'string'
        ? normalizeFile({ ...project.cover, key: `file:${project.cover.id}` }, true)[0] : null;
      const orderedKeys = [...new Set(project.caseMediaOrder || [])];
      const byKey = new Map(media.map(file => [file.key, file]));
      const caseMedia = [...orderedKeys.flatMap(key => byKey.has(key) ? [byKey.get(key)] : []),
        ...media.filter(file => !orderedKeys.includes(file.key))];
      return {
        id: project.id, slug: project.slug, title: project.title, year: project.year,
        mediaLinks: Object.fromEntries(Object.entries(project.mediaLinks || {})
          .filter(([, number]) => Number.isSafeInteger(number) && number > 0)),
        category: (project.categories || []).map(id => categories.get(id) || id).join(', '),
        description: project.description || '', descriptions: project.descriptions,
        media, caseMedia, cover: customCover && customCover.type !== 'file'
          ? customCover : media.find(file => file.type !== 'file') || null,
      };
    });
  },
});
