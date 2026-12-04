/* ==========================================================================
   Episodios: SUB/DUB, servidores, resolución en cascada y auto-siguiente
   ========================================================================== */

import { animeApi } from '../api.js';
import { SUPPORTED_SERVER_KEYWORDS } from '../config.js';
import { navigate, normalizeVariant, replaceHash, routes } from '../navigation.js';
import { state } from '../state.js';
import { dom } from '../ui/dom.js';
import { hideVideoLoader, showVideoLoader } from '../ui/feedback.js';
import { showApiError, showInfo } from '../ui/toast.js';
import { showView } from '../ui/views.js';
import { escapeHtml } from '../utils/html.js';
import { loadIframePlayer, startVideoPlayer, stopVideoPlayer } from '../media/player.js';
import {
  getResumeTime,
  markEpisodeCompleted,
  recordEpisodeStart,
  updateEpisodeProgress
} from './library.js';

const VARIANT_STORAGE_KEY = 'cypher-variant';
const AUTONEXT_SECONDS = 5;

let episodeRequestId = 0;
let currentEpisodeData = null;
let preferredVariant = readPreferredVariant();
let currentVariant = preferredVariant;
let currentServers = [];
let lastSelectedServer = null;
let lastAttemptedServer = null;
let failedServers = new Set();
let nextEpisode = null;
let autonextTimer = null;
let pendingResumeTime = 0;

state.currentVariant = currentVariant;
state.preferredVariant = preferredVariant;

function readPreferredVariant() {
  try {
    return normalizeVariant(localStorage.getItem(VARIANT_STORAGE_KEY)) || 'SUB';
  } catch (_error) {
    return 'SUB';
  }
}

function persistPreferredVariant(variant) {
  try {
    localStorage.setItem(VARIANT_STORAGE_KEY, variant);
  } catch (_error) {
    // La preferencia funciona durante la sesión aunque no se pueda persistir.
  }
}

function getVariantServers(data, variant) {
  const serverKey = variant === 'DUB' ? 'dub' : 'sub';
  const primary = data?.servers?.[serverKey];
  const fallback = data?.streamLinks?.[variant];
  const list =
    Array.isArray(primary) && primary.length > 0
      ? primary
      : Array.isArray(fallback)
        ? fallback
        : [];

  const seen = new Set();

  return list
    .filter((server) => {
      const url =
        server && typeof server.url === 'string' ? server.url.trim() : '';
      if (!url || seen.has(url)) return false;
      seen.add(url);
      return true;
    })
    .map((server) => ({ ...server, url: server.url.trim() }));
}

function getVariantAvailability(data) {
  return {
    SUB: getVariantServers(data, 'SUB').length,
    DUB: getVariantServers(data, 'DUB').length
  };
}

function updateVariantToggle(availability) {
  const hasAnyVariant = availability.SUB + availability.DUB > 0;
  dom.variantSelection.hidden = !hasAnyVariant;

  dom.variantSwitch.querySelectorAll('.variant-btn').forEach((button) => {
    const variant = button.dataset.variant;
    const available = (availability[variant] || 0) > 0;
    const active = variant === currentVariant;

    button.classList.toggle('active', active);
    button.disabled = !available;
    button.setAttribute('aria-pressed', String(active));
    button.title = available
      ? `Reproducir en ${variant}`
      : `Sin servidores ${variant} para este episodio`;
  });
}

function isSupportedServer(server) {
  const searchable = `${server?.server || ''} ${server?.url || ''}`.toLowerCase();
  return SUPPORTED_SERVER_KEYWORDS.some((keyword) =>
    searchable.includes(keyword)
  );
}

/**
 * MP4Upload entrega AV1 Main 10-bit. Muchos navegadores decodifican el AAC
 * pero no el vídeo, dejando audio con la imagen en negro.
 * @returns {boolean}
 */
