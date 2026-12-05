/* ==========================================================================
   Service Worker de Cypher Anime (PWA / Modo TV)
   - Precarga el shell para arrancar sin red.
   - Navegación y assets: network-first con fallback a caché.
   - Imágenes: stale-while-revalidate.
   - BFF: solo red, nunca caché (sesión, CSRF y respuestas no-store).
   ========================================================================== */

const VERSION = 'v2';
const SHELL_CACHE = `cypher-shell-${VERSION}`;
const ASSET_CACHE = `cypher-assets-${VERSION}`;
const IMAGE_CACHE = `cypher-images-${VERSION}`;

const CURRENT_CACHES = new Set([SHELL_CACHE, ASSET_CACHE, IMAGE_CACHE]);

const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/tv/tv.css',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32.png',
  '/js/app.js',
  '/js/api.js',
  '/js/config.js',
  '/js/navigation.js',
  '/js/providers.js',
  '/js/pwa.js',
  '/js/router.js',
  '/js/state.js',
  '/js/features/catalog.js',
  '/js/features/detail.js',
  '/js/features/episode.js',
  '/js/features/library.js',
  '/js/features/search.js',
  '/js/media/player.js',
  '/js/ui/cards.js',
  '/js/ui/dom.js',
  '/js/ui/feedback.js',
  '/js/ui/genre-filters.js',
  '/js/ui/provider-select.js',
  '/js/ui/theme.js',
  '/js/ui/toast.js',
  '/js/ui/views.js',
  '/js/utils/html.js',
  '/tv.js',
  '/tv/diagnostics.js',
  '/tv/focus.js',
  '/tv/home.js',
  '/tv/mode.js',
  '/tv/player.js',
  '/tv/pointer.js',
  '/tv/remote.js',
  '/tv/rows.js'
];

const STATIC_PREFIXES = ['/js/', '/tv/', '/icons/'];
const STATIC_FILES = new Set([
  '/styles.css',
  '/tv.js',
  '/manifest.webmanifest'
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(SHELL_ASSETS);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !CURRENT_CACHES.has(key))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isStaticAsset(url) {
  return (
    STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
    STATIC_FILES.has(url.pathname)
  );
}

function offlineJson() {
  return new Response(
    JSON.stringify({
      success: false,
      message: 'Sin conexión. El BFF no está disponible en modo offline.'
    }),
    {
      status: 503,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      }
    }
  );
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);

  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (_error) {
    const cached =
      (await cache.match(request)) || (await caches.match(request));
    if (cached) return cached;
    throw _error;
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached =
    (await cache.match(request)) || (await caches.match(request));

  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  return cached || (await network) || Response.error();
}

async function navigationResponse(request) {
  const cache = await caches.open(SHELL_CACHE);

  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put('/index.html', response.clone());
    }
    return response;
  } catch (_error) {
    const cached =
      (await cache.match('/index.html')) || (await cache.match('/'));
    return cached || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Solo GET y mismo origen. CDNs, HLS y APIs externas pasan sin tocar.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;

  // Assets estáticos del shell: network-first con fallback a la precarga.
  if (isStaticAsset(url)) {
    event.respondWith(networkFirst(request, ASSET_CACHE));
    return;
  }

  // El proxy de imágenes es público y seguro de cachear.
  if (
    url.pathname === '/api/bff/image-proxy' ||
    request.destination === 'image'
  ) {
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE));
    return;
  }

  // Sesión, CSRF y cualquier respuesta del BFF: red únicamente.
  if (url.pathname.startsWith('/api/bff/')) {
    event.respondWith(fetch(request).catch(() => offlineJson()));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(navigationResponse(request));
    return;
  }
});