import { el } from '../util.js';

/** Pantalla de inicio: lo primero que se ve al abrir POLSIM. */
export function pantallaMenu({ alEntrar }) {
  const opcion = (texto, { onclick, proximamente = false, principal = false, numero = '' } = {}) =>
    el('button', {
      type: 'button',
      class: `menu-opcion${principal ? ' principal' : ''}`,
      disabled: proximamente,
      onclick,
    },
      el('span', { class: 'menu-numero', 'aria-hidden': 'true' }, numero),
      el('span', { class: 'menu-texto' }, texto),
      proximamente
        ? el('small', { class: 'menu-pronto' }, 'Próximamente')
        : el('span', { class: 'menu-ir', 'aria-hidden': 'true' }, '→'),
    );

  return el('section', { class: 'menu' },
    el('div', { class: 'menu-emblema', 'aria-hidden': 'true' }, laurel()),
    el('p', { class: 'menu-antetitulo' }, 'República de Astoria · Año I de la Transición'),
    el('h1', { class: 'menu-titulo' }, 'POLSIM'),
    el('p', { class: 'menu-lema' }, 'La dictadura ha caído. Ahora gobierna el pueblo.'),
    el('nav', { class: 'menu-opciones', 'aria-label': 'Menú principal' },
      opcion('Entrar a POLSIM', { onclick: alEntrar, principal: true, numero: 'I' }),
      opcion('Opciones', { proximamente: true, numero: 'II' }),
      opcion('Sobre POLSIM', { proximamente: true, numero: 'III' }),
    ),
    el('p', { class: 'menu-version' }, 'v0.1 · Nace la democracia'),
  );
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