function canPlayAv1TenBit() {
  const codec = 'video/mp4; codecs="av01.0.10M.10"';

  try {
    if (
      typeof MediaSource !== 'undefined' &&
      typeof MediaSource.isTypeSupported === 'function'
    ) {
      return MediaSource.isTypeSupported(codec);
    }

    return document.createElement('video').canPlayType(codec) !== '';
  } catch (_error) {
    return true;
  }
}

function isKnownIncompatibleIframe(server) {
  const searchable = `${server?.server || ''} ${server?.url || ''}`.toLowerCase();
  return searchable.includes('mp4upload') && !canPlayAv1TenBit();
}

function findServerByUrl(url) {
  return currentServers.find((server) => server.url === url) || null;
}

function markServerFailed(server) {
  if (!server?.url) return;
  failedServers.add(server.url);

  const index = currentServers.findIndex((item) => item.url === server.url);
  if (index === -1) return;

  const button = getServerButton(index);
  if (!button) return;

  button.classList.remove('active', 'server-trying');
  button.classList.add('server-failed');
}

function findNextDirectServer() {
  return currentServers
    .filter(isSupportedServer)
    .find((server) => !failedServers.has(server.url));
}

/**
 * Devuelve el segundo desde el que debe arrancar el siguiente stream.
 * Prioriza la posición actual al cambiar de servidor y, si aún no hay
 * reproducción, el punto de reanudación guardado en la biblioteca.
 * @returns {number}
 */
function getPlaybackStartAt() {
  const current = Number(dom.mainPlayer.currentTime) || 0;
  return current > 5 ? current : pendingResumeTime;
}

/**
 * Usa un iframe como último recurso. Si el fallo fue de códec, evita
 * reutilizar el mismo servidor y descarta los que sabemos incompatibles.
 * @param {Array<{ server: string, url: string }>} servers
 * @param {string} reason
 */
function fallbackToIframe(servers, reason) {
  const candidates = Array.isArray(servers)
    ? servers.filter((server) => server?.url)
    : [];

  if (candidates.length === 0) {
    showVideoLoader('<p>No hay reproductores disponibles.</p>');
    return;
  }

  let preferred = null;

  if (reason === 'video-unsupported') {
    preferred =
      candidates.find(
        (server) =>
          !failedServers.has(server.url) && !isKnownIncompatibleIframe(server)
      ) || null;
  }

  if (!preferred && lastAttemptedServer) {
    preferred =
      candidates.find(
        (server) => server.url === lastAttemptedServer.url
      ) || null;
  }

  if (!preferred) {
    preferred =
      candidates.find((server) => !isKnownIncompatibleIframe(server)) ||
      candidates[0];
  }

  lastSelectedServer = preferred;

  const index = currentServers.findIndex(
    (server) => server.url === preferred.url
  );
  if (index !== -1) {
    const button = getServerButton(index);
    if (button) {
      button.classList.remove('server-failed');
      button.classList.add('active');
    }
  }

  const suffix =
    reason === 'video-unsupported'
      ? ' · Tu navegador no decodifica este vídeo; prueba otro servidor'
      : isKnownIncompatibleIframe(preferred)
        ? ' · AV1 de 10 bits no compatible con tu navegador'
        : '';

  dom.playingSubtitle.textContent = `Episodio ${state.currentEpisodeNumber} · ${currentVariant} (Iframe: ${preferred.server || 'Servidor'})${suffix}`;
  loadIframePlayer(preferred.url);
}

/**
 * Pasa al siguiente servidor directo pendiente o cae al iframe.
 * @param {string} reason
 * @returns {boolean} true si encontró otro servidor directo
 */
function continueWithNextServer(reason) {
  const next = findNextDirectServer();

  if (!next) {
    fallbackToIframe(currentServers, reason);
    return false;
  }

  dom.playingSubtitle.textContent = `Episodio ${state.currentEpisodeNumber} · ${currentVariant} · Probando ${next.server || 'servidor'}...`;
  resolveSingleServer(next.url, next.server || 'Servidor', { server: next });
  return true;
}

