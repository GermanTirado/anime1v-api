const express = require("express");
const { requireApiKey } = require("../middlewares/auth");
const { dailyRateLimit } = require("../middlewares/rate-limit");
const animeService = require("../services/anime.service");
const downloadService = require("../services/download.service");
const { resolveEmbedUrl } = require("../utils/resolvers");
const { ApiError } = require("../utils/api-error");

const router = express.Router();

function asyncHandler(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}

router.get(
  "/image-proxy",
  asyncHandler(async (req, res) => {
    const { url } = req.query;
    if (!url) {
      throw new ApiError(400, "Se requiere el parametro url");
    }

    try {
      const axios = require("axios");
      const response = await axios.get(url, {
        responseType: "stream",
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          Referer: new URL(url).origin
        },
        timeout: 10000
      });

      res.setHeader("Content-Type", response.headers["content-type"] || "image/jpeg");
      response.data.pipe(res);
    } catch (err) {
      throw new ApiError(500, "Error al descargar la imagen de portada", err.message);
    }
  })
);

router.get(
  "/providers",
  asyncHandler(async (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        providers: animeService.listProviders(),
      }
    });
  })
);

router.use(requireApiKey, dailyRateLimit);

router.get(
  "/search",
  asyncHandler(async (req, res) => {
    const response = await animeService.searchAnime(req.query.q, req.query.domain);
    res.status(200).json(response);
  })
);

router.get(
  "/info",
  asyncHandler(async (req, res) => {
    if (!req.query.url) {
      throw new ApiError(400, "Se requiere el parametro url");
    }

    const response = await animeService.getAnimeInfo(req.query.url);
    res.status(200).json(response);
  })
);

router.get(
  "/episode",
  asyncHandler(async (req, res) => {
    if (!req.query.url) {
      throw new ApiError(400, "Se requiere el parametro url");
    }

    const response = await animeService.getEpisodeLinks(req.query.url, req.query.includeMega, req.query.excludeServers);
    res.status(200).json(response);
  })
);

router.get(
  "/trending",
  asyncHandler(async (req, res) => {
    const requestedProvider = req.query.provider || req.query.domain;
    const response = await animeService.getTrending(
      requestedProvider,
      req.query.page
    );
    res.status(200).json(response);
  })
);

router.get(
  "/catalog",
  asyncHandler(async (req, res) => {
    const requestedProvider = req.query.provider || req.query.domain;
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

    const response = await provider.service.getCatalog(req.query.page, req.query.genre);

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

    res.status(200).json(response);
  })
);

router.get(
  "/resolve",
  asyncHandler(async (req, res) => {
    let urls = [];
    if (req.query.urls) {
      try {
        urls = JSON.parse(req.query.urls);
        if (!Array.isArray(urls)) urls = [urls];
      } catch (_e) {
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
            resolvedFrom: url
          };
        }
      } catch (err) {
        console.warn(`[RESOLVE CASCADE] Fallo en ${url}: ${err.message}`);
      }
      throw new Error("No se pudo resolver");
    });

    try {
      // Carrera en paralelo: el primer servidor que resuelva con éxito entrega el OK e interrumpe la espera de los demás
      const fastestResult = await Promise.any(resolvePromises);
      return res.status(200).json(fastestResult);
    } catch (err) {
      throw new ApiError(404, "No se pudo obtener el enlace de streaming directo en ningún servidor");
    }
  })
);

router.post(
  "/download",
  asyncHandler(async (req, res) => {
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    const data = downloadService.createDownload(req.body || {}, baseUrl);

    res.status(200).json({
      success: true,
      data,
    });
  })
);

router.get(
  "/download/:id",
  asyncHandler(async (req, res) => {
    const data = downloadService.getDownload(req.params.id);

    res.status(200).json({
      success: true,
      data,
    });
  })
);

router.post(
  "/batch-download",
  asyncHandler(async (req, res) => {
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    const data = downloadService.createBatch(req.body || {}, baseUrl);

    res.status(200).json({
      success: true,
      data,
    });
  })
);

router.get(
  "/batch/:id",
  asyncHandler(async (req, res) => {
    const data = downloadService.getBatch(req.params.id);

    res.status(200).json({
      success: true,
      data,
    });
  })
);

module.exports = router;
