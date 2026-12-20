import { el, icono, iconos } from '../util.js';
import { sitioChirper } from './chirper.js';
import { sitioEncuestas } from './encuestas.js';

/**
 * Sección «Internet»: un navegador con una pestaña por web del mundo del juego.
 * Cada sitio devuelve { nodo, estado(), atras(), adelante(), recargar(), favicon }:
 * estado() da el título de la pestaña, la dirección y si se puede ir atrás o adelante.
 * La dirección se ve pero no se puede escribir.
 */
const SITIOS = [
  { clave: 'chirper', crear: sitioChirper },
  { clave: 'encuestas', crear: sitioEncuestas },
];

let ultimaPestana = 'chirper';

export async function contenidoInternet(personaje, { sitio } = {}) {
  const pagina = el('div', { class: 'navegador-pagina' });
  const pestanas = el('div', { class: 'navegador-pestanas', role: 'tablist' });
  const direccion = el('span', { class: 'navegador-direccion', 'aria-label': 'Dirección' });
  const atras = el('button', { type: 'button', class: 'navegador-boton', 'aria-label': 'Atrás', title: 'Atrás', onclick: () => activo.sitio.atras() }, iconos.atras());
  const adelante = el('button', { type: 'button', class: 'navegador-boton', 'aria-label': 'Adelante', title: 'Adelante', onclick: () => activo.sitio.adelante() }, iconos.adelante());
  const recargar = el('button', { type: 'button', class: 'navegador-boton', 'aria-label': 'Recargar', title: 'Recargar', onclick: () => activo.sitio.recargar() }, iconoRecargar());

  let activo = null;
  const abiertos = [];

  function pintar() {
    if (!activo) return;
    for (const a of abiertos) {
      const e = a.sitio.estado();
      a.titulo.textContent = e.titulo;
      a.pestana.title = e.titulo;
      const si = a === activo;
      a.pestana.classList.toggle('activa', si);
      a.pestana.setAttribute('aria-selected', String(si));
      a.sitio.nodo.hidden = !si;
    }
    const e = activo.sitio.estado();
    direccion.textContent = e.direccion;
    atras.disabled = !e.puedeAtras;
    adelante.disabled = !e.puedeAdelante;
  }

  const sitios = await Promise.all(SITIOS.map((s) => s.crear({ alCambiar: () => pintar() })));
  SITIOS.forEach((s, i) => {
    const titulo = el('span', { class: 'navegador-titulo' });
    const a = { clave: s.clave, sitio: sitios[i], titulo };
    a.pestana = el('button', {
      type: 'button', class: 'navegador-pestana', role: 'tab',
      onclick: () => { activo = a; ultimaPestana = a.clave; pintar(); window.scrollTo({ top: 0 }); },
    }, el('span', { class: 'navegador-favicon', 'aria-hidden': 'true' }, a.sitio.favicon()), titulo);
    abiertos.push(a);
    pestanas.append(a.pestana);
    pagina.append(a.sitio.nodo);
  });
  activo = abiertos.find((a) => a.clave === (sitio ?? ultimaPestana)) ?? abiertos[0];
  ultimaPestana = activo.clave;
  pintar();

  return el('div', { class: 'internet' },
    el('div', { class: 'navegador' },
      el('div', { class: 'navegador-cabecera' },
        pestanas,
        el('div', { class: 'navegador-barra' }, atras, adelante, recargar,
          el('div', { class: 'navegador-campo' },
            el('span', { class: 'navegador-candado', title: 'Conexión segura' }, iconoCandado()), direccion))),
      pagina));
}

const iconoRecargar = () => icono(['path', { d: 'M20 12a8 8 0 1 1-2.3-5.6' }], ['path', { d: 'M20 4v5h-5' }]);
const iconoCandado = () => icono(['rect', { x: '5', y: '11', width: '14', height: '10', rx: '1.5' }], ['path', { d: 'M8 11V8a4 4 0 0 1 8 0v3' }]);
