import { supabase } from '../supabase.js';
import { el, num, mostrarError, iconos, icono } from '../util.js';
import { sonido } from '../sonido.js';
import { botonDoble } from './redes.js';
import { logoPartido } from '../logo-partido.js';

/**
 * Semana electoral (docs/DISENO.md §3.4): primarias (miércoles) y listas (jueves).
 *   · tarjetaPrimarias: en «Mi partido». Candidaturas hasta el día antes, voto el día de
 *     primarias y resultado después.
 *   · tarjetaListas: en «Mi partido», resumen y botón a la pantalla de listas.
 *   · contenidoListas: pantalla donde el líder coloca a los afiliados en cada circunscripción.
 */

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

// =====================================================================
// Primarias
// =====================================================================
export async function tarjetaPrimarias({ alRecargar }) {
  const { data: pr, error } = await supabase.rpc('primarias_mi_partido');
  if (error) throw error;
  if (!pr || !pr.fase) return null;

  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const dia = DIAS[(pr.dia_semana ?? 3) - 1];
  const yo = pr.candidatos.find((c) => c.soy_yo);
  const llamar = async (fn, args) => {
    const { error: err } = await supabase.rpc(fn, args);
    if (err) { sonido.error(); return mostrarError(aviso, err.message); }
    sonido.exito();
    alRecargar();
  };

  const filaCandidato = (c, accion = null, extra = null) => el('li', { class: `primarias-candidato${c.soy_yo ? ' soy-yo' : ''}` },
    el('div', {},
      el('strong', {}, c.nombre),
      c.soy_yo ? el('span', { class: 'etiqueta-tipo' }, 'Tú') : null,
      c.es_lider ? el('span', { class: 'etiqueta-tipo' }, 'Líder') : null,
      el('span', { class: 'nota' }, `${num(c.influencia)} de influencia`)),
    extra, accion);

  let cuerpo;
  let estado;
  if (pr.fase === 'antes') {
    estado = 'Candidaturas abiertas';
    cuerpo = [
      el('p', { class: 'nota' },
        `Hasta el día antes de las primarias puedes presentarte para liderar el partido. El ${dia}, los afiliados votan; gana el más votado (si hay empate, quien tenga más influencia).`),
      pr.candidatos.length
        ? el('ol', { class: 'primarias-lista' }, pr.candidatos.map((c) => filaCandidato(c)))
        : el('p', { class: 'primarias-vacia' }, `Nadie se ha presentado todavía. Si sigue así, ${pr.lider ?? 'el líder actual'} seguirá al frente.`),
      yo
        ? botonDoble('Retirar mi candidatura', '¿Seguro? Pulsa otra vez', () => llamar('presentarse_primarias', { p_presentarse: false }))
        : el('button', { type: 'button', class: 'boton', onclick: (e) => { e.currentTarget.disabled = true; llamar('presentarse_primarias', { p_presentarse: true }); } }, 'Presentarme'),
    ];
  } else if (pr.fase === 'hoy') {
    estado = 'Hoy se vota';
    const votado = pr.candidatos.find((c) => c.id === pr.mi_voto);
    cuerpo = [
      el('p', { class: 'nota' },
        pr.candidatos.length === 0
          ? `Nadie se ha presentado: ${pr.lider ?? 'el líder actual'} seguirá al frente del partido.`
          : pr.candidatos.length === 1
            ? `Solo hay una candidatura: esta noche quedará al frente del partido. Puedes votarla igualmente.`
            : 'Vota a quien quieras que lidere el partido. Es secreto, solo una vez y no se puede cambiar. El resultado sale esta noche, al cambiar de día.'),
      pr.candidatos.length
        ? el('ol', { class: 'primarias-lista' }, pr.candidatos.map((c) => filaCandidato(c,
          pr.mi_voto ? null : botonDoble('Votar', `¿Votar a ${c.nombre.split(' ')[0]}?`, () => llamar('votar_primarias', { p_candidato: c.id }), 'boton'),
          c.id === pr.mi_voto ? el('span', { class: 'primarias-mi-voto' }, 'Tu voto') : null)))
        : null,
      votado ? el('p', { class: 'primarias-votado' }, `Has votado a ${votado.nombre}.`) : null,
      el('p', { class: 'primarias-participacion' },
        el('strong', {}, num(pr.votos_emitidos)), ` de ${num(pr.afiliados)} ${pr.afiliados === 1 ? 'afiliado ha' : 'afiliados han'} votado`),
    ];
  } else {
    estado = 'Terminadas';
    const r = pr.resultado;
    if (!r) {
      cuerpo = [el('p', { class: 'nota' }, 'Este partido no tuvo primarias esta semana (se fundó después).')];
    } else {
      const maximo = Math.max(1, ...r.recuento.map((x) => x.votos));
      cuerpo = [
        el('p', { class: 'primarias-ganador' },
          el('span', { class: 'antetitulo' }, r.como === 'sin_candidatos' ? 'Sigue al frente' : 'Al frente del partido'),
          el('strong', {}, r.ganador)),
        el('p', { class: 'nota' },
          r.como === 'sin_candidatos' ? 'Nadie se presentó a las primarias.'
            : r.como === 'unico' ? 'Era la única candidatura.'
              : `Ganó con ${num(r.votos)} de ${num(r.total)} ${r.total === 1 ? 'voto' : 'votos'}.`),
        r.como === 'votos'
          ? el('ul', { class: 'primarias-recuento' }, r.recuento.map((x) => el('li', {},
            el('span', {}, x.nombre),
            el('span', { class: 'primarias-barra' }, el('span', { style: `width:${(x.votos / maximo) * 100}%` })),
            el('strong', {}, num(x.votos)))))
          : null,
      ];
    }
  }

  return el('section', { class: 'tarjeta tarjeta-primarias' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Primarias'),
      el('span', { class: `primarias-estado fase-${pr.fase}` }, estado)),
    aviso,
    ...cuerpo.filter(Boolean));
}

