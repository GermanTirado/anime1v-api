/* ==========================================================================
   Estado compartido entre módulos de la SPA
   ========================================================================== */

export const state = {
  // Datos del anime abierto en el panel de detalle.
  currentAnimeData: null,
  // URL del anime abierto (para deep links y navegación de regreso).
  currentAnimeUrl: null,
  // Episodio en reproducción (para mensajes y fallback del reproductor).
  currentEpisodeNumber: null,
  // URL del episodio en reproducción (para reintentos y hash).
  currentEpisodeUrl: null,
  // Variante activa del episodio: SUB o DUB.
  currentVariant: 'SUB',
  // Variante preferida por el usuario (puede diferir si no está disponible).
  preferredVariant: 'SUB',
  // Determina si los filtros de género deben mostrarse en la vista de búsqueda.
  viewMode: 'catalog', // 'catalog' | 'search'
};
