import { supabase } from '../supabase.js';
import { el, num, icono, iconos } from '../util.js';
import { fechaJuego } from '../reloj.js';
import { logoPartido } from '../logo-partido.js';

/**
 * Web del Instituto Astoriano de Opinión (https://iao.as), dentro de «Internet».
 * Cada noche el IAO publica dos estudios (docs/DISENO.md §7.5):
 *   · el barómetro: estimación de voto y de escaños, participación y conocimiento de los partidos;
 *   · la encuesta de problemas: qué preocupa a la ciudadanía.
 * La web tiene tres secciones: Inicio (lo último publicado), Último barómetro y Hemeroteca.
 */
const DOMINIO = 'iao.as';
const ESCANOS = 52;
const MAYORIA = 27;

const pct = (n) => `${Number(n).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const fecha = (dia) => { const f = fechaJuego(dia); return `${f.diaSemana.toLowerCase()} · año ${f.anioRomano}`; };
const diferencia = (d) => `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1).replace('.', ',')}`;
const SVG = 'http://www.w3.org/2000/svg';

const TIPOS = {
  barometro: { etiqueta: 'Barómetro', titulo: 'Estimación de voto' },
  problemas: { etiqueta: 'Problemas', titulo: 'Principales problemas de Astoria' },
};

export async function sitioEncuestas({ alCambiar = () => {} } = {}) {
  let encuestas = [];
  const ejes = new Map();   // partido → eje económico (para ordenar el hemiciclo de izquierda a derecha)

  const enlaces = {};
  const menuBoton = (clave, texto, v) => (enlaces[clave] = el('button', { type: 'button', onclick: () => abrir(v) }, texto));
  const contenido = el('div', { class: 'iao-contenido' });
  const nodo = el('div', { class: 'iao' },
    el('header', { class: 'iao-cabecera' },
      el('button', { type: 'button', class: 'iao-marca', onclick: () => abrir({ tipo: 'inicio' }) },
        el('span', { class: 'iao-sigla' }, 'IAO'),
        el('span', {}, el('strong', {}, 'Instituto Astoriano de Opinión'), el('small', {}, 'Encuestas y estudios sociales'))),
      el('nav', { class: 'iao-menu', 'aria-label': 'Secciones del IAO' },
        menuBoton('inicio', 'Inicio', { tipo: 'inicio' }),
        menuBoton('barometro', 'Último barómetro', { tipo: 'barometro' }),
        menuBoton('hemeroteca', 'Hemeroteca', { tipo: 'hemeroteca', filtro: 'todo' }))),
    contenido);

  async function cargar() {
    const [encR, parR] = await Promise.all([
      supabase.from('encuestas')
        .select('id, dia, entrevistas, participacion, encuestas_partidos(partido_id, siglas, nombre, color, logo, voto, escanos, conocimiento), encuestas_preocupaciones(orden, nombre, porcentaje)')
        .order('dia', { ascending: false })
        .limit(400),
      supabase.from('partidos').select('id, eje_economico'),
    ]);
    if (encR.error) throw encR.error;
    if (parR.error) throw parR.error;
    encuestas = encR.data ?? [];
    ejes.clear();
    for (const p of parR.data ?? []) ejes.set(p.id, Number(p.eje_economico ?? 0));
  }

  // ------------------------------------------------------------ historial
  let vista = { tipo: 'inicio' };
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

  const deDia = (dia) => (dia == null ? encuestas[0] : encuestas.find((x) => x.dia === dia));
  const anteriorA = (e) => encuestas.find((x) => x.dia < e.dia);

  function estado() {
    const e = vista.tipo === 'barometro' || vista.tipo === 'problemas' ? deDia(vista.dia) : null;
    let titulo = 'Instituto Astoriano de Opinión';
    let ruta = '';
    if (vista.tipo === 'hemeroteca') { titulo = 'Hemeroteca · IAO'; ruta = '/hemeroteca'; }
    else if (vista.tipo === 'barometro') {
      titulo = e ? `Barómetro del ${fecha(e.dia)} · IAO` : 'Último barómetro · IAO';
      ruta = vista.dia == null ? '/barometro' : `/barometro/dia-${vista.dia}`;
    } else if (vista.tipo === 'problemas' && e) {
      titulo = `Problemas · ${fecha(e.dia)} · IAO`;
      ruta = `/problemas/dia-${e.dia}`;
    }
    return {
      titulo,
      direccion: `https://${DOMINIO}${ruta}`,
      puedeAtras: posicion > 0,
      puedeAdelante: posicion < historial.length - 1,
    };
  }

  // ------------------------------------------------------------ páginas
  function pintar() {
    const seccion = vista.tipo === 'barometro' && vista.dia == null ? 'barometro'
      : vista.tipo === 'inicio' || vista.tipo === 'hemeroteca' ? vista.tipo : null;
    for (const [clave, b] of Object.entries(enlaces)) {
      if (clave === seccion) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }

    if (!encuestas.length) {
      return contenido.replaceChildren(el('section', { class: 'iao-seccion iao-vacio' },
        el('h1', {}, 'Todavía no hay estudios publicados'), el('p', {}, 'El IAO publica el barómetro y la encuesta de problemas al empezar cada día.')));
    }
    if (vista.tipo === 'hemeroteca') return contenido.replaceChildren(hemeroteca());
    if (vista.tipo === 'barometro') return contenido.replaceChildren(barometro(deDia(vista.dia) ?? encuestas[0]));
    if (vista.tipo === 'problemas') return contenido.replaceChildren(problemas(deDia(vista.dia) ?? encuestas[0]));
    contenido.replaceChildren(inicio());
  }

  // Lo que se lista en la hemeroteca y en «Últimas publicaciones»
  function publicaciones() {
    return encuestas.flatMap((e) => [{ tipo: 'barometro', e }, { tipo: 'problemas', e }]);
  }
  function resumen({ tipo, e }) {
    if (tipo === 'problemas') {
      const p = [...e.encuestas_preocupaciones].sort((a, b) => a.orden - b.orden)[0];
      return p ? `${p.nombre}, ${pct(p.porcentaje)}` : 'Sin datos';
    }
    const primero = [...e.encuestas_partidos].sort((a, b) => b.voto - a.voto)[0];
    return primero ? `${primero.siglas} ${pct(primero.voto)} · ${primero.escanos} escaños` : 'Sin partidos';
  }
  function filaPublicacion(pub) {
    return el('li', {}, el('button', { type: 'button', onclick: () => abrir({ tipo: pub.tipo, dia: pub.e.dia }) },
      el('span', { class: `iao-tipo iao-tipo-${pub.tipo}` }, TIPOS[pub.tipo].etiqueta),
      el('span', { class: 'iao-pub-titulo' },
        el('strong', {}, TIPOS[pub.tipo].titulo),
        el('small', {}, `Publicado el ${fecha(pub.e.dia)} · Día ${pub.e.dia}`)),
      el('span', { class: 'iao-pub-resumen' }, resumen(pub)),
      el('span', { class: 'iao-flecha', 'aria-hidden': 'true' }, iconos.adelante())));
  }

  // ---------------------------------------------------------- Inicio
  function inicio() {
    const e = encuestas[0];
    const anterior = anteriorA(e);
    const partidos = [...e.encuestas_partidos].sort((a, b) => b.voto - a.voto || b.escanos - a.escanos);
    const preocupaciones = [...e.encuestas_preocupaciones].sort((a, b) => a.orden - b.orden);
    const maxPreoc = Math.max(1, ...preocupaciones.map((p) => Number(p.porcentaje)));

    return el('div', { class: 'iao-inicio' },
      el('section', { class: 'iao-seccion iao-portada' },
        el('p', { class: 'iao-antetitulo' }, 'Instituto Astoriano de Opinión'),
        el('h1', {}, 'Lo último publicado'),
        el('p', { class: 'iao-fecha' }, `Estudios del ${fecha(e.dia)} · Día ${e.dia}`)),
      el('div', { class: 'iao-rejilla' },
        el('section', { class: 'iao-seccion iao-destacado' },
          el('h2', {}, 'Barómetro · Estimación de escaños'),
          hemiciclo(e, anterior),
          partidos.length
            ? el('ul', { class: 'iao-resumen-voto' }, partidos.map((p) => el('li', {},
              el('span', { class: 'iao-punto', style: `background: ${p.color}` }),
              el('strong', {}, p.siglas),
              el('span', {}, pct(p.voto)))))
            : el('p', { class: 'iao-nota' }, 'Todavía no hay partidos en Astoria.'),
          el('button', { type: 'button', class: 'iao-boton', onclick: () => abrir({ tipo: 'barometro', dia: e.dia }) }, 'Ver el barómetro completo')),
        el('aside', { class: 'iao-lateral' },
          el('section', { class: 'iao-seccion iao-dato' },
            el('h2', {}, 'Participación estimada'),
            el('strong', { class: 'iao-cifra' }, pct(e.participacion)),
            el('p', { class: 'iao-nota' }, 'De los electores que irían a votar.')),
          el('section', { class: 'iao-seccion' },
            el('h2', {}, 'Encuesta de problemas'),
            el('ol', { class: 'iao-problemas' }, preocupaciones.slice(0, 4).map((p) => el('li', {},
              el('span', {}, p.nombre),
              el('span', { class: 'iao-problema-barra' }, el('span', { style: `width: ${(Number(p.porcentaje) / maxPreoc) * 100}%` })),
              el('strong', {}, pct(p.porcentaje))))),
            el('button', { type: 'button', class: 'iao-boton iao-boton-secundario', onclick: () => abrir({ tipo: 'problemas', dia: e.dia }) }, 'Ver la encuesta')))),
      el('section', { class: 'iao-seccion' },
        el('h2', {}, 'Últimas publicaciones'),
        el('ul', { class: 'iao-hemeroteca' }, publicaciones().slice(0, 6).map(filaPublicacion)),
        el('button', { type: 'button', class: 'iao-enlace', onclick: () => abrir({ tipo: 'hemeroteca', filtro: 'todo' }) }, 'Ver toda la hemeroteca')));
  }

  // ---------------------------------------------------------- Hemeroteca
  function hemeroteca() {
    const filtro = vista.filtro ?? 'todo';
    const lista = publicaciones().filter((p) => filtro === 'todo' || p.tipo === filtro);
    const pestana = (clave, texto) => el('button', {
      type: 'button', 'aria-pressed': String(filtro === clave),
      onclick: () => abrir({ tipo: 'hemeroteca', filtro: clave }),
    }, texto);
    return el('section', { class: 'iao-seccion' },
      el('p', { class: 'iao-antetitulo' }, 'Hemeroteca'),
      el('h1', {}, 'Estudios publicados'),
      el('div', { class: 'iao-filtros', role: 'group', 'aria-label': 'Filtrar por tipo de estudio' },
        pestana('todo', 'Todo'), pestana('barometro', 'Barómetros'), pestana('problemas', 'Encuestas de problemas')),
      el('ul', { class: 'iao-hemeroteca' }, lista.map(filaPublicacion)));
  }

  // ---------------------------------------------------------- Barómetro
  function barometro(e) {
    const partidos = [...e.encuestas_partidos].sort((a, b) => b.voto - a.voto || b.escanos - a.escanos);
    const maxVoto = Math.max(10, ...partidos.map((p) => Number(p.voto)));
    const anterior = anteriorA(e);
    const antes = new Map((anterior?.encuestas_partidos ?? []).map((p) => [p.siglas, Number(p.voto)]));
    const asignados = partidos.reduce((s, p) => s + p.escanos, 0);
    const esUltimo = e.dia === encuestas[0].dia;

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
            dif === null || Math.abs(dif) < 0.05 ? null : el('span', { class: dif > 0 ? 'sube' : 'baja' }, diferencia(dif)),
            el('span', { class: 'iao-escanos' }, `${p.escanos} ${p.escanos === 1 ? 'escaño' : 'escaños'}`)));
      }))
      : el('p', { class: 'iao-nota' }, 'Todavía no hay partidos en Astoria.');

    return el('article', { class: 'iao-barometro' },
      el('section', { class: 'iao-seccion iao-portada' },
        el('p', { class: 'iao-antetitulo' }, esUltimo ? 'Último barómetro' : 'Barómetro'),
        el('h1', {}, 'Estimación de voto'),
        el('p', { class: 'iao-fecha' }, `Publicado el ${fecha(e.dia)} · Día ${e.dia}`)),
      el('div', { class: 'iao-rejilla' },
        el('div', {},
          el('section', { class: 'iao-seccion' },
            el('h2', {}, 'Estimación de escaños'),
            el('p', { class: 'iao-nota' }, `Congreso de Astoria: ${ESCANOS} escaños, mayoría absoluta ${MAYORIA}.`),
            hemiciclo(e, anterior),
            asignados < ESCANOS ? el('p', { class: 'iao-nota' }, `${ESCANOS - asignados} escaños sin asignar: ningún partido llega en esas circunscripciones.`) : null),
          el('section', { class: 'iao-seccion' },
            el('h2', {}, 'Estimación de voto'),
            estimacion)),
        el('aside', { class: 'iao-lateral' },
          el('section', { class: 'iao-seccion iao-dato' },
            el('h2', {}, 'Participación'),
            el('strong', { class: 'iao-cifra' }, pct(e.participacion)),
            el('p', { class: 'iao-nota' }, 'De los electores que irían a votar.')),
          partidos.length ? el('section', { class: 'iao-seccion' },
            el('h2', {}, 'Conocimiento'),
            el('p', { class: 'iao-nota' }, '¿Conoce usted a este partido? % que responde que sí.'),
            el('ul', { class: 'iao-tabla' }, [...partidos].sort((a, b) => b.conocimiento - a.conocimiento).map((p) =>
              el('li', {}, el('span', { class: 'iao-punto', style: `background: ${p.color}` }), el('span', {}, p.siglas), el('strong', {}, pct(p.conocimiento)))))) : null)),
      ficha(e, 'Reparto de escaños por el método Sainte-Laguë.'));
  }

  // ---------------------------------------------------------- Encuesta de problemas
  function problemas(e) {
    const lista = [...e.encuestas_preocupaciones].sort((a, b) => a.orden - b.orden);
    const anterior = anteriorA(e);
    const antes = new Map((anterior?.encuestas_preocupaciones ?? []).map((p) => [p.nombre, Number(p.porcentaje)]));
    const maxPreoc = Math.max(1, ...lista.map((p) => Number(p.porcentaje)));

    return el('article', { class: 'iao-barometro' },
      el('section', { class: 'iao-seccion iao-portada' },
        el('p', { class: 'iao-antetitulo' }, 'Encuesta de problemas'),
        el('h1', {}, 'Principales problemas de Astoria'),
        el('p', { class: 'iao-fecha' }, `Publicado el ${fecha(e.dia)} · Día ${e.dia}`)),
      el('section', { class: 'iao-seccion iao-problemas-pagina' },
        el('h2', {}, 'Respuesta múltiple'),
        el('p', { class: 'iao-nota' }, '¿Cuáles son, a su juicio, los principales problemas que existen actualmente en Astoria?'),
        el('ol', { class: 'iao-problemas iao-problemas-grande' }, lista.map((p) => {
          const dif = antes.has(p.nombre) ? Number(p.porcentaje) - antes.get(p.nombre) : null;
          return el('li', {},
            el('span', {}, p.nombre),
            el('span', { class: 'iao-problema-barra' }, el('span', { style: `width: ${(Number(p.porcentaje) / maxPreoc) * 100}%` })),
            el('strong', {}, pct(p.porcentaje)),
            el('span', { class: dif === null || Math.abs(dif) < 0.05 ? 'igual' : dif > 0 ? 'sube' : 'baja' },
              dif === null ? '' : Math.abs(dif) < 0.05 ? '=' : diferencia(dif)));
        })),
        anterior ? el('p', { class: 'iao-nota' }, `Diferencia en puntos respecto a la encuesta del ${fecha(anterior.dia)}.`) : null),
      ficha(e, 'Los cuatro primeros problemas son los temas del próximo debate electoral.'));
  }

  function ficha(e, extra) {
    const error = (1.96 * Math.sqrt(0.25 / e.entrevistas) * 100).toFixed(1).replace('.', ',');
    return el('footer', { class: 'iao-ficha' },
      el('h2', {}, 'Ficha técnica'),
      el('p', {},
        `Ámbito: República de Astoria (6 circunscripciones). Universo: electores. Muestra: ${num(e.entrevistas)} entrevistas telefónicas. `,
        `Error de muestreo: ±${error} % para un nivel de confianza del 95 %. ${extra}`));
  }

  // ---------------------------------------------------------- Hemiciclo en arco
  // Anillo exterior: este barómetro. Anillo interior: el anterior. Los partidos van de
  // izquierda a derecha según su ideología económica; los escaños sin asignar, en gris.
  function hemiciclo(e, anterior) {
    const cx = 300, cy = 300;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 600 335');
    svg.setAttribute('class', 'iao-hemiciclo');
    svg.setAttribute('role', 'img');
    const s = (tag, attrs, texto) => {
      const n = document.createElementNS(SVG, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      if (texto != null) n.textContent = texto;
      svg.appendChild(n);
      return n;
    };
    const punto = (r, f) => {
      const a = Math.PI * (1 - f);
      return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
    };
    const sector = (r1, r2, f0, f1) => {
      const g = f1 - f0 > 0.5 ? 1 : 0;
      const [a, b] = punto(r2, f0), [c, d] = punto(r2, f1), [e1, e2] = punto(r1, f1), [g1, g2] = punto(r1, f0);
      return `M${a} ${b}A${r2} ${r2} 0 ${g} 1 ${c} ${d}L${e1} ${e2}A${r1} ${r1} 0 ${g} 0 ${g1} ${g2}Z`;
    };
    const ordenar = (lista) => lista.filter((p) => p.escanos > 0)
      .sort((a, b) => (ejes.get(a.partido_id) ?? 0) - (ejes.get(b.partido_id) ?? 0) || b.escanos - a.escanos);
    const antes = new Map((anterior?.encuestas_partidos ?? []).map((p) => [p.siglas, p.escanos]));

    function anillo(lista, r1, r2, conDetalle) {
      const partidos = ordenar(lista);
      const total = partidos.reduce((t, p) => t + p.escanos, 0);
      const tramos = [...partidos.map((p) => ({ p, n: p.escanos })), ...(total < ESCANOS ? [{ p: null, n: ESCANOS - total }] : [])];
      let f = 0;
      for (const { p, n } of tramos) {
        const f1 = f + n / ESCANOS;
        s('path', { d: sector(r1, r2, f, f1), fill: p ? p.color : '#E4E6EA', stroke: '#fff', 'stroke-width': 2 });
        const hueco = (f1 - f) * Math.PI * (r1 + r2) / 2;   // longitud del arco en el centro del anillo
        if (p && hueco > 24) {
          const [x, y] = punto((r1 + r2) / 2, (f + f1) / 2);
          const color = textoSobre(p.color);
          if (conDetalle && hueco > 75) {
            const dif = antes.has(p.siglas) ? p.escanos - antes.get(p.siglas) : null;
            s('text', { x, y: y - 22, 'text-anchor': 'middle', fill: color, class: 'h-siglas' }, p.siglas);
            s('text', { x, y: y + 10, 'text-anchor': 'middle', fill: color, class: 'h-escanos' }, String(p.escanos));
            if (dif) s('text', { x, y: y + 32, 'text-anchor': 'middle', fill: color, class: 'h-dif' }, `${dif > 0 ? '+' : '−'}${Math.abs(dif)}`);
          } else {
            s('text', { x, y: y + 6, 'text-anchor': 'middle', fill: color, class: conDetalle ? 'h-escanos-corto' : 'h-interior' }, String(p.escanos));
          }
        }
        f = f1;
      }
    }

    // Mayoría absoluta: la línea del centro (detrás de los anillos: se ve por encima y en el hueco)
    s('line', { x1: cx, y1: cy - 300, x2: cx, y2: cy - (anterior ? 90 : 170), stroke: '#9AA3AE', 'stroke-width': 1 });
    anillo(e.encuestas_partidos, 175, 290, true);
    if (anterior) anillo(anterior.encuestas_partidos, 95, 155, false);
    s('text', { x: cx - 290, y: 328, class: 'h-pie' }, `IAO · Día ${e.dia}`);
    if (anterior) s('text', { x: cx - 155, y: 328, class: 'h-pie' }, `Día ${anterior.dia}`);

    const texto = ordenar(e.encuestas_partidos).map((p) => `${p.siglas} ${p.escanos}`).join(', ');
    svg.setAttribute('aria-label', `Estimación de escaños: ${texto || 'ningún partido obtiene escaños'}.`);
    return svg;
  }

  await cargar();
  abrir({ tipo: 'inicio' });

  return {
    nodo,
    estado,
    atras: () => mover(-1),
    adelante: () => mover(1),
    recargar: async () => { await cargar(); pintar(); alCambiar(); },
    favicon: () => icono(['path', { d: 'M5 20V11M10 20V5M15 20v-7M20 20V8' }]),
  };
}

// Texto blanco u oscuro según lo claro que sea el color del partido
function textoSobre(hex) {
  const v = parseInt(hex.slice(1), 16);
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => { const k = x / 255; return k <= 0.03928 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.45 ? '#1B1F24' : '#fff';
}
