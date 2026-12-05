# AGENTS.md

Guía operativa para agentes. Mantenerla corta: si un dato no cambia cómo trabajas, no va aquí.

## Arquitectura

- Backend Express en `src/` con **CommonJS** (`require` / `module.exports`). Entrada: `src/server.js`.
- Frontend en `public/` con **ESM nativo** (`import`), sin bundler ni build. No mezcles ambos estilos.
- SPA con rutas hash (`#/...`): `public/js/navigation.js` define las rutas y `public/js/router.js` las resuelve. Las vistas se alternan con `showView()`.
- Dos superficies HTTP: `/api/v1/*` (API pública, `X-API-Key` y rate limit) y `/api/bff/*` (same-origin para la SPA; la API Key nunca llega al navegador, hay sesión anónima y CSRF). `/image-proxy` y `/providers` son públicos.
- `descargador.js` es el CLI interactivo; reutiliza los servicios de `src/`.
- Comentarios, UI y mensajes están en español. Mantén ese idioma.

## Comandos

- `npm run dev` — nodemon. El puerto sale de `.env` (`PORT=3000` en `.env.example`); sin `.env`, `src/server.js` usa **3100**.
- `npm start` — servidor sin nodemon.
- `npm run check` — solo `node --check src/server.js`. No valida el resto de `src/` ni el frontend.
- `npm run test:unit` — tests de caché con `node:test`.
- `node --test tests/unit/cache.test.js` — ejecutar un solo archivo de test.
- `npm run test:e2e` — levanta el servidor en **3110**, mockea el BFF con Puppeteer y usa el resumen fijo `SUMMARY n/n` de `tests/e2e/run.js`; actualízalo si añades checks.
- Chrome para E2E: `npx puppeteer browsers install chrome`. `puppeteer` ya está en `dependencies`; no hace falta instalarlo aparte.
- CI (`.github/workflows/e2e.yml`) corre unit + E2E en Node 22.
- No hay lint, formatter, typecheck ni build. No inventes scripts.
- `tests/regex_test.js`, `test_live.js`, `test_resolvers.js` y `run_and_monitor.js` son scripts manuales; no los ejecuta CI.

## Reglas del repo

- Puppeteer en `src/`: usa el singleton `src/utils/browser.js` y su semáforo (`MAX_CONCURRENT_PAGES`). Nunca `puppeteer.launch()` por petición; cierra páginas en `finally`.
- Errores de scraping: lanza `ApiError` (`src/utils/api-error.js`); no dejes que un fallo de red tumbe el proceso.
- Resolvers: conserva el filtro anti-fake (`isLikelyVideoUrl`) y documenta las regex complejas.
- Caché: en memoria (`src/services/cache.service.js` + `src/utils/cache.js`), TTL por env. No metas Redis salvo que se pida.
- `public/` se sirve tal cual: al añadir un módulo JS, impórtalo con `import`, añádelo a `SHELL_ASSETS` de `public/sw.js` y sube `VERSION` si cambia el shell.
- El service worker se registra solo en HTTPS/localhost, se salta `navigator.webdriver` (E2E) y se desactiva con `?sw=0`. No lo fuerces en tests.
- `/tv` es una ruta especial de Express (`src/server.js`) que sirve `public/index.html`; **no** crees `public/tv/index.html` o el alias dejará de funcionar.
- Modo TV: se activa con `?tv=1`, `/tv` o `localStorage`; el CSS está bajo `[data-tv-mode="true"]`. No detectes TV por User-Agent. El foco por defecto usa `data-tv-default`; en el reproductor el escenario es el foco y los botones del overlay llevan `tabindex="-1"` a propósito.
- Navegadores TV con puntero virtual (VIDAA/Hisense): no envían flechas, el D-pad mueve un cursor del navegador. `public/tv/pointer.js` aplica hover = foco como respaldo; no intentes forzar el D-pad ni ocultar el cursor desde CSS. `?tvdiag=1` activa `public/tv/diagnostics.js` para ver qué eventos llegan.
- No elimines ni alteres los créditos de autoría (headers, consola, README, scripts de autoría). Es una restricción del repo.
- No commitees `.env` (está en `.gitignore`).

## Verificación

1. `npm run check`
2. `npm run test:unit`
3. Si tocas SPA/TV/PWA: `npm run test:e2e` y, si puedes, abre `/` y `/tv` en Chromium.
4. Si tocas scraping/resolvers: prueba el endpoint con `npm run dev` y una API Key de `.env`.