function handlePlaybackFailure(server, reason) {
  if (server) markServerFailed(server);
  stopVideoPlayer();
  continueWithNextServer(reason);
}

function getServerButton(index) {
  return dom.serversList.querySelector(`.server-btn[data-idx="${index}"]`);
}

function clearServerButtonStates() {
  dom.serversList.querySelectorAll('.server-btn').forEach((button) => {
    button.classList.remove('active', 'server-trying');
  });
}

function navigateToEpisode(episode) {
  if (!episode?.url) return;

  navigate(
    routes.episode(episode.url, {
      number: episode.number,
      animeUrl: state.currentAnimeUrl,
      variant: state.preferredVariant
    })
  );
}

function configurePlayerControls(episodeNumber) {
  nextEpisode = null;

  if (state.currentAnimeData?.episodes?.length) {
    const episodes = [...state.currentAnimeData.episodes].sort(
      (a, b) => parseFloat(a.number) - parseFloat(b.number)
    );
    const currentNumber = parseFloat(episodeNumber);
    const currentIndex = episodes.findIndex(
      (episode) => parseFloat(episode.number) === currentNumber
    );

    const previousEpisode = currentIndex > 0 ? episodes[currentIndex - 1] : null;
    const followingEpisode =
      currentIndex !== -1 && currentIndex < episodes.length - 1
        ? episodes[currentIndex + 1]
        : null;

    if (previousEpisode) {
      dom.playerPrevBtn.disabled = false;
      dom.playerPrevBtn.onclick = () => navigateToEpisode(previousEpisode);
    } else {
      dom.playerPrevBtn.disabled = true;
      dom.playerPrevBtn.onclick = null;
    }

    if (followingEpisode) {
      nextEpisode = followingEpisode;
      dom.playerNextBtn.disabled = false;
      dom.playerNextBtn.onclick = () => navigateToEpisode(followingEpisode);
    } else {
      dom.playerNextBtn.disabled = true;
      dom.playerNextBtn.onclick = null;
    }
  } else {
    dom.playerPrevBtn.disabled = true;
    dom.playerPrevBtn.onclick = null;
    dom.playerNextBtn.disabled = true;
    dom.playerNextBtn.onclick = null;
  }

  dom.playerCatalogBtn.onclick = () => navigate(routes.home());
}

/**
 * Carga los servidores del episodio y arranca la resolución.
 * @param {string} episodeUrl
 * @param {string | number} episodeNumber
 * @param {{ variant?: string | null }} options
 */
