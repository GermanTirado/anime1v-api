/* ==========================================================================
   Cachés de catálogo, búsqueda y tendencias
   ========================================================================== */

const { createTtlCache } = require("../utils/cache");

function readInteger(value, fallback) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const MAX_ENTRIES = readInteger(process.env.CACHE_MAX_ENTRIES, 200);

function ttlFromEnv(name, fallbackSeconds) {
  const seconds = readInteger(process.env[name], fallbackSeconds);
  return Math.max(0, seconds) * 1000;
}

const catalogCache = createTtlCache({
  name: "catalog",
  ttlMs: ttlFromEnv("CATALOG_CACHE_TTL_SECONDS", 300),
  maxEntries: MAX_ENTRIES,
});

const searchCache = createTtlCache({
  name: "search",
  ttlMs: ttlFromEnv("SEARCH_CACHE_TTL_SECONDS", 300),
  maxEntries: MAX_ENTRIES,
});

const trendingCache = createTtlCache({
  name: "trending",
  ttlMs: ttlFromEnv("TRENDING_CACHE_TTL_SECONDS", 300),
  maxEntries: MAX_ENTRIES,
});

function getCacheStats() {
  return {
    catalog: catalogCache.stats(),
    search: searchCache.stats(),
    trending: trendingCache.stats(),
  };
}

function clearCaches() {
  catalogCache.clear();
  searchCache.clear();
  trendingCache.clear();
}

module.exports = {
  catalogCache,
  searchCache,
  trendingCache,
  getCacheStats,
  clearCaches,
};
