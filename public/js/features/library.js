/* ==========================================================================
   Biblioteca personal: continuar viendo, favoritos e historial
   ========================================================================== */

import { animeApi } from '../api.js';
import { navigate, routes } from '../navigation.js';
import { getProviderLabel } from '../providers.js';
import { state } from '../state.js';
import { appendAnimeCards } from '../ui/cards.js';
import { dom } from '../ui/dom.js';
import { hideScrollSentinel } from '../ui/feedback.js';
import { showInfo, showSuccess } from '../ui/toast.js';
import { setActiveNav, setGenreFiltersVisible, showView } from '../ui/views.js';
import { escapeHtml } from '../utils/html.js';

const STORAGE_KEY = 'cypher-library-v1';
const MAX_HISTORY = 30;
const MAX_CONTINUE = 12;
const MIN_RESUME_SECONDS = 5;
const COMPLETED_RATIO = 0.95;
const PROGRESS_WRITE_INTERVAL_MS = 4000;

let lastProgressWriteAt = 0;

const PROVIDER_HOSTS = [
  ['jkanime.net', 'jkanime'],
  ['animeav1.com', 'animeav1'],
  ['animeflv.net', 'animeflv'],
  ['tioanime.com', 'tioanime'],
  ['monoschinos.com', 'monoschinos'],
  ['hentaila.com', 'hentaila']
];

function createEmptyLibrary() {
  return {
    version: 1,
    favorites: {},
    progress: {},
    history: []
  };
}

function readLibrary() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyLibrary();

    const parsed = JSON.parse(raw);
    return {
      version: 1,
      favorites:
        parsed && typeof parsed.favorites === 'object' && parsed.favorites
          ? parsed.favorites
          : {},
      progress:
        parsed && typeof parsed.progress === 'object' && parsed.progress
          ? parsed.progress
          : {},
      history: parsed && Array.isArray(parsed.history) ? parsed.history : []
    };
  } catch (_error) {
    return createEmptyLibrary();
  }
}

function writeLibrary(library) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(library));
  } catch (_error) {
    // La biblioteca sigue funcionando en memoria durante la sesión.
  }
}

function progressKey(animeUrl, episodeUrl) {
  return animeUrl || `episode:${episodeUrl}`;
}

function providerIdFromUrl(url) {
  if (!url) return '';

  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    const match = PROVIDER_HOSTS.find(
      ([domain]) => host === domain || host.endsWith(`.${domain}`)
    );
    return match ? match[1] : '';
  } catch (_error) {
    return '';
  }
}

function buildAnimeRecord(anime) {
  const url = anime?.url || state.currentAnimeUrl || '';
  const providerId =
    anime?.providerId || providerIdFromUrl(url) || anime?.provider || '';
  const provider = providerId ? getProviderLabel(providerId) : '';

  return {
    url,
    title: anime?.title || 'Anime sin título',
    image: anime?.image || '',
    provider,
    providerId,
    type: anime?.type || '',
    year: anime?.year || '',
    status: anime?.status || ''
  };
}

function upsertHistory(library, entry) {
  library.history = library.history
    .filter(
      (item) =>
        !(
          item.episodeUrl === entry.episodeUrl &&
          item.variant === entry.variant
        )
    )
    .slice(0, MAX_HISTORY - 1);

  library.history.unshift(entry);
}

function formatRelativeTime(timestamp) {
  const time = Number(timestamp) || 0;
  if (!time) return '';

  const diffMinutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (diffMinutes < 1) return 'ahora mismo';
  if (diffMinutes < 60) return `hace ${diffMinutes} min`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `hace ${diffDays} d`;

  return new Date(time).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short'
  });
}

function formatClock(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
  }

  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

function getProgressPercent(entry) {
  const duration = Number(entry?.duration) || 0;
  const currentTime = Number(entry?.currentTime) || 0;

  if (duration <= 0) return 0;
  return Math.min(100, Math.max(0, (currentTime / duration) * 100));
}

function renderEmpty(container, icon, title, message) {
  container.innerHTML = `
    <div class="library-empty">
      <i class="fa-solid ${icon}"></i>
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(message)}</span>
    </div>
  `;
}

function navigateToEntry(entry) {
  if (!entry?.episodeUrl) return;

  navigate(
    routes.episode(entry.episodeUrl, {
      number: entry.episodeNumber,
      animeUrl: entry.animeUrl || '',
      variant: entry.variant
    })
  );
}

