import { supabase } from '../supabase.js';
import { el, mostrarError, esperar, reducirMovimiento } from '../util.js';
import { barrasIdeologia } from '../ideologia.js';
import { sonido } from '../sonido.js';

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
  let ocupado = false; // mientras dura una transición se ignoran los clics

  // Partes fijas: solo cambia la zona de la pregunta (así la barra avanza con suavidad).
  const contador = el('p', { class: 'nota' });
  const barra = el('span');
  const zona = el('div', { class: 'test-zona' });
  const contenedor = el('section', { class: 'tarjeta test' },
    el('div', { class: 'test-cabecera' },
      el('p', { class: 'antetitulo' }, 'Test ideológico'),
      alCancelar && el('button', { class: 'boton-enlace', onclick: alCancelar }, 'Cancelar'),
    ),
    contador,
    el('div', { class: 'progreso' }, barra),
    zona,
  );

  /** Pinta la pregunta actual. `direccion`: 1 viene de la derecha, −1 de la izquierda, 0 sin animación. */
  function pintarPregunta(direccion = 0) {
    const p = preguntas[actual];
    const respondidas = respuestas.filter((r) => r !== null).length;
    const completo = respondidas === preguntas.length;
    contador.textContent = `Pregunta ${actual + 1} de ${preguntas.length} · ${respondidas} respondidas`;
    barra.style.width = `${(respondidas / preguntas.length) * 100}%`;

    const botones = RESPUESTAS.map((r) => el('button', {
      type: 'button',
      class: `test-respuesta${respuestas[actual] === r.valor ? ' elegida' : ''}`,
      role: 'radio',
      'aria-checked': String(respuestas[actual] === r.valor),
      'data-sonido': 'propio',
      onclick: () => responder(r.valor, botones),
    }, r.texto));

    const error = el('p', { class: 'error', role: 'alert', hidden: true });
    const enviar = el('button', {
      class: 'boton',
      disabled: !completo,
      onclick: () => enviarTest(enviar, error),
    }, 'Ver mi resultado');

    const clase = direccion > 0 ? ' entra-derecha' : direccion < 0 ? ' entra-izquierda' : '';
    const bloque = el('div', { class: `test-pregunta${clase}` },
      el('h2', { class: 'test-afirmacion', tabindex: '-1' }, p.texto),
      el('div', { class: 'test-respuestas', role: 'radiogroup', 'aria-label': 'Tu respuesta' }, botones),
    );

    zona.replaceChildren(
      bloque,
      el('div', { class: 'test-navegacion' },
        el('button', { class: 'boton boton-secundario', 'data-sonido': 'propio', disabled: actual === 0, onclick: () => ir(actual - 1) }, '← Anterior'),
        actual < preguntas.length - 1
          ? el('button', { class: 'boton boton-secundario', 'data-sonido': 'propio', disabled: respuestas[actual] === null, onclick: () => ir(actual + 1) }, 'Siguiente →')
          : null,
        completo || actual === preguntas.length - 1 ? enviar : null,
      ),
      error,
    );
    if (contenedor.isConnected) bloque.querySelector('.test-afirmacion').focus({ preventScroll: true });
  }

  /** Cambia de pregunta con una transición: la actual sale y la nueva entra deslizándose. */
  async function ir(indice) {
    indice = Math.max(0, Math.min(preguntas.length - 1, indice));
    if (indice === actual) return pintarPregunta();
    if (ocupado) return;
    const direccion = indice > actual ? 1 : -1;
    sonido.pagina();
    if (!reducirMovimiento()) {
      ocupado = true;
      zona.querySelector('.test-pregunta')?.classList.add(direccion > 0 ? 'sale-izquierda' : 'sale-derecha');
      await esperar(190);
      ocupado = false;
    }
    actual = indice;
    pintarPregunta(direccion);
  }

  async function responder(valor, botones) {
    if (ocupado) return;
    respuestas[actual] = valor;
    sonido.elegir();
    // Marcar la elegida al momento, para que se vea antes de pasar a la siguiente.
    botones.forEach((b, i) => {
      const elegida = RESPUESTAS[i].valor === valor;
      b.classList.toggle('elegida', elegida);
      b.setAttribute('aria-checked', String(elegida));
    });
    const respondidas = respuestas.filter((r) => r !== null).length;
    barra.style.width = `${(respondidas / preguntas.length) * 100}%`;
    ocupado = true;
    await esperar(reducirMovimiento() ? 0 : 260);
    ocupado = false;

    // Pasa sola a la siguiente pregunta sin responder; si ya están todas, a la siguiente.
    const pendiente = respuestas.findIndex((r, i) => r === null && i > actual);
    const otra = pendiente !== -1 ? pendiente : respuestas.indexOf(null);
    ir(otra !== -1 ? otra : actual + 1); // en la última se queda (ir() no pasa del final)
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

  async function pintarResultado(actualizado) {
    if (!reducirMovimiento()) {
      contenedor.classList.add('pantalla-salida');
      await esperar(180);
      contenedor.classList.remove('pantalla-salida');
    }
    contenedor.replaceChildren(
      el('p', { class: 'antetitulo' }, 'Test ideológico'),
      el('h2', {}, 'Tu posición política'),
      el('p', {}, 'Así piensa tu personaje. Este resultado es privado: solo lo ves tú. Puedes repetir el test siempre que quieras desde tu panel.'),
      barrasIdeologia(actualizado),
      el('button', { class: 'boton', onclick: () => alTerminar(actualizado) }, alCancelar ? 'Volver al panel' : 'Continuar'),
    );
    contenedor.classList.remove('pantalla-entrada');
    void contenedor.offsetWidth;
    contenedor.classList.add('pantalla-entrada');
    window.scrollTo(0, 0);
    sonido.exito();
  }

  pintarPregunta();
  return contenedor;
}
