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
  fragLoadingMaxRetry: 3,
};

// Servidores que tienen resolutor nativo en el backend.
export const SUPPORTED_SERVER_KEYWORDS = [
  'voe',
  'wish',
  'tape',
  'playnix',
  'medix',
  'awish',
];

export const GENERES = Object.freeze({
  ALL: 'Todos',
  ACCION: 'Acción',
  AVENTURA: 'Aventura',
  COMEDIA: 'Comedia',
  DRAMA: 'Drama',
  FANTASIA: 'Fantasía',
  ROMANCE: 'Romance',
  SCI_FI: 'Sci-Fi',
  SOBRENATURAL: 'Sobrenatural',
  SHOUNEN: 'Shounen',
  SEINEN: 'Seinen',
  MECHA: 'Mecha',
  TERROR: 'Terror',
  MISTERIO: 'Misterio',
  RECUENTOS_DE_LA_VIDA: 'Recuentos',
  ECCHI: 'Ecchi',
});
