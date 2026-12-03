/* ==========================================================================
   Episodios: servidores y resolución multi-servidor en cascada
   ========================================================================== */

import { animeApi } from '../api.js';
import { SUPPORTED_SERVER_KEYWORDS } from '../config.js';
import { state } from '../state.js';
import { dom } from '../ui/dom.js';
import { hideVideoLoader, showVideoLoader } from '../ui/feedback.js';
import { showView } from '../ui/views.js';
import { escapeHtml } from '../utils/html.js';
import {
  loadIframePlayer,
  startVideoPlayer,
  stopVideoPlayer,
} from '../media/player.js';

/**
 * @param {{ server?: string, url?: string }} server
 * @returns {boolean}
 */
function isSupportedServer(server) {
  const searchable = `${server.server || ''} ${server.url || ''}`.toLowerCase();
  return SUPPORTED_SERVER_KEYWORDS.some((keyword) =>
    searchable.includes(keyword)
  );
}

function getServerButton(index) {
  return dom.serversList.querySelector(`.server-btn[data-idx="${index}"]`);
}

function clearServerButtonStates() {
  dom.serversList.querySelectorAll('.server-btn').forEach((btn) => {
    btn.classList.remove('active', 'server-trying');
  });
}

function configurePlayerControls(episodeNumber) {
  if (state.currentAnimeData && state.currentAnimeData.episodes) {
    const eps = [...state.currentAnimeData.episodes].sort(
      (a, b) => parseFloat(a.number) - parseFloat(b.number)
    );
    const currentNum = parseFloat(episodeNumber);
    const currentIdx = eps.findIndex(
      (ep) => parseFloat(ep.number) === currentNum
    );

    const prevEp = currentIdx > 0 ? eps[currentIdx - 1] : null;
    const nextEp =
      currentIdx !== -1 && currentIdx < eps.length - 1
        ? eps[currentIdx + 1]
        : null;

    if (prevEp) {
      dom.playerPrevBtn.disabled = false;
      dom.playerPrevBtn.onclick = () => playEpisode(prevEp.url, prevEp.number);
    } else {
      dom.playerPrevBtn.disabled = true;
      dom.playerPrevBtn.onclick = null;
    }

    if (nextEp) {
      dom.playerNextBtn.disabled = false;
      dom.playerNextBtn.onclick = () => playEpisode(nextEp.url, nextEp.number);
    } else {
      dom.playerNextBtn.disabled = true;
      dom.playerNextBtn.onclick = null;
    }
  }

  // showView('search') se encarga de detener el reproductor al salir.
  dom.playerCatalogBtn.onclick = () => showView('search');
}

/**
 * Carga los servidores del episodio y arranca la resolución.
 * @param {string} episodeUrl
 * @param {string | number} episodeNumber
 */
export async function playEpisode(episodeUrl, episodeNumber) {
  showView('player');
  stopVideoPlayer();
  state.currentEpisodeNumber = episodeNumber;

  dom.playingTitle.textContent =
    state.currentAnimeData?.title || 'Reproducción';
  dom.playingSubtitle.textContent = `Cargando Episodio ${episodeNumber}...`;

  dom.playerExternalBtn.style.display = 'none';
  dom.playerExternalBtn.href = '#';

  configurePlayerControls(episodeNumber);

  showVideoLoader(`
    <div class="spinner"></div>
    <p>Obteniendo servidores del episodio ${escapeHtml(episodeNumber)}...</p>
  `);
  dom.serversList.innerHTML =
    '<div style="color:var(--text-muted);">Consultando servidores de video...</div>';

  try {
    const responseData = await animeApi.getEpisode(episodeUrl);

    if (responseData.success && responseData.data?.servers?.sub) {
      await resolveMultiServer(responseData.data.servers.sub);
    } else {
      dom.playingSubtitle.textContent = 'Error al obtener servidores';
      showVideoLoader(
        '<i class="fa-solid fa-face-frown" style="font-size:36px; color:var(--accent-purple);"></i> <p>No se encontraron servidores de streaming para este episodio.</p>'
      );
    }
  } catch (err) {
    console.error('Error al obtener servidores:', err);
    dom.playingSubtitle.textContent = 'Error de red';
    showVideoLoader(
      '<i class="fa-solid fa-triangle-exclamation" style="font-size:36px; color:#ff3838;"></i> <p>Falla al contactar con la API.</p>'
    );
  }
}

/**
 * Envía todos los servidores soportados al backend para resolver el primero
 * que devuelva un stream directo. Si todos fallan, usa el primero en iframe.
 * @param {Array<{ server: string, url: string }>} servers
 */
