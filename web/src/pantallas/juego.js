import { el, reducirMovimiento, icono } from '../util.js';
import { sonido } from '../sonido.js';
import { contenidoInicio } from './panel.js';
import { contenidoMiPartido } from './partido.js';
import { contenidoCongreso } from './congreso.js';
import { contenidoPerfil } from './perfil.js';
import { contenidoAdmin } from './admin.js';
import { contenidoCalendario } from './calendario.js';
import { contenidoCampana } from './avales.js';
import { contenidoInternet } from './internet.js';
import { contenidoListas } from './elecciones.js';
import { contenidoDebate } from './debate.js';
import { contenidoElecciones } from './noche-electoral.js';

/** Pantallas que no están en la barra lateral, y qué sección marcan en ella. */
const SUBSECCIONES = { campana: 'partido', listas: 'partido', debate: 'inicio', elecciones: 'inicio' };

/** Secciones de la barra lateral, en orden. */
const SECCIONES = [
  // Casa
  ['inicio', 'Inicio', () => icono(['path', { d: 'M3 11l9-7 9 7' }], ['path', { d: 'M5 9.5V20h14V9.5' }], ['path', { d: 'M10 20v-6h4v6' }])],
  // Persona
  ['perfil', 'Perfil', () => icono(['circle', { cx: '12', cy: '8', r: '4' }], ['path', { d: 'M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7' }])],
  // Hoja de calendario
  ['calendario', 'Calendario', () => icono(
    ['rect', { x: '3.5', y: '5', width: '17', height: '15.5' }],
    ['path', { d: 'M3.5 10h17M8 3v4M16 3v4' }])],
  // Bandera del partido
  ['partido', 'Mi partido', () => icono(['path', { d: 'M5 21V4' }], ['path', { d: 'M5 4h12l-2.5 4L17 12H5' }])],
  // Bocadillo de conversación
  ['chirper', 'Internet', () => icono(['circle', { cx: '12', cy: '12', r: '9' }], ['path', { d: 'M3 12h18' }], ['path', { d: 'M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z' }])],
  // Edificio con columnas
  ['congreso', 'Congreso', () => icono(
    ['path', { d: 'M3 9l9-5 9 5z' }],
    ['path', { d: 'M6 10.5v7M10 10.5v7M14 10.5v7M18 10.5v7' }],
    ['path', { d: 'M3 20h18' }])],
];

/** Solo para administradores: al final de la barra. */
const SECCION_ADMIN = ['admin', 'Administración', () => icono(
  // Llave inglesa
  ['path', { d: 'M14.5 6.5a4 4 0 0 0 5 5L21 13l-8 8-3-3 6.5-6.5' }],
  ['path', { d: 'M14.5 6.5L10 2 6 6l4.5 4.5' }],
  ['circle', { cx: '6', cy: '18', r: '2.5' }])];

/**
 * Pantalla principal del juego: barra lateral a la izquierda y la sección elegida a la derecha.
 * Al cambiar de sección solo se repinta la parte derecha.
 */
export async function pantallaJuego(personaje, { seccion = 'inicio', alCambiarSeccion, ...acciones }) {
  let actual = null;
  const contenido = el('div', { class: 'juego-contenido', tabindex: '-1' });

  const secciones = acciones.perfil?.admin ? [...SECCIONES, SECCION_ADMIN] : SECCIONES;
  const botones = secciones.map(([clave, texto, dibujo]) => el('button', {
    type: 'button', class: 'lateral-opcion', 'data-seccion': clave, 'data-sonido': 'propio',
    onclick: () => ir(clave),
  }, el('span', { class: 'lateral-icono', 'aria-hidden': 'true' }, dibujo()), el('span', { class: 'lateral-texto' }, texto)));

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
    const marcada = SUBSECCIONES[actual] ?? actual;
    for (const b of botones) {
      const si = b.dataset.seccion === marcada;
      b.classList.toggle('activa', si);
      if (si) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
  }

  const opciones = {
    ...acciones,
    alIrAPartido: () => ir('partido'),
    alIrACampana: () => ir('campana'),
    alIrAListas: () => ir('listas'),
    alIrADebate: () => ir('debate'),
    alIrAElecciones: () => ir('elecciones'),
    alIrACongreso: () => ir('congreso'),
    alVolver: () => ir('inicio'),
    alIrAChirper: () => ir('chirper'),
  };

  async function cargar(clave) {
    if (clave === 'partido') return contenidoMiPartido(personaje, opciones);
    if (clave === 'congreso') return contenidoCongreso(personaje, opciones);
    if (clave === 'perfil') return contenidoPerfil(personaje, opciones);
    if (clave === 'admin') return contenidoAdmin(personaje, opciones);
    if (clave === 'calendario') return contenidoCalendario(personaje, opciones);
    if (clave === 'campana') return contenidoCampana(personaje, opciones);
    if (clave === 'chirper') return contenidoInternet(personaje, opciones);
    if (clave === 'listas') return contenidoListas(personaje, opciones);
    if (clave === 'debate') return contenidoDebate(personaje, opciones);
    if (clave === 'elecciones') return contenidoElecciones(personaje, opciones);
    return contenidoInicio(personaje, opciones);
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

  await ir(secciones.some(([c]) => c === seccion) || seccion in SUBSECCIONES ? seccion : 'inicio', true);
  return el('div', { class: 'juego' }, barra, contenido);
}
