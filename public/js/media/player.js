/* ==========================================================================
   Reproductor multimedia: HLS, video nativo e iframe
   ========================================================================== */

import { HLS_CONFIG } from '../config.js';
import { state } from '../state.js';
import { dom } from '../ui/dom.js';
import { hideVideoLoader } from '../ui/feedback.js';

let hlsInstance = null;
let videoWatchdogTimer = null;
let pendingSeekHandler = null;

const VIDEO_TRACK_WATCHDOG_MS = 5000;
const PLAYBACK_RATE_STORAGE_KEY = 'cypher-playback-rate';
const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

function readPlaybackRate() {
  try {
    const stored = parseFloat(localStorage.getItem(PLAYBACK_RATE_STORAGE_KEY));
    return PLAYBACK_RATES.includes(stored) ? stored : 1;
  } catch (_error) {
    return 1;
  }
}

let playbackRate = readPlaybackRate();

function persistPlaybackRate(rate) {
  try {
    localStorage.setItem(PLAYBACK_RATE_STORAGE_KEY, String(rate));
  } catch (_error) {
    // La velocidad se mantiene durante la sesión aunque no se pueda persistir.
  }
}

function setPlaybackRate(rate) {
  const parsed = parseFloat(rate);
  if (!PLAYBACK_RATES.includes(parsed)) return;

  playbackRate = parsed;
  persistPlaybackRate(parsed);
  applyPlaybackRate();
}

function isIframeActive() {
  return Boolean(document.getElementById('iframe-player'));
}

function isPlayerVisible() {
  return Boolean(dom.views.player?.classList.contains('active'));
}

function applyPlaybackRate() {
  dom.mainPlayer.playbackRate = playbackRate;
  dom.mainPlayer.defaultPlaybackRate = playbackRate;

  if (dom.playerSpeed) {
    dom.playerSpeed.value = String(playbackRate);
  }
}

function updatePlayerToolState() {
  if (!dom.playerSpeed) return;

  const iframeActive = isIframeActive();
  dom.playerSpeed.disabled = iframeActive;
  dom.playerPipBtn.disabled =
    iframeActive ||
    !document.pictureInPictureEnabled ||
    typeof dom.mainPlayer.requestPictureInPicture !== 'function';
  dom.playerFullscreenBtn.disabled =
    typeof dom.videoContainer.requestFullscreen !== 'function';
}

async function togglePictureInPicture() {
  if (isIframeActive()) return;

  try {
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
      return;
    }

    if (typeof dom.mainPlayer.requestPictureInPicture === 'function') {
      await dom.mainPlayer.requestPictureInPicture();
    }
  } catch (error) {
    console.warn('[PLAYER] Picture-in-Picture no disponible:', error.message);
  }
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }

    if (typeof dom.videoContainer.requestFullscreen === 'function') {
      await dom.videoContainer.requestFullscreen();
    }
  } catch (error) {
    console.warn('[PLAYER] Pantalla completa no disponible:', error.message);
  }
}

function isTypingTarget(target) {
  if (!(target instanceof HTMLElement)) return false;

  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(target.tagName)
  );
}

function seekBy(seconds) {
  const video = dom.mainPlayer;
  if (!Number.isFinite(video.duration) || video.duration <= 0) return;

  video.currentTime = Math.min(
    Math.max(video.currentTime + seconds, 0),
    video.duration
  );
}

/**
 * Registra controles extra del reproductor: velocidad, PiP, pantalla completa
 * y atajos de teclado. Solo actúan sobre el video nativo, nunca sobre iframes.
 */
