/* ==========================================================================
   Render de tarjetas de anime
   ========================================================================== */

import { animeApi } from '../api.js';
import { navigate, routes } from '../navigation.js';
import { escapeHtml } from '../utils/html.js';
import { dom } from './dom.js';

/**
 * Añade tarjetas al grid indicado (catálogo, búsqueda o favoritos).
 * @param {Array<object>} results
 * @param {string} providerLabel
 * @param {{ container?: HTMLElement, onRemove?: ((anime: object) => void) | null }} [options]
 */
export function appendAnimeCards(results, providerLabel = '', options = {}) {
  const container = options.container || dom.resultsGrid;
  const onRemove = options.onRemove || null;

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

    if (onRemove) {
      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.className = 'card-remove';
      removeButton.title = 'Quitar de Mi lista';
      removeButton.setAttribute('aria-label', 'Quitar de Mi lista');
      removeButton.innerHTML = '<i class="fa-solid fa-xmark"></i>';
      removeButton.addEventListener('click', (event) => {
        event.stopPropagation();
        onRemove(anime);
      });

      card.querySelector('.card-image-wrapper').appendChild(removeButton);
    }

    card.addEventListener('click', () => {
      navigate(routes.anime(anime.url));
    });

    container.appendChild(card);
  });
}
