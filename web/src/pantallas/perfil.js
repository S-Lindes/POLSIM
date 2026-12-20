import { supabase } from '../supabase.js';
import { el, num, segunGenero, nombreOcupacion, contarHasta, icono } from '../util.js';
import { tarjetaDni } from '../tarjeta-dni.js';
import { logoPartido } from '../logo-partido.js';
import { marcarLogrosLeidos } from '../notificaciones.js';

const FECHA = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
const PORCENTAJE = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });

/** Rareza de un logro según el % de personajes que lo tienen (la calcula el servidor). */
const RAREZAS = {
  comun: 'Común',
  poco_comun: 'Poco común',
  raro: 'Raro',
  epico: 'Épico',
  legendario: 'Legendario',
};

/** Medalla: un círculo colgado de una cinta. */
const medalla = () => icono(
  ['path', { d: 'M8 3l2.5 6M16 3l-2.5 6' }],
  ['circle', { cx: '12', cy: '15', r: '5.5' }],
  ['path', { d: 'M12 12.5v5M9.8 15h4.4' }],
);

/**
 * Sección «Perfil» (docs/DISENO.md §6.4): tu DNI, tu economía, tu influencia, dónde vives,
 * tu partido y tus logros. Los logros los concede el servidor y suman influencia.
 */
