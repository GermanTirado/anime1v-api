/* ==========================================================================
   Filtros de género
   ========================================================================== */

import { GENRES } from '../config.js';
import { dom } from './dom.js';

/**
 * Genera los chips de género y notifica la selección al módulo de catálogo.
 * @param {(genreSlug: string) => void} onSelect
 */
export function renderGenreFilters(onSelect) {
  dom.genreFilters.innerHTML = '';

  GENRES.forEach(({ label, slug }) => {
    const filterBtn = document.createElement('button');
    filterBtn.className = 'genre-chip';
    filterBtn.textContent = label;
    filterBtn.dataset.genre = slug;
    filterBtn.type = 'button';
    filterBtn.setAttribute('aria-pressed', 'false');

    filterBtn.addEventListener('click', () => {
      onSelect(slug);
    });

    dom.genreFilters.appendChild(filterBtn);
  });
}
