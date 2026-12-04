/* ==========================================================================
   Filas horizontales del modo TV (carruseles 10-foot)
   ========================================================================== */

import { animeApi } from '../js/api.js';
import { navigate, routes } from '../js/navigation.js';
import { appendAnimeCards } from '../js/ui/cards.js';
import { escapeHtml } from '../js/utils/html.js';

function getProgressPercent(entry) {
  const duration = Number(entry && entry.duration) || 0;
  const current = Number(entry && entry.currentTime) || 0;

  if (duration <= 0) return 0;
  return Math.min(100, Math.max(0, (current / duration) * 100));
}

/**
 * Crea la estructura de una fila: encabezado + pista horizontal.
 * @param {string} title
 * @param {string} [meta]
 * @returns {{ section: HTMLElement, track: HTMLElement }}
 */
export function createTvRow(title, meta) {
  const section = document.createElement('section');
  section.className = 'tv-row';

  const heading = document.createElement('div');
  heading.className = 'tv-row-heading';
  heading.innerHTML =
    '<h3>' +
    escapeHtml(title) +
    '</h3><span>' +
    escapeHtml(meta || '') +
    '</span>';

  const track = document.createElement('div');
  track.className = 'tv-row-track';

  section.appendChild(heading);
  section.appendChild(track);

  return { section: section, track: track };
}

/**
 * Pinta la fila "Continuar viendo" a partir de las entradas de la biblioteca.
 * @param {HTMLElement} host
 * @param {Array<object>} entries
 * @returns {boolean} true si la fila se añadió
 */
export function renderContinueRow(host, entries) {
  if (!entries || entries.length === 0) return false;

  const row = createTvRow('Continuar viendo', entries.length + ' en curso');

  entries.forEach(function (entry) {
    const title = entry.animeTitle || 'Episodio ' + entry.episodeNumber;
    const imageUrl = entry.image ? animeApi.imageUrl(entry.image) : '';
    const percent = getProgressPercent(entry);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tv-continue-card';
    button.setAttribute(
      'aria-label',
      'Continuar ' +
        title +
        ', episodio ' +
        (entry.episodeNumber || '?') +
        ' en ' +
        (entry.variant || 'SUB')
    );
    button.innerHTML =
      '<span class="tv-continue-poster">' +
      (imageUrl
        ? '<img src="' +
          escapeHtml(imageUrl) +
          '" alt="" loading="lazy">'
        : '<i class="fa-solid fa-film" aria-hidden="true"></i>') +
      '</span>' +
      '<span class="tv-continue-body">' +
      '<span class="tv-continue-eyebrow">Ep ' +
      escapeHtml(String(entry.episodeNumber || '?')) +
      ' · ' +
      escapeHtml(entry.variant || 'SUB') +
      '</span>' +
      '<span class="tv-continue-title">' +
      escapeHtml(title) +
      '</span>' +
      '<span class="tv-continue-progress" aria-hidden="true">' +
      '<span style="width:' +
      percent.toFixed(1) +
      '%"></span>' +
      '</span>' +
      '</span>';

    button.addEventListener('click', function () {
      navigate(
        routes.episode(entry.episodeUrl, {
          number: entry.episodeNumber,
          animeUrl: entry.animeUrl || '',
          variant: entry.variant
        })
      );
    });

    row.track.appendChild(button);
  });

  host.appendChild(row.section);
  return true;
}

/**
 * Pinta una fila de tarjetas reutilizando el render del catálogo.
 * @param {HTMLElement} host
 * @param {string} title
 * @param {Array<object>} results
 * @param {string} providerLabel
 * @param {string} [meta]
 * @returns {boolean} true si la fila se añadió
 */
export function renderAnimeRow(host, title, results, providerLabel, meta) {
  if (!results || results.length === 0) return false;

  const row = createTvRow(title, meta || results.length + ' títulos');
  appendAnimeCards(results, providerLabel || '', {
    container: row.track
  });
  host.appendChild(row.section);
  return true;
}
