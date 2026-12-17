import { supabase } from '../supabase.js';
import { el, mostrarError } from '../util.js';
import { barrasIdeologia } from '../ideologia.js';

/** Las cinco respuestas posibles. El valor (−2..+2) es lo que se envía al servidor. */
const RESPUESTAS = [
  { valor: 2, texto: 'Muy de acuerdo' },
  { valor: 1, texto: 'De acuerdo' },
  { valor: 0, texto: 'Neutral' },
  { valor: -1, texto: 'En desacuerdo' },
  { valor: -2, texto: 'Muy en desacuerdo' },
];

/**
 * Test ideológico (docs/DISENO.md §4.1): 30 afirmaciones, una por pantalla.
 * El cálculo de los ejes lo hace el servidor (guardar_test_ideologico).
 *
 * @param personaje   el personaje del jugador (para recuperar respuestas anteriores)
 * @param alTerminar  se llama con el personaje actualizado al pulsar "Continuar"
 * @param alCancelar  si existe, se muestra "Cancelar" (cuando se repite el test desde el panel)
 */
export async function pantallaTest(personaje, { alTerminar, alCancelar }) {
  const { data: preguntas, error: e } = await supabase
    .from('preguntas_test').select('orden, texto').order('orden');
  if (e) throw e;

  // Si ya lo hizo antes, partimos de sus respuestas anteriores.
  const anteriores = personaje.test_respuestas?.length === preguntas.length ? personaje.test_respuestas : null;
  const respuestas = anteriores ? [...anteriores] : preguntas.map(() => null);
  let actual = 0;

  const contenedor = el('section', { class: 'tarjeta test' });

  function pintarPregunta() {
    const p = preguntas[actual];
    const respondidas = respuestas.filter((r) => r !== null).length;
    const completo = respondidas === preguntas.length;

    const opciones = el('div', { class: 'test-respuestas', role: 'radiogroup', 'aria-label': 'Tu respuesta' },
      RESPUESTAS.map((r) => el('button', {
        type: 'button',
        class: `test-respuesta${respuestas[actual] === r.valor ? ' elegida' : ''}`,
        role: 'radio',
        'aria-checked': String(respuestas[actual] === r.valor),
        onclick: () => responder(r.valor),
      }, r.texto)),
    );

    const error = el('p', { class: 'error', role: 'alert', hidden: true });
    const enviar = el('button', {
      class: 'boton',
      disabled: !completo,
      onclick: () => enviarTest(enviar, error),
    }, 'Ver mi resultado');

    contenedor.replaceChildren(
      el('div', { class: 'test-cabecera' },
        el('p', { class: 'antetitulo' }, 'Test ideológico'),
        alCancelar && el('button', { class: 'boton-enlace', onclick: alCancelar }, 'Cancelar'),
      ),
      el('p', { class: 'nota' }, `Pregunta ${actual + 1} de ${preguntas.length} · ${respondidas} respondidas`),
      el('div', { class: 'progreso' }, el('span', { style: `width: ${(respondidas / preguntas.length) * 100}%` })),
      el('h2', { class: 'test-afirmacion', tabindex: '-1' }, p.texto),
      opciones,
      el('div', { class: 'test-navegacion' },
        el('button', { class: 'boton boton-secundario', disabled: actual === 0, onclick: () => ir(actual - 1) }, '← Anterior'),
        actual < preguntas.length - 1
          ? el('button', { class: 'boton boton-secundario', disabled: respuestas[actual] === null, onclick: () => ir(actual + 1) }, 'Siguiente →')
          : null,
        completo || actual === preguntas.length - 1 ? enviar : null,
      ),
      error,
    );
    contenedor.querySelector('.test-afirmacion').focus({ preventScroll: true });
  }

  function ir(indice) {
    actual = Math.max(0, Math.min(preguntas.length - 1, indice));
    pintarPregunta();
  }

  function responder(valor) {
    respuestas[actual] = valor;
    // Pasa sola a la siguiente pregunta sin responder; si ya están todas, a la siguiente.
    const pendiente = respuestas.findIndex((r, i) => r === null && i > actual);
    const otra = pendiente !== -1 ? pendiente : respuestas.indexOf(null);
    if (otra !== -1) ir(otra);
    else ir(actual + 1); // en la última se queda (ir() no pasa del final)
  }

  async function enviarTest(boton, error) {
    boton.disabled = true;
    mostrarError(error, '');
    const { data, error: err } = await supabase.rpc('guardar_test_ideologico', { p_respuestas: respuestas });
    if (err) {
      boton.disabled = false;
      return mostrarError(error, err.message);
    }
    pintarResultado(data);
  }

  function pintarResultado(actualizado) {
    contenedor.replaceChildren(
      el('p', { class: 'antetitulo' }, 'Test ideológico'),
      el('h2', {}, 'Tu posición política'),
      el('p', {}, 'Así piensa tu personaje. Este resultado es privado: solo lo ves tú. Puedes repetir el test siempre que quieras desde tu panel.'),
      barrasIdeologia(actualizado),
      el('button', { class: 'boton', onclick: () => alTerminar(actualizado) }, alCancelar ? 'Volver al panel' : 'Continuar'),
    );
    window.scrollTo(0, 0);
  }

  pintarPregunta();
  return contenedor;
}