// =====================================================================
// Inscripción en la Junta Electoral Central (viernes)
// =====================================================================
export async function tarjetaInscripcion({ alRecargar }) {
  const { data: ins, error } = await supabase.rpc('inscripcion_mi_partido');
  if (error) throw error;
  if (!ins || !ins.fase) return null;

  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const circs = ins.circunscripciones;
  const pocos = ins.afiliados < ins.minimo_afiliados;
  const editable = ins.fase === 'hoy' && ins.soy_lider;
  const elegidas = new Set(circs.filter((c) => c.inscrita).map((c) => c.id));
  const inscritas = circs.filter((c) => c.inscrita);

  let estado;
  let texto;
  if (ins.fase === 'antes') {
    estado = 'El viernes';
    texto = `El viernes, hasta las 23:59, el líder elige en qué circunscripciones se presenta el partido. Solo puede presentarse donde tenga los avales necesarios, y el partido necesita al menos ${ins.minimo_afiliados} afiliados.`;
  } else if (ins.fase === 'hoy') {
    estado = 'Abierta hasta las 23:59';
    texto = editable
      ? 'Marca dónde se presenta el partido y pulsa «Presentar la candidatura». Puedes cambiarlo hasta las 23:59; a medianoche la Junta Electoral proclama las candidaturas.'
      : inscritas.length ? 'El líder ha inscrito al partido. A medianoche la Junta Electoral proclama las candidaturas.' : 'El líder todavía no ha inscrito al partido. Tiene hasta las 23:59.';
  } else {
    estado = 'Cerrada';
    const proclamadas = circs.filter((c) => c.proclamada);
    texto = proclamadas.length
      ? `El partido concurre a las elecciones en ${proclamadas.map((c) => c.nombre).join(', ')}.`
      : 'El partido no concurre a estas elecciones.';
  }

  const filas = circs.map((c) => {
    const tiene = c.conseguidos >= c.necesarios;
    const marcar = editable && tiene && !pocos
      ? el('input', { type: 'checkbox', checked: elegidas.has(c.id), 'aria-label': `Presentarse en ${c.nombre}`,
        onchange: (e) => { if (e.target.checked) elegidas.add(c.id); else elegidas.delete(c.id); } })
      : editable ? el('span', { class: 'inscripcion-hueco', 'aria-hidden': 'true' }) : null;
    const sello = ins.fase === 'despues'
      ? (c.proclamada ? el('span', { class: 'inscripcion-sello' }, 'Proclamada') : null)
      : (c.inscrita ? el('span', { class: 'inscripcion-sello' }, 'Inscrita') : null);
    return el('li', { class: `inscripcion-fila${tiene ? '' : ' sin-avales'}` },
      el('label', {},
        marcar,
        el('span', { class: 'inscripcion-nombre' }, el('strong', {}, c.nombre),
          el('span', { class: 'nota' }, `${c.escanos} escaños · ${c.candidatos ? `${c.candidatos} en la lista` : 'sin lista (diputados IA)'}`))),
      el('span', { class: 'inscripcion-avales' }, el('strong', {}, num(c.conseguidos)), ` / ${num(c.necesarios)} avales`),
      sello);
  });

  const presentar = editable
    ? el('button', {
      type: 'button', class: 'boton', disabled: pocos || !circs.some((c) => c.conseguidos >= c.necesarios),
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        const { error: err } = await supabase.rpc('inscribir_candidatura', { p_circunscripciones: [...elegidas] });
        if (err) { sonido.error(); e.currentTarget.disabled = false; return mostrarError(aviso, err.message); }
        sonido.exito();
        alRecargar();
      },
    }, inscritas.length ? 'Guardar los cambios' : 'Presentar la candidatura')
    : null;

  return el('section', { class: 'tarjeta tarjeta-inscripcion' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Junta Electoral Central'),
      el('span', { class: `primarias-estado fase-${ins.fase}` }, estado)),
    el('p', { class: 'nota' }, texto),
    pocos && ins.fase !== 'despues'
      ? el('p', { class: 'inscripcion-aviso' }, `El partido tiene ${ins.afiliados} ${ins.afiliados === 1 ? 'afiliado' : 'afiliados'}: necesita al menos ${ins.minimo_afiliados} para presentarse.`)
      : null,
    aviso,
    el('ul', { class: 'inscripcion-lista' }, filas),
    presentar);
}

