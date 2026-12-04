const test = require("node:test");
const assert = require("node:assert/strict");
const { createTtlCache } = require("../../src/utils/cache");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test("guarda y recupera valores", () => {
  const cache = createTtlCache({ ttlMs: 1000, maxEntries: 10, enabled: true });
  cache.set("anime", { id: 1 });

  assert.deepEqual(cache.get("anime"), { id: 1 });
  assert.equal(cache.size(), 1);
});

test("expira las entradas según el TTL", async () => {
  const cache = createTtlCache({ ttlMs: 20, maxEntries: 10, enabled: true });
  cache.set("efimero", "valor");

  assert.equal(cache.get("efimero"), "valor");
  await sleep(35);
  assert.equal(cache.get("efimero"), undefined);
  assert.equal(cache.size(), 0);
});

test("getOrSet devuelve miss y luego hit", async () => {
  const cache = createTtlCache({ ttlMs: 1000, maxEntries: 10, enabled: true });
  let calls = 0;
  const loader = async () => {
    calls += 1;
    return { count: calls };
  };

  const first = await cache.getOrSet("catalogo", loader);
  const second = await cache.getOrSet("catalogo", loader);

  assert.equal(first.status, "miss");
  assert.equal(second.status, "hit");
  assert.deepEqual(second.value, { count: 1 });
  assert.equal(calls, 1);
});

test("coalesce peticiones concurrentes con la misma clave", async () => {
  const cache = createTtlCache({ ttlMs: 1000, maxEntries: 10, enabled: true });
  let calls = 0;
  const loader = async () => {
    calls += 1;
    await sleep(20);
    return { ok: true };
  };

  const [first, second] = await Promise.all([
    cache.getOrSet("busqueda", loader),
    cache.getOrSet("busqueda", loader),
  ]);

  assert.equal(calls, 1);
  assert.equal(first.status, "miss");
  assert.equal(second.status, "coalesced");
  assert.deepEqual(second.value, { ok: true });
});

test("no cachea cuando shouldCache devuelve false", async () => {
  const cache = createTtlCache({ ttlMs: 1000, maxEntries: 10, enabled: true });
  let calls = 0;
  const loader = async () => {
    calls += 1;
    return { success: false };
  };

  await cache.getOrSet("fallo", loader, {
    shouldCache: (value) => value.success !== false,
  });
  await cache.getOrSet("fallo", loader, {
    shouldCache: (value) => value.success !== false,
  });

  assert.equal(calls, 2);
  assert.equal(cache.size(), 0);
});

test("no cachea si el loader falla", async () => {
  const cache = createTtlCache({ ttlMs: 1000, maxEntries: 10, enabled: true });
  let calls = 0;
  const loader = async () => {
    calls += 1;
    throw new Error("proveedor caido");
  };

  await assert.rejects(() => cache.getOrSet("error", loader), /proveedor caido/);
  await assert.rejects(() => cache.getOrSet("error", loader), /proveedor caido/);

  assert.equal(calls, 2);
  assert.equal(cache.size(), 0);
});

test("evicta la entrada más antigua al alcanzar el máximo", () => {
  const cache = createTtlCache({ ttlMs: 1000, maxEntries: 2, enabled: true });
  cache.set("a", 1);
  cache.set("b", 2);
  cache.get("a"); // Refresca "a"; "b" pasa a ser la más antigua.
  cache.set("c", 3);

  assert.equal(cache.get("a"), 1);
  assert.equal(cache.get("b"), undefined);
  assert.equal(cache.get("c"), 3);
});

test("enabled=false evita almacenar y ejecuta siempre el loader", async () => {
  const cache = createTtlCache({ ttlMs: 1000, maxEntries: 10, enabled: false });
  let calls = 0;
  const loader = async () => {
    calls += 1;
    return calls;
  };

  const first = await cache.getOrSet("k", loader);
  const second = await cache.getOrSet("k", loader);

  assert.equal(first.status, "bypass");
  assert.equal(second.status, "bypass");
  assert.equal(calls, 2);
  assert.equal(cache.size(), 0);
});
