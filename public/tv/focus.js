/* ==========================================================================
   Navegación espacial para el modo TV (D-pad)
   ========================================================================== */

import { isTvMode } from './mode.js';

export const FOCUSABLE_SELECTOR = [
  '[data-tv-focusable]',
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[role="link"]',
  '[role="button"]'
].join(',');

const DIRECTION_KEYS = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Left: 'left',
  Right: 'right',
  Up: 'up',
  Down: 'down',
  37: 'left',
  38: 'up',
  39: 'right',
  40: 'down'
};

const focusMemory = new Map();
const rowMemory = new Map();

let initialized = false;
let ensureTimer = null;

function isEditable(target) {
  if (!target || target.nodeType !== 1) return false;
  if (target.isContentEditable) return true;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
}

function isSelect(target) {
  return Boolean(target && target.tagName === 'SELECT');
}

export function isVisible(element) {
  if (!element || !element.isConnected) return false;
  if (element.getAttribute('aria-hidden') === 'true') return false;
  if (element.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
  if (element.getAttribute('tabindex') === '-1') return false;

  const rect = element.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;

  const style = window.getComputedStyle(element);
  return (
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    style.opacity !== '0'
  );
}

function getFocusable(root = document) {
  const elements = Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR));

  return elements.filter((element) => {
    if (element.closest('.skip-link')) return false;
    if (element.closest('iframe')) return false;
    if (element.disabled) return false;
    return isVisible(element);
  });
}

export function focusElement(element) {
  if (!element) return false;

  try {
    element.focus({ preventScroll: true });
  } catch (_error) {
    element.focus();
  }

  if (document.activeElement !== element) return false;

  try {
    element.scrollIntoView({
      block: 'nearest',
      inline: 'center',
      behavior: 'auto'
    });
  } catch (_error) {
    element.scrollIntoView();
  }

  window.dispatchEvent(
    new CustomEvent('tv:focus', { detail: { element } })
  );
  return true;
}

function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return Math.min(aEnd, bEnd) - Math.max(aStart, bStart) > 0;
}

function getRowKey(row) {
  if (!row) return '';
  const rows = Array.from(document.querySelectorAll('.tv-row'));
  const heading = row.querySelector('.tv-row-heading h3');
  return rows.indexOf(row) + '|' + (heading ? heading.textContent : '');
}

function getRowFocusables(row) {
  const track = row && row.querySelector('.tv-row-track');
  return getFocusable(track || row);
}

function rememberRowFocus(element) {
  const row = element.closest('.tv-row');
  if (!row) return;

  const items = getRowFocusables(row);
  const index = items.indexOf(element);
  if (index >= 0) {
    rowMemory.set(getRowKey(row), index);
  }
}

/**
 * Recupera el elemento recordado de una fila al entrar en ella con
 * arriba/abajo, para que el carrusel vuelva a la posición anterior.
 */
function getRememberedRowElement(row) {
  const remembered = rowMemory.get(getRowKey(row));
  if (remembered === undefined) return null;

  const items = getRowFocusables(row);
  const candidate = items[Math.min(remembered, items.length - 1)];
  return candidate && isVisible(candidate) ? candidate : null;
}

/**
 * Devuelve el elemento más cercano en la dirección indicada usando la
 * geometría de la pantalla. Se priorizan los elementos alineados (misma
 * fila o columna) y se penaliza la desalineación.
 * @param {'left'|'right'|'up'|'down'} direction
 */
