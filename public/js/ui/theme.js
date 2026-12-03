/* ==========================================================================
   Tema claro / oscuro / sistema
   ========================================================================== */

import { dom } from './dom.js';

const STORAGE_KEY = 'cypher-theme';
const MODES = ['light', 'dark', 'system'];

const LABELS = {
  light: 'Claro',
  dark: 'Oscuro',
  system: 'Sistema'
};

const ICONS = {
  light: 'fa-sun',
  dark: 'fa-moon',
  system: 'fa-circle-half-stroke'
};

const THEME_COLORS = {
  light: '#f8fafc',
  dark: '#0b1020'
};

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
let preference = readPreference();

function readPreference() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return MODES.includes(stored) ? stored : 'system';
  } catch (_error) {
    return 'system';
  }
}

function resolveTheme(mode) {
  if (mode === 'system') {
    return darkQuery.matches ? 'dark' : 'light';
  }
  return mode;
}

function applyTheme() {
  const resolved = resolveTheme(preference);

  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themePreference = preference;

  if (dom.themeIcon) {
    dom.themeIcon.className = `fa-solid ${ICONS[preference]}`;
  }
  if (dom.themeLabel) {
    dom.themeLabel.textContent = LABELS[preference];
  }
  if (dom.themeToggle) {
    dom.themeToggle.setAttribute(
      'aria-label',
      `Tema actual: ${LABELS[preference]}. Cambiar tema`
    );
    dom.themeToggle.title = `Tema: ${LABELS[preference]}`;
  }

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.content = THEME_COLORS[resolved];
  }
}

function setPreference(nextPreference) {
  preference = nextPreference;
  try {
    localStorage.setItem(STORAGE_KEY, preference);
  } catch (_error) {
    // Sin persistencia: el tema sigue funcionando en esta sesión.
  }
  applyTheme();
}

export function initTheme() {
  applyTheme();

  dom.themeToggle.addEventListener('click', () => {
    const currentIndex = MODES.indexOf(preference);
    const next = MODES[(currentIndex + 1) % MODES.length];
    setPreference(next);
  });

  const onSystemThemeChange = () => {
    if (preference === 'system') {
      applyTheme();
    }
  };

  if (typeof darkQuery.addEventListener === 'function') {
    darkQuery.addEventListener('change', onSystemThemeChange);
  } else if (typeof darkQuery.addListener === 'function') {
    darkQuery.addListener(onSystemThemeChange);
  }

  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      preference = readPreference();
      applyTheme();
    }
  });
}
