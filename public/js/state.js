/* ==========================================================================
   Estado compartido entre módulos de la SPA
   ========================================================================== */

export const state = {
  // Datos del anime abierto en el panel de detalle.
  currentAnimeData: null,
  // Episodio en reproducción (para mensajes y fallback del reproductor).
  currentEpisodeNumber: null,
  // Determina si los filtros de género deben mostrarse en la vista de búsqueda.
  viewMode: 'catalog', // 'catalog' | 'search'
};
