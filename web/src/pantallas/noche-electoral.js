import { supabase } from '../supabase.js';
import { el, num, mostrarError } from '../util.js';
import { logoPartido } from '../logo-partido.js';
import { botonDoble } from './redes.js';

/**
 * Domingo electoral (docs/DISENO.md §3.4 y §7): votar hasta las 20:00,
 * escrutinio en directo de 21:00 a 22:00 y resultado.
 * El servidor decide qué se ve en cada momento; aquí solo se pinta.
 */

const hora = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
const dos = (n) => String(n).padStart(2, '0');
function cuenta(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${dos(m)}:${dos(s % 60)}` : `${m}:${dos(s % 60)}`;
}
const pct = (n) => `${(Math.round(n * 10) / 10).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const escanos = (n) => `${n} ${n === 1 ? 'escaño' : 'escaños'}`;

async function cargar() {
  const { data, error } = await supabase.rpc('elecciones_hoy');
  if (error) throw error;
  return data;
}

/** En qué punto está la jornada, con la hora del servidor. */
function fase(e, t) {
  if (e.proclamada) return 'resultado';
  if (!e.cerrada) return e.cierre && t < Date.parse(e.cierre) ? 'votacion' : 'cerrada';
  if (!e.escrutinio || t < Date.parse(e.escrutinio_desde)) return 'cerrada';
  return 'escrutinio';
}

/** Totales nacionales a partir de lo escrutado en cada circunscripción. */
function totales(esc) {
  const porPartido = new Map(esc.partidos.map((p) => [p.id, { ...p, votos: 0, escanos: 0 }]));
  let validos = 0;
  let contados = 0;   // electores ya «escrutados» (para la participación)
  for (const c of esc.circunscripciones) {
    validos += c.blanco;
    contados += (c.electores * c.escrutado) / 100;
    for (const p of c.partidos) {
      const t = porPartido.get(p.id);
      if (!t) continue;
      t.votos += p.votos;
      t.escanos += p.escanos;
      validos += p.votos;
    }
  }
  const blanco = esc.circunscripciones.reduce((s, c) => s + c.blanco, 0);
  const lista = [...porPartido.values()].sort((a, b) => b.escanos - a.escanos || b.votos - a.votos);
  return { lista, validos, blanco, participacion: contados ? (100 * validos) / contados : 0 };
}

// ---------------------------------------------------------------------
// Hemiciclo: 52 escaños en 4 filas (9, 12, 14 y 17), como el Congreso.
// Los partidos ocupan sectores de izquierda a derecha según su ideología
// (el mismo reparto que hace el servidor al proclamar).
// ---------------------------------------------------------------------
const FILAS = [9, 12, 14, 17];
function hemiciclo(lista) {
  const asientos = [];
  FILAS.forEach((n, fila) => {
    for (let i = 0; i < n; i++) asientos.push({ fila, angulo: (i + 0.5) / n });
  });
  asientos.sort((a, b) => a.angulo - b.angulo || a.fila - b.fila);
  const orden = lista.filter((p) => p.escanos > 0).sort((a, b) => a.eje - b.eje || a.id - b.id);
  let k = 0;
  for (const p of orden) for (let i = 0; i < p.escanos && k < asientos.length; i++) asientos[k++].color = p.color;

  const svg = (tag, attrs = {}, ...hijos) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [a, v] of Object.entries(attrs)) n.setAttribute(a, v);
    n.append(...hijos.filter(Boolean));
    return n;
  };
  const ocupados = asientos.filter((a) => a.color).length;
  return svg('svg', { viewBox: '0 0 200 108', class: 'noche-hemiciclo', role: 'img', 'aria-label': `Hemiciclo: ${ocupados} de 52 escaños asignados` },
    ...asientos.map((a) => {
      const r = 42 + a.fila * 15;
      const ang = Math.PI * (1 - a.angulo);
      return svg('circle', {
        cx: (100 + r * Math.cos(ang)).toFixed(2), cy: (102 - r * Math.sin(ang)).toFixed(2), r: '4.6',
        fill: a.color ?? '#E3E3E8',
      });
    }),
    svg('text', { x: '100', y: '96', 'text-anchor': 'middle', class: 'noche-hemiciclo-cifra' }, `${ocupados}`),
    svg('text', { x: '100', y: '105', 'text-anchor': 'middle', class: 'noche-hemiciclo-nota' }, 'de 52 · mayoría 27'));
}