export function initPlayerTools() {
  if (!dom.playerSpeed) return;

  dom.playerSpeed.addEventListener('change', () => {
    setPlaybackRate(dom.playerSpeed.value);
  });

  dom.playerPipBtn.addEventListener('click', togglePictureInPicture);
  dom.playerFullscreenBtn.addEventListener('click', toggleFullscreen);

  dom.mainPlayer.addEventListener('enterpictureinpicture', () => {
    dom.playerPipBtn.classList.add('active');
    dom.playerPipBtn.setAttribute('aria-pressed', 'true');
  });

  dom.mainPlayer.addEventListener('leavepictureinpicture', () => {
    dom.playerPipBtn.classList.remove('active');
    dom.playerPipBtn.setAttribute('aria-pressed', 'false');
  });

  document.addEventListener('fullscreenchange', () => {
    const isFullscreen = Boolean(document.fullscreenElement);
    dom.playerFullscreenBtn.classList.toggle('active', isFullscreen);
    dom.playerFullscreenBtn.setAttribute('aria-pressed', String(isFullscreen));
    dom.playerFullscreenBtn.title = isFullscreen
      ? 'Salir de pantalla completa (F)'
      : 'Pantalla completa (F)';

    const icon = dom.playerFullscreenBtn.querySelector('i');
    if (icon) {
      icon.className = isFullscreen
        ? 'fa-solid fa-compress'
        : 'fa-solid fa-expand';
    }
  });

  document.addEventListener('keydown', (event) => {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      isTypingTarget(event.target) ||
      !isPlayerVisible() ||
      isIframeActive()
    ) {
      return;
    }

    switch (event.key.toLowerCase()) {
      case ' ':
      case 'k':
        event.preventDefault();
        if (dom.mainPlayer.paused) {
          dom.mainPlayer.play().catch(() => {});
        } else {
          dom.mainPlayer.pause();
        }
        break;

      case 'arrowleft':
        event.preventDefault();
        seekBy(-10);
        break;

      case 'arrowright':
        event.preventDefault();
        seekBy(10);
        break;

      case 'm':
        event.preventDefault();
        dom.mainPlayer.muted = !dom.mainPlayer.muted;
        break;

      case 'f':
        event.preventDefault();
        toggleFullscreen();
        break;

      case 'p':
        event.preventDefault();
        togglePictureInPicture();
        break;

      default:
        break;
    }
  });

  applyPlaybackRate();
  updatePlayerToolState();
}

function getFallbackMessage() {
  return `Reproduciendo Episodio ${state.currentEpisodeNumber} (Iframe de Respaldo)`;
}

function clearVideoWatchdog() {
  if (videoWatchdogTimer !== null) {
    clearTimeout(videoWatchdogTimer);
    videoWatchdogTimer = null;
  }
}

function clearPendingSeek() {
  if (!pendingSeekHandler) return;

  dom.mainPlayer.removeEventListener('loadedmetadata', pendingSeekHandler);
  dom.mainPlayer.removeEventListener('canplay', pendingSeekHandler);
  pendingSeekHandler = null;
}

/**
 * Reanuda el stream en el segundo indicado cuando el navegador ya conoce
 * la duración. Se usa para "Continuar viendo" y al cambiar de servidor.
 * @param {number} startAt
 */
function applyStartTime(startAt) {
  const target = Number(startAt) || 0;
  if (target <= 0) return;

  const handler = () => {
    if (dom.mainPlayer.readyState < 1) return;

    const duration = Number(dom.mainPlayer.duration) || 0;
    if (duration > 0 && target >= duration - 1) {
      clearPendingSeek();
      return;
    }

    try {
      dom.mainPlayer.currentTime = target;
    } catch (_error) {
      // El navegador puede rechazar el seek si el stream aún no está listo.
      return;
    }

    clearPendingSeek();
  };

  clearPendingSeek();
  pendingSeekHandler = handler;
  dom.mainPlayer.addEventListener('loadedmetadata', handler);
  dom.mainPlayer.addEventListener('canplay', handler);
}

/**
 * Detecta streams cuyo audio suena pero el vídeo no se decodifica (por
 * ejemplo AV1 de 10 bits o HEVC en navegadores sin soporte). En ese caso
 * avisa para que la capa de episodios pruebe el siguiente servidor.
 * @param {(reason: string) => void} reportFailure
 */
