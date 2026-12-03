/* ==========================================================================
   Reproductor multimedia: HLS, video nativo e iframe
   ========================================================================== */

import { HLS_CONFIG } from '../config.js';
import { state } from '../state.js';
import { dom } from '../ui/dom.js';
import { hideVideoLoader } from '../ui/feedback.js';

let hlsInstance = null;

function getFallbackMessage() {
  return `Reproduciendo Episodio ${state.currentEpisodeNumber} (Iframe de Respaldo)`;
}

/**
 * Inicia la reproducción de un stream (HLS o video nativo).
 * @param {string} url
 * @param {string} mediaType
 * @param {string | null} fallbackUrl
 */
export function startVideoPlayer(url, mediaType, fallbackUrl = null) {
  stopVideoPlayer();

  if (fallbackUrl) {
    dom.playerExternalBtn.style.display = 'flex';
    dom.playerExternalBtn.href = fallbackUrl;
  } else {
    dom.playerExternalBtn.style.display = 'none';
  }

  const existingIframe = document.getElementById('iframe-player');
  if (existingIframe) existingIframe.remove();

  dom.mainPlayer.style.display = 'block';

  let fallbackTriggered = false;
  const triggerFallback = () => {
    if (fallbackTriggered) return;
    fallbackTriggered = true;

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
    triggerFallback();
  };

  if (mediaType === 'hls') {
    const HlsLib = window.Hls;

    if (HlsLib && HlsLib.isSupported()) {
      console.log('[HLS.js] Inicializando streaming HLS...');

      const hls = new HlsLib(HLS_CONFIG);
      hlsInstance = hls;

      hls.loadSource(url);
      hls.attachMedia(dom.mainPlayer);
      hls.on(HlsLib.Events.MANIFEST_PARSED, () => {
        dom.mainPlayer.play().catch(() => console.log('Auto-play bloqueado'));
      });

      hls.on(HlsLib.Events.ERROR, (_event, data) => {
        if (!data.fatal || hlsInstance !== hls) return;

        switch (data.type) {
          case HlsLib.ErrorTypes.NETWORK_ERROR:
            console.log('[HLS] Error de red fatal, reintentando...');
            hls.startLoad();
            setTimeout(() => {
              if (hlsInstance !== hls) return;
              if (
                dom.mainPlayer.paused ||
                dom.mainPlayer.readyState === 0
              ) {
                triggerFallback();
              }
            }, 4000);
            break;
          case HlsLib.ErrorTypes.MEDIA_ERROR:
            console.log('[HLS] Error multimedia, recuperando...');
            hls.recoverMediaError();
            break;
          default:
            triggerFallback();
            break;
        }
      });
    } else if (dom.mainPlayer.canPlayType('application/vnd.apple.mpegurl')) {
      dom.mainPlayer.src = url;
      dom.mainPlayer.onloadedmetadata = () => {
        dom.mainPlayer.play().catch(() => {});
      };
    } else {
      triggerFallback();
    }
  } else {
    dom.mainPlayer.src = url;
    dom.mainPlayer.load();
    dom.mainPlayer.oncanplay = () => {
      dom.mainPlayer.play().catch(() => {});
    };
  }
}

/**
 * Detiene el reproductor, destruye HLS y elimina el iframe activo.
 */
export function stopVideoPlayer() {
  dom.mainPlayer.pause();
  dom.mainPlayer.removeAttribute('src');
  dom.mainPlayer.load();
  dom.mainPlayer.onerror = null;
  dom.mainPlayer.oncanplay = null;
  dom.mainPlayer.onloadedmetadata = null;

  if (hlsInstance) {
    hlsInstance.destroy();
    hlsInstance = null;
  }

  const iframe = document.getElementById('iframe-player');
  if (iframe) {
    iframe.src = 'about:blank';
    iframe.remove();
  }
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

  hideVideoLoader();
}
