/* ==========================================================================
   Modo TV: detección y activación
   ========================================================================== */

const STORAGE_KEY = 'cypher-tv-mode';

/**
 * Indica si la página se cargó en modo TV. El atributo lo fija un script
 * temprano en index.html para evitar parpadeos y aplicar los estilos antes
 * del primer render.
 * @returns {boolean}
 */
export function isTvMode() {
  try {
    return document.documentElement.getAttribute('data-tv-mode') === 'true';
  } catch (_error) {
    return false;
  }
}

/**
 * Activa o desactiva el modo TV persistido y recarga la página para que
 * todos los módulos se inicialicen en el modo correcto.
 * @param {boolean} enabled
 */
export function setTvMode(enabled) {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
  } catch (_error) {
    // Sin persistencia el cambio sigue aplicando en esta navegación.
  }

  const onTvPath = /^\/tv\/?$/.test(window.location.pathname);
  if (!enabled && onTvPath) {
    window.location.assign('/?tv=0');
    return;
  }

  const url = new URL(window.location.href);
  url.searchParams.set('tv', enabled ? '1' : '0');
  window.location.assign(url.toString());
}