function scheduleVideoWatchdog(reportFailure) {
  clearVideoWatchdog();

  videoWatchdogTimer = window.setTimeout(() => {
    videoWatchdogTimer = null;

    const video = dom.mainPlayer;
    if (!video || video.paused || video.ended) return;
    if (video.videoWidth > 0) return;
    if (video.readyState < 3) return;
    if (video.currentTime < 0.5) return;

    reportFailure('video-unsupported');
  }, VIDEO_TRACK_WATCHDOG_MS);
}

/**
 * Comprueba si hls.js puede decodificar un nivel a partir de sus códecs.
 * @param {object} level
 * @returns {boolean}
 */
function isHlsLevelPlayable(level) {
  const codecs = level?.attrs?.CODECS;
  if (!codecs || typeof MediaSource === 'undefined') return true;

  const videoCodecs = codecs
    .split(',')
    .map((codec) => codec.trim())
    .filter((codec) => codec && !/^(mp4a|ac-3|ec-3|opus)/i.test(codec));

  if (videoCodecs.length === 0) return true;

  return videoCodecs.every((codec) =>
    MediaSource.isTypeSupported(`video/mp4; codecs="${codec}"`)
  );
}

/**
 * Inicia la reproducción de un stream (HLS o video nativo).
 * @param {string} url
 * @param {string} mediaType
 * @param {string | null} fallbackUrl
 * @param {{ onPlaybackFailed?: (info: { reason: string }) => void }} [options]
 */
export function startVideoPlayer(url, mediaType, fallbackUrl = null, options = {}) {
  stopVideoPlayer();

  const { onPlaybackFailed = null, startAt = 0 } = options;
  applyStartTime(startAt);

  if (fallbackUrl) {
    dom.playerExternalBtn.style.display = 'flex';
    dom.playerExternalBtn.href = fallbackUrl;
  } else {
    dom.playerExternalBtn.style.display = 'none';
  }

  const existingIframe = document.getElementById('iframe-player');
  if (existingIframe) existingIframe.remove();

  dom.mainPlayer.style.display = 'block';
  applyPlaybackRate();
  updatePlayerToolState();

  let failureReported = false;
  const reportFailure = (reason) => {
    if (failureReported) return;
    failureReported = true;
    clearVideoWatchdog();
    console.warn(`[PLAYER] Reproducción no válida (${reason})`);

    if (onPlaybackFailed) {
      onPlaybackFailed({ reason, url, mediaType, fallbackUrl });
      return;
    }

    if (fallbackUrl) {
      console.warn(`[PLAYER] Fallback automático a iframe: ${fallbackUrl}`);
      dom.playingSubtitle.textContent = getFallbackMessage();
      loadIframePlayer(fallbackUrl);
    } else {
      stopVideoPlayer();
    }
  };

  dom.mainPlayer.onerror = () => {
    console.warn('[HTML5 Video] Error nativo detectado');
    reportFailure('media-error');
  };

  dom.mainPlayer.onplaying = () => {
    scheduleVideoWatchdog(reportFailure);
  };

  if (mediaType === 'hls') {
    const HlsLib = window.Hls;
    const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isSafariDesktop =
      /Safari/i.test(navigator.userAgent) &&
      !/Chrome|Chromium|CriOS|Edg|OPR|Android/i.test(navigator.userAgent);
    const nativeHls =
      (isAppleMobile || isSafariDesktop) &&
      dom.mainPlayer.canPlayType('application/vnd.apple.mpegurl') !== '';

    if (nativeHls) {
      // Safari/iOS reproducen HLS de forma nativa (incluido HEVC).
      console.log('[HLS] Usando reproducción nativa...');
      dom.mainPlayer.src = url;
      dom.mainPlayer.onloadedmetadata = () => {
        applyPlaybackRate();
        dom.mainPlayer.play().catch(() => {});
      };
    } else if (HlsLib && HlsLib.isSupported()) {
      console.log('[HLS.js] Inicializando streaming HLS...');

      const hls = new HlsLib(HLS_CONFIG);
      hlsInstance = hls;
      let networkRetried = false;
      let mediaRetried = false;

      hls.loadSource(url);
      hls.attachMedia(dom.mainPlayer);
      hls.on(HlsLib.Events.MANIFEST_PARSED, () => {
        const playableIndexes = hls.levels
          .map((level, index) => (isHlsLevelPlayable(level) ? index : -1))
          .filter((index) => index !== -1);

        if (hls.levels.length > 0 && playableIndexes.length === 0) {
          reportFailure('video-unsupported');
          return;
        }

        if (
          playableIndexes.length > 0 &&
          playableIndexes.length < hls.levels.length
        ) {
          hls.autoLevelCapping = Math.max(...playableIndexes);
        }

        applyPlaybackRate();
        dom.mainPlayer.play().catch(() => console.log('Auto-play bloqueado'));
      });

      hls.on(HlsLib.Events.ERROR, (_event, data) => {
        if (!data.fatal || hlsInstance !== hls) return;

        const statusCode = data.response?.code;
        const permanentNetworkError =
          data.details === 'manifestLoadError' ||
          [401, 403, 404].includes(statusCode);

        if (
          data.type === HlsLib.ErrorTypes.NETWORK_ERROR &&
          !networkRetried &&
          !permanentNetworkError
        ) {
          networkRetried = true;
          console.log('[HLS] Error de red fatal, reintentando...');
          hls.startLoad();
          window.setTimeout(() => {
            if (hlsInstance !== hls) return;
            if (dom.mainPlayer.paused || dom.mainPlayer.readyState === 0) {
              reportFailure('network-error');
            }
          }, 4000);
          return;
        }

        if (data.type === HlsLib.ErrorTypes.NETWORK_ERROR) {
          reportFailure('network-error');
          return;
        }

        if (data.type === HlsLib.ErrorTypes.MEDIA_ERROR && !mediaRetried) {
          mediaRetried = true;
          console.log('[HLS] Error multimedia, recuperando...');
          hls.recoverMediaError();
          return;
        }

        reportFailure(
          data.type === HlsLib.ErrorTypes.MEDIA_ERROR
            ? 'media-error'
            : 'hls-fatal'
        );
      });
    } else {
      reportFailure('hls-unsupported');
    }
  } else {
    dom.mainPlayer.src = url;
    dom.mainPlayer.load();
    dom.mainPlayer.oncanplay = () => {
      applyPlaybackRate();
      dom.mainPlayer.play().catch(() => {});
    };
  }
}