// =====================================================================
// Tarjeta de Inicio
// =====================================================================
export async function tarjetaElecciones({ alAbrir }) {
  const e = await cargar();
  if (!e) return null;
  const t = Date.parse(e.ahora);
  const f = fase(e, t);
  const tot = e.escrutinio ? totales(e.escrutinio) : null;

  const [titulo, texto, boton] = {
    votacion: ['Hoy se vota',
      e.he_votado ? `Ya has votado. Las urnas cierran a las ${hora(e.cierre)}.`
        : `Vota en ${e.mi_circunscripcion?.nombre} hasta las ${hora(e.cierre)}. Tu voto vale lo mismo que el de cualquier ciudadano.`,
      e.he_votado ? 'Ver la jornada' : 'Votar'],
    cerrada: ['Urnas cerradas', `El escrutinio empieza a las ${hora(e.escrutinio_desde)}.`, 'Ver la jornada'],
    escrutinio: ['Noche electoral', `Escrutado el ${pct(e.escrutinio?.escrutado ?? 0)}.`, 'Seguir el escrutinio'],
    resultado: ['Resultado de las elecciones', tot?.lista[0] ? `Primera fuerza: ${tot.lista[0].siglas}, con ${escanos(tot.lista[0].escanos)}.` : 'Ningún partido ha conseguido escaños.', 'Ver los resultados'],
  }[f];

  return el('section', { class: `tarjeta tarjeta-elecciones${f === 'escrutinio' ? ' en-directo' : ''}` },
    el('p', { class: 'antetitulo' }, e.nombre ?? 'Elecciones generales'),
    el('h2', {}, f === 'escrutinio' && el('span', { class: 'debate-punto', 'aria-hidden': 'true' }), titulo),
    el('p', { class: 'nota' }, texto),
    tot && el('ul', { class: 'debate-mini' }, tot.lista.filter((p) => p.votos > 0).slice(0, 4).map((p) => el('li', {},
      p.logo && logoPartido(p, { clase: 'logo-partido logo-pequeno', titulo: '' }),
      el('span', {}, el('strong', {}, p.siglas), ` ${escanos(p.escanos)} · ${pct((100 * p.votos) / (tot.validos || 1))}`)))),
    el('button', { type: 'button', class: 'boton', onclick: alAbrir }, boton));
}

