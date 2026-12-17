/** Crea elementos HTML de forma segura (sin inyectar HTML de los jugadores). */
export function el(tag, attrs = {}, ...hijos) {
  const nodo = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') nodo.className = v;
    else if (k.startsWith('on') && typeof v === 'function') nodo.addEventListener(k.slice(2), v);
    else if (v === true) nodo.setAttribute(k, '');
    else nodo.setAttribute(k, v);
  }
  for (const h of hijos.flat()) {
    if (h == null || h === false) continue;
    nodo.append(h instanceof Node ? h : document.createTextNode(String(h)));
  }
  return nodo;
}

const fmt = new Intl.NumberFormat('es-ES');
/** 1283327 → "1.283.327" */
export const num = (n) => fmt.format(n);

/** Muestra un mensaje de error (o lo limpia) dentro de un contenedor. */
export function mostrarError(caja, texto) {
  caja.textContent = texto || '';
  caja.hidden = !texto;
}