export async function playEpisode(episodeUrl, episodeNumber, { variant = null } = {}) {
  const requestId = ++episodeRequestId;

  cancelAutoNext();
  showView('player');
  stopVideoPlayer();
  pendingResumeTime = 0;

  currentEpisodeData = null;
  currentServers = [];
  lastSelectedServer = null;
  lastAttemptedServer = null;
  failedServers = new Set();
  state.currentEpisodeNumber = episodeNumber;
  state.currentEpisodeUrl = episodeUrl;

  const requestedVariant = normalizeVariant(variant);
  if (requestedVariant) {
    preferredVariant = requestedVariant;
    state.preferredVariant = requestedVariant;
    persistPreferredVariant(requestedVariant);
  }

  dom.playingTitle.textContent = state.currentAnimeData?.title || 'Reproducción';
  dom.playingSubtitle.textContent = `Cargando Episodio ${episodeNumber}...`;
  dom.playerExternalBtn.style.display = 'none';
  dom.playerExternalBtn.href = '#';
  dom.variantSelection.hidden = true;

  configurePlayerControls(episodeNumber);

  showVideoLoader(`
    <div class="spinner"></div>
    <p>Obteniendo servidores del episodio ${escapeHtml(episodeNumber)}...</p>
  `);
  dom.serversList.innerHTML = '<div style="color:var(--text-muted);">Consultando servidores de video...</div>';

  try {
    const responseData = await animeApi.getEpisode(episodeUrl);

    if (requestId !== episodeRequestId) return;

    if (!responseData?.success || !responseData.data) {
      throw new Error(responseData?.message || 'Respuesta de episodio inválida');
    }

    currentEpisodeData = responseData.data;
    const availability = getVariantAvailability(currentEpisodeData);

    let chosenVariant = preferredVariant;
    if (!availability[chosenVariant]) {
      chosenVariant = availability.SUB > 0 ? 'SUB' : availability.DUB > 0 ? 'DUB' : 'SUB';
    }

    currentVariant = chosenVariant;
    state.currentVariant = chosenVariant;
    updateVariantToggle(availability);

    pendingResumeTime = getResumeTime({
      animeUrl: state.currentAnimeUrl,
      episodeUrl,
      variant: chosenVariant
    });

    recordEpisodeStart({
      animeUrl: state.currentAnimeUrl,
      animeTitle:
        state.currentAnimeData?.title || currentEpisodeData?.title || '',
      image: state.currentAnimeData?.image,
      providerId: state.currentAnimeData?.providerId,
      episodeUrl,
      episodeNumber,
      variant: chosenVariant
    });

    const servers = getVariantServers(currentEpisodeData, chosenVariant);

    if (servers.length > 0) {
      dom.playingSubtitle.textContent = `Episodio ${episodeNumber} · ${chosenVariant}`;
      await resolveMultiServer(servers);
    } else {
      dom.playingSubtitle.textContent = `Episodio ${episodeNumber} · sin servidores`;
      dom.serversList.innerHTML = '<div style="color:var(--text-muted);">No hay servidores disponibles para este episodio.</div>';
      showVideoLoader(
        '<i class="fa-solid fa-face-frown" style="font-size:36px; color:var(--accent-indigo);"></i> <p>No se encontraron servidores de streaming para este episodio.</p>'
      );
      showInfo(
        'Sin servidores disponibles',
        'Este episodio no tiene enlaces de streaming para la variante seleccionada.'
      );
    }
  } catch (err) {
    if (requestId !== episodeRequestId) return;

    console.error('Error al obtener servidores:', err);
    dom.playingSubtitle.textContent = 'Error de red';
    showVideoLoader(
      '<i class="fa-solid fa-triangle-exclamation" style="font-size:36px; color:#ff3838;"></i> <p>Falla al contactar con la API.</p>'
    );
    showApiError(err, {
      retry: () => playEpisode(episodeUrl, episodeNumber, { variant: preferredVariant })
    });
  }
}

/**
 * Envía todos los servidores soportados al backend para resolver el primero
 * que devuelva un stream directo. Si todos fallan, usa el primero en iframe.
 * @param {Array<{ server: string, url: string }>} servers
 * @param {number} [requestToken]
 */
