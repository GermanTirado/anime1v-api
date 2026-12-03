/* ==========================================================================
   Catálogo: paginación, filtros de género y scroll infinito
   ========================================================================== */

import { animeApi } from '../api.js';
import { DEFAULT_PROVIDER_ID, getGenreLabel } from '../config.js';
import { replaceHash, routes } from '../navigation.js';
import { getProviderLabel } from '../providers.js';
import { state } from '../state.js';
import { appendAnimeCards } from '../ui/cards.js';
import { dom } from '../ui/dom.js';
import { appendGridSkeletons, hideScrollSentinel, removeGridSkeletons, renderErrorView, renderNoResults, showGridSkeletons, showScrollSentinel } from '../ui/feedback.js';
import { renderGenreFilters } from '../ui/genre-filters.js';
import { setActiveGenre, setActiveNav, setViewHeader, showView } from '../ui/views.js';

const catalogState = {
  page: 1,
  genre: '',
  provider: '',
  title: 'Catálogo',
  subtitle: 'Explora el catálogo completo de anime',
  isLoading: false,
  isLoadingMore: false,
  hasMorePages: true,
};

let infiniteObserver = null;
let catalogRequestId = 0;

function updateCatalogHeader() {
  if (catalogState.genre) {
    setViewHeader(
      `Género: ${getGenreLabel(catalogState.genre)}`,
      'Explorando el catálogo filtrado por género'
    );
    return;
  }

  setViewHeader(catalogState.title, catalogState.subtitle);
}

function getCatalogRequestParams() {
  return {
    page: catalogState.page,
    genre: catalogState.genre,
    provider: catalogState.provider,
  };
}

function renderCatalogResults(responseData) {
  appendAnimeCards(
    responseData.data.results,
    responseData.providerLabel || getProviderLabel(catalogState.provider)
  );
}

/**
 * Carga (o recarga) el catálogo con la página, género y proveedor actuales.
 * @param {{ reset?: boolean }} options
 */
export async function loadCatalog({ reset = true } = {}) {
  const requestId = ++catalogRequestId;
  catalogState.isLoading = true;

  state.viewMode = 'catalog';
  showView('search');
  updateCatalogHeader();

  if (reset) {
    catalogState.page = 1;
    catalogState.hasMorePages = true;
    showGridSkeletons();
  }

  try {
    const responseData = await animeApi.getCatalog(getCatalogRequestParams());

    // Ignora respuestas obsoletas si el usuario cambió de género o proveedor.
    if (requestId !== catalogRequestId) return;

    // Si el backend tuvo que usar un proveedor de respaldo, reflejarlo en la UI.
    if (responseData.provider && responseData.provider !== catalogState.provider) {
      catalogState.provider = responseData.provider;
      dom.catalogProvider.value = responseData.provider;
    }

    if (reset) {
      dom.resultsGrid.innerHTML = '';
    }

    if (responseData.success && responseData.data?.results?.length > 0) {
      renderCatalogResults(responseData);
      catalogState.hasMorePages = responseData.data.hasMore;

      if (catalogState.hasMorePages) {
        showScrollSentinel();
      } else {
        hideScrollSentinel();
      }
    } else {
      if (reset) {
        renderNoResults();
      }
      catalogState.hasMorePages = false;
      hideScrollSentinel();
    }
  } catch (err) {
    if (requestId !== catalogRequestId) return;

    console.error('Error al cargar catálogo:', err);
    if (reset) {
      renderErrorView();
    }
    hideScrollSentinel();
  } finally {
    if (requestId === catalogRequestId) {
      catalogState.isLoading = false;
    }
  }
}

async function loadMoreCatalog() {
  if (catalogState.isLoading || catalogState.isLoadingMore || !catalogState.hasMorePages) {
    return;
  }

  const requestId = catalogRequestId;
  catalogState.isLoadingMore = true;
  catalogState.page += 1;
  appendGridSkeletons(4);

  try {
    const responseData = await animeApi.getCatalog(getCatalogRequestParams());

    if (requestId !== catalogRequestId) return;

    removeGridSkeletons();

    if (responseData.success && responseData.data?.results?.length > 0) {
      renderCatalogResults(responseData);
      catalogState.hasMorePages = responseData.data.hasMore;
    } else {
      catalogState.hasMorePages = false;
    }

    if (!catalogState.hasMorePages) {
      hideScrollSentinel();
    }
  } catch (err) {
    if (requestId !== catalogRequestId) return;

    console.error('Error al cargar más catálogo:', err);
    removeGridSkeletons();
    catalogState.hasMorePages = false;
    hideScrollSentinel();
  } finally {
    catalogState.isLoadingMore = false;
  }
}

function setupInfiniteScroll() {
  if (infiniteObserver) {
    infiniteObserver.disconnect();
  }

  infiniteObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (
          entry.isIntersecting &&
          !catalogState.isLoading &&
          !catalogState.isLoadingMore &&
          catalogState.hasMorePages &&
          state.viewMode === 'catalog'
        ) {
          loadMoreCatalog();
        }
      }
    },
    { rootMargin: '200px' }
  );

  infiniteObserver.observe(dom.scrollSentinel);
}

function handleGenreSelect(genreSlug) {
  catalogState.genre = genreSlug;
  setActiveGenre(genreSlug);
  setActiveNav('home');
  replaceHash(
    routes.home({
      genre: genreSlug,
      provider: catalogState.provider,
    })
  );
  loadCatalog({ reset: true });
}

function handleCatalogProviderChange() {
  catalogState.provider = dom.catalogProvider.value;
  replaceHash(
    routes.home({
      genre: catalogState.genre,
      provider: catalogState.provider,
    })
  );
  loadCatalog({ reset: true });
}

function applyCatalogPreset({ title, subtitle, navId, genre = '' }) {
  catalogState.genre = genre;
  catalogState.title = title;
  catalogState.subtitle = subtitle;
  setActiveNav(navId);
  setActiveGenre(genre);
  loadCatalog({ reset: true });
}

export function showCatalogHome({ genre = '', provider = '' } = {}) {
  if (provider) {
    catalogState.provider = provider;
    dom.catalogProvider.value = provider;
  }

  applyCatalogPreset({
    title: 'Catálogo',
    subtitle: 'Explora el catálogo completo de anime',
    navId: 'home',
    genre,
  });
}

export function showCatalogTrending() {
  applyCatalogPreset({
    title: 'Tendencias',
    subtitle: 'Los animes más populares y recomendados del catálogo',
    navId: 'popular',
  });
}

export function initCatalog() {
  catalogState.provider =
    dom.catalogProvider.value || DEFAULT_PROVIDER_ID;

  renderGenreFilters(handleGenreSelect);
  setActiveGenre('');
  setupInfiniteScroll();
  dom.catalogProvider.addEventListener('change', handleCatalogProviderChange);
  // La carga inicial la decide el router según el hash de la URL.
}
