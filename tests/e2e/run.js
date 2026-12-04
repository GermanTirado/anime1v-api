/* ==========================================================================
   Pruebas E2E de la SPA con la API mockeada.
   Ejecuta: npm run test:e2e
   ========================================================================== */

const { spawn } = require('node:child_process');
const path = require('node:path');
const puppeteer = require('puppeteer');

const PORT = Number(process.env.E2E_PORT || 3110);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const ROOT = path.resolve(__dirname, '../..');

const PNG_PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64'
);

const ANIME_URL = 'https://jkanime.net/fool-night/';
const EPISODE_URL = 'https://jkanime.net/fool-night/1/';

const FIXTURES = {
  providers: {
    success: true,
    data: {
      providers: [
        {
          id: 'jkanime',
          label: 'JKAnime',
          capabilities: {
            search: true,
            info: true,
            episodes: true,
            catalog: true,
            trending: true
          }
        }
      ]
    }
  },
  catalog: {
    success: true,
    provider: 'jkanime',
    providerLabel: 'JKAnime',
    data: {
      page: 1,
      count: 4,
      hasMore: false,
      results: [
        {
          id: 1,
          title: 'Fool Night',
          url: ANIME_URL,
          image: 'https://cdn.example.com/fool-night.jpg',
          type: 'ONA',
          year: '2026'
        },
        {
          id: 2,
          title: 'One Piece',
          url: 'https://jkanime.net/one-piece/',
          image: 'https://cdn.example.com/one-piece.jpg',
          type: 'Serie',
          year: '1999'
        },
        {
          id: 3,
          title: 'Kimetsu no Yaiba',
          url: 'https://jkanime.net/kimetsu-no-yaiba/',
          image: 'https://cdn.example.com/kimetsu.jpg',
          type: 'Serie',
          year: '2019'
        },
        {
          id: 4,
          title: 'KonoSuba',
          url: 'https://jkanime.net/konosuba/',
          image: 'https://cdn.example.com/konosuba.jpg',
          type: 'Serie',
          year: '2016'
        }
      ]
    }
  },
  trending: {
    success: true,
    provider: 'jkanime',
    providerLabel: 'JKAnime',
    trending: true,
    source: 'top',
    data: {
      page: 1,
      count: 3,
      total: 3,
      hasMore: false,
      results: [
        {
          id: 1,
          title: 'One Piece',
          url: 'https://jkanime.net/one-piece/',
          image: 'https://cdn.example.com/one-piece.jpg',
          rank: 1,
          popularity: 13357,
          provider: 'JKAnime',
          providerId: 'jkanime'
        },
        {
          id: 2,
          title: 'Kimetsu no Yaiba',
          url: 'https://jkanime.net/kimetsu-no-yaiba/',
          image: 'https://cdn.example.com/kimetsu.jpg',
          rank: 2,
          popularity: 9668,
          provider: 'JKAnime',
          providerId: 'jkanime'
        },
        {
          id: 3,
          title: 'KonoSuba',
          url: 'https://jkanime.net/konosuba/',
          image: 'https://cdn.example.com/konosuba.jpg',
          rank: 3,
          popularity: 8617,
          provider: 'JKAnime',
          providerId: 'jkanime'
        }
      ]
    }
  },
  search: {
    success: true,
    provider: 'jkanime',
    providerLabel: 'JKAnime',
    data: {
      count: 1,
      results: [
        {
          id: 1,
          title: 'Fool Night',
          url: ANIME_URL,
          image: 'https://cdn.example.com/fool-night.jpg',
          type: 'ONA',
          year: '2026'
        }
      ]
    }
  },
  info: {
    success: true,
    source: 'jkanime',
    data: {
      id: 1,
      title: 'Fool Night',
      description: 'Una historia sobre semillas, plantas y almas.',
      image: 'https://cdn.example.com/fool-night.jpg',
      status: 'En emisión',
      type: 'ONA',
      year: 2026,
      providerId: 'jkanime',
      genres: [
        { id: 1, name: 'Drama', slug: 'drama' },
        { id: 2, name: 'Sci-Fi', slug: 'sci-fi' }
      ],
      episodes: [
        { id: 1, number: 1, title: 'Fool Night - 1', url: EPISODE_URL },
        {
          id: 2,
          number: 2,
          title: 'Fool Night - 2',
          url: 'https://jkanime.net/fool-night/2/'
        }
      ],
      url: ANIME_URL
    }
  }
};

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer() {
  const deadline = Date.now() + 20000;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE_URL}/health`);
      if (response.ok) return;
    } catch (_error) {
      // El servidor aún no está listo.
    }
    await sleep(250);
  }

  throw new Error('El servidor de pruebas no arrancó a tiempo.');
}

function startServer() {
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(PORT),
      API_KEYS: 'e2e-key',
      DISABLE_AUTH: 'false',
      DISABLE_RATE_LIMIT: 'true',
      NODE_ENV: 'test'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  child.stdout.on('data', () => {});
  child.stderr.on('data', (chunk) => {
    process.stderr.write(`[server] ${chunk}`);
  });

  return child;
}

async function main() {
  const server = startServer();
  let browser;

  try {
    await waitForServer();

    // La API Key ya no debe viajar al navegador y /api/v1 sigue protegida.
    const configSource = await (await fetch(`${BASE_URL}/js/config.js`)).text();
    assert(
      !configSource.includes('dev-anime1v-key'),
      'La API Key no debe estar en el bundle del frontend'
    );
    assert(
      configSource.includes('/api/bff'),
      'El frontend debe apuntar al BFF'
    );

    const protectedApi = await fetch(`${BASE_URL}/api/v1/anime/catalog`);
    assert(
      protectedApi.status === 401,
      `/api/v1 debe exigir API Key, recibido ${protectedApi.status}`
    );

    const ssrfResponse = await fetch(
      `${BASE_URL}/api/bff/image-proxy?url=${encodeURIComponent(`http://127.0.0.1:${PORT}/health`)}`
    );
    assert(
      ssrfResponse.status === 400,
      `/image-proxy debe bloquear SSRF, recibido ${ssrfResponse.status}`
    );

    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });

    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') {
        const text = message.text();
        // Recursos externos bloqueados y el 403 intencional del test de rate limit.
        if (text.startsWith('Failed to load resource')) return;
        if (text.includes('ApiRequestError: Limite de requests')) return;
        pageErrors.push(text);
      }
    });

    let failCatalogWithRateLimit = false;

    await page.setRequestInterception(true);

    page.on('request', (request) => {
      const url = request.url();

      if (!url.startsWith(BASE_URL)) {
        request.abort().catch(() => {});
        return;
      }

      if (url.includes('/api/bff/session')) {
        request.continue().catch(() => {});
        return;
      }

      if (url.includes('/api/bff/image-proxy')) {
        request
          .respond({ status: 200, contentType: 'image/png', body: PNG_PIXEL })
          .catch(() => {});
        return;
      }

      const respond = (body, status = 200) => {
        request
          .respond({
            status,
            contentType: 'application/json',
            body: JSON.stringify(body)
          })
          .catch(() => {});
      };

      if (url.includes('/api/bff/anime/providers')) {
        respond(FIXTURES.providers);
        return;
      }

      if (url.includes('/api/bff/anime/trending')) {
        respond(FIXTURES.trending);
        return;
      }

      if (url.includes('/api/bff/anime/catalog')) {
        if (failCatalogWithRateLimit) {
          respond(
            {
              success: false,
              message:
                'Limite de requests alcanzado. Tu plan permite 100 requests/dia.'
            },
            429
          );
          return;
        }
        respond(FIXTURES.catalog);
        return;
      }

      if (url.includes('/api/bff/anime/search')) {
        respond(FIXTURES.search);
        return;
      }

      if (url.includes('/api/bff/anime/info')) {
        respond(FIXTURES.info);
        return;
      }

      request.continue().catch(() => {});
    });

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => document.querySelectorAll('.anime-card').length === 4,
      { timeout: 15000 }
    );

    // 0. Sesion BFF: token CSRF legible y cookie de sesion HttpOnly.
    const sessionInfo = await page.evaluate(async () => {
      const response = await fetch('/api/bff/session');
      const body = await response.json();
      return {
        status: response.status,
        token: body?.data?.csrfToken,
        cookies: document.cookie
      };
    });
    assert(sessionInfo.status === 200, `Sesión BFF inesperada: ${sessionInfo.status}`);
    assert(
      typeof sessionInfo.token === 'string' && sessionInfo.token.length >= 20,
      `Token CSRF inválido: ${JSON.stringify(sessionInfo.token)}`
    );
    assert(
      sessionInfo.cookies.includes('cypher_csrf='),
      'La cookie CSRF debe ser legible por el cliente'
    );
    assert(
      !sessionInfo.cookies.includes('cypher_sid='),
      'La cookie de sesión debe ser HttpOnly'
    );

    // 1. Catálogo inicial.
    const homeTitle = await page.$eval('#view-title', (el) => el.textContent.trim());
    assert(homeTitle === 'Catálogo', `Título inicial inesperado: ${homeTitle}`);

    // 2. Tendencias reales.
    await page.click('#nav-popular');
    await page.waitForFunction(
      () => document.querySelectorAll('.anime-card').length === 3,
      { timeout: 15000 }
    );
    const trendingTitle = await page.$eval('#view-title', (el) => el.textContent.trim());
    assert(
      trendingTitle === 'Tendencias',
      `Título de tendencias inesperado: ${trendingTitle}`
    );
    const firstRank = await page.$eval(
      '#results-grid .card-rank',
      (el) => el.textContent.trim()
    );
    assert(firstRank === '#1', `El ranking debería empezar en #1: ${firstRank}`);

    // 3. Ficha del anime con episodios.
    await page.click('.anime-card');
    await page.waitForFunction(
      () => document.getElementById('anime-title')?.textContent === 'Fool Night',
      { timeout: 15000 }
    );
    const episodeCount = await page.$$eval('.episode-btn', (nodes) => nodes.length);
    assert(episodeCount === 2, `Se esperaban 2 episodios, hay ${episodeCount}`);

    // 4. Favorito + toast.
    await page.click('#anime-favorite-btn');
    await page.waitForFunction(
      () => document.getElementById('anime-favorite-btn')?.getAttribute('aria-pressed') === 'true',
      { timeout: 5000 }
    );
    await page.waitForSelector('.toast-success', { timeout: 5000 });

    // 5. Mi lista muestra el favorito.
    await page.click('#nav-library');
    await page.waitForFunction(
      () => document.querySelectorAll('#favorites-grid .anime-card').length === 1,
      { timeout: 10000 }
    );

    // 6. Búsqueda unificada.
    await page.click('#nav-home');
    await page.waitForSelector('.anime-card', { timeout: 10000 });
    await page.type('#search-input', 'fool');
    await page.click('#search-btn');
    await page.waitForFunction(
      () =>
        document.querySelectorAll('#results-grid .anime-card').length === 1 &&
        document.getElementById('view-subtitle')?.textContent.includes('resultados encontrados'),
      { timeout: 15000 }
    );

    // 7. Error de rate limit + reintento desde el toast.
    failCatalogWithRateLimit = true;
    await page.click('#nav-home');
    await page.waitForSelector('.toast-error', { timeout: 15000 });
    const toastText = await page.$eval('.toast-error', (el) => el.textContent);
    assert(
      toastText.includes('Límite diario alcanzado'),
      `Toast de rate limit inesperado: ${toastText}`
    );

    failCatalogWithRateLimit = false;
    await page.click('.toast-error .toast-action');
    await page.waitForFunction(
      () => document.querySelectorAll('#results-grid .anime-card').length === 4,
      { timeout: 15000 }
    );

    // 8. Accesibilidad: skip link primero, tarjetas navegables por teclado.
    await page.evaluate(() => {
      document.querySelectorAll('.toast').forEach((toast) => toast.remove());
      document.activeElement?.blur();
      document.body.setAttribute('tabindex', '-1');
      document.body.focus();
      window.scrollTo(0, 0);
    });
    await page.keyboard.press('Tab');
    const firstFocus = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      className: document.activeElement?.className,
      text: document.activeElement?.textContent?.trim()
    }));
    assert(
      firstFocus.className?.includes('skip-link'),
      `El primer foco debería ser el skip link: ${JSON.stringify(firstFocus)}`
    );

    const hashBeforeSkip = await page.evaluate(() => window.location.hash);
    await page.keyboard.press('Enter');
    await sleep(150);
    const skipResult = await page.evaluate(() => ({
      hash: window.location.hash,
      activeId: document.activeElement?.id
    }));
    assert(
      skipResult.hash === hashBeforeSkip,
      `El skip link no debe cambiar la ruta: ${JSON.stringify(skipResult)}`
    );
    assert(
      skipResult.activeId === 'main-content',
      `El skip link debe enfocar el contenido: ${JSON.stringify(skipResult)}`
    );

    const cardA11y = await page.$eval('#results-grid .anime-card', (el) => ({
      role: el.getAttribute('role'),
      tabindex: el.getAttribute('tabindex')
    }));
    assert(cardA11y.role === 'link', 'Las tarjetas deben exponerse como enlaces');
    assert(cardA11y.tabindex === '0', 'Las tarjetas deben ser enfocables');

    await page.focus('#results-grid .anime-card');
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () => document.getElementById('anime-title')?.textContent === 'Fool Night',
      { timeout: 15000 }
    );

    // 9. Modo TV: activación por /tv, filas, foco espacial y tecla Atrás.
    const tvPage = await browser.newPage();
    await tvPage.setViewport({ width: 1920, height: 1080 });
    const tvErrors = [];
    tvPage.on('pageerror', (error) => tvErrors.push(error.message));

    await tvPage.setRequestInterception(true);
    tvPage.on('request', (request) => {
      const url = request.url();

      if (!url.startsWith(BASE_URL)) {
        request.abort().catch(() => {});
        return;
      }

      const respond = (body) => {
        request
          .respond({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(body)
          })
          .catch(() => {});
      };

      if (url.includes('/api/bff/anime/providers')) {
        respond(FIXTURES.providers);
        return;
      }
      if (url.includes('/api/bff/anime/trending')) {
        respond(FIXTURES.trending);
        return;
      }
      if (url.includes('/api/bff/anime/catalog')) {
        respond(FIXTURES.catalog);
        return;
      }

      request.continue().catch(() => {});
    });

    await tvPage.goto(`${BASE_URL}/tv`, { waitUntil: 'domcontentloaded' });
    await tvPage.waitForFunction(
      () =>
        document.querySelector('#search-view')?.classList.contains('tv-home-active') &&
        document.querySelectorAll('#tv-home .tv-row').length >= 2,
      { timeout: 15000 }
    );

    await tvPage.waitForFunction(
      () => document.activeElement?.closest?.('#tv-home'),
      { timeout: 10000 }
    );

    const tvBoot = await tvPage.evaluate(() => ({
      tvMode: document.documentElement.getAttribute('data-tv-mode'),
      rows: document.querySelectorAll('#tv-home .tv-row').length,
      cards: document.querySelectorAll('#tv-home .anime-card').length,
      focusInHome: Boolean(document.activeElement?.closest?.('#tv-home'))
    }));
    assert(tvBoot.tvMode === 'true', 'La ruta /tv debe activar data-tv-mode');
    assert(tvBoot.rows >= 2, `Se esperaban filas TV, hay ${tvBoot.rows}`);
    assert(tvBoot.cards >= 4, `Se esperaban tarjetas TV, hay ${tvBoot.cards}`);
    assert(tvBoot.focusInHome, 'El foco inicial debe estar dentro del home TV');

    const firstRow = await tvPage.evaluate(() =>
      Array.from(document.querySelectorAll('#tv-home .tv-row')).indexOf(
        document.activeElement.closest('.tv-row')
      )
    );
    await tvPage.keyboard.press('ArrowDown');
    await sleep(150);
    const rowAfterDown = await tvPage.evaluate(() =>
      Array.from(document.querySelectorAll('#tv-home .tv-row')).indexOf(
        document.activeElement.closest('.tv-row')
      )
    );
    assert(
      rowAfterDown > firstRow,
      `ArrowDown debe bajar de fila: ${firstRow} -> ${rowAfterDown}`
    );

    const urlBeforeRight = await tvPage.evaluate(() =>
      document.activeElement.getAttribute('data-url')
    );
    await tvPage.keyboard.press('ArrowRight');
    await sleep(150);
    const urlAfterRight = await tvPage.evaluate(() =>
      document.activeElement.getAttribute('data-url')
    );
    assert(
      urlAfterRight && urlAfterRight !== urlBeforeRight,
      'ArrowRight debe moverse dentro de la fila'
    );

    await tvPage.keyboard.press('Enter');
    await tvPage.waitForFunction(
      () => window.location.hash.startsWith('#/anime/'),
      { timeout: 10000 }
    );
    await tvPage.waitForFunction(
      () => document.querySelector('#detail-view.active'),
      { timeout: 10000 }
    );

    await tvPage.keyboard.press('Escape');
    await sleep(500);
    const tvBack = await tvPage.evaluate(() => ({
      homeActive: document.querySelector('#search-view')?.classList.contains('tv-home-active'),
      hash: window.location.hash
    }));
    assert(
      tvBack.homeActive,
      `Atrás debe volver al home TV: ${JSON.stringify(tvBack)}`
    );
    assert(tvErrors.length === 0, `Errores en modo TV: ${JSON.stringify(tvErrors)}`);

    await tvPage.close();

    assert(
      pageErrors.length === 0,
      `Errores de página inesperados: ${JSON.stringify(pageErrors)}`
    );

    console.log('PASS El BFF no expone la API Key y /api/v1 sigue protegida');
    console.log('PASS El proxy de imágenes bloquea SSRF');
    console.log('PASS Sesión BFF con CSRF y cookie HttpOnly');
    console.log('PASS Catálogo inicial carga con la API mockeada');
    console.log('PASS Tendencias reales usan el endpoint /trending');
    console.log('PASS Ficha y episodios');
    console.log('PASS Favorito persistente y visible en Mi lista');
    console.log('PASS Búsqueda unificada');
    console.log('PASS Rate limit muestra toast y el reintento recupera la vista');
    console.log('PASS Skip link, tarjetas con role=link y navegación por teclado');
    console.log('PASS Modo TV: /tv, filas, foco espacial y Atrás');
    console.log('PASS Sin errores de página');
    console.log('SUMMARY 12/12');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
