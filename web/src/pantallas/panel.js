import { supabase } from '../supabase.js';
import { el, num, segunGenero, nombreOcupacion, contarHasta } from '../util.js';
import { barrasIdeologia } from '../ideologia.js';
import { logoPartido } from '../logo-partido.js';

/** Panel principal del jugador. */
export async function pantallaPanel(personaje, { alRepetirTest, alFundar, alCambiarPrograma }) {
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
    ? await tarjetaPartido(personaje, alCambiarPrograma)
    : el('section', { class: 'tarjeta' },
      el('p', { class: 'antetitulo' }, '¿Qué vas a hacer?'),
      el('h2', {}, 'Elige tu camino'),
      el('div', { class: 'botonera' },
        el('button', { class: 'boton', onclick: alFundar }, 'Fundar un partido'),
        el('button', { class: 'boton boton-secundario', disabled: true, title: 'Próximamente' }, 'Unirse a un partido'),
      ),
      el('p', { class: 'nota' }, `Fundar un partido es gratis. Unirse a uno llegará muy pronto. Mientras, sigues siendo ${segunGenero(g, 'un ciudadano', 'una ciudadana')} de a pie.`),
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

  return el('div', { class: 'panel' },
    el('div', { class: 'panel-columna' }, ficha, ideologia, acciones),
    el('div', { class: 'panel-columna' }, paisInfo),
  );
}

/** Tarjeta con el partido del jugador: logo, datos, ideología y programa. */
async function tarjetaPartido(personaje, alCambiarPrograma) {
  const [partidoR, afiliadosR, programaR] = await Promise.all([
    supabase.from('partidos').select('*, ciudades(nombre)').eq('id', personaje.partido_id).single(),
    supabase.rpc('afiliados_partido', { p_partido: personaje.partido_id }),
    supabase.from('programa_partido')
      .select('temas_programa(orden, titulo), propuestas_programa(texto)')
      .eq('partido_id', personaje.partido_id),
  ]);
  if (partidoR.error) throw partidoR.error;
  if (afiliadosR.error) throw afiliadosR.error;
  if (programaR.error) throw programaR.error;
  const p = partidoR.data;
  const esLider = p.lider_id === personaje.id;
  const afiliados = afiliadosR.data.length;
  const programa = programaR.data.sort((a, b) => a.temas_programa.orden - b.temas_programa.orden);

  return el('section', { class: 'tarjeta tarjeta-partido', style: `--color-partido: ${p.color}` },
    el('p', { class: 'antetitulo' }, esLider ? segunGenero(personaje.genero, 'Tu partido · eres el líder', 'Tu partido · eres la líder') : 'Tu partido'),
    el('div', { class: 'partido-cabecera' },
      logoPartido(p, { clase: 'logo-partido logo-mediano' }),
      el('div', {},
        el('h2', {}, p.nombre),
        el('p', { class: 'nota' },
          el('strong', {}, p.siglas), ` · Sede en ${p.ciudades.nombre} · ${p.abierto ? 'Partido abierto' : 'Organización privada'}`,
          el('br'),
          `${num(afiliados)} ${afiliados === 1 ? 'afiliado' : 'afiliados'}`),
      ),
    ),
    barrasIdeologia(p),
    el('details', { class: 'partido-programa' },
      el('summary', {}, 'Ver el programa'),
      el('dl', {}, programa.flatMap((f) => [el('dt', {}, f.temas_programa.titulo), el('dd', {}, f.propuestas_programa.texto)])),
    ),
    esLider ? el('button', { class: 'boton boton-secundario', onclick: alCambiarPrograma }, 'Cambiar el programa') : null,
  );
}