/**
 * Detiene el reproductor, destruye HLS y elimina el iframe activo.
 */
export function stopVideoPlayer() {
  clearVideoWatchdog();
  clearPendingSeek();

  const currentTime = Number(dom.mainPlayer.currentTime) || 0;
  const duration = Number(dom.mainPlayer.duration) || 0;

  dom.mainPlayer.pause();

  if (currentTime > 0) {
    window.dispatchEvent(
      new CustomEvent('player:stop', {
        detail: { currentTime, duration }
      })
    );
  }

  dom.mainPlayer.removeAttribute('src');
  dom.mainPlayer.load();
  dom.mainPlayer.onerror = null;
  dom.mainPlayer.oncanplay = null;
  dom.mainPlayer.onloadedmetadata = null;
  dom.mainPlayer.onplaying = null;

  if (hlsInstance) {
    hlsInstance.destroy();
    hlsInstance = null;
  }

  const iframe = document.getElementById('iframe-player');
  if (iframe) {
    iframe.src = 'about:blank';
    iframe.remove();
  }

  updatePlayerToolState();
}

/**
 * Reproduce un servidor mediante iframe.
 * @param {string} embedUrl
 */
export function loadIframePlayer(embedUrl) {
  stopVideoPlayer();
  dom.mainPlayer.style.display = 'none';

  const iframe = document.createElement('iframe');
  iframe.id = 'iframe-player';
  iframe.src = embedUrl;
  iframe.style.position = 'absolute';
  iframe.style.top = '0';
  iframe.style.left = '0';
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.setAttribute('allowfullscreen', 'true');

  dom.videoContainer.appendChild(iframe);

  dom.playerExternalBtn.style.display = 'flex';
  dom.playerExternalBtn.href = embedUrl;

  updatePlayerToolState();
  hideVideoLoader();
}
