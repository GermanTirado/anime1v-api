/* ==========================================================================
   Render de tarjetas de anime
   ========================================================================== */

import { animeApi } from '../api.js';
import { navigate, routes } from '../navigation.js';
import { escapeHtml } from '../utils/html.js';
import { dom } from './dom.js';

/**
 * Añade tarjetas al grid de resultados (catálogo o búsqueda).
 * @param {Array<object>} results
 * @param {string} providerLabel
 */
export function appendAnimeCards(results, providerLabel = '') {
  results.forEach((anime) => {
    const card = document.createElement('div');
    card.className = 'anime-card';
    card.setAttribute('data-url', anime.url);

    const imageUrl = animeApi.imageUrl(anime.image);
    const title = escapeHtml(anime.title);

    const imgTag = imageUrl
      ? `<img src="${escapeHtml(imageUrl)}" class="card-image" alt="${title}" loading="lazy">`
      : `<div class="card-image" style="background:var(--bg-tertiary);display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:13px;text-align:center;padding:12px;">${title}</div>`;

    card.innerHTML = `
      <div class="card-image-wrapper">
        ${imgTag}
        <span class="card-badge">${escapeHtml(anime.provider || providerLabel)}</span>
      </div>
      <div class="card-content">
        <h4 class="card-title">${title}</h4>
        <div class="card-meta">
          <span>${escapeHtml(anime.type || 'Serie')}</span>
          <span>${escapeHtml(anime.year || '')}</span>
        </div>
      </div>
    `;

    card.addEventListener('click', () => {
      navigate(routes.anime(anime.url));
    });

    dom.resultsGrid.appendChild(card);
  });
}
