/* ==========================================================================
   Filtros de género
   ========================================================================== */

import { dom } from './dom.js';
import { GENERES } from '../config.js';

/**
 * Genera los chips de género y notifica la selección al módulo de catálogo.
 * @param {(genre: string) => void} onSelect
 */
export function renderGenreFilters(onSelect) {
  dom.genreFilters.innerHTML = '';

  Object.values(GENERES).forEach((genre) => {
    const filterBtn = document.createElement('button');
    filterBtn.className = 'genre-chip';
    filterBtn.textContent = genre;
    filterBtn.dataset.genre = genre;

    filterBtn.addEventListener('click', () => {
      onSelect(genre);
    });

    dom.genreFilters.appendChild(filterBtn);
  });
}