async function resolveMultiServer(servers, requestToken = episodeRequestId) {
  const token = requestToken;
  currentServers = servers;
  lastSelectedServer = null;
  lastAttemptedServer = null;
  failedServers = new Set();

  const supportedServers = servers.filter(isSupportedServer);

  renderServerButtons(servers, supportedServers);

  if (supportedServers.length === 0) {
    fallbackToIframe(servers, 'no-direct-servers');
    return;
  }

  showVideoLoader(`
    <div class="spinner"></div>
    <p>Probando ${supportedServers.length} servidor${supportedServers.length > 1 ? 'es' : ''} en cascada para encontrar el mejor stream sin anuncios...</p>
  `);

  const firstSupportedBtn = getServerButton(servers.indexOf(supportedServers[0]));
  if (firstSupportedBtn) {
    firstSupportedBtn.classList.add('server-trying');
  }

  try {
    const responseData = await animeApi.resolve(
      supportedServers.map((server) => server.url)
    );

    if (token !== episodeRequestId) return;

    dom.serversList.querySelectorAll('.server-btn').forEach((button) => {
      button.classList.remove('server-trying');
    });

    if (!responseData.success || !responseData.streamUrl) {
      throw new Error('Cascada agotada — ningún servidor devolvió stream');
    }

    const resolvedFrom = responseData.resolvedFrom || '';
    const winner =
      servers.find((server) => server.url === resolvedFrom) ||
      supportedServers[0];

    lastSelectedServer = winner;
    lastAttemptedServer = winner;

    const winnerIndex = servers.indexOf(winner);
    if (winnerIndex !== -1) {
      const winnerButton = getServerButton(winnerIndex);
      if (winnerButton) winnerButton.classList.add('active');
    }

    const winnerSupportedIndex = supportedServers.indexOf(winner);
    for (let index = 0; index < winnerSupportedIndex; index++) {
      const failedButton = getServerButton(
        servers.indexOf(supportedServers[index])
      );
      if (failedButton) failedButton.classList.add('server-failed');
    }

    console.log(
      `[CASCADA] Stream resuelto exitosamente desde: ${resolvedFrom}`
    );
    dom.playingSubtitle.textContent = `Streaming Directo (${responseData.server}) — Ep ${state.currentEpisodeNumber} · ${currentVariant}`;

    hideVideoLoader();
    startVideoPlayer(
      responseData.streamUrl,
      responseData.mediaType,
      winner?.url || servers[0]?.url,
      {
        startAt: getPlaybackStartAt(),
        onPlaybackFailed: ({ reason }) => {
          if (token !== episodeRequestId) return;
          handlePlaybackFailure(winner, reason);
        }
      }
    );
  } catch (err) {
    if (token !== episodeRequestId) return;

    console.warn('[CASCADA] Todos los servidores fallaron:', err.message);

    dom.serversList.querySelectorAll('.server-btn').forEach((button) => {
      button.classList.remove('server-trying');
    });
    supportedServers.forEach((server) => {
      failedServers.add(server.url);
      const failedButton = getServerButton(servers.indexOf(server));
      if (failedButton) failedButton.classList.add('server-failed');
    });

    lastSelectedServer = null;
    lastAttemptedServer = null;
    fallbackToIframe(servers, 'resolve-failed');
  }
}

/**
 * Pinta los botones de todos los servidores disponibles.
 * @param {Array<{ server: string, url: string }>} allServers
 * @param {Array<object>} supportedServers
 */
function renderServerButtons(allServers, supportedServers) {
  dom.serversList.innerHTML = '';

  allServers.forEach((server, index) => {
    const isSupported = supportedServers.includes(server);
    const button = document.createElement('button');
    button.className = 'server-btn';
    button.setAttribute('data-idx', index);

    const serverName = escapeHtml(server.server || 'Servidor');

    if (isSupported) {
      button.innerHTML = `<i class="fa-solid fa-bolt"></i> ${serverName} (Sin Anuncios)`;
    } else {
      button.innerHTML = `<i class="fa-solid fa-external-link"></i> ${serverName} (Iframe)`;
    }

    if (isKnownIncompatibleIframe(server)) {
      button.title =
        'AV1 de 10 bits: tu navegador no puede decodificar el vídeo de este servidor';
    }

    button.addEventListener('click', () => {
      clearServerButtonStates();
      button.classList.add('active');
      lastSelectedServer = server;
      lastAttemptedServer = server;

      if (isSupported) {
        resolveSingleServer(server.url, server.server || 'Servidor', { server });
        return;
      }

      if (isKnownIncompatibleIframe(server)) {
        markServerFailed(server);
        if (continueWithNextServer('video-unsupported')) return;
      }

      dom.playingSubtitle.textContent = `Episodio ${state.currentEpisodeNumber} · ${currentVariant} (Iframe: ${serverName})`;
      loadIframePlayer(server.url);
    });

    dom.serversList.appendChild(button);
  });
}

