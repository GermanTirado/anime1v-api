/* ==========================================================================
   Router de la SPA: sincroniza el hash con las vistas
   ========================================================================== */

import { loadAnimeDetail } from './features/detail.js';
import { cancelAutoNext, playEpisode } from './features/episode.js';
import { showLibrary } from './features/library.js';
import { performSearch } from './features/search.js';
import { showCatalogHome, showCatalogTrending } from './features/catalog.js';
import { showTvHome } from '../tv/home.js';
import { isTvMode } from '../tv/mode.js';
import { navigate, parseHash, replaceHash, routes } from './navigation.js';
import { state } from './state.js';
import { dom } from './ui/dom.js';
import { hideScrollSentinel } from './ui/feedback.js';
import { setActiveGenre, setActiveNav, setViewHeader, showView } from './ui/views.js';

const routeHistory = [];
let routeIndex = -1;

/**
 * Mantiene una pila de rutas para saber si el botón "Volver" puede usar
 * el historial del navegador sin salir de la SPA.
 * @param {string} hash
 */
function trackRoute(hash) {
  const current = hash || '#/';

  if (routeIndex === -1) {
    routeHistory.push(current);
    routeIndex = 0;
    return;
  }

  if (routeHistory[routeIndex] === current) return;

  if (routeIndex > 0 && routeHistory[routeIndex - 1] === current) {
    routeIndex -= 1;
    return;
  }

  if (
    routeIndex < routeHistory.length - 1 &&
    routeHistory[routeIndex + 1] === current
  ) {
    routeIndex += 1;
    return;
  }

  routeHistory.splice(routeIndex + 1);
  routeHistory.push(current);
  routeIndex += 1;
}

/**
 * Vuelve a la ruta anterior si existe; si no, navega al hash de respaldo.
 * @param {string} [fallbackHash]
 */
export function goBack(fallbackHash = routes.home()) {
  if (routeIndex > 0) {
    window.history.back();
    return;
  }

  navigate(fallbackHash);
}

function showDownloadsPlaceholder() {
  state.viewMode = 'search';
  showView('search');
  setActiveNav('downloads');
  setActiveGenre('');
  setViewHeader(
    'Descargas',
    'El centro de descargas estará disponible en la fase 3.4'
  );
  hideScrollSentinel();
  dom.resultsGrid.innerHTML = `
    <div style="grid-column: 1 / -1; text-align: center; padding: 56px 24px; color: var(--text-muted);">
      <i class="fa-solid fa-download" style="font-size: 48px; margin-bottom: 18px; color: var(--accent-indigo);"></i>
      <h3 style="color: var(--text-main); margin-bottom: 8px;">Centro de descargas</h3>
      <p>Esta ruta ya está reservada. La descarga individual y por lote llega en el bloque 3.4.</p>
      <p style="margin-top: 12px;">Mientras tanto puedes explorar el catálogo desde <strong>Inicio</strong>.</p>
    </div>
  `;
}

async function handleRoute() {
  const route = parseHash();

  trackRoute(window.location.hash);
  cancelAutoNext();
  window.scrollTo({ top: 0, behavior: 'auto' });

  switch (route.name) {
    case 'home':
      if (isTvMode()) {
        await showTvHome({
          genre: route.genre || '',
          provider: route.provider || '',
        });
        return;
      }

      showCatalogHome({
        genre: route.genre || '',
        provider: route.provider || '',
      });
      return;

    case 'trending':
      showCatalogTrending();
      return;

    case 'search':
      if (!route.q) {
        replaceHash(routes.home());
        showCatalogHome();
        return;
      }

      setActiveNav(null);
      dom.searchInput.value = route.q;
      dom.searchProvider.value = route.provider || '';
      await performSearch(route.q);
      return;

    case 'anime':
      setActiveNav(null);
      await loadAnimeDetail(route.url);
      return;

    case 'episode':
      setActiveNav(null);
      // Muestra el reproductor de inmediato para evitar un flash del catálogo
      // mientras se recuperan los datos del anime para los controles.
      showView('player');
      if (route.animeUrl) {
        await loadAnimeDetail(route.animeUrl, { show: false });
      } else {
        state.currentAnimeData = null;
        state.currentAnimeUrl = null;
      }

      await playEpisode(route.url, route.number || '?', {
        variant: route.variant,
      });
      return;

    case 'downloads':
      showDownloadsPlaceholder();
      return;

    case 'library':
      showLibrary();
      return;

    default:
      replaceHash(routes.home());
      showCatalogHome();
  }
}

export function initRouter() {
  window.addEventListener('hashchange', () => {
    handleRoute().catch((error) => {
      console.error('Error al procesar la ruta:', error);
    });
  });

  // Un replaceHash (por ejemplo al cambiar SUB/DUB) no crea historial,
  // pero sí debe actualizar la entrada actual de nuestra pila interna.
  window.addEventListener('spa:replace', (event) => {
    if (routeIndex >= 0) {
      routeHistory[routeIndex] = event.detail || '#/';
    }
  });

  if (!window.location.hash || window.location.hash === '#') {
    replaceHash(routes.home());
  }

  handleRoute().catch((error) => {
    console.error('Error al procesar la ruta inicial:', error);
  });
}

export { navigate, routes };
