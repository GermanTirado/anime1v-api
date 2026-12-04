const axios = require("axios");
const animeService = require("../services/anime.service");
const downloadService = require("../services/download.service");
const {
  catalogCache,
  searchCache,
  trendingCache,
} = require("../services/cache.service");
const { resolveEmbedUrl } = require("../utils/resolvers");
const { assertSafeRemoteUrl, assertSafeUrlShape } = require("../utils/url-safety");
const { ApiError } = require("../utils/api-error");

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

function requireQueryString(value, name) {
  if (!value || typeof value !== "string" || !value.trim()) {
    throw new ApiError(400, `Se requiere el parametro ${name}`);
  }

  return value.trim();
}

function normalizeCachePart(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function setCacheHeader(res, status) {
  res.setHeader("X-Cache", String(status || "bypass").toUpperCase());
}

function hasCatalogResults(response) {
  return Boolean(
    response &&
      response.data &&
      Array.isArray(response.data.results) &&
      response.data.results.length > 0
  );
}

async function loadCatalog(requestedProvider, page, genre) {
  const resolvedProvider = animeService.resolveProvider(requestedProvider);
  let provider = resolvedProvider || animeService.getDefaultProvider();
  let usedFallback = Boolean(requestedProvider && !resolvedProvider);

  if (typeof provider.service.getCatalog !== "function") {
    const fallbackProvider = animeService.getDefaultProvider();
    console.log(
      `[ANIME CATALOG] Selected provider ${provider.id} does not support getCatalog. Falling back to ${fallbackProvider.id}.`
    );
    provider = fallbackProvider;
    usedFallback = true;
  }

  const response = await provider.service.getCatalog(page, genre);

  if (response && response.data && Array.isArray(response.data.results)) {
    response.data.results.forEach((item) => {
      if (item.url) item.slug = item.url;
      item.provider = provider.label;
      item.providerId = provider.id;
    });
  }

  if (response) {
    response.provider = provider.id;
    response.providerLabel = provider.label;
    if (usedFallback) {
      response.requestedProvider = requestedProvider;
      response.fallback = true;
    }
  }

  return response;
}

async function imageProxy(req, res) {
  const rawUrl = requireQueryString(req.query.url, "url");
  const safeUrl = await assertSafeRemoteUrl(rawUrl);

  try {
    const response = await axios.get(safeUrl.toString(), {
      responseType: "stream",
      headers: {
        "User-Agent": USER_AGENT,
        Referer: safeUrl.origin,
      },
      timeout: 10000,
      maxRedirects: 3,
      maxContentLength: MAX_IMAGE_BYTES,
      beforeRedirect: (options) => {
        assertSafeUrlShape(options.href || options.url);
      },
    });

    const contentType = response.headers["content-type"] || "image/jpeg";

    if (!String(contentType).toLowerCase().startsWith("image/")) {
      response.data.destroy();
      throw new ApiError(415, "El recurso remoto no es una imagen");
    }

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    response.data.pipe(res);
  } catch (error) {
    if (error instanceof ApiError) throw error;

    throw new ApiError(502, "No se pudo descargar la imagen remota");
  }
}

async function listProviders(_req, res) {
  res.status(200).json({
    success: true,
    data: {
      providers: animeService.listProviders(),
    },
  });
}

async function searchAnime(req, res) {
  const query = requireQueryString(req.query.q, "q");
  const domain = req.query.domain;
  const resolvedProvider = animeService.resolveProvider(domain);
  const cacheKey = `search:${resolvedProvider?.id || "multi"}:${normalizeCachePart(query)}`;

  const { value, status } = await searchCache.getOrSet(
    cacheKey,
    () => animeService.searchAnime(query, domain),
    { shouldCache: (data) => Boolean(data && data.success !== false) }
  );

  setCacheHeader(res, status);
  res.status(200).json(value);
}

async function getAnimeInfo(req, res) {
  const url = requireQueryString(req.query.url, "url");
  const response = await animeService.getAnimeInfo(url);
  res.status(200).json(response);
}

async function getEpisodeLinks(req, res) {
  const url = requireQueryString(req.query.url, "url");
  const response = await animeService.getEpisodeLinks(
    url,
    req.query.includeMega,
    req.query.excludeServers
  );
  res.status(200).json(response);
}

async function getTrending(req, res) {
  const requestedProvider = req.query.provider || req.query.domain;
  const cacheKey = `trending:${normalizeCachePart(requestedProvider) || "default"}:${normalizeCachePart(req.query.page) || "1"}`;

  const { value, status } = await trendingCache.getOrSet(
    cacheKey,
    () => animeService.getTrending(requestedProvider, req.query.page),
    { shouldCache: hasCatalogResults }
  );

  setCacheHeader(res, status);
  res.status(200).json(value);
}

async function getCatalog(req, res) {
  const requestedProvider = req.query.provider || req.query.domain;
  const cacheKey = [
    "catalog",
    normalizeCachePart(requestedProvider) || "default",
    normalizeCachePart(req.query.page) || "1",
    normalizeCachePart(req.query.genre) || "all",
  ].join(":");

  const { value, status } = await catalogCache.getOrSet(
    cacheKey,
    () => loadCatalog(requestedProvider, req.query.page, req.query.genre),
    { shouldCache: hasCatalogResults }
  );

  setCacheHeader(res, status);
  res.status(200).json(value);
}

async function resolve(req, res) {
  let urls = [];
  if (req.query.urls) {
    try {
      urls = JSON.parse(req.query.urls);
      if (!Array.isArray(urls)) urls = [urls];
    } catch (_error) {
      urls = [req.query.urls];
    }
  } else if (req.query.url) {
    urls = [req.query.url];
  }

  if (urls.length === 0) {
    throw new ApiError(400, "Se requiere el parametro url o urls");
  }

  const resolvePromises = urls.map(async (url) => {
    try {
      const directUrl = await resolveEmbedUrl(url);
      if (directUrl && directUrl !== url) {
        let server = "unknown";
        if (url.includes("voe")) server = "voe";
        else if (url.includes("tape")) server = "streamtape";
        else if (url.includes("wish") || url.includes("playnix") || url.includes("medix") || url.includes("awish")) server = "streamwish";
        else if (url.includes("vidhide")) server = "vidhide";
        else if (url.includes("dood")) server = "doodstream";
        else if (url.includes("zilla")) server = "hls";

        return {
          success: true,
          server,
          mediaType: /\.m3u8(?:[?#]|$)|\/m3u8\//i.test(directUrl) ? "hls" : "mp4",
          streamUrl: directUrl,
          resolvedFrom: url,
        };
      }
    } catch (err) {
      console.warn(`[RESOLVE CASCADE] Fallo en ${url}: ${err.message}`);
    }

    throw new Error("No se pudo resolver");
  });

  try {
    const fastestResult = await Promise.any(resolvePromises);
    return res.status(200).json(fastestResult);
  } catch (_error) {
    throw new ApiError(404, "No se pudo obtener el enlace de streaming directo en ningun servidor");
  }
}

function createDownload(req, res) {
  const baseUrl = `${req.protocol}://${req.get("host")}`;
  const data = downloadService.createDownload(req.body || {}, baseUrl);
  res.status(200).json({ success: true, data });
}

function getDownload(req, res) {
  const data = downloadService.getDownload(req.params.id);
  res.status(200).json({ success: true, data });
}

function createBatchDownload(req, res) {
  const baseUrl = `${req.protocol}://${req.get("host")}`;
  const data = downloadService.createBatch(req.body || {}, baseUrl);
  res.status(200).json({ success: true, data });
}

function getBatchDownload(req, res) {
  const data = downloadService.getBatch(req.params.id);
  res.status(200).json({ success: true, data });
}

module.exports = {
  imageProxy,
  listProviders,
  searchAnime,
  getAnimeInfo,
  getEpisodeLinks,
  getTrending,
  getCatalog,
  resolve,
  createDownload,
  getDownload,
  createBatchDownload,
  getBatchDownload,
};
