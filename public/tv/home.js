/* ==========================================================================
   Home del modo TV: filas horizontales al estilo 10-foot
   ========================================================================== */

import { animeApi } from '../js/api.js';
import { DEFAULT_PROVIDER_ID, getGenreLabel } from '../js/config.js';
import { getContinueWatching, getFavorites } from '../js/features/library.js';
import { getProviderLabel } from '../js/providers.js';
import { state } from '../js/state.js';
import { dom } from '../js/ui/dom.js';
import { hideScrollSentinel } from '../js/ui/feedback.js';
import {
  setActiveGenre,
  setActiveNav,
  setViewHeader,
  showView
} from '../js/ui/views.js';
import { refreshFocus } from './focus.js';
import { renderAnimeRow, renderContinueRow } from './rows.js';

const CACHE_TTL_MS = 60 * 1000;

let requestId = 0;
let cache = {
  key: '',
  at: 0,
  data: null
};

function getProviderId() {
  if (dom.catalogProvider && dom.catalogProvider.value) {
    return dom.catalogProvider.value;
  }
  return DEFAULT_PROVIDER_ID;
}

function settle(promise) {
  return promise.then(
    function (value) {
      return { ok: true, value: value };
    },
    function (error) {
      return { ok: false, error: error };
    }
  );
}

function getResults(response) {
  if (
    response &&
    response.success &&
    response.data &&
    Array.isArray(response.data.results)
  ) {
    return response.data.results;
  }
  return [];
}

function renderTvHome(data) {
  if (!dom.tvHome) return;

  const host = dom.tvHome;
  host.innerHTML = '';

  const providerLabel = data.providerLabel || getProviderLabel(data.providerId);
  let rows = 0;

  if (renderContinueRow(host, data.continueWatching)) rows += 1;

  if (
    renderAnimeRow(
      host,
      'Tendencias',
      data.trendingResults,
      data.trendingLabel || providerLabel,
      'Lo más popular ahora'
    )
  ) {
    rows += 1;
  }

  if (
    renderAnimeRow(
      host,
      data.genre ? 'Género: ' + getGenreLabel(data.genre) : 'Catálogo',
      data.catalogResults,
      data.catalogLabel || providerLabel,
      'Explora el catálogo'
    )
  ) {
    rows += 1;
  }

  if (
    renderAnimeRow(
      host,
      'Mi lista',
      data.favorites,
      '',
      'Tus favoritos guardados'
    )
  ) {
    rows += 1;
  }

  if (rows === 0) {
    host.innerHTML =
      '<div class="tv-empty">' +
      '<i class="fa-solid fa-tv" aria-hidden="true"></i>' +
      '<h3>Sin contenido disponible</h3>' +
      '<p>No se pudo cargar el inicio. Revisa la conexión e inténtalo de nuevo.</p>' +
      '<button type="button" class="tv-retry">Reintentar</button>' +
      '</div>';

    const retry = host.querySelector('.tv-retry');
    if (retry) {
      retry.addEventListener('click', function () {
        showTvHome({ genre: data.genre, provider: data.providerId, force: true });
      });
    }
  }

  // El foco inicial del home va a la primera tarjeta, no al buscador: evita
  // que el teclado en pantalla de la TV se abra al encender la app.
  const firstCard = host.querySelector(
    '.tv-continue-card, .anime-card, .tv-retry'
  );
  if (firstCard) {
    firstCard.setAttribute('data-tv-default', '');
  }
}

function renderTvSkeleton() {
  if (!dom.tvHome) return;

  let skeletons = '';
  for (let index = 0; index < 6; index += 1) {
    skeletons += '<div class="tv-skeleton" aria-hidden="true"></div>';
  }

  dom.tvHome.innerHTML =
    '<section class="tv-row">' +
    '<div class="tv-row-heading"><h3>Cargando inicio...</h3><span></span></div>' +
    '<div class="tv-row-track">' +
    skeletons +
    '</div>' +
    '</section>';
}

/**
 * Muestra el home del modo TV con filas de continuar viendo, tendencias,
 * catálogo y favoritos. Reutiliza el BFF y las tarjetas existentes.
 * @param {{ genre?: string, provider?: string, force?: boolean }} [options]
 */
export async function showTvHome(options = {}) {
  if (!dom.tvHome) return;

  const genre = options.genre || '';
  const explicitProvider = options.provider || '';
  const token = ++requestId;

  state.viewMode = 'catalog';
  showView('search');

  if (dom.views.search) {
    dom.views.search.classList.add('tv-home-active');
  }

  setActiveNav('home');
  setActiveGenre(genre);
  hideScrollSentinel();

  if (explicitProvider && dom.catalogProvider) {
    dom.catalogProvider.value = explicitProvider;
  }

  const providerId = explicitProvider || getProviderId();

  setViewHeader(
    genre ? 'Género: ' + getGenreLabel(genre) : 'Inicio',
    'Navega con el control remoto y pulsa OK para elegir'
  );

  const cacheKey = providerId + '|' + genre;
  const now = Date.now();
  const cached =
    cache.key === cacheKey && now - cache.at < CACHE_TTL_MS
      ? cache.data
      : null;

  if (cached && !options.force) {
    renderTvHome({
      continueWatching: getContinueWatching(),
      favorites: getFavorites(),
      trendingResults: cached.trendingResults,
      catalogResults: cached.catalogResults,
      trendingLabel: cached.trendingLabel,
      catalogLabel: cached.catalogLabel,
      providerLabel: cached.providerLabel,
      providerId: providerId,
      genre: genre
    });
    refreshFocus();
    return;
  }

  renderTvSkeleton();

  const responses = await Promise.all([
    settle(animeApi.getTrending({ page: 1, provider: providerId })),
    settle(animeApi.getCatalog({ page: 1, genre: genre, provider: providerId }))
  ]);

  if (token !== requestId) return;

  const trending = responses[0].ok ? responses[0].value : null;
  const catalog = responses[1].ok ? responses[1].value : null;

  const data = {
    continueWatching: getContinueWatching(),
    favorites: getFavorites(),
    trendingResults: getResults(trending),
    catalogResults: getResults(catalog),
    trendingLabel: trending && trending.providerLabel,
    catalogLabel: catalog && catalog.providerLabel,
    providerLabel:
      (trending && trending.providerLabel) ||
      (catalog && catalog.providerLabel) ||
      '',
    providerId: providerId,
    genre: genre
  };

  cache = {
    key: cacheKey,
    at: Date.now(),
    data: data
  };

  renderTvHome(data);
  refreshFocus();
}

/**
 * Reservado para inicializaciones específicas del home TV (por ejemplo,
 * sincronización de biblioteca en una fase posterior).
 */
export function initTvHome() {
  // Sin suscripciones por ahora.
}
