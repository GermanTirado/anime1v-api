/* ==========================================================================
   Detalle del anime y lista de episodios
   ========================================================================== */

import { animeApi } from '../api.js';
import { navigate, routes } from '../navigation.js';
import { state } from '../state.js';
import { dom } from '../ui/dom.js';
import { showView } from '../ui/views.js';
import { escapeHtml } from '../utils/html.js';

/**
 * Carga la información del anime y la pinta en el panel de detalle.
 * @param {string} animeUrl
 * @param {{ show?: boolean }} options
 */
export async function loadAnimeDetail(animeUrl, { show = true } = {}) {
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
  dom.episodesGrid.innerHTML =
    '<div style="grid-column:1/-1; text-align:center;">Cargando lista de capítulos...</div>';

  try {
    const responseData = await animeApi.getInfo(animeUrl);

    if (responseData.success && responseData.data) {
      state.currentAnimeData = responseData.data;
      renderAnimeDetail(state.currentAnimeData);
    } else {
      dom.animeTitle.textContent = 'Error al cargar';
      dom.animeDescription.textContent =
        'No se pudo recuperar la información del anime.';
    }
  } catch (err) {
    console.error('Error al cargar detalle:', err);
    dom.animeTitle.textContent = 'Error';
    dom.animeDescription.textContent =
      'Ocurrió una falla de red al contactar con el backend.';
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
