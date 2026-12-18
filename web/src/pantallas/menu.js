import { el, iconos } from '../util.js';
import { sonido } from '../sonido.js';

/** Pantalla de inicio: lo primero que se ve al abrir POLSIM. */
export function pantallaMenu({ alEntrar, alOpciones }) {
  const opcion = (texto, { onclick, proximamente = false, principal = false } = {}) =>
    el('button', {
      type: 'button',
      class: `menu-opcion${principal ? ' principal' : ''}`,
      disabled: proximamente,
      onclick,
    },
      el('span', { class: 'menu-texto' }, texto),
      proximamente
        ? el('small', { class: 'menu-pronto' }, 'Próximamente')
        : el('span', { class: 'menu-ir' }, iconos.adelante()),
    );

  const menu = el('section', { class: 'menu' },
    el('div', { class: 'menu-portada' },
      el('p', { class: 'menu-antetitulo' }, 'República de Astoria · Año I'),
      el('div', { class: 'menu-marca' },
        el('div', { class: 'menu-emblema', 'aria-hidden': 'true' }, laurel()),
        el('h1', { class: 'menu-titulo' }, 'POLSIM'),
        el('p', { class: 'menu-lema' }, 'La dictadura ha caído. Ahora gobierna el pueblo.'),
      ),
    ),
    el('nav', { class: 'menu-opciones', 'aria-label': 'Menú principal' },
      opcion('Entrar a POLSIM', { onclick: alEntrar, principal: true }),
      opcion('Opciones', { onclick: alOpciones }),
      opcion('Sobre POLSIM', { proximamente: true }),
    ),
    el('p', { class: 'menu-version' }, 'v0.0.1'),
  );

  // Flechas del teclado: arriba y abajo cambian de opción (Intro la elige).
  // Las opciones «Próximamente» se saltan porque aún no se pueden elegir.
  function alTeclado(e) {
    if (!menu.isConnected) { document.removeEventListener('keydown', alTeclado); return; }
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, textarea, select')) return;
    const opciones = [...menu.querySelectorAll('.menu-opcion:not(:disabled)')];
    const actual = opciones.indexOf(document.activeElement);
    let siguiente;
    if (e.key === 'ArrowDown') siguiente = actual < 0 ? 0 : (actual + 1) % opciones.length;
    else if (e.key === 'ArrowUp') siguiente = actual < 0 ? opciones.length - 1 : (actual - 1 + opciones.length) % opciones.length;
    else if (e.key === 'Home') siguiente = 0;
    else if (e.key === 'End') siguiente = opciones.length - 1;
    else return;
    e.preventDefault();
    if (siguiente !== actual) { opciones[siguiente].focus(); sonido.hover(); }
  }
  document.addEventListener('keydown', alTeclado);

  return menu;
}

/**
 * Emblema de la República: una corona de laurel con una estrella.
 * Se dibuja con SVG: cada rama son hojas colocadas a lo largo de un arco.
 */
function laurel() {
  const ns = 'http://www.w3.org/2000/svg';
  const nodo = (tipo, attrs) => {
    const n = document.createElementNS(ns, tipo);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const svg = nodo('svg', { viewBox: '-50 -50 100 100', class: 'laurel' });
  for (const lado of [1, -1]) {
    const rama = nodo('g', { transform: `scale(${lado} 1)` });
    rama.append(nodo('path', { d: 'M 6 40 A 40 40 0 0 1 -33 -22', class: 'laurel-tallo' }));
    for (let i = 0; i < 8; i++) {
      const a = 100 + i * 18.5; // grados, de abajo hacia arriba por la izquierda
      const rad = (a * Math.PI) / 180;
      const x = Math.cos(rad) * 39;
      const y = Math.sin(rad) * 39;
      for (const giro of [-38, 38]) {
        rama.append(nodo('ellipse', {
          cx: '0', cy: '0', rx: '7.2', ry: '2.8', class: 'laurel-hoja',
          style: `--i: ${i}`,
          transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a + 90 + giro).toFixed(1)}) translate(5 0)`,
        }));
      }
    }
    svg.append(rama);
  }
  // Estrella de cinco puntas en el centro
  const puntos = Array.from({ length: 10 }, (_, k) => {
    const rad = ((-90 + k * 36) * Math.PI) / 180;
    const radio = k % 2 ? 7.5 : 18;
    return `${(Math.cos(rad) * radio).toFixed(1)},${(Math.sin(rad) * radio).toFixed(1)}`;
  });
  svg.append(nodo('polygon', { points: puntos.join(' '), class: 'laurel-estrella' }));
  return svg;
}
