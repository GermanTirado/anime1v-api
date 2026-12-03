/* ==========================================================================
   Configuración global de la interfaz web
   ========================================================================== */

export const API_KEY = 'dev-anime1v-key';
export const API_BASE = '/api/v1/anime';

export const HLS_CONFIG = {
  maxMaxBufferLength: 30,
  enableWorker: true,
  manifestLoadingMaxRetry: 3,
  levelLoadingMaxRetry: 3,
  fragLoadingMaxRetry: 3
};

// Servidores que tienen resolutor nativo en el backend.
export const SUPPORTED_SERVER_KEYWORDS = [
  'voe',
  'wish',
  'tape',
  'playnix',
  'medix',
  'awish',
  'zilla'
];

// Proveedor usado por defecto cuando no hay una selección explícita.
export const DEFAULT_PROVIDER_ID = 'animeav1';

// Etiqueta visible + slug que espera la API para cada género.
export const GENRES = Object.freeze([
  { label: 'Todos', slug: '' },
  { label: 'Acción', slug: 'accion' },
  { label: 'Aventura', slug: 'aventura' },
  { label: 'Comedia', slug: 'comedia' },
  { label: 'Drama', slug: 'drama' },
  { label: 'Fantasía', slug: 'fantasia' },
  { label: 'Romance', slug: 'romance' },
  { label: 'Ciencia ficción', slug: 'ciencia-ficcion' },
  { label: 'Sobrenatural', slug: 'sobrenatural' },
  { label: 'Shounen', slug: 'shounen' },
  { label: 'Seinen', slug: 'seinen' },
  { label: 'Mecha', slug: 'mecha' },
  { label: 'Terror', slug: 'terror' },
  { label: 'Misterio', slug: 'misterio' },
  { label: 'Recuentos', slug: 'recuentos-de-la-vida' },
  { label: 'Ecchi', slug: 'ecchi' }
]);

/**
 * Devuelve la etiqueta visible de un género a partir de su slug.
 * @param {string} slug
 * @returns {string}
 */
export function getGenreLabel(slug) {
  const genre = GENRES.find((item) => item.slug === slug);
  return genre ? genre.label : slug;
}
