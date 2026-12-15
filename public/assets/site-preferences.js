// Visitor choices are local; they never overwrite the owner's saved defaults.
const sitePreferences = (() => {
  const key = 'dv-interface-v3';
  const normalize = value => ({
    theme: value?.theme === 'dark' ? 'dark' : 'light',
    language: value?.language === 'sk' ? 'sk' : 'en',
    sound: typeof value?.sound === 'boolean' ? value.sound : null,
  });
  const read = () => {
    try { return normalize(JSON.parse(localStorage.getItem(key))); }
    catch { return normalize(); }
  };
  let current = read();
  function applyDocument() {
    document.documentElement.dataset.theme = current.theme;
    document.documentElement.lang = current.language;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', current.theme === 'dark' ? '#000000' : '#ffffff');
  }
  function notify(name) {
    window.dispatchEvent(new CustomEvent('dv:preference-change', { detail: { key: name, ...current } }));
  }
  applyDocument();
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    const previous = current;
    current = read();
    applyDocument();
    for (const name of Object.keys(current)) if (previous[name] !== current[name]) notify(name);
  });
  return Object.freeze({
    get: () => ({ ...current }),
    set(name, value) {
      if (!Object.hasOwn(current, name)) return;
      const next = normalize({ ...current, [name]: value });
      if (next[name] === current[name]) return;
      current = next;
      try { localStorage.setItem(key, JSON.stringify(current)); } catch { /* Private browsing still works. */ }
      applyDocument();
      notify(name);
    },
  });
})();
