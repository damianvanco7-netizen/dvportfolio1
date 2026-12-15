import { createSiteSound } from './sound/site-sound.js?v=dv3';
import { soundDefaults } from './sound/defaults.js?v=dv3';

// Configure synchronously from the exported V2 mix. Audio itself is unlocked by
// the engine on the first real user gesture, independently of page animations.
const sound = createSiteSound();
function applySound() {
  const enabled = sitePreferences.get().sound ?? soundDefaults.enabled !== false;
  sound.configure({ ...soundDefaults, enabled });
  document.dispatchEvent(new CustomEvent('dv:sound-state', { detail: { enabled } }));
}
applySound();
window.addEventListener('dv:preference-change', event => {
  if (event.detail.key === 'sound') applySound();
});

window.addEventListener('dv:section-turn', () => sound.transition());
