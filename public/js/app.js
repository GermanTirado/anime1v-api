/* ==========================================================================
   ANIME1V STREAM - Bootstrap de la SPA
   ========================================================================== */

import { initCatalog, showCatalogHome, showCatalogTrending } from './features/catalog.js';
import { performSearch } from './features/search.js';
import { getProviderLabel, loadProviders } from './providers.js';
import { dom } from './ui/dom.js';
import { populateCatalogProviderSelect, populateSearchProviderSelect } from './ui/provider-select.js';
import { initTheme } from './ui/theme.js';
import { showView } from './ui/views.js';

function bindNavigation() {
  dom.nav.home.addEventListener('click', (event) => {
    event.preventDefault();
    dom.searchInput.value = '';
    showCatalogHome();
  });

  dom.nav.popular.addEventListener('click', (event) => {
    event.preventDefault();
    dom.searchInput.value = '';
    showCatalogTrending();
  });

  dom.btnBackToSearch.addEventListener('click', () => {
    showView('search');
  });

  dom.btnBackToDetail.addEventListener('click', () => {
    showView('detail');
  });
}

function bindSearch() {
  dom.searchBtn.addEventListener('click', () => {
    performSearch(dom.searchInput.value);
  });

  dom.searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      performSearch(dom.searchInput.value);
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

  await loadProviders();
  populateSearchProviderSelect(dom.searchProvider);
  populateCatalogProviderSelect(dom.catalogProvider);

  initCatalog();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
