/* ==========================================================================
   Notificaciones (toasts) y traducción de errores de la API
   ========================================================================== */

import { dom } from './dom.js';

const DEFAULT_DURATION = 6000;
const MAX_VISIBLE = 4;

const ICONS = {
  info: 'fa-circle-info',
  success: 'fa-circle-check',
  warning: 'fa-triangle-exclamation',
  error: 'fa-circle-exclamation'
};

const TIMEOUT_FRAGMENT = 'tardó demasiado';
const RATE_LIMIT_FRAGMENT = 'limite de requests';

/**
 * Traduce un error de la API a un título y un mensaje entendibles.
 * @param {Error & { status?: number, code?: string }} error
 * @returns {{ title: string, message: string, type: 'info'|'warning'|'error' }}
 */
export function describeApiError(error) {
  const status = Number(error?.status) || 0;
  const normalized = String(error?.message || '').toLowerCase();

  if (error?.code === 'timeout' || normalized.includes(TIMEOUT_FRAGMENT)) {
    return {
      title: 'El proveedor tardó demasiado',
      message:
        'La consulta superó el tiempo de espera. Puedes reintentar; si persiste, prueba otro proveedor.',
      type: 'warning'
    };
  }

  if (
    error?.code === 'rate-limit' ||
    status === 429 ||
    normalized.includes(RATE_LIMIT_FRAGMENT) ||
    normalized.includes('límite de requests')
  ) {
    return {
      title: 'Límite diario alcanzado',
      message:
        'Has agotado las peticiones permitidas por hoy. El límite se reinicia a medianoche UTC.',
      type: 'error'
    };
  }

  if (status === 401) {
    return {
      title: 'Sesión no válida',
      message:
        'El servidor rechazó la sesión del navegador. Recarga la página para crear una nueva.',
      type: 'error'
    };
  }

  if (status === 403) {
    return {
      title: 'Acceso denegado',
      message:
        'El backend rechazó la petición. Comprueba tus permisos o el estado del servicio.',
      type: 'error'
    };
  }

  if (status === 404) {
    return {
      title: 'No se encontró el recurso',
      message:
        'El proveedor no devolvió información para esta solicitud. Prueba con otro anime o servidor.',
      type: 'warning'
    };
  }

  if (status >= 500) {
    return {
      title: 'Fallo del proveedor',
      message:
        'El servicio de anime no respondió correctamente. Vuelve a intentarlo en unos segundos.',
      type: 'error'
    };
  }

  if (error?.code === 'network') {
    return {
      title: 'Sin conexión con el backend',
      message:
        'No se pudo contactar con el servidor. Comprueba tu conexión e inténtalo de nuevo.',
      type: 'error'
    };
  }

  return {
    title: 'No se pudo completar la acción',
    message:
      error?.message ||
      'Ocurrió un error inesperado al consultar la API. Inténtalo de nuevo.',
    type: 'error'
  };
}

function clearToastTimer(state) {
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
}

function scheduleDismiss(toast, state) {
  if (!state.duration || state.duration <= 0) return;

  clearToastTimer(state);
  state.remaining = state.duration;
  state.startedAt = Date.now();
  state.timer = setTimeout(() => dismissToast(toast), state.remaining);
}

function pauseToast(state) {
  if (!state.timer) return;
  clearToastTimer(state);
  state.remaining = Math.max(0, state.remaining - (Date.now() - state.startedAt));
}

function resumeToast(toast, state) {
  if (!state.duration || state.duration <= 0) return;
  if (state.remaining <= 0) {
    dismissToast(toast);
    return;
  }

  state.startedAt = Date.now();
  state.timer = setTimeout(() => dismissToast(toast), state.remaining);
}

function dismissToast(toast) {
  if (!toast || toast.dataset.leaving === 'true') return;
  toast.dataset.leaving = 'true';
  clearToastTimer(toast._toastState || {});
  toast.classList.add('toast-leaving');
  toast.addEventListener(
    'transitionend',
    () => toast.remove(),
    { once: true }
  );
  // Respaldo por si las transiciones están desactivadas.
  setTimeout(() => toast.remove(), 320);
}

/**
 * Muestra una notificación en la esquina inferior derecha.
 * @param {{
 *   type?: 'info'|'success'|'warning'|'error',
 *   title?: string,
 *   message?: string,
 *   duration?: number,
 *   actionLabel?: string,
 *   onAction?: (() => void) | null,
 *   dismissible?: boolean
 * }} options
 * @returns {HTMLElement | null}
 */
export function showToast({
  type = 'info',
  title = '',
  message = '',
  duration = DEFAULT_DURATION,
  actionLabel = '',
  onAction = null,
  dismissible = true
} = {}) {
  const container = dom.toastContainer;
  if (!container) return null;

  while (container.children.length >= MAX_VISIBLE) {
    const oldest = container.firstElementChild;
    if (oldest?._toastState) {
      clearToastTimer(oldest._toastState);
    }
    oldest?.remove();
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');

  const icon = document.createElement('span');
  icon.className = 'toast-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = `<i class="fa-solid ${ICONS[type] || ICONS.info}"></i>`;

  const body = document.createElement('div');
  body.className = 'toast-body';

  if (title) {
    const titleEl = document.createElement('p');
    titleEl.className = 'toast-title';
    titleEl.textContent = title;
    body.appendChild(titleEl);
  }

  if (message) {
    const messageEl = document.createElement('p');
    messageEl.className = 'toast-message';
    messageEl.textContent = message;
    body.appendChild(messageEl);
  }

  if (actionLabel && typeof onAction === 'function') {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'toast-action';
    action.textContent = actionLabel;
    action.addEventListener('click', () => {
      dismissToast(toast);
      onAction();
    });
    body.appendChild(action);
  }

  toast.appendChild(icon);
  toast.appendChild(body);

  if (dismissible) {
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Cerrar notificación');
    close.innerHTML = '<i class="fa-solid fa-xmark"></i>';
    close.addEventListener('click', () => dismissToast(toast));
    toast.appendChild(close);
  }

  const state = {
    duration,
    remaining: duration,
    startedAt: Date.now(),
    timer: null
  };
  toast._toastState = state;

  toast.addEventListener('mouseenter', () => pauseToast(state));
  toast.addEventListener('mouseleave', () => resumeToast(toast, state));
  toast.addEventListener('focusin', () => pauseToast(state));
  toast.addEventListener('focusout', (event) => {
    if (!toast.contains(event.relatedTarget)) {
      resumeToast(toast, state);
    }
  });

  container.appendChild(toast);
  scheduleDismiss(toast, state);

  return toast;
}

/**
 * Atajo para mostrar un error de API con opción de reintento.
 * @param {Error} error
 * @param {{ retry?: (() => void) | null, actionLabel?: string }} [options]
 */
export function showApiError(error, { retry = null, actionLabel = 'Reintentar' } = {}) {
  const { title, message, type } = describeApiError(error);

  return showToast({
    type,
    title,
    message,
    duration: type === 'warning' ? 7000 : 9000,
    actionLabel: retry ? actionLabel : '',
    onAction: retry
  });
}

export function showSuccess(title, message = '', options = {}) {
  return showToast({ type: 'success', title, message, ...options });
}

export function showInfo(title, message = '', options = {}) {
  return showToast({ type: 'info', title, message, ...options });
}
