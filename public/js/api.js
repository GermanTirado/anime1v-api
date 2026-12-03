/* ==========================================================================
   Cliente HTTP de la API de anime
   ========================================================================== */

import { API_BASE, API_KEY } from './config.js';

const defaultHeaders = {
  'Content-Type': 'application/json',
  'x-api-key': API_KEY,
};

async function request(path) {
  const response = await fetch(path, { headers: defaultHeaders });
  return response.json();
}

function buildCatalogUrl({ page = 1, genre = '' } = {}) {
  let url = `${API_BASE}/catalog?page=${encodeURIComponent(page)}`;
  if (genre) {
    url += `&genre=${encodeURIComponent(genre)}`;
  }
  return url;
}

export const animeApi = {
  getCatalog(options) {
    return request(buildCatalogUrl(options));
  },

  search(query) {
    return request(`${API_BASE}/search?q=${encodeURIComponent(query)}`);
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
    return `${API_BASE}/image-proxy?url=${encodeURIComponent(remoteUrl)}&apiKey=${API_KEY}`;
  },
};