async function resolveMultiServer(servers) {
  const supportedServers = servers.filter(isSupportedServer);

  renderServerButtons(servers, supportedServers);

  if (supportedServers.length === 0) {
    const firstServer = servers[0];

    if (firstServer) {
      dom.playingSubtitle.textContent = `Reproduciendo Episodio ${state.currentEpisodeNumber} (Iframe: ${firstServer.server})`;
      loadIframePlayer(firstServer.url);
    } else {
      showVideoLoader('<p>No hay reproductores disponibles.</p>');
    }
    return;
  }

  showVideoLoader(`
    <div class="spinner"></div>
    <p>Probando ${supportedServers.length} servidor${supportedServers.length > 1 ? 'es' : ''} en cascada para encontrar el mejor stream sin anuncios...</p>
  `);

  // Marcar el primer servidor soportado como "en prueba".
  const firstSupportedBtn = getServerButton(servers.indexOf(supportedServers[0]));
  if (firstSupportedBtn) {
    firstSupportedBtn.classList.add('server-trying');
  }

  try {
    const responseData = await animeApi.resolve(
      supportedServers.map((server) => server.url)
    );

    dom.serversList.querySelectorAll('.server-btn').forEach((btn) => {
      btn.classList.remove('server-trying');
    });

    if (responseData.success && responseData.streamUrl) {
      const resolvedFrom = responseData.resolvedFrom || '';

      const winnerIdx = servers.findIndex(
        (server) => server.url === resolvedFrom
      );
      if (winnerIdx !== -1) {
        const winBtn = getServerButton(winnerIdx);
        if (winBtn) winBtn.classList.add('active');
      }

      // Marcar como fallidos los servidores soportados anteriores al ganador.
      const winnerSupportedIdx = supportedServers.findIndex(
        (server) => server.url === resolvedFrom
      );
      for (let i = 0; i < winnerSupportedIdx; i++) {
        const failBtn = getServerButton(servers.indexOf(supportedServers[i]));
        if (failBtn) failBtn.classList.add('server-failed');
      }

      console.log(
        `[CASCADA] Stream resuelto exitosamente desde: ${resolvedFrom}`
      );
      dom.playingSubtitle.textContent = `Streaming Directo Limpio (${responseData.server}) — Capítulo ${state.currentEpisodeNumber}`;

      hideVideoLoader();
      startVideoPlayer(
        responseData.streamUrl,
        responseData.mediaType,
        servers[0]?.url
      );
    } else {
      throw new Error('Cascada agotada — ningún servidor devolvió stream');
    }
  } catch (err) {
    console.warn(`[CASCADA] Todos los servidores fallaron:`, err.message);

    dom.serversList.querySelectorAll('.server-btn').forEach((btn) => {
      btn.classList.remove('server-trying');
    });
    supportedServers.forEach((server) => {
      const failBtn = getServerButton(servers.indexOf(server));
      if (failBtn) failBtn.classList.add('server-failed');
    });

    dom.playingSubtitle.textContent = `Reproduciendo Episodio ${state.currentEpisodeNumber} (Iframe de Respaldo)`;

    if (servers[0]) {
      loadIframePlayer(servers[0].url);
    } else {
      showVideoLoader('<p>No hay reproductores disponibles.</p>');
    }
  }
}

/**
 * Pinta los botones de todos los servidores disponibles.
 * @param {Array<{ server: string, url: string }>} allServers
 * @param {Array<object>} supportedServers
 */
function renderServerButtons(allServers, supportedServers) {
  dom.serversList.innerHTML = '';

  allServers.forEach((server, idx) => {
    const isSupported = supportedServers.includes(server);
    const btn = document.createElement('button');
    btn.className = 'server-btn';
    btn.setAttribute('data-idx', idx);

    const serverName = escapeHtml(server.server);

    if (isSupported) {
      btn.innerHTML = `<i class="fa-solid fa-bolt"></i> ${serverName} (Sin Anuncios)`;
    } else {
      btn.innerHTML = `<i class="fa-solid fa-external-link"></i> ${serverName} (Iframe)`;
    }

    btn.addEventListener('click', () => {
      clearServerButtonStates();
      btn.classList.add('active');

      if (isSupported) {
        resolveSingleServer(server.url, server.server);
      } else {
        dom.playingSubtitle.textContent = `Reproduciendo Episodio ${state.currentEpisodeNumber} (Iframe: ${server.server})`;
        loadIframePlayer(server.url);
      }
    });

    dom.serversList.appendChild(btn);
  });
}

/**
 * Resuelve un único servidor (clic manual del usuario).
 * @param {string} embedUrl
 * @param {string} serverName
 */
async function resolveSingleServer(embedUrl, serverName) {
  showVideoLoader(`
    <div class="spinner"></div>
    <p>Resolviendo enlace nativo de <strong>${escapeHtml(serverName)}</strong>...</p>
  `);
  stopVideoPlayer();

  try {
    const responseData = await animeApi.resolveOne(embedUrl);

    if (responseData.success && responseData.streamUrl) {
      console.log(
        `[STREAMING] Enlace directo resuelto: ${responseData.streamUrl}`
      );
      dom.playingSubtitle.textContent = `Streaming Directo (${serverName}) — Capítulo ${state.currentEpisodeNumber}`;

      hideVideoLoader();
      startVideoPlayer(
        responseData.streamUrl,
        responseData.mediaType,
        embedUrl
      );
    } else {
      throw new Error('No se devolvió un enlace válido');
    }
  } catch (err) {
    console.warn(
      `[RESOLVER] Falló resolución de ${serverName}:`,
      err.message
    );
    dom.playingSubtitle.textContent = `Reproduciendo Episodio ${state.currentEpisodeNumber} (Iframe: ${serverName})`;
    loadIframePlayer(embedUrl);
  }
}
