/* ==========================================================================
   ANIME1V STREAM - Bootstrap de la SPA
   ========================================================================== */

import { initCatalog } from './features/catalog.js';
import { initEpisodeControls } from './features/episode.js';
import { initLibraryControls } from './features/library.js';
import { performSearch } from './features/search.js';
import { initPlayerTools } from './media/player.js';
import { getProviderLabel, loadProviders } from './providers.js';
import { registerServiceWorker } from './pwa.js';
import { goBack, initRouter, navigate, routes } from './router.js';
import { state } from './state.js';
import { dom } from './ui/dom.js';
import {
  populateCatalogProviderSelect,
  populateSearchProviderSelect,
} from './ui/provider-select.js';
import { initTheme } from './ui/theme.js';
import { initTvMode } from '../tv.js';
import { isTvMode, setTvMode } from '../tv/mode.js';

function submitSearch() {
  const query = dom.searchInput.value.trim();
  if (!query) return;

  const hash = routes.search(query, dom.searchProvider.value);
  if (window.location.hash === hash) {
    // Repite la búsqueda aunque la URL no cambie.
    performSearch(query);
    return;
  }

  navigate(hash);
}

function bindNavigation() {
  dom.skipLink?.addEventListener('click', (event) => {
    event.preventDefault();
    dom.mainContent?.focus();
    dom.mainContent?.scrollIntoView({ block: 'start' });
  });

  dom.nav.home.addEventListener('click', (event) => {
    event.preventDefault();
    dom.searchInput.value = '';
    navigate(routes.home());
  });

  dom.nav.popular.addEventListener('click', (event) => {
    event.preventDefault();
    dom.searchInput.value = '';
    navigate(routes.trending());
  });

  dom.nav.library.addEventListener('click', (event) => {
    event.preventDefault();
    dom.searchInput.value = '';
    navigate(routes.library());
  });

  dom.nav.downloads.addEventListener('click', (event) => {
    event.preventDefault();
    navigate(routes.downloads());
  });

  dom.btnBackToSearch.addEventListener('click', () => {
    goBack(routes.home());
  });

  dom.btnBackToDetail.addEventListener('click', () => {
    goBack(
      state.currentAnimeUrl ? routes.anime(state.currentAnimeUrl) : routes.home()
    );
  });

  if (dom.tvModeToggle) {
    dom.tvModeToggle.addEventListener('click', () => {
      setTvMode(!isTvMode());
    });
  }

  const tvExit = document.getElementById('nav-exit-tv');
  if (tvExit) {
    tvExit.addEventListener('click', (event) => {
      event.preventDefault();
      dom.searchInput.value = '';
      navigate(routes.home());
      setTvMode(false);
    });
  }

  // El botón Atrás del remoto se traduce en la navegación interna de la SPA.
  window.addEventListener('tv:back', () => {
    goBack(routes.home());
  });
}

function bindSearch() {
  dom.searchBtn.addEventListener('click', submitSearch);

  dom.searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      submitSearch();
    }
  });

  dom.searchProvider.addEventListener('change', () => {
    const providerId = dom.searchProvider.value;
    dom.searchInput.placeholder = providerId
      ? `Buscar en ${getProviderLabel(providerId)}...`
      : 'Buscar anime en todos los proveedores...';
  });
}

async function init() {
  initTheme();
  bindSearch();
  bindNavigation();
  initPlayerTools();
  initEpisodeControls();
  initLibraryControls();

  await loadProviders();
  populateSearchProviderSelect(dom.searchProvider);
  populateCatalogProviderSelect(dom.catalogProvider);

  initCatalog();

  // Capa de interacción TV (foco espacial, remoto y home de filas).
  initTvMode();

  // El router decide la vista inicial (hash) y carga catálogo o deep link.
  initRouter();

  // PWA: el service worker cachea el shell y las imágenes; el BFF va a red.
  registerServiceWorker();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
