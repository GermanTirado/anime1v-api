/* ==========================================================================
   Teclas del control remoto: Tizen, webOS y Android TV
   ========================================================================== */

import { dom } from '../js/ui/dom.js';
import { focusDefault } from './focus.js';

const BACK_CODES = {
  4: true,
  461: true,
  10009: true
};

const PLAY_PAUSE_CODES = {
  19: true,
  85: true,
  179: true,
  415: true
};

const REWIND_CODES = {
  89: true,
  227: true,
  412: true
};

const FAST_FORWARD_CODES = {
  90: true,
  228: true,
  417: true
};

let initialized = false;

function isPlayerActive() {
  return Boolean(
    dom.views.player && dom.views.player.classList.contains('active')
  );
}

function hasIframe() {
  return Boolean(document.getElementById('iframe-player'));
}

function isTypingTarget(target) {
  if (!target || target.nodeType !== 1) return false;
  if (target.isContentEditable) return true;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

function isPlayerStageFocused() {
  if (!dom.videoContainer) return false;
  const active = document.activeElement;
  return (
    active === dom.videoContainer ||
    dom.videoContainer.contains(active)
  );
}

export function togglePlayback() {
  if (!isPlayerActive() || hasIframe() || !dom.mainPlayer) return false;

  if (dom.mainPlayer.paused) {
    const promise = dom.mainPlayer.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(function () {});
    }
  } else {
    dom.mainPlayer.pause();
  }

  return true;
}

export function seekPlayerBy(seconds) {
  if (!isPlayerActive() || hasIframe() || !dom.mainPlayer) return false;

  const duration = Number(dom.mainPlayer.duration);
  if (!Number.isFinite(duration) || duration <= 0) return false;

  dom.mainPlayer.currentTime = Math.min(
    Math.max(dom.mainPlayer.currentTime + seconds, 0),
    duration
  );
  return true;
}

function handleBack() {
  const active = document.activeElement;

  if (isTypingTarget(active)) {
    active.blur();
    focusDefault();
    return;
  }

  if (document.fullscreenElement) {
    if (typeof document.exitFullscreen === 'function') {
      const promise = document.exitFullscreen();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(function () {});
      }
    }
    return;
  }

  window.dispatchEvent(new CustomEvent('tv:back'));
}

function handleKeydown(event) {
  if (event.defaultPrevented) return;

  const code = event.keyCode;
  const key = event.key || '';
  const typing = isTypingTarget(event.target);

  const isBack =
    BACK_CODES[code] === true ||
    key === 'Escape' ||
    key === 'GoBack' ||
    key === 'BrowserBack' ||
    ((code === 8 || key === 'Backspace') && !typing);

  if (isBack) {
    event.preventDefault();
    handleBack();
    return;
  }

  if (!isPlayerActive()) return;

  const mediaPlayPause =
    PLAY_PAUSE_CODES[code] === true ||
    key === 'MediaPlayPause' ||
    key === 'MediaPlay' ||
    key === 'MediaPause';

  if (mediaPlayPause) {
    if (togglePlayback()) event.preventDefault();
    return;
  }

  if (REWIND_CODES[code] === true || key === 'MediaRewind') {
    if (seekPlayerBy(-10)) event.preventDefault();
    return;
  }

  if (FAST_FORWARD_CODES[code] === true || key === 'MediaFastForward') {
    if (seekPlayerBy(10)) event.preventDefault();
    return;
  }

  // OK / Enter sobre el escenario alterna play/pausa. Sobre un botón se deja
  // que el navegador active el control enfocado de forma nativa.
  const isOk =
    key === 'Enter' ||
    key === 'Select' ||
    code === 13 ||
    code === 23;

  if (isOk && isPlayerStageFocused()) {
    if (togglePlayback()) event.preventDefault();
    return;
  }

  if (hasIframe()) return;

  const active = document.activeElement;
  const onInteractiveControl =
    active &&
    (active.tagName === 'BUTTON' ||
      active.tagName === 'A' ||
      active.tagName === 'SELECT' ||
      active.tagName === 'INPUT' ||
      active.tagName === 'TEXTAREA' ||
      active.getAttribute('role') === 'link');

  if (key === ' ' && !onInteractiveControl && !isTypingTarget(active)) {
    if (togglePlayback()) event.preventDefault();
    return;
  }

  if (!isPlayerStageFocused()) return;

  if (key === 'ArrowLeft' || code === 37) {
    if (seekPlayerBy(-10)) event.preventDefault();
    return;
  }

  if (key === 'ArrowRight' || code === 39) {
    if (seekPlayerBy(10)) event.preventDefault();
  }
}

function registerTizenKeys() {
  const tizen = window.tizen;
  if (!tizen || !tizen.tvinputdevice) return;
  if (typeof tizen.tvinputdevice.registerKeyBatch !== 'function') return;

  try {
    tizen.tvinputdevice.registerKeyBatch([
      'MediaPlayPause',
      'MediaPlay',
      'MediaPause',
      'MediaStop',
      'MediaRewind',
      'MediaFastForward'
    ]);
  } catch (_error) {
    // Algunos modelos no exponen todas las teclas; el resto sigue funcionando.
  }
}

/**
 * Inicializa el mapeo de teclas del remoto. Debe ejecutarse antes que el
 * motor espacial para poder interceptar Left/Right sobre el reproductor.
 */
export function initRemoteKeys() {
  if (initialized) return;
  initialized = true;

  registerTizenKeys();
  document.addEventListener('keydown', handleKeydown, true);
}
