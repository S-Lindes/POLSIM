import { supabase } from '../supabase.js';
import { el, num, segunGenero, nombreOcupacion, contarHasta } from '../util.js';
import { barrasIdeologia } from '../ideologia.js';
import { logoPartido } from '../logo-partido.js';
import { tarjetaCandidaturas } from './elecciones.js';
import { tarjetaDebate } from './debate.js';
import { tarjetaElecciones } from './noche-electoral.js';

/** Sección «Inicio» del juego: tu personaje, tu ideología, tu camino y el país. */
export async function contenidoInicio(personaje, { alRepetirTest, alFundar, alIrAPartido, alIrADebate, alIrAElecciones }) {
  const [{ data: pais, error: e1 }, { data: ocup, error: e2 }, { data: circ, error: e3 }, { data: ciudad, error: e4 }] = await Promise.all([
    supabase.from('paises').select('nombre, forma_estado').eq('id', personaje.pais_id).single(),
    supabase.from('ocupaciones').select('nombre, nombre_femenino').eq('codigo', personaje.ocupacion).single(),
    supabase.from('circunscripciones')
      .select('id, nombre, descripcion, poblacion, electores, escanos, avales')
      .eq('pais_id', personaje.pais_id)
      .order('poblacion', { ascending: false }),
    supabase.from('ciudades').select('nombre').eq('id', personaje.ciudad_id).single(),
  ]);
  if (e1 || e2 || e3 || e4) throw e1 || e2 || e3 || e4;

  const g = personaje.genero;
  const residencia = circ.find((c) => c.id === personaje.circunscripcion_id);
  const poblacion = circ.reduce((a, c) => a + c.poblacion, 0);
  const electores = circ.reduce((a, c) => a + c.electores, 0);
  const escanos = circ.reduce((a, c) => a + c.escanos, 0);

  // Las cifras "cuentan" desde 0 al entrar en el panel
  const cifraInfluencia = el('b');
  const cifraPatrimonio = el('b');
  contarHasta(cifraInfluencia, personaje.influencia);
  contarHasta(cifraPatrimonio, personaje.patrimonio, 1200);

  const ficha = el('section', { class: 'tarjeta' },
    el('p', { class: 'antetitulo' }, 'Tu personaje'),
    el('h2', {}, `${personaje.nombre} ${personaje.apellidos}`),
    el('p', { class: 'nota' },
      `${nombreOcupacion(ocup, g)} · ${personaje.edad} años · ${segunGenero(g, 'Ciudadano', 'Ciudadana')} de ${pais.nombre}`,
      el('br'),
      `Vive en ${ciudad.nombre}${residencia && residencia.nombre !== ciudad.nombre ? ` (circunscripción de ${residencia.nombre})` : ''}`,
    ),
    el('div', { class: 'recursos' },
      el('div', { class: 'recurso' }, el('span', {}, 'Influencia'), el('strong', {}, cifraInfluencia)),
      el('div', { class: 'recurso' }, el('span', {}, 'Patrimonio'), el('strong', {}, cifraPatrimonio, el('small', { class: 'unidad' }, personaje.patrimonio === 1 ? ' corona' : ' coronas'))),
    ),
  );

  const ideologia = el('section', { class: 'tarjeta' },
    el('p', { class: 'antetitulo' }, 'Tu ideología · solo la ves tú'),
    barrasIdeologia(personaje),
    el('button', { class: 'boton boton-secundario', onclick: alRepetirTest }, 'Repetir el test'),
  );

  const acciones = personaje.partido_id
    ? await resumenPartido(personaje, alIrAPartido)
    : el('section', { class: 'tarjeta' },
      el('p', { class: 'antetitulo' }, '¿Qué vas a hacer?'),
      el('h2', {}, 'Elige tu camino'),
      el('div', { class: 'botonera' },
        el('button', { class: 'boton', onclick: alFundar }, 'Fundar un partido'),
        el('button', { class: 'boton boton-secundario', onclick: alIrAPartido }, 'Unirse a un partido'),
      ),
      el('p', { class: 'nota' }, `Fundar un partido es gratis. Mientras no estés en ninguno, sigues siendo ${segunGenero(g, 'un ciudadano', 'una ciudadana')} de a pie.`),
    );

  const paisInfo = el('section', { class: 'tarjeta' },
    el('p', { class: 'antetitulo' }, pais.forma_estado),
    el('h2', {}, pais.nombre),
    el('ul', { class: 'datos' },
      el('li', {}, el('strong', {}, num(poblacion)), ' habitantes'),
      el('li', {}, el('strong', {}, num(electores)), ' electores'),
      el('li', {}, el('strong', {}, escanos), ' escaños · mayoría absoluta ', el('strong', {}, Math.floor(escanos / 2) + 1)),
    ),
    el('div', { class: 'tabla-scroll' },
      el('table', { class: 'tabla' },
        el('thead', {}, el('tr', {},
          el('th', {}, 'Circunscripción'), el('th', {}, 'Población'),
          el('th', {}, 'Escaños'), el('th', {}, 'Avales'))),
        el('tbody', {}, circ.map((c) => el('tr', { title: c.descripcion, class: c.id === personaje.circunscripcion_id ? 'fila-propia' : null },
          el('td', {}, el('strong', {}, c.nombre), c.id === personaje.circunscripcion_id ? ' (vives aquí)' : '', el('br'), el('small', {}, c.descripcion)),
          el('td', {}, num(c.poblacion)),
          el('td', {}, c.escanos),
          el('td', {}, num(c.avales))))),
      ),
    ),
  );

  const [candidaturas, debate, elecciones] = await Promise.all([
    tarjetaCandidaturas(), tarjetaDebate({ alAbrir: alIrADebate }), tarjetaElecciones({ alAbrir: alIrAElecciones })]);

  return el('div', { class: 'panel' },
    el('div', { class: 'panel-columna' }, ficha, ideologia, acciones),
    el('div', { class: 'panel-columna' }, elecciones, debate, candidaturas, paisInfo),
  );
}

/** Resumen del partido del jugador, con enlace a «Mi partido». */
async function resumenPartido(personaje, alIrAPartido) {
  const { data: p, error } = await supabase.from('partidos').select('*').eq('id', personaje.partido_id).single();
  if (error) throw error;
  const esLider = p.lider_id === personaje.id;
  return el('section', { class: 'tarjeta tarjeta-partido', style: `--color-partido: ${p.color}` },
    el('p', { class: 'antetitulo' }, 'Tu partido'),
    el('div', { class: 'partido-cabecera' },
      logoPartido(p, { clase: 'logo-partido logo-mediano' }),
      el('div', {},
        el('h2', {}, p.nombre),
        el('p', { class: 'nota' }, el('strong', {}, p.siglas), esLider ? segunGenero(personaje.genero, ' · Eres el líder', ' · Eres la líder') : segunGenero(personaje.genero, ' · Eres afiliado', ' · Eres afiliada')),
      ),
    ),
    el('button', { class: 'boton boton-secundario', onclick: alIrAPartido }, 'Ir a Mi partido'),
  );
}
