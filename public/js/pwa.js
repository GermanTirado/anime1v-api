/* ==========================================================================
   Registro del Service Worker (PWA / Modo TV)
   ========================================================================== */

/**
 * Registra `sw.js` solo en contextos seguros (HTTPS o localhost), que es
 * donde los navegadores permiten service workers. Se desactiva en
 * automatización (Puppeteer) y con `?sw=0` para no interferir con las
 * pruebas E2E ni con el desarrollo.
 */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (navigator.webdriver) return;

  try {
    if (new URLSearchParams(window.location.search).get('sw') === '0') {
      return;
    }
  } catch (_error) {
    // Sin URLSearchParams se intenta el registro normal.
  }

  const { protocol, hostname } = window.location;
  const isSecure =
    protocol === 'https:' ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]';

  if (!isSecure) return;

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch((error) => {
        console.warn(
          '[PWA] No se pudo registrar el service worker:',
          error.message
        );
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
