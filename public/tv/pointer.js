/* ==========================================================================
   Navegación por cursor (Smart TV sin D-pad)
   Algunos navegadores de TV (el de VIDAA/Hisense es el caso típico) mueven un
   puntero virtual con el D-pad en lugar de enviar `keydown`. El cursor lo
   dibuja el navegador y la página no puede ocultarlo, pero sí puede hacer que
   el foco siga al puntero para que el usuario vea dónde está y OK active el
   elemento bajo el cursor.
   ========================================================================== */

import {
  FOCUSABLE_SELECTOR,
  focusElement,
  isVisible
} from './focus.js';
import { isTvMode } from './mode.js';

const MOVE_THRESHOLD = 6;

let initialized = false;
let pointerActive = false;
let lastX = null;
let lastY = null;
let pendingTarget = null;
let frame = 0;

function isEditable(element) {
  if (!element) return false;
  if (element.isContentEditable) return true;
  return (
    element.tagName === 'INPUT' ||
    element.tagName === 'TEXTAREA' ||
    element.tagName === 'SELECT'
  );
}

function flush() {
  frame = 0;

  const target = pendingTarget;
  pendingTarget = null;

  if (!target || !target.isConnected) return;
  if (document.activeElement === target) return;

  focusElement(target);
}

function queueFocus(element) {
  pendingTarget = element;
  if (frame === 0) {
    frame = window.requestAnimationFrame(flush);
  }
}

function focusAtPoint(x, y) {
  const element = document.elementFromPoint(x, y);
  if (!element || element.nodeType !== 1) return;

  const focusable = element.closest(FOCUSABLE_SELECTOR);
  if (!focusable) return;

  // No se enfocan campos de texto al pasar por encima: en TV abrirían el
  // teclado en pantalla sin querer. Se enfocan al pulsar OK / hacer clic.
  if (isEditable(focusable)) return;
  if (!isVisible(focusable)) return;

  queueFocus(focusable);
}

function handleMouseMove(event) {
  if (!pointerActive) {
    // Evita que un `mouseover` sintético del primer render robe el foco que
    // coloca la navegación espacial: solo se activa cuando el puntero se mueve.
    if (event.movementX || event.movementY) {
      pointerActive = true;
    } else if (lastX === null) {
      lastX = event.clientX;
      lastY = event.clientY;
      return;
    } else if (
      Math.abs(event.clientX - lastX) + Math.abs(event.clientY - lastY) >=
      MOVE_THRESHOLD
    ) {
      pointerActive = true;
    }

    lastX = event.clientX;
    lastY = event.clientY;

    if (!pointerActive) return;
  }

  focusAtPoint(event.clientX, event.clientY);
}

/**
 * Activa el foco por puntero. Solo tiene efecto en modo TV; en escritorio /
 * móvil el hover no mueve el foco.
 */
export function initPointerNavigation() {
  if (initialized || !isTvMode()) return;
  initialized = true;

  document.addEventListener('mousemove', handleMouseMove, false);
}
