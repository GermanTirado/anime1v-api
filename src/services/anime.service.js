const { URL } = require("node:url");
const { ApiError } = require("../utils/api-error");
const animeav1Service = require("./animeav1.service");
const jkanimeService = require("./jkanime.service");
const animeflvService = require("./animeflv.service");
const hentailaService = require("./hentaila.service");
const tioanimeService = require("./tioanime.service");
const monoschinosService = require("./monoschinos.service");

const DEFAULT_ANIME_DOMAIN = process.env.DEFAULT_ANIME_DOMAIN || "animeav1.com";
const DEFAULT_PROVIDER_ID = process.env.DEFAULT_PROVIDER_ID || "jkanime";

const PROVIDERS = [
  {
    id: "animeav1",
    label: "AnimeAV1",
    domains: [DEFAULT_ANIME_DOMAIN, "animeav1.com", "www.animeav1.com"],
    service: animeav1Service
  },
  {
    id: "jkanime",
    label: "JKAnime",
    domains: ["jkanime.net", "www.jkanime.net"],
    service: jkanimeService
  },
  {
    id: "animeflv",
    label: "AnimeFLV",
    domains: ["animeflv.net", "www.animeflv.net", "www4.animeflv.net"],
    service: animeflvService
  },
  {
    id: "hentaila",
    label: "HentaiLA",
    domains: ["hentaila.com", "www.hentaila.com"],
    service: hentailaService
  },
  {
    id: "tioanime",
    label: "TioAnime",
    domains: ["tioanime.com", "www.tioanime.com"],
    service: tioanimeService
  },
  {
    id: "monoschinos",
    label: "MonosChinos",
    domains: ["monoschinos2.com", "www.monoschinos2.com"],
    service: monoschinosService
  },
];

function normalizeDomain(value) {
  if (!value || typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }

  try {
    if (trimmed.includes("://")) {
      return new URL(trimmed).hostname.toLowerCase();
    }
    return new URL(`https://${trimmed}`).hostname.toLowerCase();
  } catch (_error) {
    return trimmed.split("/")[0];
  }
}

function domainMatches(domain, candidate) {
  if (!domain || !candidate) {
    return false;
  }

  if (domain === candidate) {
    return true;
  }

  return domain.endsWith(`.${candidate}`);
}

function findProviderByDomain(domainCandidate) {
  const domain = normalizeDomain(domainCandidate);
  if (!domain) {
    return null;
  }

  return (
    PROVIDERS.find((provider) => provider.domains.some((candidate) => domainMatches(domain, candidate))) || null
  );
}

function findProviderById(providerId) {
  if (!providerId || typeof providerId !== "string") {
    return null;
  }

  const normalized = providerId.trim().toLowerCase();
  return PROVIDERS.find((provider) => provider.id === normalized) || null;
}

function findProviderForUrl(urlCandidate) {
  if (!urlCandidate || typeof urlCandidate !== "string") {
    return null;
  }

  try {
    const host = new URL(urlCandidate).hostname;
    return findProviderByDomain(host);
  } catch (_error) {
    return null;
  }
}

function resolveProvider(selector) {
  return findProviderById(selector) || findProviderByDomain(selector) || null;
}

function getDefaultProvider() {
  return findProviderById(DEFAULT_PROVIDER_ID) || PROVIDERS[0];
}

function listProviders() {
  return PROVIDERS.map((provider) => ({
    id: provider.id,
    label: provider.label,
    domains: [...new Set(provider.domains)],
    capabilities: {
      search: typeof provider.service.searchAnime === "function",
      info: typeof provider.service.getAnimeInfo === "function",
      episodes: typeof provider.service.getEpisodeLinks === "function",
      catalog: typeof provider.service.getCatalog === "function",
      trending: typeof provider.service.getTrending === "function"
    }
  }));
}