// =====================================================================
// Listas: tarjeta corta en «Mi partido»
// =====================================================================
export async function tarjetaListas({ alAbrir }) {
  const { data: li, error } = await supabase.rpc('listas_mi_partido');
  if (error) throw error;
  if (!li || !li.fase) return null;

  let dondeVoy = null;
  for (const c of li.circunscripciones) {
    const i = c.lista.indexOf(li.yo);
    if (i >= 0) dondeVoy = `Vas el número ${i + 1} en la lista de ${c.nombre}.`;
  }
  const conLista = li.circunscripciones.filter((c) => c.lista.length).length;

  let texto;
  if (li.fase === 'antes') texto = 'El jueves, el líder (que sale de las primarias) coloca a los afiliados en la lista de cada circunscripción.';
  else if (li.fase === 'hoy') texto = li.soy_lider ? 'Hoy colocas a los afiliados, en orden, en la lista de cada circunscripción.' : 'Hoy el líder está elaborando las listas.';
  else texto = conLista ? 'Listas cerradas.' : 'El partido no hizo listas: si gana escaños, los ocuparán diputados IA.';

  return el('section', { class: 'tarjeta tarjeta-campana' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Listas electorales'),
      el('span', { class: 'avales-resumen' }, el('strong', {}, String(conLista)), ` de ${li.circunscripciones.length} con lista`)),
    el('p', { class: 'nota' }, texto, dondeVoy ? el('strong', { class: 'campana-abierta' }, ` ${dondeVoy}`) : null),
    li.fase === 'antes' && !conLista ? null
      : el('button', { type: 'button', class: li.fase === 'hoy' && li.soy_lider ? 'boton' : 'boton boton-secundario', onclick: alAbrir },
        li.fase === 'hoy' && li.soy_lider ? 'Elaborar las listas' : 'Ver las listas'));
}