function moveFocus(direction) {
  const current = document.activeElement;

  if (!current || current === document.body || !isVisible(current)) {
    focusDefault();
    return;
  }

  const currentRect = current.getBoundingClientRect();
  const currentX = currentRect.left + currentRect.width / 2;
  const currentY = currentRect.top + currentRect.height / 2;

  const candidates = getFocusable().filter(
    (element) => element !== current
  );

  let best = null;
  let bestScore = Infinity;

  candidates.forEach((candidate) => {
    const rect = candidate.getBoundingClientRect();
    const candidateX = rect.left + rect.width / 2;
    const candidateY = rect.top + rect.height / 2;
    const dx = candidateX - currentX;
    const dy = candidateY - currentY;

    let primary = 0;
    let secondary = 0;

    if (direction === 'left') {
      if (dx > -8) return;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (direction === 'right') {
      if (dx < 8) return;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (direction === 'up') {
      if (dy > -8) return;
      primary = -dy;
      secondary = Math.abs(dx);
    } else if (direction === 'down') {
      if (dy < 8) return;
      primary = dy;
      secondary = Math.abs(dx);
    }

    if (primary <= 0) return;

    const aligned =
      direction === 'left' || direction === 'right'
        ? rangesOverlap(
            currentRect.top,
            currentRect.bottom,
            rect.top,
            rect.bottom
          )
        : rangesOverlap(
            currentRect.left,
            currentRect.right,
            rect.left,
            rect.right
          );

    const score =
      primary + secondary * 0.12 + (aligned ? 0 : secondary * 2.4);

    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  });

  if (!best) return;

  let target = best;

  if (direction === 'up' || direction === 'down') {
    const row = best.closest('.tv-row');
    const remembered = row ? getRememberedRowElement(row) : null;
    if (remembered) {
      target = remembered;
    }
  }

  focusElement(target);
}

function handleKeydown(event) {
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  ) {
    return;
  }

  const direction = DIRECTION_KEYS[event.key] || DIRECTION_KEYS[event.keyCode];
  if (!direction) return;

  const target = event.target;

  // Los campos de texto conservan las flechas para editar y moverse por el
  // texto. El botón Atrás del remoto se encarga de devolver el foco.
  if (isEditable(target)) return;

  // En un <select> las flechas verticales cambian la opción de forma nativa.
  if (isSelect(target) && (direction === 'up' || direction === 'down')) {
    return;
  }

  event.preventDefault();
  moveFocus(direction);
}

function handleFocusIn(event) {
  const element = event.target;
  if (!element || element.nodeType !== 1) return;

  rememberRowFocus(element);

  const view = element.closest('.view-panel');
  if (view && view.id) {
    focusMemory.set(view.id, element);
  }
}

/**
 * Enfoca el elemento recordado de la vista activa, el primer elemento
 * marcado con data-tv-default o, en su defecto, el primer focusable.
 * @returns {boolean}
 */
export function focusDefault() {
  const activeView = document.querySelector('.view-panel.active');

  if (activeView) {
    const remembered = focusMemory.get(activeView.id);
    if (remembered && isVisible(remembered)) {
      return focusElement(remembered);
    }

    const scopedDefault = activeView.querySelector('[data-tv-default]');
    if (scopedDefault && isVisible(scopedDefault)) {
      return focusElement(scopedDefault);
    }

    const scopedFirst = getFocusable(activeView)[0];
    if (scopedFirst) {
      return focusElement(scopedFirst);
    }
  }

  const globalDefault = document.querySelector('[data-tv-default]');
  if (globalDefault && isVisible(globalDefault)) {
    return focusElement(globalDefault);
  }

  const first = getFocusable()[0];
  return first ? focusElement(first) : false;
}

/**
 * Enfoca el primer elemento de un contenedor.
 * @param {string|Element} selector
 * @param {{ onlyIfIdle?: boolean }} [options]
 * @returns {boolean}
 */
export function focusFirst(selector, options = {}) {
  if (options.onlyIfIdle) {
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      active !== document.documentElement &&
      isVisible(active)
    ) {
      return false;
    }
  }

  const root =
    typeof selector === 'string'
      ? document.querySelector(selector)
      : selector;

  if (!root) return false;

  const candidates = getFocusable(root);
  return candidates.length > 0 ? focusElement(candidates[0]) : false;
}

function ensureFocus() {
  if (!isTvMode()) return;

  const active = document.activeElement;
  if (
    active &&
    active !== document.body &&
    active !== document.documentElement &&
    isVisible(active)
  ) {
    return;
  }

  focusDefault();
}

function scheduleEnsureFocus(delay = 120) {
  if (ensureTimer !== null) {
    window.clearTimeout(ensureTimer);
  }

  ensureTimer = window.setTimeout(() => {
    ensureTimer = null;
    ensureFocus();
  }, delay);
}

/**
 * Reintenta recuperar el foco tras un render asíncrono (catálogo, home,
 * detalle, etc.). Es seguro llamarlo varias veces.
 * @param {number} [delay]
 */
export function refreshFocus(delay = 80) {
  scheduleEnsureFocus(delay);
}

/**
 * Inicializa el motor de navegación espacial. Solo debe llamarse una vez y
 * únicamente cuando el modo TV está activo.
 */
export function initSpatialNavigation() {
  if (initialized || !isTvMode()) return;
  initialized = true;

  document.addEventListener('keydown', handleKeydown, true);
  document.addEventListener('focusin', handleFocusIn, true);

  window.addEventListener('hashchange', () => {
    scheduleEnsureFocus(160);
  });

  if (document.body) {
    const observer = new MutationObserver(() => {
      scheduleEnsureFocus(140);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  scheduleEnsureFocus(0);
}
