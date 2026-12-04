/* ==========================================================================
   Estados visuales: skeletons, resultados vacíos, errores y loader
   ========================================================================== */

import { dom } from './dom.js';

export function showGridSkeletons(count = 12) {
  dom.resultsGrid.setAttribute('aria-busy', 'true');
  dom.resultsGrid.innerHTML = '';
  appendGridSkeletons(count);
}

export function appendGridSkeletons(count = 4) {
  dom.resultsGrid.setAttribute('aria-busy', 'true');

  for (let i = 0; i < count; i++) {
    const skeleton = document.createElement('div');
    skeleton.className = 'skeleton-card';
    skeleton.setAttribute('aria-hidden', 'true');
    dom.resultsGrid.appendChild(skeleton);
  }
}

export function removeGridSkeletons() {
  dom.resultsGrid.querySelectorAll('.skeleton-card').forEach((skeleton) => {
    skeleton.remove();
  });

  if (!dom.resultsGrid.querySelector('.skeleton-card')) {
    dom.resultsGrid.setAttribute('aria-busy', 'false');
  }
}

export function renderNoResults() {
  dom.resultsGrid.setAttribute('aria-busy', 'false');
  dom.resultsGrid.innerHTML = `
    <div class="results-empty" style="grid-column: 1 / -1; text-align: center; padding: 48px; color: var(--text-muted);">
      <i class="fa-solid fa-face-frown" style="font-size: 48px; margin-bottom: 16px; color: var(--accent-purple);" aria-hidden="true"></i>
      <h3>No se encontraron resultados</h3>
      <p>Intenta con otros términos de búsqueda.</p>
    </div>
  `;
}

/**
 * Muestra el estado de error del catálogo o la búsqueda.
 * @param {(() => void) | null} [onRetry]
 */
export function renderErrorView(onRetry = null) {
  dom.resultsGrid.setAttribute('aria-busy', 'false');
  dom.resultsGrid.innerHTML = `
    <div class="results-empty" style="grid-column: 1 / -1; text-align: center; padding: 48px; color: var(--text-muted);">
      <i class="fa-solid fa-triangle-exclamation" style="font-size: 48px; margin-bottom: 16px; color: #ff3838;" aria-hidden="true"></i>
      <h3>Error al consultar la API</h3>
      <p>El servidor puede estar offline o los proveedores están bloqueando la petición.</p>
      <button class="retry-btn" type="button"><i class="fa-solid fa-rotate-right" aria-hidden="true"></i> Reintentar</button>
    </div>
  `;

  const retryButton = dom.resultsGrid.querySelector('.retry-btn');
  if (retryButton) {
    if (typeof onRetry === 'function') {
      retryButton.addEventListener('click', onRetry);
    } else {
      retryButton.remove();
    }
  }
}

export function showScrollSentinel() {
  dom.scrollSentinel.classList.add('visible');
}

export function hideScrollSentinel() {
  dom.scrollSentinel.classList.remove('visible');
}

export function showVideoLoader(html) {
  dom.videoLoader.innerHTML = html;
  dom.videoLoader.style.opacity = '1';
  dom.videoLoader.style.pointerEvents = 'all';
}

export function hideVideoLoader() {
  dom.videoLoader.style.opacity = '0';
  dom.videoLoader.style.pointerEvents = 'none';
}
