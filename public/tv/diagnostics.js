/* ==========================================================================
   Panel de diagnóstico para navegadores de Smart TV
   Se activa solo con `?tvdiag=1`; no se muestra en el uso normal. Sirve para
   comprobar qué eventos entrega el mando de una TV concreta.
   ========================================================================== */

import { isTvMode } from './mode.js';

const REFRESH_MS = 500;
const MAX_KEY_LINES = 4;

let initialized = false;
let panel = null;
let body = null;
let timer = null;

const state = {
  keys: [],
  moves: 0,
  clicks: 0,
  lastKey: ''
};

function hasDiagnosticsFlag() {
  try {
    return (
      new URLSearchParams(window.location.search).get('tvdiag') === '1'
    );
  } catch (_error) {
    return false;
  }
}

function createPanel() {
  panel = document.createElement('div');
  panel.className = 'tv-diagnostics';
  panel.setAttribute('aria-hidden', 'true');
  panel.style.position = 'fixed';
  panel.style.top = '12px';
  panel.style.left = '12px';
  panel.style.zIndex = '2147483647';
  panel.style.maxWidth = '46vw';
  panel.style.padding = '12px 16px';
  panel.style.borderRadius = '10px';
  panel.style.background = 'rgba(0, 0, 0, 0.82)';
  panel.style.color = '#e2e8f0';
  panel.style.fontFamily = 'monospace';
  panel.style.fontSize = '13px';
  panel.style.lineHeight = '1.45';
  panel.style.whiteSpace = 'pre-wrap';
  panel.style.wordBreak = 'break-word';
  panel.style.pointerEvents = 'none';
  panel.style.border = '1px solid rgba(148, 163, 184, 0.35)';

  body = document.createElement('div');
  panel.appendChild(body);
  document.body.appendChild(panel);
}

function describeFocus() {
  const active = document.activeElement;
  if (!active || active === document.body) return 'body';

  const id = active.id ? `#${active.id}` : '';
  const label = active.getAttribute('aria-label');
  const text = (active.textContent || '').trim().slice(0, 24);

  return `${active.tagName.toLowerCase()}${id}${
    label ? ` "${label}"` : text ? ` "${text}"` : ''
  }`;
}

function render() {
  if (!body) return;

  const keys = state.keys.length ? state.keys.join('\n') : '(ninguna)';
  const view = document.querySelector('.view-panel.active');

  body.textContent =
    'TV DIAG\n' +
    `modo TV: ${isTvMode() ? 'sí' : 'no'}\n` +
    `vista: ${view ? view.id : '-'}\n` +
    `pantalla: ${window.innerWidth}x${window.innerHeight}\n` +
    `movimientos: ${state.moves}  clics: ${state.clicks}\n` +
    `foco: ${describeFocus()}\n` +
    `teclas:\n${keys}\n` +
    `UA: ${navigator.userAgent}`;
}

function addKey(event) {
  const key = event.key || '';
  const code = typeof event.keyCode === 'number' ? event.keyCode : '';
  const line =
    `key=${key || '?'} keyCode=${code} ` +
    `defaultPrevented=${event.defaultPrevented}`;

  state.lastKey = line;
  state.keys.unshift(line);
  if (state.keys.length > MAX_KEY_LINES) state.keys.pop();
  render();
}

/**
 * Inicializa el panel de diagnóstico si la URL incluye `?tvdiag=1`.
 */
export function initTvDiagnostics() {
  if (initialized || !isTvMode() || !hasDiagnosticsFlag()) return;
  if (!document.body) return;

  initialized = true;
  createPanel();

  window.addEventListener(
    'keydown',
    (event) => {
      addKey(event);
    },
    true
  );

  document.addEventListener(
    'mousemove',
    () => {
      state.moves += 1;
    },
    true
  );

  document.addEventListener(
    'click',
    () => {
      state.clicks += 1;
      render();
    },
    true
  );

  render();
  timer = window.setInterval(render, REFRESH_MS);

  window.addEventListener('pagehide', () => {
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  });
}
