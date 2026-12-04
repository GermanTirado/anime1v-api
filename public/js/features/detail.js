/* ==========================================================================
   Detalle del anime y lista de episodios
   ========================================================================== */

import { animeApi } from '../api.js';
import { navigate, routes } from '../navigation.js';
import { state } from '../state.js';
import { dom } from '../ui/dom.js';
import { showApiError } from '../ui/toast.js';
import { showView } from '../ui/views.js';
import { escapeHtml } from '../utils/html.js';
import { updateFavoriteButton } from './library.js';

let detailRequestId = 0;

const ANIME_STATUS_DEFINITIONS = [
  {
    key: 'ongoing',
    label: 'En emisión',
    tokens: [
      'en emision',
      'emision',
      'emitiendose',
      'en curso',
      'en transmision',
      'airing',
      'ongoing',
      'currently',
      'current'
    ]
  },
  {
    key: 'concluido',
    label: 'Finalizado',
    tokens: [
      'concluido',
      'finalizado',
      'finalizada',
      'completado',
      'completo',
      'completa',
      'terminado',
      'completed',
      'finished',
      'ended'
    ]
  },
  {
    key: 'upcoming',
    label: 'Próximamente',
    tokens: [
      'proximamente',
      'proximo',
      'proxima',
      'por estrenar',
      'proximo estreno',
      'upcoming',
      'not yet aired',
      'estreno',
      'estrenar'
    ]
  },
  {
    key: 'paused',
    label: 'En pausa',
    tokens: ['en pausa', 'pausado', 'pausada', 'hiatus', 'on hold', 'suspendido']
  },
  {
    key: 'cancelled',
    label: 'Cancelado',
    tokens: ['cancelado', 'cancelada', 'cancelled', 'canceled', 'dropped']
  }
];

/**
 * Normaliza el estado que entrega cada proveedor y devuelve su etiqueta
 * y la clase visual que le corresponde.
 * @param {string|{ name?: string }|null|undefined} status
 * @returns {{ key: string, label: string }}
 */
function normalizeAnimeStatus(status) {
  const raw =
    typeof status === 'string'
      ? status.trim()
      : typeof status?.name === 'string'
        ? status.name.trim()
        : '';

  const normalized = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (!normalized) {
    return { key: 'unknown', label: 'Desconocido' };
  }

  const definition = ANIME_STATUS_DEFINITIONS.find((item) =>
    item.tokens.some(
      (token) => normalized === token || normalized.includes(token)
    )
  );

  return definition
    ? { key: definition.key, label: definition.label }
    : { key: 'unknown', label: raw || 'Desconocido' };
}

/**
 * Carga la información del anime y la pinta en el panel de detalle.
 * @param {string} animeUrl
 * @param {{ show?: boolean }} options
 */
export async function loadAnimeDetail(animeUrl, { show = true } = {}) {
  const requestId = ++detailRequestId;

  if (show) {
    showView('detail');
  }

  state.currentAnimeUrl = animeUrl;
  state.currentAnimeData = null;

  dom.animeTitle.textContent = 'Cargando detalles...';
  dom.animeDescription.textContent =
    'Obteniendo información del catálogo...';
  dom.animeType.textContent = 'Anime';
  dom.animePoster.style.backgroundImage = 'none';
  dom.animeGenres.innerHTML = '';
  dom.animeStatus.textContent = '';
  dom.animeStatus.className = 'anime-status';
  updateFavoriteButton({ url: animeUrl });
  dom.episodesGrid.innerHTML =
    '<div style="grid-column:1/-1; text-align:center;">Cargando lista de capítulos...</div>';

  try {
    const responseData = await animeApi.getInfo(animeUrl);

    if (requestId !== detailRequestId) return;

    if (responseData.success && responseData.data) {
      state.currentAnimeData = responseData.data;
      renderAnimeDetail(state.currentAnimeData);
    } else {
      dom.animeTitle.textContent = 'Error al cargar';
      dom.animeDescription.textContent =
        'No se pudo recuperar la información del anime.';
      dom.animeStatus.textContent = 'Desconocido';
      dom.animeStatus.className = 'anime-status anime-status-unknown';
      dom.episodesGrid.innerHTML =
        '<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);">No se pudieron cargar los episodios.</div>';
      showApiError(new Error('El proveedor no devolvió información del anime.'), {
        retry: () => loadAnimeDetail(animeUrl, { show }),
      });
    }
  } catch (err) {
    if (requestId !== detailRequestId) return;

    console.error('Error al cargar detalle:', err);
    dom.animeTitle.textContent = 'Error';
    dom.animeDescription.textContent =
      'Ocurrió una falla de red al contactar con el backend.';
    dom.animeStatus.textContent = 'Desconocido';
    dom.animeStatus.className = 'anime-status anime-status-unknown';
    dom.episodesGrid.innerHTML =
      '<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);">No se pudieron cargar los episodios.</div>';
    showApiError(err, { retry: () => loadAnimeDetail(animeUrl, { show }) });
  }
}

/**
 * @param {object} data
 */
function renderAnimeDetail(data) {
  dom.animeTitle.textContent = data.title;
  dom.animeDescription.textContent =
    data.description || 'Sin sinopsis disponible.';
  dom.animeType.textContent = data.type || 'Serie';

  const status = normalizeAnimeStatus(data.status);
  dom.animeStatus.textContent = status.label;
  dom.animeStatus.className = `anime-status anime-status-${status.key}`;
  dom.animeStatus.dataset.status = status.key;
  dom.animeStatus.title = `Estado: ${status.label}`;

  updateFavoriteButton({
    ...data,
    url: state.currentAnimeUrl || data.url || '',
  });

  // Póster
  const posterUrl = animeApi.imageUrl(data.image);
  dom.animePoster.style.backgroundImage = posterUrl
    ? `url("${posterUrl}")`
    : 'none';

  // Géneros
  dom.animeGenres.innerHTML = '';
  if (data.genres && data.genres.length > 0) {
    data.genres.forEach((genre) => {
      const tag = document.createElement('span');
      tag.className = 'genre-tag';
      tag.textContent = genre.name;
      dom.animeGenres.appendChild(tag);
    });
  }

  // Episodios
  dom.episodesGrid.innerHTML = '';
  if (data.episodes && data.episodes.length > 0) {
    const sortedEps = [...data.episodes].sort(
      (a, b) => parseFloat(a.number) - parseFloat(b.number)
    );

    sortedEps.forEach((ep) => {
      const btn = document.createElement('button');
      btn.className = 'episode-btn';
      btn.innerHTML = `<i class="fa-solid fa-play" style="font-size:12px; margin-right:4px;"></i> Ep ${escapeHtml(ep.number)}`;

      btn.addEventListener('click', () => {
        navigate(
          routes.episode(ep.url, {
            number: ep.number,
            animeUrl: state.currentAnimeUrl,
            variant: state.preferredVariant,
          })
        );
      });

      dom.episodesGrid.appendChild(btn);
    });
  } else {
    dom.episodesGrid.innerHTML =
      '<div style="grid-column:1/-1; text-align:center; color:var(--text-muted);">No se encontraron episodios disponibles para ver online.</div>';
  }
}
