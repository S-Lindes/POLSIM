import { el } from '../util.js';

/**
 * Test ideológico (PROVISIONAL).
 * Las preguntas se diseñarán más adelante (docs/DISENO.md §3.2). De momento es una pantalla
 * de paso para que el flujo de entrada al juego ya tenga su sitio.
 */
export function pantallaTest(alContinuar) {
  return el('section', { class: 'tarjeta' },
    el('p', { class: 'antetitulo' }, 'Test ideológico'),
    el('h2', {}, '¿Dónde estás tú?'),
    el('p', {}, 'Aquí irá el test que situará a tu personaje en los tres ejes: económico, político y social. Lo estamos preparando.'),
    el('button', { class: 'boton', onclick: alContinuar }, 'Continuar'),
  );
}
