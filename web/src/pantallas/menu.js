import { el, iconos } from '../util.js';

/** Pantalla de inicio: lo primero que se ve al abrir POLSIM. */
export function pantallaMenu({ alEntrar }) {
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

  return el('section', { class: 'menu' },
    el('div', { class: 'menu-portada' },
      el('p', { class: 'menu-antetitulo' }, 'República de Astoria · Año I de la Transición'),
      el('h1', { class: 'menu-titulo' }, 'POLSIM'),
      el('p', { class: 'menu-lema' }, 'La dictadura ha caído. Ahora gobierna el pueblo.'),
    ),
    el('nav', { class: 'menu-opciones', 'aria-label': 'Menú principal' },
      opcion('Entrar a POLSIM', { onclick: alEntrar, principal: true }),
      opcion('Opciones', { proximamente: true }),
      opcion('Sobre POLSIM', { proximamente: true }),
    ),
    el('p', { class: 'menu-version' }, 'v0.1 · Nace la democracia'),
  );
}
