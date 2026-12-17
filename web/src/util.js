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

// useGrouping 'always': en español, sin esto 6600 sale sin punto (y 14.800 con punto).
const fmt = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
/** 1283327 → "1.283.327" · 6600 → "6.600" */
export const num = (n) => fmt.format(n);

/** Dinero en la moneda de Astoria: 6600 → "6.600 coronas" */
export const coronas = (n) => `${num(n)} ${Math.abs(n) === 1 ? 'corona' : 'coronas'}`;

/** Elige la forma masculina o femenina de una palabra según el género del personaje. */
export const segunGenero = (genero, masculino, femenino) => (genero === 'mujer' ? femenino : masculino);

/** Nombre de una ocupación según el género. */
export const nombreOcupacion = (ocupacion, genero) =>
  segunGenero(genero, ocupacion.nombre, ocupacion.nombre_femenino);

/** Muestra un mensaje de error (o lo limpia) dentro de un contenedor. */
export function mostrarError(caja, texto) {
  caja.textContent = texto || '';
  caja.hidden = !texto;
}
