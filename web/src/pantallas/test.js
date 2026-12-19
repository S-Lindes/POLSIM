import { supabase } from '../supabase.js';
import { el, mostrarError, esperar, reducirMovimiento, iconos } from '../util.js';
import { barrasIdeologia } from '../ideologia.js';
import { sonido } from '../sonido.js';

/** Las cinco respuestas posibles. El valor (−2..+2) es lo que se envía al servidor. */
const RESPUESTAS = [
  { valor: 2, letra: 'A', texto: 'Muy de acuerdo' },
  { valor: 1, letra: 'B', texto: 'De acuerdo' },
  { valor: 0, letra: 'C', texto: 'Neutral' },
  { valor: -1, letra: 'D', texto: 'En desacuerdo' },
  { valor: -2, letra: 'E', texto: 'Muy en desacuerdo' },
];

const PASO_HOJA = 640; // ms que tarda en pasarse una hoja
const dosCifras = (n) => String(n).padStart(2, '0');

/**
 * Test ideológico (docs/DISENO.md §4.1) con aspecto de examen de oposición: cada
 * afirmación es una hoja del cuadernillo y, al responder, la hoja se pasa.
 * Tras la última hay una hoja de entrega. El cálculo lo hace el servidor.
 *
 * @param personaje   el personaje del jugador (nombre en las hojas y respuestas anteriores)
 * @param alTerminar  se llama con el personaje actualizado al pulsar "Continuar"
 * @param alCancelar  si existe, se muestra "Cancelar" (cuando se repite el test desde el panel)
 */
