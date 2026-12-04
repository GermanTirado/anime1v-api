/* ==========================================================================
   Caché TTL en memoria con deduplicación de peticiones en vuelo
   ========================================================================== */

const DEFAULT_MAX_ENTRIES = 200;

function isCacheDisabled() {
  return String(process.env.DISABLE_CACHE).toLowerCase() === "true";
}

function normalizeMaxEntries(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_ENTRIES;
}

/**
 * Crea una caché con expiración por TTL y evicción de las entradas más
 * antiguas. Las llamadas concurrentes a `getOrSet` con la misma clave
 * comparten una única ejecución del loader.
 *
 * @param {object} [options]
 * @param {string} [options.name]
 * @param {number} [options.ttlMs]
 * @param {number} [options.maxEntries]
 * @param {boolean} [options.enabled]
 */
function createTtlCache({
  name = "cache",
  ttlMs = 300000,
  maxEntries = DEFAULT_MAX_ENTRIES,
  enabled,
} = {}) {
  const store = new Map();
  const inflight = new Map();
  const max = normalizeMaxEntries(maxEntries);
  const isEnabled =
    enabled === undefined ? Number(ttlMs) > 0 && !isCacheDisabled() : Boolean(enabled);

  function isExpired(entry, now = Date.now()) {
    return !entry || entry.expiresAt <= now;
  }

  function purgeExpired(now = Date.now()) {
    for (const [key, entry] of store) {
      if (isExpired(entry, now)) {
        store.delete(key);
      }
    }
  }

  function evictIfNeeded() {
    if (store.size < max) {
      return;
    }

    purgeExpired();

    while (store.size >= max) {
      const oldestKey = store.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      store.delete(oldestKey);
    }
  }

  function get(key) {
    if (!isEnabled) {
      return undefined;
    }

    const entry = store.get(key);
    if (!entry) {
      return undefined;
    }

    if (isExpired(entry)) {
      store.delete(key);
      return undefined;
    }

    // Refresca el orden LRU para que las entradas usadas no se evicten antes.
    store.delete(key);
    store.set(key, entry);
    return entry.value;
  }

  function set(key, value) {
    if (!isEnabled) {
      return;
    }

    if (store.has(key)) {
      store.delete(key);
    }

    evictIfNeeded();
    store.set(key, { value, expiresAt: Date.now() + Number(ttlMs) });
  }

  /**
   * Devuelve `{ value, status }`, donde status es `hit`, `miss`, `coalesced`
   * o `bypass` si la caché está desactivada.
   */
  async function getOrSet(key, loader, { shouldCache = () => true } = {}) {
    if (!isEnabled) {
      return { value: await loader(), status: "bypass" };
    }

    const cached = get(key);
    if (cached !== undefined) {
      return { value: cached, status: "hit" };
    }

    if (inflight.has(key)) {
      const value = await inflight.get(key);
      return { value, status: "coalesced" };
    }

    const promise = (async () => {
      const value = await loader();
      if (shouldCache(value)) {
        set(key, value);
      }
      return value;
    })();

    inflight.set(key, promise);

    try {
      const value = await promise;
      return { value, status: "miss" };
    } finally {
      inflight.delete(key);
    }
  }

  function clear() {
    store.clear();
    inflight.clear();
  }

  function size() {
    return store.size;
  }

  function stats() {
    return {
      name,
      enabled: isEnabled,
      ttlMs: Number(ttlMs),
      maxEntries: max,
      size: store.size,
      inflight: inflight.size,
    };
  }

  return { get, set, getOrSet, clear, size, stats };
}

module.exports = { createTtlCache };
