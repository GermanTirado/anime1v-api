/* ==========================================================================
   Selectores de proveedor (búsqueda y catálogo)
   ========================================================================== */

import { getCatalogProviders, getDefaultCatalogProviderId, getProviderLabel, getProviders } from '../providers.js';

/**
 * Rellena el selector de proveedor de búsqueda con todos los proveedores.
 * @param {HTMLSelectElement} select
 */
export function populateSearchProviderSelect(select) {
  select.innerHTML = '';

  const allOption = document.createElement('option');
  allOption.value = '';
  allOption.textContent = 'Todos los proveedores';
  select.appendChild(allOption);

  getProviders().forEach((provider) => {
    const option = document.createElement('option');
    option.value = provider.id;
    option.textContent = provider.label;
    select.appendChild(option);
  });

  select.value = '';
}

/**
 * Rellena el selector de catálogo solo con proveedores que lo soportan.
 * @param {HTMLSelectElement} select
 */
export function populateCatalogProviderSelect(select) {
  select.innerHTML = '';

  getCatalogProviders().forEach((provider) => {
    const option = document.createElement('option');
    option.value = provider.id;
    option.textContent = provider.label;
    select.appendChild(option);
  });

  // Respaldo defensivo si la API no reporta ningún proveedor con catálogo.
  if (select.options.length === 0) {
    const option = document.createElement('option');
    option.value = getDefaultCatalogProviderId();
    option.textContent = getProviderLabel(option.value);
    select.appendChild(option);
  }

  select.value = getDefaultCatalogProviderId();
}