export async function pantallaTest(personaje, { alTerminar, alCancelar }) {
  const { data: preguntas, error: e } = await supabase
    .from('preguntas_test').select('orden, texto').order('orden');
  if (e) throw e;
  const { data: pais } = await supabase.from('paises').select('nombre').eq('id', personaje.pais_id).single();
  const nombrePais = pais?.nombre ?? 'Astoria';
  const total = preguntas.length;
  const ENTREGA = total; // índice de la hoja de entrega

  // Si ya lo hizo antes, partimos de sus respuestas anteriores.
  const anteriores = personaje.test_respuestas?.length === total ? personaje.test_respuestas : null;
  const respuestas = anteriores ? [...anteriores] : preguntas.map(() => null);
  const respondidas = () => respuestas.filter((r) => r !== null).length;
  let actual = 0;
  let ocupado = false; // mientras se pasa una hoja se ignoran los clics

  // ------------------------------------------------------------ estructura fija
  const taco = el('div', { class: 'examen-taco' });
  const casillero = el('ol', { class: 'examen-casillero', 'aria-label': 'Hoja de respuestas' });
  const anterior = el('button', { type: 'button', class: 'boton boton-secundario', 'data-sonido': 'propio', onclick: () => ir(actual - 1) }, iconos.atras(), 'Hoja anterior');
  const siguiente = el('button', { type: 'button', class: 'boton boton-secundario', 'data-sonido': 'propio', onclick: () => ir(actual + 1) }, 'Hoja siguiente', iconos.adelante());
  const controles = el('div', { class: 'examen-controles' },
    el('div', { class: 'examen-pasar' }, anterior, siguiente),
    el('p', { class: 'examen-casillero-titulo' }, 'Hoja de respuestas'),
    casillero,
  );
  const contenedor = el('section', { class: 'examen' },
    el('header', { class: 'examen-cabecera' },
      el('p', { class: 'antetitulo' }, 'Test ideológico'),
      el('h2', {}, 'Cuestionario de orientación política'),
      el('p', { class: 'nota' }, `Registro Civil de ${nombrePais} · ${total} preguntas · Marque una sola casilla en cada hoja.`),
      alCancelar && el('button', { type: 'button', class: 'boton-enlace examen-cancelar', onclick: alCancelar }, 'Cancelar'),
    ),
    taco,
    controles,
  );

  // Teclado: A–E o 1–5 para responder, ← → para pasar hojas
  const alTeclado = (e) => {
    if (!contenedor.isConnected) return document.removeEventListener('keydown', alTeclado);
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
    if (e.key === 'ArrowLeft') return ir(actual - 1);
    if (e.key === 'ArrowRight') return ir(actual + 1);
    const i = 'abcde'.indexOf(e.key.toLowerCase()) !== -1 ? 'abcde'.indexOf(e.key.toLowerCase()) : '12345'.indexOf(e.key);
    if (i !== -1 && actual < total && taco.querySelector('.hoja-casillas')) responder(RESPUESTAS[i].valor);
  };
  document.addEventListener('keydown', alTeclado);

  // ------------------------------------------------------------ hojas
  const membrete = (derecha) => el('header', { class: 'hoja-membrete' },
    el('span', { class: 'hoja-escudo', 'aria-hidden': 'true' }, nombrePais.slice(0, 2).toUpperCase()),
    el('div', { class: 'hoja-organismo' },
      el('strong', {}, `República de ${nombrePais}`),
      el('span', {}, 'Registro Civil · Cuestionario de orientación política'),
    ),
    el('span', { class: 'hoja-numero' }, derecha),
  );
  const aspirante = () => el('p', { class: 'hoja-aspirante' },
    el('span', {}, 'Aspirante: ', el('strong', {}, `${personaje.apellidos.toUpperCase()}, ${personaje.nombre}`)),
    el('span', {}, 'Modelo A'),
  );

  /** Casilla de examen; la X se dibuja con un trazo animado. */
  function casilla(r, indice) {
    const marcada = respuestas[indice] === r.valor;
    return el('button', {
      type: 'button', role: 'radio', class: `casilla${marcada ? ' marcada' : ''}`,
      'aria-checked': String(marcada), 'data-sonido': 'propio', 'data-valor': String(r.valor),
      onclick: () => responder(r.valor),
    },
      el('span', { class: 'casilla-caja', 'aria-hidden': 'true' }, cruz()),
      el('span', { class: 'casilla-letra' }, `${r.letra})`),
      el('span', { class: 'casilla-texto' }, r.texto),
    );
  }

  function hojaPregunta(i) {
    return el('article', { class: 'hoja' },
      membrete(`Hoja ${dosCifras(i + 1)} / ${total}`),
      aspirante(),
      el('p', { class: 'hoja-pregunta-num' }, `Pregunta ${i + 1}`),
      el('h3', { class: 'hoja-afirmacion', tabindex: '-1' }, `«${preguntas[i].texto}»`),
      el('p', { class: 'hoja-instruccion' }, 'Marque una sola casilla:'),
      el('div', { class: 'hoja-casillas', role: 'radiogroup', 'aria-label': 'Tu respuesta' },
        RESPUESTAS.map((r) => casilla(r, i))),
      el('footer', { class: 'hoja-pie' },
        el('span', {}, 'No escriba fuera de las casillas.'),
        el('span', {}, `Pág. ${i + 1}`),
      ),
    );
  }

  function hojaEntrega() {
    const faltan = respuestas.map((r, i) => (r === null ? i : -1)).filter((i) => i !== -1);
    const error = el('p', { class: 'error', role: 'alert', hidden: true });
    const entregar = el('button', {
      type: 'button', class: 'boton', disabled: faltan.length > 0,
      onclick: () => enviarTest(entregar, error),
    }, 'Entregar el cuestionario');
    return el('article', { class: 'hoja hoja-entrega' },
      membrete('Entrega'),
      aspirante(),
      el('h3', { class: 'hoja-afirmacion', tabindex: '-1' }, faltan.length ? 'Aún no ha terminado' : 'Fin del cuestionario'),
      faltan.length
        ? el('p', {}, 'Faltan por responder las preguntas ',
          ...faltan.flatMap((i, k) => [k ? ', ' : '', el('button', { type: 'button', class: 'boton-enlace', onclick: () => ir(i) }, String(i + 1))]),
          '. Puede volver a ellas desde aquí o desde la hoja de respuestas.')
        : el('p', {}, `Ha respondido las ${total} preguntas. Puede revisar cualquier hoja antes de entregar. El resultado es privado: solo lo verá usted.`),
      el('div', { class: 'hoja-entrega-accion' }, entregar),
      error,
      el('footer', { class: 'hoja-pie' }, el('span', {}, 'Firme y entregue al tribunal.'), el('span', {}, 'Última hoja')),
    );
  }

  const construir = (i) => (i === ENTREGA ? hojaEntrega() : hojaPregunta(i));

  // ------------------------------------------------------------ controles
  function pintarControles() {
    anterior.disabled = actual === 0;
    siguiente.disabled = actual >= ENTREGA || (respuestas[actual] === null && respondidas() < total);
    casillero.replaceChildren(...preguntas.map((_, i) => el('li', {},
      el('button', {
        type: 'button', 'data-sonido': 'propio',
        class: `${respuestas[i] !== null ? 'hecha' : ''}${i === actual ? ' actual' : ''}`,
        'aria-label': `Hoja ${i + 1}${respuestas[i] !== null ? ', respondida' : ''}`,
        'aria-current': i === actual ? 'page' : null,
        onclick: () => ir(i),
      }, String(i + 1)),
    )), el('li', {}, el('button', {
      type: 'button', 'data-sonido': 'propio', class: `entrega${actual === ENTREGA ? ' actual' : ''}`,
      'aria-label': 'Hoja de entrega', onclick: () => ir(ENTREGA),
    }, iconos.hecho())));
  }

  const enfocar = (hoja) => { if (contenedor.isConnected) hoja.querySelector('.hoja-afirmacion')?.focus({ preventScroll: true }); };

  /** Pasa a otra hoja: hacia delante la actual se levanta y deja ver la nueva; hacia atrás, la anterior vuelve. */
  async function ir(nuevo) {
    nuevo = Math.max(0, Math.min(ENTREGA, nuevo));
    if (ocupado || nuevo === actual) return;
    const adelante = nuevo > actual;
    const vieja = taco.querySelector('.hoja');
    actual = nuevo;
    const nueva = construir(actual);
    pintarControles();
    sonido.pagina();

    if (reducirMovimiento() || !vieja) {
      taco.replaceChildren(nueva);
      return enfocar(nueva);
    }
    ocupado = true;
    if (adelante) {
      taco.prepend(nueva); // la nueva queda debajo
      vieja.classList.add('hoja-pasa');
    } else {
      nueva.classList.add('hoja-vuelve'); // la anterior cae encima
      taco.append(nueva);
    }
    await esperar(PASO_HOJA);
    vieja.remove();
    nueva.classList.remove('hoja-vuelve');
    ocupado = false;
    enfocar(nueva);
  }

  async function responder(valor) {
    if (ocupado || actual >= ENTREGA) return;
    respuestas[actual] = valor;
    sonido.elegir();
    // Se dibuja la X en la casilla elegida y se borra de las demás
    taco.querySelectorAll('.hoja:last-child .casilla').forEach((c) => {
      const es = Number(c.dataset.valor) === valor;
      c.classList.toggle('marcada', es);
      c.classList.toggle('recien', es);
      c.setAttribute('aria-checked', String(es));
    });
    pintarControles();
    ocupado = true;
    await esperar(reducirMovimiento() ? 120 : 480);
    ocupado = false;

    // Pasa sola a la siguiente hoja sin responder; si ya están todas, a la entrega.
    const pendiente = respuestas.findIndex((r, i) => r === null && i > actual);
    const otra = pendiente !== -1 ? pendiente : respuestas.indexOf(null);
    ir(otra !== -1 ? otra : ENTREGA);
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
    const acta = el('article', { class: 'hoja hoja-acta' },
      membrete('Acta'),
      aspirante(),
      el('h3', { class: 'hoja-afirmacion', tabindex: '-1' }, 'Acta de resultados'),
      el('p', {}, 'Así piensa su personaje. Este resultado es privado: solo lo ve usted. Puede repetir el cuestionario siempre que quiera desde su panel.'),
      barrasIdeologia(actualizado),
      el('span', { class: 'acta-sello', 'aria-hidden': 'true' }, 'Calificado'),
      el('div', { class: 'hoja-entrega-accion' },
        el('button', { type: 'button', class: 'boton', onclick: () => alTerminar(actualizado) }, alCancelar ? 'Volver al panel' : 'Continuar'),
      ),
    );
    sonido.pagina();
    if (!reducirMovimiento()) {
      ocupado = true;
      controles.classList.add('se-va');
      const vieja = taco.querySelector('.hoja');
      taco.prepend(acta);
      vieja?.classList.add('hoja-pasa');
      await esperar(PASO_HOJA);
      vieja?.remove();
      ocupado = false;
    } else {
      taco.replaceChildren(acta);
    }
    controles.remove();
    contenedor.querySelector('.examen-cancelar')?.remove();
    acta.classList.add('sellando');
    enfocar(acta);
    contenedor.scrollIntoView({ block: 'start', behavior: reducirMovimiento() ? 'auto' : 'smooth' });
    sonido.exito();
  }

  pintarControles();
  taco.replaceChildren(construir(actual));
  return contenedor;
}

/** La X de la casilla, como dos trazos de bolígrafo. */
export function cruz() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  for (const d of ['M5 5.5 Q12 12.5 19 19', 'M19 5 Q12.5 11.5 5 19']) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    p.setAttribute('pathLength', '1');
    svg.append(p);
  }
  return svg;
}
