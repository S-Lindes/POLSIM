import { supabase } from '../supabase.js';
import { el, esperar, reducirMovimiento, segunGenero } from '../util.js';
import { sonido } from '../sonido.js';

const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, ...hijos) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
}

/** Foto provisional: una silueta de hombre o de mujer. */
function fotoProvisional(genero) {
  const mujer = genero === 'mujer';
  const fondo = mujer ? '#f6dbe8' : '#d9e5f6';
  const piel = '#c9b8a6';
  const pelo = mujer ? '#4a3328' : '#3b3029';
  const ropa = mujer ? '#b0477f' : '#3d5f93';
  return svg('svg', { viewBox: '0 0 120 150', class: 'dni-foto', role: 'img', 'aria-label': `Foto provisional (${genero})` },
    svg('rect', { width: '120', height: '150', fill: fondo }),
    // pelo largo por detrás (solo mujer)
    mujer ? svg('path', { d: 'M28 62c0-26 14-40 32-40s32 14 32 40v52H28z', fill: pelo }) : '',
    // hombros y ropa
    svg('path', { d: 'M14 150c2-28 20-40 46-40s44 12 46 40z', fill: ropa }),
    // cuello
    svg('rect', { x: '51', y: '88', width: '18', height: '24', rx: '6', fill: piel }),
    // cabeza
    svg('ellipse', { cx: '60', cy: '66', rx: '22', ry: '27', fill: piel }),
    // pelo por delante
    mujer
      ? svg('path', { d: 'M37 62c2-18 11-28 23-28s22 9 24 28c-8-10-16-14-24-14s-16 4-23 14z', fill: pelo })
      : svg('path', { d: 'M38 60c0-17 10-27 22-27s22 10 22 27c-4-8-11-12-22-12s-18 4-22 12z', fill: pelo }),
    // cuello de la camisa
    mujer ? '' : svg('path', { d: 'M50 110l10 12 10-12', fill: 'none', stroke: '#e8edf5', 'stroke-width': '4', 'stroke-linejoin': 'round' }),
  );
}

/** Número de documento sacado del identificador del personaje, con su letra de control. */
function numeroDocumento(id) {
  const n = parseInt(id.replace(/-/g, '').slice(0, 8), 16) % 100000000;
  const letra = 'TRWAGMYFPDXBNJZSQVHLCKE'[n % 23];
  return { numero: String(n).padStart(8, '0'), letra };
}

/** Texto en mayúsculas sin tildes, con "<" en lugar de espacios (zona de lectura mecánica). */
const mrz = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '<');
const rellenar = (texto, largo = 30) => (texto + '<'.repeat(largo)).slice(0, largo);

/**
 * Documento de identidad del personaje recién creado. Entra girando y, a los 2 segundos,
 * aparece el botón para pasar al test ideológico.
 */
export async function pantallaDni(personaje, alContinuar) {
  const [{ data: circ, error: e1 }, { data: pais, error: e2 }] = await Promise.all([
    supabase.from('circunscripciones').select('nombre').eq('id', personaje.circunscripcion_id).single(),
    supabase.from('paises').select('nombre').eq('id', personaje.pais_id).single(),
  ]);
  if (e1 || e2) throw e1 || e2;

  // Año de nacimiento: año en que se creó el personaje menos su edad.
  const nacimiento = new Date(personaje.creado_en).getFullYear() - personaje.edad;
  const { numero, letra } = numeroDocumento(personaje.id);
  const g = personaje.genero;

  const dato = (etiqueta, valor) => el('div', { class: 'dni-dato' },
    el('span', { class: 'dni-etiqueta' }, etiqueta), el('span', { class: 'dni-valor' }, valor));

  const tarjeta = el('div', { class: `dni ${g}` },
    el('div', { class: 'dni-cabecera' },
      el('span', { class: 'dni-escudo', 'aria-hidden': 'true' }, '✦'),
      el('div', {},
        el('p', { class: 'dni-pais' }, `República de ${pais.nombre}`),
        el('p', { class: 'dni-tipo' }, 'Documento Nacional de Identidad'),
      ),
      el('span', { class: 'dni-numero' }, `${numero}-${letra}`),
    ),
    el('div', { class: 'dni-cuerpo' },
      el('div', { class: 'dni-marco-foto' }, fotoProvisional(g)),
      el('div', { class: 'dni-datos' },
        dato('Apellidos', personaje.apellidos),
        dato('Nombre', personaje.nombre),
        el('div', { class: 'dni-fila' },
          dato('Género', segunGenero(g, 'Hombre', 'Mujer')),
          dato('Año de nacimiento', String(nacimiento)),
        ),
        dato('Residencia', `${circ.nombre} (${pais.nombre})`),
        el('div', { class: 'dni-firma' }, `${personaje.nombre} ${personaje.apellidos.split(' ')[0]}`),
      ),
    ),
    el('div', { class: 'dni-mrz', 'aria-hidden': 'true' },
      el('span', {}, rellenar(`IDAST${numero}${letra}`)),
      el('span', {}, rellenar(`${mrz(personaje.apellidos)}<<${mrz(personaje.nombre)}`)),
    ),
  );

  const continuar = el('button', { class: 'boton', onclick: alContinuar }, 'Continuar al test ideológico →');
  const pie = el('div', { class: 'dni-pie', hidden: true },
    el('p', {}, `Ya eres ${segunGenero(g, 'ciudadano', 'ciudadana')} de ${pais.nombre}. Ahora falta saber qué piensas.`),
    continuar,
  );

  const pantalla = el('section', { class: 'pantalla-dni', 'data-entrada': 'propia' },
    el('p', { class: 'antetitulo' }, 'Registro civil'),
    el('h2', {}, 'Tu documento de identidad'),
    tarjeta,
    pie,
  );

  // A los 2 segundos de aparecer (más los 0,18 s que tarda en irse la pantalla anterior)
  // se muestra el botón para seguir.
  esperar(reducirMovimiento() ? 0 : 2180).then(() => {
    pie.hidden = false;
    sonido.elegir();
    continuar.focus({ preventScroll: true });
  });

  return pantalla;
}