async function searchAnime(query, domainCandidate) {
  const forcedProvider = findProviderByDomain(domainCandidate) || findProviderById(domainCandidate);

  if (forcedProvider) {
    const result = await forcedProvider.service.searchAnime(query, forcedProvider.domains[0]);
    if (result && result.data && Array.isArray(result.data.results)) {
      result.data.results.forEach(item => {
        item.provider = forcedProvider.label;
        if (item.url) item.slug = item.url;
      });
    }
    return {
      ...result,
      source: result?.source || forcedProvider.id,
      provider: forcedProvider.id,
      providerLabel: forcedProvider.label
    };
  }

  // Búsqueda unificada en paralelo en todos los proveedores
  const searchPromises = PROVIDERS.map(async (provider) => {
    try {
      const result = await provider.service.searchAnime(query, provider.domains[0]);
      const results = result?.data?.results || [];
      results.forEach(item => {
        item.provider = provider.label;
        if (item.url) item.slug = item.url;
      });
      return {
        success: true,
        providerId: provider.id,
        providerLabel: provider.label,
        results,
        originalResult: result
      };
    } catch (error) {
      console.warn(`[SEARCH] Error en proveedor ${provider.id}:`, error.message);
      return {
        success: false,
        providerId: provider.id,
        error
      };
    }
  });

  const searchResults = await Promise.all(searchPromises);

  const allResults = [];
  const errors = [];
  let firstEmptyResult = null;

  for (const res of searchResults) {
    if (res.success) {
      if (res.results.length > 0) {
        allResults.push(...res.results);
      } else if (!firstEmptyResult) {
        firstEmptyResult = res.originalResult;
      }
    } else {
      errors.push(res.error);
    }
  }

  if (allResults.length > 0) {
    return {
      success: true,
      source: "Multi",
      data: {
        results: allResults,
        count: allResults.length
      }
    };
  }

  if (firstEmptyResult) {
    return {
      ...firstEmptyResult,
      source: "Multi"
    };
  }

  if (errors.length === PROVIDERS.length && errors[0]) {
    throw errors[0];
  }

  throw new ApiError(502, "No se pudo completar la busqueda en proveedores");
}

async function getAnimeInfo(urlCandidate) {
  const provider = findProviderForUrl(urlCandidate) || getDefaultProvider();
  if (!provider) {
    throw new ApiError(400, "Proveedor no soportado");
  }

  const result = await provider.service.getAnimeInfo(urlCandidate);
  if (result && result.data) {
    result.data.slug = urlCandidate;
    result.data.url = urlCandidate;
  }
  return {
    ...result,
    source: result?.source || provider.id
  };
}

async function getEpisodeLinks(urlCandidate, includeMega, excludeServers) {
  const provider = findProviderForUrl(urlCandidate) || getDefaultProvider();
  if (!provider) {
    throw new ApiError(400, "Proveedor no soportado");
  }

  const result = await provider.service.getEpisodeLinks(urlCandidate, includeMega, excludeServers);
  return {
    ...result,
    source: result?.source || provider.id
  };
}

async function getTrending(providerSelector, page) {
  const provider = resolveProvider(providerSelector) || getDefaultProvider();
  if (!provider) {
    throw new ApiError(400, "Proveedor no soportado");
  }

  let result = null;
  let usedFallback = false;
  let rankingSucceeded = false;

  if (typeof provider.service.getTrending === "function") {
    try {
      result = await provider.service.getTrending(page);
      rankingSucceeded = Boolean(result);
    } catch (error) {
      console.warn(
        `[TRENDING] ${provider.id} no pudo obtener el ranking:`,
        error.message
      );
      result = null;
    }
  }

  // Un ranking válido puede devolver una página vacía (por ejemplo, al pedir
  // una página posterior al total). Solo usamos el catálogo si el proveedor
  // no soporta tendencias o si la consulta del ranking falló.
  if (!rankingSucceeded) {
    if (typeof provider.service.getCatalog !== "function") {
      throw new ApiError(400, "El proveedor no soporta tendencias ni catálogo");
    }

    usedFallback = true;
    result = await provider.service.getCatalog(page, "");

    if (result && result.data && Array.isArray(result.data.results)) {
      result.data.results = [...result.data.results].sort(
        (a, b) => (Number(b.score) || 0) - (Number(a.score) || 0)
      );
      result.data.count = result.data.results.length;
    }
  }

  if (result && result.data && Array.isArray(result.data.results)) {
    result.data.results.forEach((item) => {
      if (item.url) item.slug = item.url;
      item.provider = provider.label;
      item.providerId = provider.id;
    });
  }

  return {
    ...result,
    provider: provider.id,
    providerLabel: provider.label,
    trending: !usedFallback,
    ...(usedFallback ? { fallback: true } : {})
  };
}

module.exports = {
  searchAnime,
  getAnimeInfo,
  getEpisodeLinks,
  getTrending,
  listProviders,
  resolveProvider,
  getDefaultProvider
};
