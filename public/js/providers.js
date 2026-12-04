/* ==========================================================================
   Proveedores disponibles y sus capacidades
   ========================================================================== */

import { animeApi } from './api.js';
import { DEFAULT_PROVIDER_ID } from './config.js';

// Respaldo local si el endpoint /providers no está disponible.
const FALLBACK_PROVIDERS = [
  {
    id: 'jkanime',
    label: 'JKAnime',
    capabilities: { search: true, info: true, episodes: true, catalog: true, trending: true }
  },
  {
    id: 'animeav1',
    label: 'AnimeAV1',
    capabilities: { search: true, info: true, episodes: true, catalog: true }
  },
  {
    id: 'animeflv',
    label: 'AnimeFLV',
    capabilities: { search: true, info: true, episodes: true, catalog: true }
  },
  {
    id: 'tioanime',
    label: 'TioAnime',
    capabilities: { search: true, info: true, episodes: true, catalog: false }
  },
  {
    id: 'monoschinos',
    label: 'MonosChinos',
    capabilities: { search: true, info: true, episodes: true, catalog: false }
  },
  {
    id: 'hentaila',
    label: 'HentaiLA',
    capabilities: { search: true, info: true, episodes: true, catalog: false }
  }
];

let providers = FALLBACK_PROVIDERS;
let loadPromise = null;

/**
 * Obtiene la lista de proveedores desde la API. Si falla, usa el respaldo local.
 * @returns {Promise<Array<object>>}
 */
export function loadProviders() {
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const responseData = await animeApi.getProviders();
      const remoteProviders = responseData?.data?.providers;

      if (responseData?.success && Array.isArray(remoteProviders) && remoteProviders.length > 0) {
        providers = remoteProviders;
      }
    } catch (err) {
      console.warn('No se pudo cargar la lista de proveedores, usando respaldo local:', err);
    }

    return providers;
  })();

  return loadPromise;
}

export function getProviders() {
  return providers;
}

export function getCatalogProviders() {
  return providers.filter((provider) => provider.capabilities?.catalog);
}

export function getProviderLabel(providerId) {
  const provider = providers.find((item) => item.id === providerId);
  return provider ? provider.label : providerId || 'AnimeAV1';
}

export function getDefaultCatalogProviderId() {
  const catalogProviders = getCatalogProviders();
  const preferred = catalogProviders.find(
    (provider) => provider.id === DEFAULT_PROVIDER_ID
  );
  return preferred ? preferred.id : catalogProviders[0]?.id || DEFAULT_PROVIDER_ID;
}