// =====================================================================
// Pantalla
// =====================================================================
export async function contenidoElecciones(_personaje, { alVolver, alIrACongreso } = {}) {
  let e = await cargar();
  if (!e) {
    return el('section', { class: 'tarjeta' },
      el('p', { class: 'antetitulo' }, 'Elecciones generales'),
      el('h2', {}, 'Hoy no hay elecciones'),
      el('p', { class: 'nota' }, 'Se vota el domingo de la semana electoral, hasta las 20:00.'),
      alVolver && el('button', { type: 'button', class: 'boton boton-secundario', onclick: alVolver }, 'Volver a Inicio'));
  }

  let desfase = Date.parse(e.ahora) - Date.now();
  const ahora = () => Date.now() + desfase;
  let ultimaFase = null;
  let ultimaCarga = Date.now();

  const estado = el('span', { class: 'debate-estado' });
  const subtitulo = el('p', { class: 'nota' });
  const reloj = el('p', { class: 'noche-cuenta', hidden: true });
  const cuerpo = el('div', { class: 'noche-cuerpo' });

  const nodo = el('section', { class: 'noche' },
    el('header', { class: 'debate-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, 'Elecciones generales'),
        el('h1', {}, e.nombre ?? 'Elecciones'),
        subtitulo),
      el('div', { class: 'debate-cabecera-lado' }, estado, reloj)),
    cuerpo);

  // ------------------------------------------------------------ votar
  function pintarVotacion() {
    const c = e.mi_circunscripcion;
    if (e.he_votado) {
      cuerpo.replaceChildren(el('section', { class: 'tarjeta noche-votado' },
        el('h2', {}, 'Has votado'),
        el('p', {}, `Tu voto se ha sumado a la urna de ${c.nombre}. Es secreto: nadie, ni el servidor, guarda a quién has votado.`),
        el('p', { class: 'nota' }, `Las urnas cierran a las ${hora(e.cierre)} y el escrutinio empieza a las ${hora(e.escrutinio_desde)}.`)));
      return;
    }

    let elegida;   // id del partido, o null = en blanco; undefined = nada
    const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
    const zonaBoton = el('div', { class: 'noche-votar' });
    const papeletas = [];

    function elegir(id, nodoPapeleta, nombre) {
      elegida = id;
      for (const p of papeletas) p.classList.toggle('elegida', p === nodoPapeleta);
      zonaBoton.replaceChildren(botonDoble(`Votar ${nombre}`, `Pulsa otra vez: votar ${nombre}`, async () => {
        aviso.hidden = true;
        const { error } = await supabase.rpc('votar_elecciones', { p_partido: elegida });
        if (error) return mostrarError(aviso, error.message);
        e = await cargar();
        pintar(true);
      }, 'boton'));
    }

    for (const p of e.papeletas) {
      const n = el('button', { type: 'button', class: 'noche-papeleta', style: `--color-partido: ${p.color}`, 'aria-pressed': 'false' },
        el('div', { class: 'noche-papeleta-cabeza' },
          p.logo && logoPartido(p, { clase: 'logo-partido logo-pequeno', titulo: '' }),
          el('div', {}, el('strong', {}, p.siglas), el('span', {}, p.nombre))),
        el('p', { class: 'noche-papeleta-circ' }, `Candidatura al Congreso · ${c.nombre}`),
        p.candidatos.length
          ? el('ol', {}, p.candidatos.slice(0, c.escanos).map((nombre) => el('li', {}, nombre)))
          : el('p', { class: 'nota' }, 'Sin lista: sus escaños los ocuparían diputados IA.'),
        p.candidatos.length > 0 && p.candidatos.length < c.escanos
          && el('p', { class: 'nota' }, 'Si gana más escaños que candidatos, el resto serán diputados IA.'));
      n.addEventListener('click', () => {
        elegir(p.id, n, p.siglas);
        for (const x of papeletas) x.setAttribute('aria-pressed', String(x === n));
      });
      papeletas.push(n);
    }
    const blanco = el('button', { type: 'button', class: 'noche-papeleta noche-blanco', 'aria-pressed': 'false' },
      el('div', { class: 'noche-papeleta-cabeza' }, el('div', {}, el('strong', {}, 'En blanco'), el('span', {}, 'No apoyas a ninguna candidatura'))),
      el('p', { class: 'noche-papeleta-circ' }, `Congreso · ${c.nombre}`));
    blanco.addEventListener('click', () => {
      elegir(null, blanco, 'en blanco');
      for (const x of papeletas) x.setAttribute('aria-pressed', String(x === blanco));
    });
    papeletas.push(blanco);

    cuerpo.replaceChildren(el('section', { class: 'tarjeta' },
      el('h2', {}, `Tu voto en ${c.nombre}`),
      el('p', { class: 'nota' }, `${escanos(c.escanos)} en juego. Elige una papeleta. El voto es secreto, vale lo mismo que el de cualquier ciudadano IA y no se puede cambiar.`),
      e.papeletas.length === 0 && el('p', { class: 'nota' }, 'En tu circunscripción no se presenta ningún partido: solo puedes votar en blanco.'),
      el('div', { class: 'noche-papeletas' }, papeletas),
      zonaBoton,
      aviso));
  }

  // ------------------------------------------------------------ escrutinio y resultado
  function pintarEscrutinio(final) {
    const esc = e.escrutinio;
    const tot = totales(esc);
    const partido = new Map(esc.partidos.map((p) => [p.id, p]));
    const electosPor = new Map();
    for (const x of esc.electos ?? []) {
      const k = `${x.circ}-${x.partido}`;
      if (!electosPor.has(k)) electosPor.set(k, []);
      electosPor.get(k).push(x.nombre);
    }

    const tabla = el('ol', { class: 'noche-tabla' }, tot.lista.map((p) => el('li', { style: `--color-partido: ${p.color}` },
      p.logo ? logoPartido(p, { clase: 'logo-partido logo-pequeno', titulo: '' }) : el('span'),
      el('div', { class: 'noche-tabla-nombre' },
        el('strong', {}, p.siglas), el('span', {}, p.nombre),
        el('div', { class: 'noche-barra' }, el('span', { style: `width: ${tot.validos ? (100 * p.votos) / tot.validos : 0}%` }))),
      el('div', { class: 'noche-tabla-cifras' },
        el('strong', {}, escanos(p.escanos)),
        el('span', {}, `${pct(tot.validos ? (100 * p.votos) / tot.validos : 0)} · ${num(p.votos)} votos`)))));

    const circs = el('div', { class: 'noche-circs' }, esc.circunscripciones.map((c) => {
      const validos = c.blanco + c.partidos.reduce((s, p) => s + p.votos, 0);
      return el('section', { class: 'tarjeta noche-circ' },
        el('h3', {}, c.nombre, el('span', {}, escanos(c.escanos))),
        el('div', { class: 'noche-escrutado' },
          el('div', { class: 'noche-progreso' }, el('span', { style: `width: ${c.escrutado}%` })),
          el('span', {}, `Escrutado ${pct(c.escrutado)}`)),
        c.partidos.length
          ? el('ul', {}, c.partidos.map((x) => {
            const p = partido.get(x.id);
            const nombres = electosPor.get(`${c.id}-${x.id}`);
            return el('li', { style: `--color-partido: ${p?.color ?? '#888'}` },
              el('div', { class: 'noche-circ-fila' },
                el('strong', {}, p?.siglas ?? '?'),
                el('div', { class: 'noche-barra' }, el('span', { style: `width: ${validos ? (100 * x.votos) / validos : 0}%` })),
                el('span', {}, pct(validos ? (100 * x.votos) / validos : 0)),
                el('span', { class: 'noche-circ-escanos' }, x.escanos ? String(x.escanos) : '–')),
              nombres && el('p', { class: 'nota noche-electos' },
                nombres.map((n) => n ?? 'Diputado IA').join(' · ')));
          }))
          : el('p', { class: 'nota' }, 'No se presentaba ningún partido.'),
        el('p', { class: 'nota' }, `En blanco: ${num(c.blanco)}`));
    }));

    cuerpo.replaceChildren(
      el('section', { class: 'noche-resumen' },
        el('div', { class: 'noche-hemiciclo-caja' }, hemiciclo(tot.lista)),
        el('div', { class: 'noche-datos' },
          el('div', {}, el('span', { class: 'noche-etiqueta' }, 'Escrutado'), el('strong', { class: 'noche-cifra' }, pct(esc.escrutado))),
          el('div', {}, el('span', { class: 'noche-etiqueta' }, 'Participación'), el('strong', { class: 'noche-cifra' }, pct(tot.participacion))),
          el('div', {}, el('span', { class: 'noche-etiqueta' }, 'Votos válidos'), el('strong', { class: 'noche-cifra' }, num(tot.validos))),
          el('p', { class: 'nota' }, final
            ? 'Resultado definitivo. Los diputados ya ocupan sus escaños en el Congreso.'
            : 'Escaños provisionales: cambian a medida que se cuentan los votos.'),
          final && alIrACongreso && el('button', { type: 'button', class: 'boton', onclick: alIrACongreso }, 'Ver el Congreso'))),
      el('section', { class: 'tarjeta' }, el('h2', {}, final ? 'Resultado nacional' : 'Así va el recuento'), tabla,
        el('p', { class: 'nota' }, `Votos en blanco: ${num(tot.blanco)}.`)),
      el('h2', { class: 'noche-subtitulo' }, 'Por circunscripciones'),
      circs);
  }

  function pintarCerrada() {
    cuerpo.replaceChildren(el('section', { class: 'tarjeta noche-votado' },
      el('h2', {}, 'Urnas cerradas'),
      el('p', {}, `Ya no se puede votar. El escrutinio empieza a las ${hora(e.escrutinio_desde)} y termina a las ${hora(e.escrutinio_hasta)}: los votos irán apareciendo aquí en directo.`),
      el('p', { class: 'nota' }, e.he_votado ? 'Tu voto está en la urna.' : 'No votaste en esta elección.')));
  }

  function pintar(forzar = false) {
    const f = fase(e, ahora());
    if (!forzar && f === ultimaFase && f !== 'escrutinio') return;
    ultimaFase = f;
    estado.className = `debate-estado fase-${f === 'escrutinio' ? 'directo' : f}`;
    estado.textContent = { votacion: 'Votación abierta', cerrada: 'Urnas cerradas', escrutinio: 'Escrutinio en directo', resultado: 'Resultado definitivo' }[f];
    subtitulo.textContent = {
      votacion: `Se vota hasta las ${hora(e.cierre)}. Escrutinio de ${hora(e.escrutinio_desde)} a ${hora(e.escrutinio_hasta)}.`,
      cerrada: `Escrutinio de ${hora(e.escrutinio_desde)} a ${hora(e.escrutinio_hasta)}.`,
      escrutinio: `Los votos se cuentan en directo hasta las ${hora(e.escrutinio_hasta)}.`,
      resultado: e.hoy ? 'Resultado definitivo de hoy.' : 'Resultado definitivo de ayer.',
    }[f];
    if (f === 'votacion') pintarVotacion();
    else if (f === 'cerrada') pintarCerrada();
    else pintarEscrutinio(f === 'resultado');
  }

  // ------------------------------------------------------------ reloj y recargas
  let estuvo = false;
  const intervalo = setInterval(async () => {
    if (nodo.isConnected) estuvo = true;
    else if (estuvo) { clearInterval(intervalo); return; }

    const f = fase(e, ahora());
    const objetivo = f === 'votacion' ? e.cierre : f === 'cerrada' ? e.escrutinio_desde : f === 'escrutinio' ? e.escrutinio_hasta : null;
    reloj.hidden = !objetivo;
    if (objetivo) reloj.textContent = cuenta(Date.parse(objetivo) - ahora());

    // Durante el escrutinio, recargar cada 10 s; antes, al pasar la hora
    const toca = f === 'escrutinio' ? 10000 : f === 'cerrada' ? 20000 : null;
    if (f !== ultimaFase || (toca && Date.now() - ultimaCarga > toca)) {
      ultimaCarga = Date.now();
      try {
        const nuevo = await cargar();
        if (nuevo) { e = nuevo; desfase = Date.parse(e.ahora) - Date.now(); }
      } catch (err) { console.error(err); }
      pintar(true);
    }
  }, 1000);

  pintar(true);
  return nodo;
}
