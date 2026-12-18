import { sonido } from './sonido.js';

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
  if (texto) {
    sonido.error();
    // Volver a lanzar la sacudida aunque el error ya estuviera visible
    caja.classList.remove('sacudir');
    void caja.offsetWidth;
    caja.classList.add('sacudir');
  }
}

/** ¿Ha pedido el jugador menos animaciones (en su sistema o en Opciones)? */
export const reducirMovimiento = () =>
  document.documentElement.dataset.animaciones === 'reducidas'
  || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Espera unos milisegundos. */
export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Hace que un número "cuente" desde 0 hasta su valor final. */
export function contarHasta(nodo, final, ms = 900) {
  if (reducirMovimiento() || !final) { nodo.textContent = num(final); return; }
  const inicio = performance.now();
  const paso = (ahora) => {
    const p = Math.min(1, (ahora - inicio) / ms);
    nodo.textContent = num(Math.round(final * (1 - (1 - p) ** 3)));
    if (p < 1) requestAnimationFrame(paso);
  };
  nodo.textContent = num(0);
  requestAnimationFrame(paso);
}

/** Icono SVG sencillo a partir de trazos (estilo línea). */
export function icono(...trazos) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24', width: '18', height: '18', fill: 'none', stroke: 'currentColor',
    'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  })) svg.setAttribute(k, v);
  for (const [tag, attrs] of trazos) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    svg.append(n);
  }
  return svg;
}

/** Iconos de línea de la interfaz (en lugar de símbolos de texto como ← → ✓). */
export const iconos = {
  atras: () => icono(['path', { d: 'M19 12H5' }], ['path', { d: 'M11 6l-6 6 6 6' }]),
  adelante: () => icono(['path', { d: 'M5 12h14' }], ['path', { d: 'M13 6l6 6-6 6' }]),
  hecho: () => icono(['path', { d: 'M5 12.5l4.5 4.5L19 7' }]),
  pendiente: () => icono(['circle', { cx: '12', cy: '12', r: '3' }]),
};