/**
 * Resuelve un único servidor (clic manual del usuario o reintento).
 * @param {string} embedUrl
 * @param {string} serverName
 * @param {{ server?: object | null, requestToken?: number }} [options]
 */
async function resolveSingleServer(embedUrl, serverName, options = {}) {
  const {
    server = findServerByUrl(embedUrl),
    requestToken = episodeRequestId
  } = options;
  const token = requestToken;

  cancelAutoNext();
  showVideoLoader(`
    <div class="spinner"></div>
    <p>Resolviendo enlace nativo de <strong>${escapeHtml(serverName)}</strong>...</p>
  `);
  const startAt = getPlaybackStartAt();
  stopVideoPlayer();

  try {
    const responseData = await animeApi.resolveOne(embedUrl);

    if (token !== episodeRequestId) return;

    if (responseData.success && responseData.streamUrl) {
      console.log(
        `[STREAMING] Enlace directo resuelto: ${responseData.streamUrl}`
      );
      lastAttemptedServer = server;
      dom.playingSubtitle.textContent = `Streaming Directo (${serverName}) — Ep ${state.currentEpisodeNumber} · ${currentVariant}`;

      hideVideoLoader();
      startVideoPlayer(
        responseData.streamUrl,
        responseData.mediaType,
        embedUrl,
        {
          startAt,
          onPlaybackFailed: ({ reason }) => {
            if (token !== episodeRequestId) return;
            handlePlaybackFailure(server, reason);
          }
        }
      );
    } else {
      throw new Error('No se devolvió un enlace válido');
    }
  } catch (err) {
    if (token !== episodeRequestId) return;

    console.warn(
      `[RESOLVER] Falló resolución de ${serverName}:`,
      err.message
    );

    if (server) markServerFailed(server);

    if (isKnownIncompatibleIframe(server) && continueWithNextServer('video-unsupported')) {
      return;
    }

    dom.playingSubtitle.textContent = `Episodio ${state.currentEpisodeNumber} · ${currentVariant} (Iframe: ${serverName})`;
    loadIframePlayer(embedUrl);
  }
}

/**
 * Reintenta el último servidor usado o vuelve a ejecutar la cascada.
 */
export async function retryCurrentPlayback() {
  if (!currentEpisodeData) {
    showVideoLoader('<p>No hay un episodio cargado para reintentar.</p>');
    return;
  }

  cancelAutoNext();

  const supportedServers = currentServers.filter(isSupportedServer);

  if (
    lastSelectedServer &&
    supportedServers.some((server) => server.url === lastSelectedServer.url)
  ) {
    failedServers.delete(lastSelectedServer.url);
    await resolveSingleServer(
      lastSelectedServer.url,
      lastSelectedServer.server || 'Servidor',
      { server: lastSelectedServer }
    );
    return;
  }

  if (supportedServers.length > 0) {
    await resolveMultiServer(currentServers);
    return;
  }

  if (currentServers.length > 0) {
    failedServers = new Set();
    fallbackToIframe(currentServers, 'retry');
    return;
  }

  showVideoLoader('<p>No hay servidores para reintentar.</p>');
}

