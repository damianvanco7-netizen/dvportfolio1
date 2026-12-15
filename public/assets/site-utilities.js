const siteUtilities = (() => {
  const root = document.querySelector('.site-utilities');
  const soundButton = root.querySelector('[data-toggle-sound]');
  const themeButton = root.querySelector('[data-toggle-theme]');
  const languageButton = root.querySelector('[data-toggle-language]');
  const header = document.querySelector('.site-header');
  const instruments = document.querySelector('.instruments');
  const mobile = matchMedia('(max-width: 600px)');
  function syncMenu(open = header.dataset.menuOpen === 'true') {
    root.inert = mobile.matches && !open;
  }
  function placeControls() {
    const parent = mobile.matches ? header : instruments;
    if (root.parentElement !== parent) parent.append(root);
    syncMenu();
  }
  mobile.addEventListener('change', placeControls);
  placeControls();
  let soundEnabled = sitePreferences.get().sound ?? true;
  function render() {
    const { theme, language } = sitePreferences.get();
    root.setAttribute('aria-label', siteLanguage.text('Site preferences'));
    soundButton.setAttribute('aria-pressed', String(soundEnabled));
    themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
    languageButton.querySelector('span').textContent = language === 'en' ? 'sk' : 'en';
    languageButton.lang = language === 'en' ? 'sk' : 'en';
    for (const [button, label] of [
      [soundButton, soundEnabled ? 'Turn sound off' : 'Turn sound on'],
      [themeButton, theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'],
      [languageButton, language === 'en' ? 'Switch to Slovak' : 'Switch to English'],
    ]) {
      button.setAttribute('aria-label', siteLanguage.text(label));
      button.title = siteLanguage.text(label);
    }
  }
  soundButton.addEventListener('click', () => sitePreferences.set('sound', !soundEnabled));
  themeButton.addEventListener('click', () => sitePreferences.set('theme', sitePreferences.get().theme === 'light' ? 'dark' : 'light'));
  languageButton.addEventListener('click', () => sitePreferences.set('language', sitePreferences.get().language === 'en' ? 'sk' : 'en'));
  window.addEventListener('dv:preference-change', event => {
    if (event.detail.key === 'sound' && event.detail.sound !== null) soundEnabled = event.detail.sound;
    render();
  });
  document.addEventListener('dv:sound-state', event => { soundEnabled = event.detail.enabled; render(); });
  render();
  return Object.freeze({ render, syncMenu });
})();
