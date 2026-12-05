/* ==========================================================================
   Navegación y estado visual de las vistas
   ========================================================================== */

import { dom } from './dom.js';
import { state } from '../state.js';
import { stopVideoPlayer } from '../media/player.js';

const VIEW_NAMES = ['search', 'detail', 'player', 'library'];

/**
 * Cambia la vista activa de la SPA y detiene el reproductor al salir de él.
 * @param {'search' | 'detail' | 'player' | 'library'} viewName
 */
export function showView(viewName) {
  if (viewName !== 'player') {
    stopVideoPlayer();
  }

  VIEW_NAMES.forEach((name) => {
    dom.views[name].classList.toggle('active', name === viewName);
  });

  // El home TV y la cuadrícula normal comparten #search-view. Cualquier
  // cambio de vista desactiva el home; showTvHome lo vuelve a activar si toca.
  if (dom.views.search) {
    dom.views.search.classList.remove('tv-home-active');
  }

  // Los filtros de género solo aplican al catálogo, no a los resultados de búsqueda.
  setGenreFiltersVisible(viewName === 'search' && state.viewMode === 'catalog');
}

export function setViewHeader(title, subtitle) {
  dom.viewTitle.textContent = title;
  dom.viewSubtitle.textContent = subtitle;
}

/**
 * Marca el elemento de navegación activo.
 * @param {'home' | 'popular'} navId
 */
export function setActiveNav(navId) {
  Object.entries(dom.nav).forEach(([id, element]) => {
    const active = id === navId;
    element.classList.toggle('active', active);
    if (active) {
      element.setAttribute('aria-current', 'page');
    } else {
      element.removeAttribute('aria-current');
    }
  });
}

/**
 * Marca como activo el chip cuyo data-genre coincide con el valor recibido.
 * Es null-safe: no asume que el chip exista.
 * @param {string} genre
 */
export function setActiveGenre(genre) {
  dom.genreFilters.querySelectorAll('.genre-chip').forEach((chip) => {
    const active = chip.dataset.genre === genre;
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-pressed', String(active));
  });
}

export function setGenreFiltersVisible(visible) {
  dom.genreFilters.style.display = visible ? 'flex' : 'none';
}
