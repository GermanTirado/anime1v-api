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
    element.classList.toggle('active', id === navId);
  });
}

/**
 * Marca como activo el chip cuyo data-genre coincide con el valor recibido.
 * Es null-safe: no asume que el chip exista.
 * @param {string} genre
 */
export function setActiveGenre(genre) {
  dom.genreFilters.querySelectorAll('.genre-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.genre === genre);
  });
}

export function setGenreFiltersVisible(visible) {
  dom.genreFilters.style.display = visible ? 'flex' : 'none';
}