function removeProgress(key) {
  const library = readLibrary();
  if (!library.progress[key]) return;

  delete library.progress[key];
  writeLibrary(library);
  renderLibrary();
  showInfo('Eliminado de Continuar viendo', 'Ya no aparecerá en la fila de progreso.');
}

function removeFavorite(animeUrl) {
  const library = readLibrary();
  if (!library.favorites[animeUrl]) return;

  delete library.favorites[animeUrl];
  writeLibrary(library);
  renderLibrary();
  showInfo('Quitado de Mi lista', 'Puedes volver a guardarlo desde su ficha.');
}

/**
 * Devuelve las entradas de "Continuar viendo" ordenadas por actividad.
 * Se usa en la vista de biblioteca y en las filas del modo TV.
 * @param {number} [limit]
 * @returns {Array<object>}
 */
export function getContinueWatching(limit = MAX_CONTINUE) {
  return Object.values(readLibrary().progress)
    .filter((entry) => entry && entry.episodeUrl)
    .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
    .slice(0, limit);
}

/**
 * Devuelve los favoritos guardados, del más reciente al más antiguo.
 * @returns {Array<object>}
 */
export function getFavorites() {
  return Object.values(readLibrary().favorites)
    .filter((anime) => anime && anime.url)
    .sort((a, b) => (Number(b.addedAt) || 0) - (Number(a.addedAt) || 0));
}

