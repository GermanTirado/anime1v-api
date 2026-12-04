/* ==========================================================================
   Caché centralizada de elementos del DOM
   ========================================================================== */

export const dom = {
  // Búsqueda
  searchInput: document.getElementById('search-input'),
  searchBtn: document.getElementById('search-btn'),
  searchProvider: document.getElementById('search-provider'),
  resultsGrid: document.getElementById('results-grid'),
  genreFilters: document.getElementById('genre-filters'),
  catalogProvider: document.getElementById('catalog-provider'),
  scrollSentinel: document.getElementById('scroll-sentinel'),
  tvHome: document.getElementById('tv-home'),
  tvModeToggle: document.getElementById('tv-mode-toggle'),
  viewTitle: document.getElementById('view-title'),
  viewSubtitle: document.getElementById('view-subtitle'),

  // Tema
  themeToggle: document.getElementById('theme-toggle'),
  themeIcon: document.getElementById('theme-icon'),
  themeLabel: document.getElementById('theme-label'),

  // Vistas (SPA)
  views: {
    search: document.getElementById('search-view'),
    detail: document.getElementById('detail-view'),
    player: document.getElementById('player-view'),
    library: document.getElementById('library-view'),
  },

  // Navegación
  nav: {
    home: document.getElementById('nav-home'),
    popular: document.getElementById('nav-popular'),
    library: document.getElementById('nav-library'),
    downloads: document.getElementById('nav-downloads'),
  },
  skipLink: document.querySelector('.skip-link'),
  mainContent: document.getElementById('main-content'),
  btnBackToSearch: document.getElementById('btn-back-to-search'),
  btnBackToDetail: document.getElementById('btn-back-to-detail'),

  // Panel de detalle
  animeTitle: document.getElementById('anime-title'),
  animeDescription: document.getElementById('anime-description'),
  animeType: document.getElementById('anime-type'),
  animePoster: document.getElementById('anime-poster'),
  animeGenres: document.getElementById('anime-genres'),
  animeStatus: document.getElementById('anime-status'),
  animeFavoriteBtn: document.getElementById('anime-favorite-btn'),
  animeFavoriteLabel: document.getElementById('anime-favorite-label'),
  episodesGrid: document.getElementById('episodes-grid'),

  // Biblioteca personal
  continueGrid: document.getElementById('continue-grid'),
  favoritesGrid: document.getElementById('favorites-grid'),
  historyList: document.getElementById('history-list'),
  libraryClearHistory: document.getElementById('library-clear-history'),

  // Panel del reproductor
  playingTitle: document.getElementById('playing-title'),
  playingSubtitle: document.getElementById('playing-subtitle'),
  videoContainer: document.getElementById('video-container'),
  videoLoader: document.getElementById('video-loader'),
  mainPlayer: document.getElementById('main-player'),
  serversList: document.getElementById('servers-list'),
  playerPrevBtn: document.getElementById('player-prev-btn'),
  playerCatalogBtn: document.getElementById('player-catalog-btn'),
  playerExternalBtn: document.getElementById('player-external-btn'),
  playerNextBtn: document.getElementById('player-next-btn'),
  playerRetryBtn: document.getElementById('player-retry-btn'),
  playerSpeed: document.getElementById('player-speed'),
  playerPipBtn: document.getElementById('player-pip-btn'),
  playerFullscreenBtn: document.getElementById('player-fullscreen-btn'),

  // Variante de audio SUB / DUB
  variantSelection: document.getElementById('variant-selection'),
  variantSwitch: document.getElementById('variant-switch'),

  // Auto-siguiente
  autonextCard: document.getElementById('autonext-card'),
  autonextTitle: document.getElementById('autonext-title'),
  autonextCountdown: document.getElementById('autonext-countdown'),
  autonextNow: document.getElementById('autonext-now'),
  autonextCancel: document.getElementById('autonext-cancel'),

  // Notificaciones
  toastContainer: document.getElementById('toast-container'),
};
