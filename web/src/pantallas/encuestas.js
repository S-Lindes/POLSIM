import { supabase } from '../supabase.js';
import { el, num, icono, iconos } from '../util.js';
import { fechaJuego } from '../reloj.js';
import { logoPartido } from '../logo-partido.js';

/**
 * Web del Instituto Astoriano de Opinión (https://iao.as), dentro de «Internet».
 * Cada noche publica un barómetro (docs/DISENO.md §7.5): estimación de voto y de escaños,
 * participación, cuánto se conoce a cada partido y los principales problemas.
 */
const DOMINIO = 'iao.as';
const ESCANOS = 52;

const pct = (n) => `${Number(n).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const fecha = (dia) => { const f = fechaJuego(dia); return `${f.diaSemana.toLowerCase()} · año ${f.anioRomano}`; };

export async function sitioEncuestas({ alCambiar = () => {} } = {}) {
  let encuestas = [];
  const contenido = el('div', { class: 'iao-contenido' });
  const nodo = el('div', { class: 'iao' },
    el('header', { class: 'iao-cabecera' },
      el('button', { type: 'button', class: 'iao-marca', onclick: () => abrir({ tipo: 'portada' }) },
        el('span', { class: 'iao-sigla' }, 'IAO'),
        el('span', {}, el('strong', {}, 'Instituto Astoriano de Opinión'), el('small', {}, 'Encuestas y estudios sociales'))),
      el('nav', { class: 'iao-menu' },
        el('button', { type: 'button', onclick: () => abrir({ tipo: 'portada' }) }, 'Último barómetro'),
        el('button', { type: 'button', onclick: () => abrir({ tipo: 'hemeroteca' }) }, 'Hemeroteca'))),
    contenido);

  async function cargar() {
    const { data, error } = await supabase.from('encuestas')
      .select('id, dia, entrevistas, participacion, encuestas_partidos(partido_id, siglas, nombre, color, logo, voto, escanos, conocimiento), encuestas_preocupaciones(orden, nombre, porcentaje)')
      .order('dia', { ascending: false })
      .limit(28);
    if (error) throw error;
    encuestas = data ?? [];
  }

  // ------------------------------------------------------------ historial
  let vista = { tipo: 'portada' };
  const historial = [];
  let posicion = -1;
  function abrir(v, { desdeHistorial = false } = {}) {
    vista = v;
    if (!desdeHistorial) {
      historial.splice(posicion + 1);
      historial.push(v);
      posicion = historial.length - 1;
    }
    pintar();
    alCambiar();
    window.scrollTo({ top: 0 });
  }
  function mover(paso) {
    const n = posicion + paso;
    if (n < 0 || n >= historial.length) return;
    posicion = n;
    abrir(historial[n], { desdeHistorial: true });
  }

  function estado() {
    const e = vista.tipo === 'encuesta' ? encuestas.find((x) => x.dia === vista.dia) : null;
    return {
      titulo: vista.tipo === 'hemeroteca' ? 'Hemeroteca · IAO'
        : e ? `Barómetro del ${fecha(e.dia)} · IAO` : 'Instituto Astoriano de Opinión',
      direccion: vista.tipo === 'hemeroteca' ? `https://${DOMINIO}/hemeroteca`
        : vista.tipo === 'encuesta' ? `https://${DOMINIO}/barometro/${vista.dia}` : `https://${DOMINIO}`,
      puedeAtras: posicion > 0,
      puedeAdelante: posicion < historial.length - 1,
    };
  }

  // ------------------------------------------------------------ páginas
  function pintar() {
    if (vista.tipo === 'hemeroteca') return contenido.replaceChildren(hemeroteca());
    const e = vista.tipo === 'encuesta' ? encuestas.find((x) => x.dia === vista.dia) : encuestas[0];
    if (!e) {
      return contenido.replaceChildren(el('section', { class: 'iao-vacio' },
        el('h1', {}, 'Todavía no hay barómetros'), el('p', {}, 'El primero se publicará al empezar el próximo día.')));
    }
    contenido.replaceChildren(barometro(e));
  }

  function hemeroteca() {
    return el('section', { class: 'iao-seccion' },
      el('p', { class: 'iao-antetitulo' }, 'Hemeroteca'),
      el('h1', {}, 'Barómetros publicados'),
      el('ul', { class: 'iao-hemeroteca' }, encuestas.map((e) => {
        const primero = [...e.encuestas_partidos].sort((a, b) => b.voto - a.voto)[0];
        return el('li', {}, el('button', { type: 'button', onclick: () => abrir({ tipo: 'encuesta', dia: e.dia }) },
          el('strong', {}, `Barómetro del ${fecha(e.dia)}`),
          el('span', {}, primero ? `${primero.siglas} ${pct(primero.voto)} · participación ${pct(e.participacion)}` : 'Sin partidos'),
          el('span', { class: 'iao-flecha', 'aria-hidden': 'true' }, iconos.adelante())));
      })));
  }

  function barometro(e) {
    const partidos = [...e.encuestas_partidos].sort((a, b) => b.voto - a.voto || b.escanos - a.escanos);
    const maxVoto = Math.max(10, ...partidos.map((p) => Number(p.voto)));
    const anterior = encuestas.find((x) => x.dia < e.dia);
    const antes = new Map((anterior?.encuestas_partidos ?? []).map((p) => [p.siglas, Number(p.voto)]));
    const error = (1.96 * Math.sqrt(0.25 / e.entrevistas) * 100).toFixed(1).replace('.', ',');
    const conEscanos = partidos.filter((p) => p.escanos > 0);
    const asignados = conEscanos.reduce((s, p) => s + p.escanos, 0);
    const preocupaciones = [...e.encuestas_preocupaciones].sort((a, b) => a.orden - b.orden);
    const maxPreoc = Math.max(1, ...preocupaciones.map((p) => Number(p.porcentaje)));

    const estimacion = partidos.length
      ? el('ol', { class: 'iao-voto' }, partidos.map((p) => {
        const dif = antes.has(p.siglas) ? Number(p.voto) - antes.get(p.siglas) : null;
        return el('li', { style: `--color-partido: ${p.color}` },
          logoPartido(p, { clase: 'logo-partido iao-logo', titulo: '' }),
          el('div', { class: 'iao-voto-datos' },
            el('div', { class: 'iao-voto-nombre' }, el('strong', {}, p.siglas), el('span', {}, p.nombre)),
            el('div', { class: 'iao-voto-barra' }, el('span', { style: `width: ${(Number(p.voto) / maxVoto) * 100}%` }))),
          el('div', { class: 'iao-voto-cifras' },
            el('strong', {}, pct(p.voto)),
            dif === null || Math.abs(dif) < 0.05 ? null
              : el('span', { class: dif > 0 ? 'sube' : 'baja' }, `${dif > 0 ? '+' : '−'}${Math.abs(dif).toFixed(1).replace('.', ',')}`),
            el('span', { class: 'iao-escanos' }, `${p.escanos} ${p.escanos === 1 ? 'escaño' : 'escaños'}`)));
      }))
      : el('p', { class: 'iao-nota' }, 'Todavía no hay partidos en Astoria.');

    // Tira de los 52 escaños
    const tira = el('div', { class: 'iao-escanos-tira', role: 'img', 'aria-label': conEscanos.map((p) => `${p.siglas}: ${p.escanos}`).join(', ') || 'Sin escaños asignados' },
      ...conEscanos.flatMap((p) => Array.from({ length: p.escanos }, () => el('span', { style: `background: ${p.color}` }))),
      ...Array.from({ length: Math.max(0, ESCANOS - asignados) }, () => el('span', { class: 'vacio' })));

    return el('article', { class: 'iao-barometro' },
      el('section', { class: 'iao-seccion iao-portada' },
        el('p', { class: 'iao-antetitulo' }, 'Barómetro diario'),
        el('h1', {}, 'Estimación de voto'),
        el('p', { class: 'iao-fecha' }, `Publicado el ${fecha(e.dia)} · Día ${e.dia}`)),
      el('div', { class: 'iao-rejilla' },
        el('section', { class: 'iao-seccion' },
          el('h2', {}, 'Voto y escaños'),
          estimacion,
          el('div', { class: 'iao-congreso' },
            el('h3', {}, 'Congreso de Astoria', el('span', {}, `${ESCANOS} escaños · mayoría absoluta 27`)),
            tira,
            asignados < ESCANOS ? el('p', { class: 'iao-nota' }, `${ESCANOS - asignados} escaños sin asignar: ningún partido llega en esas circunscripciones.`) : null)),
        el('aside', { class: 'iao-lateral' },
          el('section', { class: 'iao-seccion iao-dato' },
            el('h2', {}, 'Participación'),
            el('strong', { class: 'iao-cifra' }, pct(e.participacion)),
            el('p', { class: 'iao-nota' }, 'De los electores que irían a votar.')),
          partidos.length ? el('section', { class: 'iao-seccion' },
            el('h2', {}, 'Conocimiento'),
            el('p', { class: 'iao-nota' }, '¿Conoce usted a este partido? % que responde que sí.'),
            el('ul', { class: 'iao-tabla' }, [...partidos].sort((a, b) => b.conocimiento - a.conocimiento).map((p) =>
              el('li', {}, el('span', { class: 'iao-punto', style: `background: ${p.color}` }), el('span', {}, p.siglas), el('strong', {}, pct(p.conocimiento)))))) : null,
          el('section', { class: 'iao-seccion' },
            el('h2', {}, 'Principales problemas'),
            el('p', { class: 'iao-nota' }, '¿Cuáles son, a su juicio, los principales problemas de Astoria? Respuesta múltiple.'),
            el('ol', { class: 'iao-problemas' }, preocupaciones.map((p) => el('li', {},
              el('span', {}, p.nombre),
              el('span', { class: 'iao-problema-barra' }, el('span', { style: `width: ${(Number(p.porcentaje) / maxPreoc) * 100}%` })),
              el('strong', {}, pct(p.porcentaje)))))))),
      el('footer', { class: 'iao-ficha' },
        el('h2', {}, 'Ficha técnica'),
        el('p', {},
          `Ámbito: República de Astoria (6 circunscripciones). Universo: electores. Muestra: ${num(e.entrevistas)} entrevistas telefónicas. `,
          `Error de muestreo: ±${error} % para un nivel de confianza del 95 %. Reparto de escaños por el método Sainte-Laguë.`)));
  }

  await cargar();
  abrir({ tipo: 'portada' });

  return {
    nodo,
    estado,
    atras: () => mover(-1),
    adelante: () => mover(1),
    recargar: async () => { await cargar(); pintar(); alCambiar(); },
    favicon: () => icono(['path', { d: 'M5 20V11M10 20V5M15 20v-7M20 20V8' }]),
  };
}
