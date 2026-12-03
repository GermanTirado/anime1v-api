/* ==========================================================================
   Búsqueda unificada de anime
   ========================================================================== */

import { animeApi } from '../api.js';
import { getProviderLabel } from '../providers.js';
import { state } from '../state.js';
import { appendAnimeCards } from '../ui/cards.js';
import { dom } from '../ui/dom.js';
import { hideScrollSentinel, renderErrorView, renderNoResults, showGridSkeletons } from '../ui/feedback.js';
import { setViewHeader, showView } from '../ui/views.js';

/**
 * Busca en todos los proveedores a través del backend.
 * @param {string} query
 */
export async function performSearch(query = '') {
  const q = query.trim();
  if (!q) return;

  state.viewMode = 'search';
  showView('search');

  const providerId = dom.searchProvider.value;
  setViewHeader(
    `Buscando "${q}"`,
    providerId
      ? `Consultando ${getProviderLabel(providerId)}...`
      : 'Consultando todos los proveedores simultáneamente...'
  );
  showGridSkeletons();
  hideScrollSentinel();

  try {
    const responseData = await animeApi.search(q, providerId);

    if (responseData.success && responseData.data?.results?.length > 0) {
      const providerLabel =
        responseData.providerLabel || (providerId ? getProviderLabel(providerId) : 'Multi');
      setViewHeader(
        `Buscando "${q}"`,
        `${responseData.data.count} resultados encontrados (vía ${providerLabel})`
      );
      dom.resultsGrid.innerHTML = '';
      appendAnimeCards(responseData.data.results, providerLabel);
    } else {
      renderNoResults();
    }
  } catch (err) {
    console.error('Error al realizar búsqueda:', err);
    renderErrorView();
  }
}