export async function contenidoPerfil(personaje, { perfil, alIrAPartido }) {
  const [paisR, ciudadR, circR, ocupR, partidoR, logrosR] = await Promise.all([
    supabase.from('paises').select('codigo, nombre').eq('id', personaje.pais_id).single(),
    supabase.from('ciudades').select('nombre').eq('id', personaje.ciudad_id).single(),
    supabase.from('circunscripciones').select('nombre, escanos, electores').eq('id', personaje.circunscripcion_id).single(),
    supabase.from('ocupaciones').select('nombre, nombre_femenino').eq('codigo', personaje.ocupacion).single(),
    personaje.partido_id
      ? supabase.from('partidos').select('nombre, siglas, color, logo, lider_id').eq('id', personaje.partido_id).single()
      : Promise.resolve({ data: null, error: null }),
    supabase.rpc('mis_logros'),
  ]);
  const fallo = [paisR, ciudadR, circR, ocupR, partidoR, logrosR].find((r) => r.error);
  if (fallo) throw fallo.error;
  const pais = paisR.data, ciudad = ciudadR.data, circ = circR.data, partido = partidoR.data;
  const logros = logrosR.data ?? [];
  const g = personaje.genero;

  // ------------------------------------------------------------ DNI
  const dni = el('section', { class: 'tarjeta perfil-dni' },
    el('h3', { class: 'subtitulo' }, 'Tu DNI'),
    tarjetaDni({
      pais,
      numeroJugador: perfil?.numero ?? 0,
      datos: {
        nombre: personaje.nombre,
        apellidos: personaje.apellidos,
        genero: g,
        nacimiento: new Date(personaje.creado_en).getFullYear() - personaje.edad,
        residencia: ciudad.nombre,
      },
    }),
  );

  // ------------------------------------------------------------ economía e influencia
  const conseguidos = logros.filter((l) => l.conseguido_en);
  const deLogros = conseguidos.reduce((a, l) => a + l.influencia, 0);
  const cifraInfluencia = el('b');
  const cifraPatrimonio = el('b');
  contarHasta(cifraInfluencia, personaje.influencia);
  contarHasta(cifraPatrimonio, personaje.patrimonio, 1200);
  const recursos = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Economía e influencia'),
    el('div', { class: 'recursos' },
      el('div', { class: 'recurso' }, el('span', {}, 'Patrimonio'),
        el('strong', {}, cifraPatrimonio, el('small', { class: 'unidad' }, personaje.patrimonio === 1 ? ' corona' : ' coronas'))),
      el('div', { class: 'recurso' }, el('span', {}, 'Influencia'), el('strong', {}, cifraInfluencia)),
    ),
    el('p', { class: 'nota' }, deLogros
      ? `Tus logros te han dado +${num(deLogros)} de influencia.`
      : 'Consigue logros para ganar influencia.'),
  );

  // ------------------------------------------------------------ dónde vives y partido
  const residencia = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Dónde vives'),
    el('dl', { class: 'perfil-datos' },
      el('dt', {}, 'Ciudad'), el('dd', {}, ciudad.nombre),
      el('dt', {}, 'Circunscripción'), el('dd', {}, circ.nombre),
      el('dt', {}, 'Escaños que reparte'), el('dd', {}, String(circ.escanos)),
      el('dt', {}, 'Electores'), el('dd', {}, num(circ.electores)),
      el('dt', {}, 'País'), el('dd', {}, pais.nombre)),
    el('p', { class: 'nota' }, `Aquí votas y aquí te puedes presentar a las elecciones.`),
  );

  const tuPartido = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Tu partido'),
    partido
      ? el('div', { class: 'partido-cabecera' },
        logoPartido(partido, { clase: 'logo-partido logo-mediano' }),
        el('div', {},
          el('p', { class: 'perfil-partido-nombre' }, partido.nombre),
          el('p', { class: 'nota' }, el('strong', {}, partido.siglas),
            partido.lider_id === personaje.id ? segunGenero(g, ' · Eres el líder', ' · Eres la líder') : segunGenero(g, ' · Eres afiliado', ' · Eres afiliada'))))
      : el('p', { class: 'nota' }, `No estás en ningún partido. Sigues siendo ${segunGenero(g, 'un ciudadano', 'una ciudadana')} de a pie.`),
    el('button', { class: 'boton boton-secundario', onclick: alIrAPartido }, partido ? 'Ir a Mi partido' : 'Fundar o unirse a un partido'),
  );

  // ------------------------------------------------------------ logros
  const tarjetaLogros = el('section', { class: 'tarjeta perfil-logros' },
    el('div', { class: 'perfil-logros-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Tus logros'),
      el('span', { class: 'perfil-logros-cuenta' }, el('strong', {}, String(conseguidos.length)), ` de ${logros.length}`)),
    el('div', { class: 'perfil-logros-progreso', 'aria-hidden': 'true' },
      el('span', { style: `width:${logros.length ? (conseguidos.length / logros.length) * 100 : 0}%` })),
    el('ol', { class: 'logros' }, logros.map((l) => el('li', { class: `logro${l.conseguido_en ? ' conseguido' : ''}` },
      el('span', { class: 'logro-medalla' }, medalla()),
      el('div', { class: 'logro-texto' },
        el('p', { class: 'logro-nombre' }, l.nombre),
        el('p', { class: 'logro-descripcion' }, l.descripcion),
        el('p', { class: 'logro-rareza' },
          el('span', { class: `rareza rareza-${l.rareza}` }, RAREZAS[l.rareza] ?? l.rareza),
          Number(l.porcentaje) > 0
            ? ` · Lo tiene el ${PORCENTAJE.format(l.porcentaje)} % de los personajes`
            : ' · Aún no lo tiene nadie'),
        el('p', { class: 'logro-estado' }, l.conseguido_en ? `Conseguido el ${FECHA.format(new Date(l.conseguido_en))}` : 'Pendiente')),
      el('span', { class: 'logro-puntos' }, `+${num(l.influencia)}`, el('small', {}, 'influencia'))))),
    el('p', { class: 'nota' }, 'Cada logro se consigue una vez y suma influencia para siempre.'),
    el('p', { class: 'nota logros-leyenda' }, 'Rareza según cuántos personajes lo tienen: ',
      ...[['comun', '50 % o más'], ['poco_comun', '20–50 %'], ['raro', '5–20 %'], ['epico', '1–5 %'], ['legendario', 'menos del 1 %']]
        .map(([k, t]) => el('span', {}, el('span', { class: `rareza rareza-${k}` }, RAREZAS[k]), ` ${t}`))),
  );

  // Al ver el perfil, los avisos de logros de la campana ya están vistos
  if (conseguidos.length) marcarLogrosLeidos();

  return el('div', { class: 'perfil' },
    el('header', { class: 'seccion-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, 'Perfil'),
        el('h2', {}, `${personaje.nombre} ${personaje.apellidos}`),
        el('p', { class: 'nota' }, `${nombreOcupacion(ocupR.data, g)} · ${personaje.edad} años · ${segunGenero(g, 'Ciudadano', 'Ciudadana')} de ${pais.nombre}`))),
    el('div', { class: 'panel perfil-cuerpo' },
      el('div', { class: 'panel-columna' }, dni, recursos),
      el('div', { class: 'panel-columna' }, tarjetaLogros, residencia, tuPartido)),
  );
}
