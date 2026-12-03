/* ==========================================================================
   Catálogo: paginación, filtros de género y scroll infinito
   ========================================================================== */

import { animeApi } from '../api.js';
import { GENERES } from '../config.js';
import { state } from '../state.js';
import { appendAnimeCards } from '../ui/cards.js';
import { dom } from '../ui/dom.js';
import { appendGridSkeletons, hideScrollSentinel, removeGridSkeletons, renderErrorView, renderNoResults, showGridSkeletons, showScrollSentinel } from '../ui/feedback.js';
import { renderGenreFilters } from '../ui/genre-filters.js';
import { setActiveGenre, setActiveNav, setViewHeader, showView } from '../ui/views.js';

const catalogState = {
  page: 1,
  genre: '',
  title: 'Catálogo',
  subtitle: 'Explora el catálogo completo de anime',
  isLoadingMore: false,
  hasMorePages: true,
};

let infiniteObserver = null;

function updateCatalogHeader() {
  if (catalogState.genre) {
    const label =
      catalogState.genre.charAt(0).toUpperCase() + catalogState.genre.slice(1);
    setViewHeader(
      `Género: ${label}`,
      'Explorando el catálogo filtrado por género'
    );
    return;
  }

  setViewHeader(catalogState.title, catalogState.subtitle);
}

/**
 * Carga (o recarga) el catálogo con la página y el género actuales.
 * @param {{ reset?: boolean }} options
 */
export async function loadCatalog({ reset = true } = {}) {
  state.viewMode = 'catalog';
  showView('search');
  updateCatalogHeader();

  if (reset) {
    catalogState.page = 1;
    catalogState.hasMorePages = true;
    showGridSkeletons();
  }

  try {
    const responseData = await animeApi.getCatalog({
      page: catalogState.page,
      genre: catalogState.genre,
    });

    if (reset) {
      dom.resultsGrid.innerHTML = '';
    }

    if (responseData.success && responseData.data?.results?.length > 0) {
      appendAnimeCards(responseData.data.results, 'AnimeAV1');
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
    console.error('Error al cargar catálogo:', err);
    if (reset) {
      renderErrorView();
    }
    hideScrollSentinel();
  }
}

async function loadMoreCatalog() {
  if (catalogState.isLoadingMore || !catalogState.hasMorePages) return;

  catalogState.isLoadingMore = true;
  catalogState.page += 1;
  appendGridSkeletons(4);

  try {
    const responseData = await animeApi.getCatalog({
      page: catalogState.page,
      genre: catalogState.genre,
    });

    removeGridSkeletons();

    if (responseData.success && responseData.data?.results?.length > 0) {
      appendAnimeCards(responseData.data.results, 'AnimeAV1');
      catalogState.hasMorePages = responseData.data.hasMore;
    } else {
      catalogState.hasMorePages = false;
    }

    if (!catalogState.hasMorePages) {
      hideScrollSentinel();
    }
  } catch (err) {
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

function handleGenreSelect(genre) {
  // "Todos" equivale a no filtrar: se envía el catálogo sin parámetro de género.
  catalogState.genre = genre === GENERES.ALL ? '' : genre;
  setActiveGenre(genre);
  loadCatalog({ reset: true });
}

function applyCatalogPreset({ title, subtitle, navId }) {
  catalogState.genre = '';
  catalogState.title = title;
  catalogState.subtitle = subtitle;
  setActiveNav(navId);
  setActiveGenre(GENERES.ALL);
  loadCatalog({ reset: true });
}

export function showCatalogHome() {
  applyCatalogPreset({
    title: 'Catálogo',
    subtitle: 'Explora el catálogo completo de anime',
    navId: 'home',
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
  renderGenreFilters(handleGenreSelect);
  setActiveGenre(GENERES.ALL);
  setupInfiniteScroll();
  loadCatalog({ reset: true });
}