async function handleVariantChange(variant) {
  if (!currentEpisodeData || variant === currentVariant) return;

  const availability = getVariantAvailability(currentEpisodeData);
  if ((availability[variant] || 0) === 0) return;

  const currentTime = Number(dom.mainPlayer.currentTime) || 0;
  const duration = Number(dom.mainPlayer.duration) || 0;

  cancelAutoNext();
  updateEpisodeProgress({ currentTime, duration }, { force: true });
  stopVideoPlayer();

  currentVariant = variant;
  preferredVariant = variant;
  state.currentVariant = variant;
  state.preferredVariant = variant;
  persistPreferredVariant(variant);
  pendingResumeTime = currentTime > 5 ? currentTime : 0;

  updateVariantToggle(availability);

  recordEpisodeStart({
    animeUrl: state.currentAnimeUrl,
    animeTitle:
      state.currentAnimeData?.title || currentEpisodeData?.title || '',
    image: state.currentAnimeData?.image,
    providerId: state.currentAnimeData?.providerId,
    episodeUrl: state.currentEpisodeUrl,
    episodeNumber: state.currentEpisodeNumber,
    variant,
    currentTime,
    duration
  });

  if (state.currentEpisodeUrl) {
    replaceHash(
      routes.episode(state.currentEpisodeUrl, {
        number: state.currentEpisodeNumber,
        animeUrl: state.currentAnimeUrl,
        variant
      })
    );
  }

  dom.playingSubtitle.textContent = `Episodio ${state.currentEpisodeNumber} · ${variant}`;
  dom.playerExternalBtn.style.display = 'none';

  const servers = getVariantServers(currentEpisodeData, variant);

  if (servers.length > 0) {
    await resolveMultiServer(servers);
  } else {
    dom.serversList.innerHTML =
      '<div style="color:var(--text-muted);">No hay servidores disponibles para esta variante.</div>';
    showVideoLoader('<p>No hay servidores disponibles para esta variante.</p>');
  }
}

function scheduleAutoNext() {
  if (!nextEpisode) return;

  cancelAutoNext();

  let remaining = AUTONEXT_SECONDS;
  dom.autonextCountdown.textContent = String(remaining);
  dom.autonextTitle.textContent = `Episodio ${nextEpisode.number}`;
  dom.autonextCard.hidden = false;

  autonextTimer = window.setInterval(() => {
    remaining -= 1;
    dom.autonextCountdown.textContent = String(Math.max(remaining, 0));

    if (remaining <= 0) {
      const target = nextEpisode;
      cancelAutoNext();
      if (target) navigateToEpisode(target);
    }
  }, 1000);
}

export function cancelAutoNext() {
  if (autonextTimer !== null) {
    clearInterval(autonextTimer);
    autonextTimer = null;
  }

  if (dom.autonextCard) {
    dom.autonextCard.hidden = true;
  }
}

export function initEpisodeControls() {
  dom.mainPlayer.addEventListener('ended', () => {
    markEpisodeCompleted();
    if (nextEpisode) scheduleAutoNext();
  });

  dom.mainPlayer.addEventListener('play', () => {
    if (!dom.mainPlayer.ended) cancelAutoNext();
  });

  dom.mainPlayer.addEventListener('playing', () => {
    pendingResumeTime = 0;
  });

  dom.mainPlayer.addEventListener('timeupdate', () => {
    updateEpisodeProgress({
      currentTime: dom.mainPlayer.currentTime,
      duration: dom.mainPlayer.duration
    });
  });

  dom.mainPlayer.addEventListener('pause', () => {
    if (dom.mainPlayer.ended) return;

    updateEpisodeProgress(
      {
        currentTime: dom.mainPlayer.currentTime,
        duration: dom.mainPlayer.duration
      },
      { force: true }
    );
  });

  window.addEventListener('player:stop', (event) => {
    const { currentTime = 0, duration = 0 } = event.detail || {};
    updateEpisodeProgress({ currentTime, duration }, { force: true });
  });

  window.addEventListener('player:stop', cancelAutoNext);

  dom.autonextNow.addEventListener('click', () => {
    const target = nextEpisode;
    cancelAutoNext();
    if (target) navigateToEpisode(target);
  });

  dom.autonextCancel.addEventListener('click', cancelAutoNext);
  dom.playerRetryBtn.addEventListener('click', () => {
    retryCurrentPlayback();
  });

  dom.variantSwitch.addEventListener('click', (event) => {
    const button = event.target.closest?.('.variant-btn');
    if (!button || button.disabled) return;

    const variant = normalizeVariant(button.dataset.variant);
    if (variant) handleVariantChange(variant);
  });
}
