/* ==========================================================================
   Cliente HTTP de la API de anime
   ========================================================================== */

import { API_BASE, BFF_BASE } from './config.js';

const REQUEST_TIMEOUT_MS = 20000;

const defaultHeaders = {
  'Content-Type': 'application/json'
};

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function readCookie(name) {
  if (typeof document === 'undefined') return '';

  const prefix = `${name}=`;
  const entry = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  return entry ? decodeURIComponent(entry.slice(prefix.length)) : '';
}

function authHeaders(method) {
  if (SAFE_METHODS.has(method)) return {};

  const token = readCookie('cypher_csrf');
  return token ? { 'x-csrf-token': token } : {};
}

/**
 * Error tipado que permite a la UI distinguir rate limit, timeouts,
 * errores del proveedor y fallos de red.
 */
export class ApiRequestError extends Error {
  constructor(message, { status = 0, code = '', path = '' } = {}) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.path = path;
  }
}

async function parseBody(response) {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch (_error) {
    return { message: text.slice(0, 200) };
  }
}

async function request(path, { method = 'GET', body, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;

  try {
    response = await fetch(path, {
      method,
      headers: { ...defaultHeaders, ...authHeaders(method) },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      signal: controller.signal
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new ApiRequestError(
        'La petición tardó demasiado. El proveedor no respondió a tiempo.',
        { code: 'timeout', path }
      );
    }

    throw new ApiRequestError(
      'No se pudo conectar con el backend. Revisa tu conexión o inténtalo de nuevo.',
      { code: 'network', path }
    );
  } finally {
    clearTimeout(timer);
  }

  const payload = await parseBody(response);

  if (!response.ok || payload?.success === false) {
    const status = response.status;
    const normalizedMessage = String(payload?.message || '').toLowerCase();
    const code =
      payload?.code ||
      (status === 429 || normalizedMessage.includes('limite de requests')
        ? 'rate-limit'
        : '');

    throw new ApiRequestError(
      payload?.message || `La API respondió con el estado ${status}.`,
      { status, code, path }
    );
  }

  return payload;
}

function buildCatalogUrl({ page = 1, genre = '', provider = '' } = {}) {
  let url = `${API_BASE}/catalog?page=${encodeURIComponent(page)}`;
  if (genre) {
    url += `&genre=${encodeURIComponent(genre)}`;
  }
  if (provider) {
    url += `&provider=${encodeURIComponent(provider)}`;
  }
  return url;
}

function buildTrendingUrl({ page = 1, provider = '' } = {}) {
  let url = `${API_BASE}/trending?page=${encodeURIComponent(page)}`;
  if (provider) {
    url += `&provider=${encodeURIComponent(provider)}`;
  }
  return url;
}

export const animeApi = {
  getProviders() {
    return request(`${API_BASE}/providers`, { timeoutMs: 8000 });
  },

  getCatalog(options) {
    return request(buildCatalogUrl(options));
  },

  getTrending(options) {
    return request(buildTrendingUrl(options));
  },

  search(query, provider = '') {
    let url = `${API_BASE}/search?q=${encodeURIComponent(query)}`;
    if (provider) {
      url += `&domain=${encodeURIComponent(provider)}`;
    }
    return request(url);
  },

  getInfo(animeUrl) {
    return request(`${API_BASE}/info?url=${encodeURIComponent(animeUrl)}`);
  },

  getEpisode(episodeUrl) {
    return request(`${API_BASE}/episode?url=${encodeURIComponent(episodeUrl)}`);
  },

  resolve(urls) {
    return request(
      `${API_BASE}/resolve?urls=${encodeURIComponent(JSON.stringify(urls))}`
    );
  },

  resolveOne(embedUrl) {
    return request(`${API_BASE}/resolve?url=${encodeURIComponent(embedUrl)}`);
  },

  imageUrl(remoteUrl) {
    if (!remoteUrl) return '';
    return `${BFF_BASE}/image-proxy?url=${encodeURIComponent(remoteUrl)}`;
  }
};
