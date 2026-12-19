import { el, reducirMovimiento } from '../util.js';
import { sonido } from '../sonido.js';
import { contenidoInicio } from './panel.js';
import { contenidoMiPartido } from './partido.js';

/** Secciones de la barra lateral, en orden. */
const SECCIONES = [
  ['inicio', 'Inicio'],
  ['partido', 'Mi partido'],
];

/**
 * Pantalla principal del juego: barra lateral a la izquierda y la sección elegida a la derecha.
 * Al cambiar de sección solo se repinta la parte derecha.
 */
export async function pantallaJuego(personaje, { seccion = 'inicio', alCambiarSeccion, ...acciones }) {
  let actual = null;
  const contenido = el('div', { class: 'juego-contenido', tabindex: '-1' });

  const botones = SECCIONES.map(([clave, texto], i) => el('button', {
    type: 'button', class: 'lateral-opcion', 'data-seccion': clave, 'data-sonido': 'propio',
    onclick: () => ir(clave),
  }, el('span', { class: 'lateral-num' }, String(i + 1).padStart(2, '0')), el('span', { class: 'lateral-texto' }, texto)));

  const barra = el('nav', { class: 'barra-lateral', 'aria-label': 'Secciones del juego' }, botones);

  // ↑ ↓ para moverse por la barra lateral
  barra.addEventListener('keydown', (e) => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = botones.indexOf(document.activeElement);
    botones[(i + d + botones.length) % botones.length].focus();
  });

  function marcar() {
    for (const b of botones) {
      const si = b.dataset.seccion === actual;
      b.classList.toggle('activa', si);
      if (si) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
  }

  const opciones = {
    ...acciones,
    alIrAPartido: () => ir('partido'),
  };

  async function cargar(clave) {
    return clave === 'partido' ? contenidoMiPartido(personaje, opciones) : contenidoInicio(personaje, opciones);
  }

  async function ir(clave, primera = false) {
    if (!primera && clave === actual) return;
    actual = clave;
    alCambiarSeccion?.(clave);
    marcar();
    if (!primera) sonido.pagina();
    let nodo;
    try {
      nodo = await cargar(clave);
    } catch (error) {
      console.error(error);
      nodo = el('section', { class: 'tarjeta' },
        el('h2', {}, 'No se ha podido cargar esta sección'),
        el('p', { class: 'nota' }, error.message || String(error)),
        el('button', { class: 'boton', onclick: () => { actual = null; ir(clave); } }, 'Reintentar'));
    }
    if (clave !== actual) return; // el jugador ya ha pulsado otra sección
    if (!primera && !reducirMovimiento()) nodo.classList.add('seccion-entra');
    contenido.replaceChildren(nodo);
    if (!primera) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  await ir(SECCIONES.some(([c]) => c === seccion) ? seccion : 'inicio', true);
  return el('div', { class: 'juego' }, barra, contenido);
}