function renderContinue(library) {
  dom.continueGrid.innerHTML = '';

  const entries = getContinueWatching();

  if (entries.length === 0) {
    renderEmpty(
      dom.continueGrid,
      'fa-clock',
      'Nada en curso',
      'Cuando empieces un episodio aparecerá aquí para continuar donde lo dejaste.'
    );
    return;
  }

  entries.forEach((entry) => {
    const key = entry.key || progressKey(entry.animeUrl, entry.episodeUrl);
    const imageUrl = entry.image ? animeApi.imageUrl(entry.image) : '';
    const percent = getProgressPercent(entry);
    const title = entry.animeTitle || `Episodio ${entry.episodeNumber}`;
    const progressText =
      Number(entry.duration) > 0
        ? `${formatClock(entry.currentTime)} / ${formatClock(entry.duration)}`
        : 'Progreso no disponible';

    const card = document.createElement('article');
    card.className = 'continue-card';
    card.innerHTML = `
      <div class="continue-poster">
        ${
          imageUrl
            ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(title)}" loading="lazy">`
            : '<i class="fa-solid fa-film"></i>'
        }
      </div>
      <div class="continue-body">
        <p class="continue-eyebrow">Episodio ${escapeHtml(entry.episodeNumber || '?')} · ${escapeHtml(entry.variant || 'SUB')}</p>
        <h4 class="continue-title">${escapeHtml(title)}</h4>
        <div class="continue-progress" aria-hidden="true">
          <span style="width:${percent.toFixed(1)}%"></span>
        </div>
        <p class="continue-meta">${escapeHtml(progressText)} · ${escapeHtml(formatRelativeTime(entry.updatedAt))}</p>
        <div class="continue-actions">
          <button class="continue-resume" type="button">
            <i class="fa-solid fa-play"></i> Continuar
          </button>
          <button class="continue-remove" type="button" aria-label="Quitar de Continuar viendo" title="Quitar de Continuar viendo">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
      </div>
    `;

    card
      .querySelector('.continue-resume')
      .addEventListener('click', () => navigateToEntry(entry));
    card
      .querySelector('.continue-remove')
      .addEventListener('click', () => removeProgress(key));

    dom.continueGrid.appendChild(card);
  });
}

function renderFavorites(library) {
  dom.favoritesGrid.innerHTML = '';

  const favorites = getFavorites();

  if (favorites.length === 0) {
    renderEmpty(
      dom.favoritesGrid,
      'fa-bookmark',
      'Mi lista está vacía',
      'Guarda un anime desde su ficha para tenerlo siempre a mano.'
    );
    return;
  }

  appendAnimeCards(favorites, '', {
    container: dom.favoritesGrid,
    onRemove: (anime) => removeFavorite(anime.url)
  });
}

function renderHistory(library) {
  dom.historyList.innerHTML = '';

  const history = library.history
    .filter((entry) => entry && entry.episodeUrl)
    .slice(0, MAX_HISTORY);

  if (history.length === 0) {
    renderEmpty(
      dom.historyList,
      'fa-history',
      'Sin historial todavía',
      'Los episodios que reproduzcas aparecerán aquí.'
    );
    return;
  }

  history.forEach((entry) => {
    const imageUrl = entry.image ? animeApi.imageUrl(entry.image) : '';
    const title = entry.animeTitle || `Episodio ${entry.episodeNumber}`;
    const meta = [
      `Episodio ${entry.episodeNumber || '?'}`,
      entry.variant || 'SUB',
      formatRelativeTime(entry.playedAt)
    ]
      .filter(Boolean)
      .join(' · ');

    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'history-item';
    item.innerHTML = `
      <span class="history-thumb">
        ${
          imageUrl
            ? `<img src="${escapeHtml(imageUrl)}" alt="" loading="lazy">`
            : '<i class="fa-solid fa-film"></i>'
        }
      </span>
      <span class="history-info">
        <span class="history-title">${escapeHtml(title)}</span>
        <span class="history-meta">${escapeHtml(meta)}</span>
      </span>
      <span class="history-play"><i class="fa-solid fa-play"></i></span>
    `;

    item.addEventListener('click', () => navigateToEntry(entry));
    dom.historyList.appendChild(item);
  });
}

function renderLibrary() {
  const library = readLibrary();
  renderContinue(library);
  renderFavorites(library);
  renderHistory(library);

  if (dom.libraryClearHistory) {
    dom.libraryClearHistory.disabled = library.history.length === 0;
  }
}

/**
 * Muestra la vista de biblioteca personal y refresca sus secciones.
 */
export function showLibrary() {
  state.viewMode = 'library';
  showView('library');
  setActiveNav('library');
  setGenreFiltersVisible(false);
  hideScrollSentinel();
  renderLibrary();
}

export function isFavorite(animeUrl) {
  if (!animeUrl) return false;
  return Boolean(readLibrary().favorites[animeUrl]);
}

/**
 * Añade o quita un anime de Mi lista.
 * @param {object} anime
 * @returns {boolean} true si quedó guardado
 */
export function toggleFavorite(anime) {
  const record = buildAnimeRecord(anime);
  if (!record.url) return false;

  const library = readLibrary();
  const wasFavorite = Boolean(library.favorites[record.url]);

  if (wasFavorite) {
    delete library.favorites[record.url];
  } else {
    library.favorites[record.url] = {
      ...record,
      addedAt: Date.now()
    };
  }

  writeLibrary(library);
  return !wasFavorite;
}

export function updateFavoriteButton(anime) {
  const url = anime?.url || state.currentAnimeUrl || '';
  const favorite = isFavorite(url);
  const button = dom.animeFavoriteBtn;

  if (!button) return;

  button.disabled = !url;
  button.classList.toggle('active', favorite);
  button.setAttribute('aria-pressed', String(favorite));
  button.title = favorite ? 'Quitar de Mi lista' : 'Añadir a Mi lista';

  if (dom.animeFavoriteLabel) {
    dom.animeFavoriteLabel.textContent = favorite ? 'En mi lista' : 'Mi lista';
  }

  const icon = button.querySelector('i');
  if (icon) {
    icon.className = favorite
      ? 'fa-solid fa-bookmark'
      : 'fa-regular fa-bookmark';
  }
}

/**
 * Registra el inicio de un episodio en progreso e historial.
 * @param {object} entry
 */
export function recordEpisodeStart({
  animeUrl,
  animeTitle,
  image,
  provider,
  providerId,
  episodeUrl,
  episodeNumber,
  variant,
  currentTime = 0,
  duration = 0
}) {
  if (!episodeUrl) return;

  const library = readLibrary();
  const key = progressKey(animeUrl, episodeUrl);
  const existing = library.progress[key];
  const sameEpisode =
    existing &&
    existing.episodeUrl === episodeUrl &&
    existing.variant === variant;

  const savedTime =
    Number.isFinite(currentTime) && currentTime > 0
      ? currentTime
      : sameEpisode
        ? Number(existing.currentTime) || 0
        : 0;
  const savedDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : sameEpisode
        ? Number(existing.duration) || 0
        : 0;

  const resolvedProviderId =
    providerId || providerIdFromUrl(animeUrl) || provider || '';
  const providerLabel = resolvedProviderId
    ? getProviderLabel(resolvedProviderId)
    : '';

  const now = Date.now();
  const entry = {
    key,
    animeUrl: animeUrl || '',
    animeTitle: animeTitle || `Episodio ${episodeNumber || '?'}`,
    image: image || '',
    provider: providerLabel,
    providerId: resolvedProviderId,
    episodeUrl,
    episodeNumber: String(episodeNumber ?? ''),
    variant: variant || 'SUB',
    currentTime: savedTime,
    duration: savedDuration,
    updatedAt: now
  };

  library.progress[key] = entry;
  upsertHistory(library, { ...entry, playedAt: now });
  writeLibrary(library);
  lastProgressWriteAt = now;
}

/**
 * Actualiza el tiempo reproducido del episodio actual.
 * @param {{ currentTime: number, duration: number }} progress
 * @param {{ force?: boolean }} [options]
 */
export function updateEpisodeProgress(
  { currentTime, duration },
  { force = false } = {}
) {
  if (!state.currentEpisodeUrl) return;

  const time = Number(currentTime);
  if (!Number.isFinite(time) || time <= 0) return;

  const now = Date.now();
  if (!force && now - lastProgressWriteAt < PROGRESS_WRITE_INTERVAL_MS) {
    return;
  }

  const library = readLibrary();
  const key = progressKey(state.currentAnimeUrl, state.currentEpisodeUrl);
  const entry = library.progress[key];

  if (
    !entry ||
    entry.episodeUrl !== state.currentEpisodeUrl ||
    entry.variant !== state.currentVariant
  ) {
    return;
  }

  const resolvedDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : Number(entry.duration) || 0;

  if (
    resolvedDuration > 0 &&
    time >= resolvedDuration * COMPLETED_RATIO
  ) {
    delete library.progress[key];
    writeLibrary(library);
    lastProgressWriteAt = now;
    return;
  }

  entry.currentTime = time;
  entry.duration = resolvedDuration;
  entry.updatedAt = now;
  writeLibrary(library);
  lastProgressWriteAt = now;
}

/**
 * Elimina el progreso del episodio actual al terminar.
 */
export function markEpisodeCompleted() {
  if (!state.currentEpisodeUrl) return;

  const library = readLibrary();
  const key = progressKey(state.currentAnimeUrl, state.currentEpisodeUrl);
  if (!library.progress[key]) return;

  delete library.progress[key];
  writeLibrary(library);
}

/**
 * Devuelve el segundo en el que debe reanudarse un episodio.
 * @param {{ animeUrl?: string, episodeUrl: string, variant?: string }} options
 * @returns {number}
 */
export function getResumeTime({ animeUrl, episodeUrl, variant }) {
  if (!episodeUrl) return 0;

  const library = readLibrary();
  const entry = library.progress[progressKey(animeUrl, episodeUrl)];

  if (!entry || entry.episodeUrl !== episodeUrl) return 0;
  if (variant && entry.variant !== variant) return 0;

  const time = Number(entry.currentTime) || 0;
  const duration = Number(entry.duration) || 0;

  if (time < MIN_RESUME_SECONDS) return 0;
  if (duration > 0 && time >= duration * COMPLETED_RATIO) return 0;

  return time;
}

/**
 * Conecta la biblioteca con la ficha del anime y la vista de Mi lista.
 */
export function initLibraryControls() {
  if (dom.animeFavoriteBtn) {
    dom.animeFavoriteBtn.addEventListener('click', () => {
      if (!state.currentAnimeData || !state.currentAnimeUrl) return;

      const anime = {
        ...state.currentAnimeData,
        url: state.currentAnimeUrl
      };

      const added = toggleFavorite(anime);
      updateFavoriteButton(anime);
      showSuccess(
        added ? 'Añadido a Mi lista' : 'Quitado de Mi lista',
        anime.title || 'El anime se actualizó en tu biblioteca.'
      );
    });
  }

  if (dom.libraryClearHistory) {
    dom.libraryClearHistory.addEventListener('click', () => {
      const library = readLibrary();
      if (library.history.length === 0) return;

      library.history = [];
      writeLibrary(library);
      renderLibrary();
      showSuccess('Historial limpiado', 'Se eliminaron todos los episodios recientes.');
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;

    if (dom.views.library?.classList.contains('active')) {
      renderLibrary();
    }

    if (state.currentAnimeData) {
      updateFavoriteButton({
        ...state.currentAnimeData,
        url: state.currentAnimeUrl
      });
    }
  });
}
