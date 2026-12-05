/* ==========================================================================
   Reproductor del modo TV: controles overlay 10-foot operables por remoto
   ========================================================================== */

import { dom } from '../js/ui/dom.js';
import { isTvMode } from './mode.js';
import { seekPlayerBy, togglePlayback } from './remote.js';

const HIDE_DELAY_MS = 4200;

let overlay = null;
let hideTimer = null;
let initialized = false;
let playerWasActive = false;

function isPlayerActive() {
  return Boolean(
    dom.views.player && dom.views.player.classList.contains('active')
  );
}

function isIframeActive() {
  return Boolean(document.getElementById('iframe-player'));
}

function isStageFocused() {
  const active = document.activeElement;
  return Boolean(active && dom.videoContainer.contains(active));
}

function formatTime(value) {
  const total = Math.max(0, Math.floor(Number(value) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function getOverlayPart(role) {
  return overlay ? overlay.querySelector(`[data-role="${role}"]`) : null;
}

function syncTime() {
  if (!overlay || !dom.mainPlayer) return;

  const time = getOverlayPart('time');
  if (!time) return;

  const current = Number(dom.mainPlayer.currentTime) || 0;
  const duration = Number.isFinite(dom.mainPlayer.duration)
    ? dom.mainPlayer.duration
    : 0;

  time.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
}

function syncPlayState() {
  if (!overlay || !dom.mainPlayer) return;

  const paused = dom.mainPlayer.paused || dom.mainPlayer.ended;
  const iconClass = paused ? 'fa-play' : 'fa-pause';
  const label = paused ? 'Reproducir' : 'Pausa';

  overlay.classList.toggle('is-paused', paused);

  overlay.querySelectorAll('[data-action="toggle"]').forEach((button) => {
    button.setAttribute('aria-label', label);
    const icon = button.querySelector('i');
    if (icon) icon.className = `fa-solid ${iconClass}`;
  });

  if (paused) {
    showOverlay();
  } else {
    scheduleHide();
  }
}

function clearHideTimer() {
  if (hideTimer !== null) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function hideOverlay() {
  if (!overlay) return;
  overlay.classList.remove('is-visible');
  overlay.setAttribute('aria-hidden', 'true');
}

function scheduleHide() {
  clearHideTimer();

  if (!overlay || !isPlayerActive() || isIframeActive()) return;
  if (dom.mainPlayer.paused || dom.mainPlayer.ended) return;

  hideTimer = window.setTimeout(() => {
    hideTimer = null;
    if (!dom.mainPlayer.paused && !dom.mainPlayer.ended) {
      hideOverlay();
    }
  }, HIDE_DELAY_MS);
}

function showOverlay() {
  if (!overlay || !isPlayerActive() || isIframeActive()) return;

  overlay.classList.add('is-visible');
  overlay.setAttribute('aria-hidden', 'false');

  if (!dom.mainPlayer.paused && !dom.mainPlayer.ended) {
    scheduleHide();
  }
}

function handleAction(action) {
  switch (action) {
    case 'prev':
      if (dom.playerPrevBtn && !dom.playerPrevBtn.disabled) {
        dom.playerPrevBtn.click();
      }
      break;

    case 'next':
      if (dom.playerNextBtn && !dom.playerNextBtn.disabled) {
        dom.playerNextBtn.click();
      }
      break;

    case 'rewind':
      seekPlayerBy(-10);
      break;

    case 'forward':
      seekPlayerBy(10);
      break;

    case 'toggle':
      togglePlayback();
      break;

    default:
      break;
  }

  syncTime();
  showOverlay();
}

function createControl(action, icon, label, text) {
  return (
    '<button type="button" class="tv-player-btn" tabindex="-1" ' +
    `data-action="${action}" aria-label="${label}">` +
    `<i class="fa-solid ${icon}" aria-hidden="true"></i>` +
    (text ? `<span>${text}</span>` : '') +
    '</button>'
  );
}

function buildOverlay() {
  if (overlay || !dom.videoContainer) return;

  overlay = document.createElement('div');
  overlay.className = 'tv-player-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML =
    '<div class="tv-player-shade" aria-hidden="true"></div>' +
    '<button type="button" class="tv-player-center" tabindex="-1" ' +
    'data-action="toggle" aria-label="Reproducir">' +
    '<i class="fa-solid fa-play" aria-hidden="true"></i>' +
    '</button>' +
    '<div class="tv-player-bar">' +
    '<div class="tv-player-controls">' +
    createControl('prev', 'fa-backward-step', 'Episodio anterior', 'Anterior') +
    createControl('rewind', 'fa-rotate-left', 'Retroceder 10 segundos', '10 s') +
    createControl('toggle', 'fa-play', 'Reproducir', 'Play') +
    createControl('forward', 'fa-rotate-right', 'Avanzar 10 segundos', '10 s') +
    createControl('next', 'fa-forward-step', 'Episodio siguiente', 'Siguiente') +
    '</div>' +
    '<div class="tv-player-meta">' +
    '<span data-role="time">0:00 / 0:00</span>' +
    '<span class="tv-player-hint">OK play/pausa · ←/→ ±10 s</span>' +
    '</div>' +
    '</div>';

  dom.videoContainer.appendChild(overlay);

  overlay.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    handleAction(button.dataset.action);
  });

  // Clic en el vídeo (modo TV en escritorio) alterna play/pausa sin tocar
  // los botones reales del reproductor ni el auto-siguiente.
  dom.videoContainer.addEventListener('click', (event) => {
    if (!isPlayerActive() || isIframeActive()) return;
    if (
      event.target.closest(
        'button, a, input, select, textarea, [role="button"], [role="link"]'
      )
    ) {
      return;
    }
    togglePlayback();
    showOverlay();
  });

  dom.videoContainer.addEventListener('mousemove', () => {
    if (isPlayerActive()) showOverlay();
  });
}

function syncPlayerView() {
  if (!overlay) return;

  const active = isPlayerActive();
  const wasActive = playerWasActive;
  playerWasActive = active;

  if (!active) {
    clearHideTimer();
    hideOverlay();
    return;
  }

  if (isIframeActive()) {
    hideOverlay();
    return;
  }

  syncTime();
  syncPlayState();
  showOverlay();

  // Al entrar al reproductor el foco debe caer en el escenario para que
  // las flechas hagan seek y OK alterne play/pausa.
  if (!wasActive) {
    window.requestAnimationFrame(() => {
      if (!isStageFocused()) {
        try {
          dom.videoContainer.focus({ preventScroll: true });
        } catch (_error) {
          dom.videoContainer.focus();
        }
      }
    });
  }
}

/**
 * Inicializa los controles overlay del reproductor en modo TV. No hace nada
 * en escritorio / móvil ni si el modo TV está desactivado.
 */
export function initTvPlayer() {
  if (initialized || !isTvMode()) return;
  if (!dom.videoContainer || !dom.mainPlayer) return;

  initialized = true;

  // El botón "Volver" deja de ser el foco por defecto: en TV el foco inicial
  // del reproductor debe ser el escenario, donde viven seek y play/pausa.
  const backButton = document.getElementById('btn-back-to-detail');
  if (backButton) backButton.removeAttribute('data-tv-default');
  dom.videoContainer.setAttribute('data-tv-default', '');

  // Los controles nativos no son operables de forma fiable con el D-pad.
  dom.mainPlayer.removeAttribute('controls');

  buildOverlay();

  dom.mainPlayer.addEventListener('play', syncPlayState);
  dom.mainPlayer.addEventListener('pause', syncPlayState);
  dom.mainPlayer.addEventListener('playing', syncPlayState);
  dom.mainPlayer.addEventListener('ended', syncPlayState);
  dom.mainPlayer.addEventListener('timeupdate', syncTime);
  dom.mainPlayer.addEventListener('durationchange', syncTime);
  dom.mainPlayer.addEventListener('loadedmetadata', syncTime);
  dom.mainPlayer.addEventListener('emptied', syncTime);

  document.addEventListener(
    'keydown',
    () => {
      if (isPlayerActive()) showOverlay();
    },
    true
  );

  window.addEventListener('tv:focus', () => {
    if (isPlayerActive()) showOverlay();
  });

  if (dom.views.player) {
    const observer = new MutationObserver(syncPlayerView);
    observer.observe(dom.views.player, {
      attributes: true,
      attributeFilter: ['class']
    });
  }

  syncPlayerView();
}