// =====================================================================
// Pantalla «Listas electorales»
// =====================================================================
export async function contenidoListas(personaje, { alIrAPartido }) {
  const volver = el('button', { type: 'button', class: 'boton-enlace volver-menu', onclick: alIrAPartido }, iconos.atras(), 'Volver a Mi partido');
  const { data: li, error } = await supabase.rpc('listas_mi_partido');
  if (error) throw error;
  if (!li || !li.fase) {
    return el('section', { class: 'tarjeta' }, el('h2', {}, 'Listas electorales'),
      el('p', { class: 'nota' }, 'Esta semana no hay elecciones.'), volver);
  }
  const { data: p } = await supabase.from('partidos').select('siglas, nombre').eq('id', personaje.partido_id).single();

  const editable = li.fase === 'hoy' && li.soy_lider;
  const afiliados = new Map(li.afiliados.map((a) => [a.id, a]));
  const circs = li.circunscripciones.map((c) => ({ ...c, lista: c.lista.filter((id) => afiliados.has(id)) }));
  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });

  const dondeEsta = (id) => circs.find((c) => c.lista.includes(id));
  const nombreCirc = new Map(circs.map((c) => [c.id, c.nombre]));

  async function guardar(c, nueva) {
    const antes = c.lista;
    c.lista = nueva;
    pintar();
    mostrarError(aviso, '');
    const { error: err } = await supabase.rpc('guardar_lista', { p_circunscripcion: c.id, p_personajes: nueva });
    if (err) {
      sonido.error();
      c.lista = antes;
      pintar();
      return mostrarError(aviso, err.message);
    }
    sonido.click();
  }

  const cuerpo = el('div', { class: 'listas-rejilla' });
  const libres = el('section', { class: 'tarjeta listas-libres' });

  function tarjetaCirc(c) {
    const llena = c.lista.length >= c.escanos;
    const puestos = c.lista.map((id, i) => {
      const a = afiliados.get(id);
      const mover = (d) => {
        const n = [...c.lista];
        [n[i], n[i + d]] = [n[i + d], n[i]];
        guardar(c, n);
      };
      return el('li', { class: `lista-puesto${id === li.yo ? ' soy-yo' : ''}` },
        el('span', { class: 'lista-numero' }, String(i + 1)),
        el('div', { class: 'lista-persona' },
          el('strong', {}, a.nombre),
          el('span', { class: 'nota' }, a.vive_en === c.id ? `Vive en ${a.ciudad}` : `Vive en ${a.ciudad} (${nombreCirc.get(a.vive_en)})`)),
        editable ? el('div', { class: 'lista-acciones' },
          el('button', { type: 'button', class: 'lista-boton', 'aria-label': 'Subir', title: 'Subir', disabled: i === 0, onclick: () => mover(-1) }, iconoFlecha(-1)),
          el('button', { type: 'button', class: 'lista-boton', 'aria-label': 'Bajar', title: 'Bajar', disabled: i === c.lista.length - 1, onclick: () => mover(1) }, iconoFlecha(1)),
          el('button', { type: 'button', class: 'lista-boton', 'aria-label': 'Quitar de la lista', title: 'Quitar de la lista', onclick: () => guardar(c, c.lista.filter((x) => x !== id)) }, iconoQuitar()))
          : null);
    });

    let anadir = null;
    if (editable) {
      const sinLista = li.afiliados.filter((a) => !dondeEsta(a.id))
        .sort((x, y) => (y.vive_en === c.id) - (x.vive_en === c.id));
      const selector = el('select', {
        class: 'lista-selector', 'aria-label': `Añadir a la lista de ${c.nombre}`, disabled: llena || !sinLista.length,
        onchange: (e) => { if (e.target.value) guardar(c, [...c.lista, e.target.value]); },
      },
      el('option', { value: '' }, llena ? 'Lista completa' : sinLista.length ? 'Añadir afiliado…' : 'No quedan afiliados sin lista'),
      sinLista.map((a) => el('option', { value: a.id }, `${a.nombre}${a.vive_en === c.id ? ' · vive aquí' : ''}`)));
      anadir = selector;
    }

    return el('section', { class: 'tarjeta lista-circ' },
      el('div', { class: 'tarjeta-cabecera' },
        el('h3', { class: 'subtitulo' }, c.nombre),
        el('span', { class: 'avales-resumen' }, el('strong', {}, String(c.lista.length)), ` de ${c.escanos} ${c.escanos === 1 ? 'escaño' : 'escaños'}`)),
      c.lista.length ? el('ol', { class: 'lista-puestos' }, puestos) : el('p', { class: 'nota' }, 'Sin candidatos.'),
      anadir);
  }

  function pintar() {
    cuerpo.replaceChildren(...circs.map(tarjetaCirc));
    const sin = li.afiliados.filter((a) => !dondeEsta(a.id));
    libres.replaceChildren(
      el('h3', { class: 'subtitulo' }, 'Afiliados sin lista', el('span', { class: 'contador' }, String(sin.length))),
      sin.length
        ? el('ul', { class: 'listas-sin' }, sin.map((a) => el('li', {}, el('strong', {}, a.nombre), el('span', { class: 'nota' }, `Vive en ${a.ciudad}`))))
        : el('p', { class: 'nota' }, 'Todos los afiliados están en alguna lista.'),
      el('p', { class: 'nota' },
        'En cada circunscripción caben tantos candidatos como escaños reparte. Cada afiliado va en una sola lista. Los escaños que gane el partido sin candidato los ocuparán diputados IA, que votan lo que diga el líder.'));
  }
  pintar();

  const explicacion = li.fase === 'antes' ? 'Las listas se elaboran el jueves de la semana electoral.'
    : li.fase === 'hoy' ? (editable ? 'Coloca a los afiliados en orden en la lista de cada circunscripción. Los cambios se guardan al momento; hoy es el último día.' : 'Hoy el líder elabora las listas. Así van por ahora.')
      : 'Las listas ya están cerradas.';

  return el('div', { class: 'listas' },
    el('header', { class: 'seccion-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, `Mi partido · ${p?.siglas ?? ''}`),
        el('h2', {}, 'Listas electorales'),
        el('p', { class: 'nota' }, explicacion)),
      volver),
    aviso,
    el('div', { class: 'panel listas-cuerpo' },
      el('div', { class: 'panel-columna' }, cuerpo),
      el('div', { class: 'panel-columna' }, libres)));
}

