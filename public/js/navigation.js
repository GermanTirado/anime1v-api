/* ==========================================================================
   Rutas hash de la SPA y utilidades de navegación
   ========================================================================== */

const VARIANTS = ['SUB', 'DUB'];

export function normalizeVariant(value) {
  const variant = String(value || '').toUpperCase();
  return VARIANTS.includes(variant) ? variant : null;
}

export function homeHash({ genre = '', provider = '' } = {}) {
  const params = new URLSearchParams();
  if (genre) params.set('genre', genre);
  if (provider) params.set('provider', provider);

  const queryString = params.toString();
  return `#/${queryString ? `?${queryString}` : ''}`;
}

export function trendingHash() {
  return '#/tendencias';
}

export function downloadsHash() {
  return '#/descargas';
}

export function libraryHash() {
  return '#/biblioteca';
}

export function searchHash(query, provider = '') {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (provider) params.set('provider', provider);

  const queryString = params.toString();
  return `#/buscar${queryString ? `?${queryString}` : ''}`;
}

export function animeHash(animeUrl) {
  return `#/anime/${encodeURIComponent(animeUrl)}`;
}

export function episodeHash(
  episodeUrl,
  { number = '', animeUrl = '', variant = '' } = {}
) {
  const params = new URLSearchParams();
  if (number !== undefined && number !== null && number !== '') {
    params.set('ep', String(number));
  }
  if (animeUrl) {
    params.set('anime', animeUrl);
  }

  const normalizedVariant = normalizeVariant(variant);
  if (normalizedVariant) {
    params.set('variant', normalizedVariant);
  }

  const queryString = params.toString();
  return `#/ver/${encodeURIComponent(episodeUrl)}${queryString ? `?${queryString}` : ''}`;
}

export const routes = {
  home: homeHash,
  trending: trendingHash,
  downloads: downloadsHash,
  library: libraryHash,
  search: searchHash,
  anime: animeHash,
  episode: episodeHash,
};

export function navigate(hash) {
  if (!hash || window.location.hash === hash) return;
  window.location.hash = hash;
}

export function replaceHash(hash) {
  if (!hash || window.location.hash === hash) return;

  window.history.replaceState(null, '', hash);
  window.dispatchEvent(
    new CustomEvent('spa:replace', { detail: String(hash) || '#/' })
  );
}

function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch (_error) {
    return segment;
  }
}

/**
 * Convierte el hash actual en una ruta tipada.
 * @param {string} [hash]
 * @returns {{ name: string, [key: string]: string }}
 */
export function parseHash(hash = window.location.hash) {
  const clean = String(hash || '').replace(/^#/, '') || '/';
  const [pathPart, queryString = ''] = clean.split('?');
  const params = new URLSearchParams(queryString);
  const segments = pathPart.split('/').filter(Boolean).map(decodeSegment);
  const [section, value] = segments;

  if (!section) {
    return {
      name: 'home',
      genre: params.get('genre') || '',
      provider: params.get('provider') || '',
    };
  }

  if (section === 'tendencias') {
    return { name: 'trending' };
  }

  if (section === 'descargas') {
    return { name: 'downloads' };
  }

  if (section === 'biblioteca' || section === 'mi-lista') {
    return { name: 'library' };
  }

  if (section === 'buscar') {
    return {
      name: 'search',
      q: params.get('q') || '',
      provider: params.get('provider') || '',
    };
  }

  if (section === 'anime' && value) {
    return { name: 'anime', url: value };
  }

  if (section === 'ver' && value) {
    return {
      name: 'episode',
      url: value,
      number: params.get('ep') || '',
      animeUrl: params.get('anime') || '',
      variant: normalizeVariant(params.get('variant')),
    };
  }

  return { name: 'unknown' };
}
