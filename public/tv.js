/* ==========================================================================
   Bootstrap del modo TV
   ========================================================================== */

import { initSpatialNavigation } from './tv/focus.js';
import { initTvHome } from './tv/home.js';
import { isTvMode } from './tv/mode.js';
import { initRemoteKeys } from './tv/remote.js';

/**
 * Activa la capa de interacción TV. No hace nada en el modo escritorio/móvil.
 * @returns {boolean}
 */
export function initTvMode() {
  if (!isTvMode()) return false;

  document.documentElement.classList.add('tv-mode');

  initTvHome();

  // El listener del remoto se registra antes que el motor espacial para
  // interceptar Left/Right sobre el escenario del reproductor.
  initRemoteKeys();
  initSpatialNavigation();

  return true;
}