const iconoFlecha = (d) => icono(['path', { d: d < 0 ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6' }]);
const iconoQuitar = () => icono(['path', { d: 'M6 6l12 12M18 6L6 18' }]);

// =====================================================================
// Candidaturas proclamadas (para todos, en «Inicio»)
// =====================================================================
export async function tarjetaCandidaturas() {
  const { data: filas, error } = await supabase.rpc('candidaturas_proclamadas');
  if (error) throw error;
  if (!filas?.length) return null;

  const porCirc = new Map();
  for (const f of filas) {
    if (!porCirc.has(f.circunscripcion_id)) porCirc.set(f.circunscripcion_id, { nombre: f.circunscripcion, escanos: f.escanos, partidos: [] });
    porCirc.get(f.circunscripcion_id).partidos.push(f);
  }
  const partidos = new Set(filas.map((f) => f.partido_id)).size;

  return el('section', { class: 'tarjeta tarjeta-candidaturas' },
    el('p', { class: 'antetitulo' }, 'Junta Electoral Central'),
    el('h2', {}, 'Candidaturas proclamadas'),
    el('p', { class: 'nota' }, `${partidos} ${partidos === 1 ? 'partido concurre' : 'partidos concurren'} a las elecciones.`),
    el('div', { class: 'candidaturas' }, [...porCirc.values()].map((c) => el('div', { class: 'candidaturas-circ' },
      el('h3', {}, c.nombre, el('span', {}, `${c.escanos} escaños`)),
      el('ul', {}, c.partidos.map((p) => el('li', { style: `--color-partido: ${p.color}` },
        logoPartido(p, { clase: 'logo-partido logo-pequeno', titulo: '' }),
        el('div', {},
          el('strong', {}, p.siglas, el('span', { class: 'nota' }, ` ${p.nombre}`)),
          el('span', { class: 'nota' }, p.cabeza_de_lista ? `Encabeza la lista: ${p.cabeza_de_lista}` : 'Sin lista: diputados IA')))))))));
}
