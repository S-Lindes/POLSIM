import { supabase } from '../supabase.js';
import { el, num, coronas, mostrarError } from '../util.js';
import { sonido } from '../sonido.js';
import { logoPartido } from '../logo-partido.js';

/**
 * Redes sociales de los partidos (docs/DISENO.md §7.4).
 *  · TicTac: el líder contrata un community manager; la cuenta gana seguidores sola
 *    cada noche (10.000 seguidores = 1 % de popularidad en todas las circunscripciones).
 *    El rendimiento de cada CM es secreto: solo se ve su experiencia y su sueldo.
 *  · Chirper: cada partido tiene una cuenta; escribe el encargado que elige el líder.
 *    Lo leen todos los jugadores. No tiene efecto en el juego.
 * El servidor comprueba todo (líder, encargado, dinero).
 */

const PORCENTAJE = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const EXPERIENCIA = { baja: 'Experiencia baja', media: 'Experiencia media', profesional: 'Profesional' };
const MAXIMO_CHIRP = 10000;
const LARGO_RECORTE = 600;   // a partir de aquí, el post se recorta con «Leer más»
const POR_PAGINA = 30;

/** Botón que pide una segunda pulsación antes de hacer algo. */
function botonDoble(texto, textoConfirmar, alConfirmar, clase = 'boton boton-secundario') {
  const boton = el('button', { type: 'button', class: clase }, texto);
  let armado = null;
  const desarmar = () => { armado = null; boton.textContent = texto; boton.classList.remove('confirmando'); };
  boton.addEventListener('click', async () => {
    if (!armado) {
      armado = setTimeout(desarmar, 4000);
      boton.textContent = textoConfirmar;
      boton.classList.add('confirmando');
      return;
    }
    clearTimeout(armado);
    desarmar();
    boton.disabled = true;
    await alConfirmar();
    if (boton.isConnected) boton.disabled = false;
  });
  return boton;
}

// =====================================================================
// TicTac (tarjeta de «Actos de campaña»)
// =====================================================================
export async function tarjetaTicTac({ alRecargar }) {
  const { data: t, error } = await supabase.rpc('tictac_mi_partido');
  if (error) throw error;
  if (!t) return null;

  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const actual = t.cms.find((c) => c.codigo === t.cm);
  const llamar = async (cm) => {
    mostrarError(aviso, '');
    const { error: err } = await supabase.rpc('contratar_cm', { p_cm: cm });
    if (err) { sonido.error(); return mostrarError(aviso, err.message); }
    sonido.exito();
    alRecargar();
  };

  const cmActual = actual
    ? el('div', { class: 'tictac-cm activo' },
      el('div', {},
        el('strong', {}, actual.nombre),
        el('span', { class: 'nota' }, `${EXPERIENCIA[actual.experiencia]} · ${coronas(actual.coste_dia)} al día`)),
      t.soy_lider ? botonDoble('Despedir', 'Pulsa otra vez', () => llamar(null)) : null)
    : el('p', { class: 'tictac-sin-cm' },
      el('strong', {}, 'Sin community manager. '),
      t.seguidores ? 'La cuenta no publica y pierde seguidores poco a poco cada día.' : 'La cuenta no publica nada.');

  const lista = t.soy_lider
    ? el('ul', { class: 'tictac-lista', 'aria-label': 'Community managers que se pueden contratar' },
      t.cms.filter((c) => c.codigo !== t.cm).map((c) => {
        const boton = botonDoble(actual ? 'Cambiar por este' : 'Contratar', 'Pulsa otra vez', () => llamar(c.codigo));
        if (c.coste_dia > Number(t.fondo)) boton.disabled = true;
        return el('li', {},
          el('div', {},
            el('strong', {}, c.nombre),
            el('span', { class: 'nota' }, `${EXPERIENCIA[c.experiencia]} · ${coronas(c.coste_dia)} al día`)),
          boton);
      }))
    : null;

  return el('section', { class: 'tarjeta tarjeta-tictac' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'TicTac'),
      el('span', { class: 'tictac-seguidores' }, el('strong', {}, num(t.seguidores)), t.seguidores === 1 ? ' seguidor' : ' seguidores')),
    el('p', { class: 'nota' }, t.seguidores
      ? `Dan +${PORCENTAJE.format(Number(t.popularidad))} % de popularidad en todas las circunscripciones (cada 10.000 seguidores, un 1 %).`
      : 'Cada 10.000 seguidores dan un 1 % de popularidad en todas las circunscripciones.'),
    t.se_fue_sin_dinero
      ? el('p', { class: 'error', role: 'alert' }, 'El community manager se ha ido: anoche no había dinero en la caja para pagarle.')
      : null,
    cmActual,
    lista,
    aviso,
    el('p', { class: 'nota tictac-nota' },
      'Los posts de TicTac son automáticos: los hace el community manager. Su sueldo sale de la caja del partido cada noche; si no hay dinero, se va. ',
      t.soy_lider ? 'Puedes despedirlo o cambiarlo por otro cuando quieras.' : 'Solo el líder contrata y despide al community manager.'));
}

// =====================================================================
// Chirper (tarjeta de «Actos de campaña»)
// =====================================================================
export async function tarjetaChirper({ alIrAChirper, alRecargar }) {
  const { data: c, error } = await supabase.rpc('chirper_mi_partido');
  if (error) throw error;
  if (!c) return null;

  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  let encargado;
  if (c.soy_lider) {
    const selector = el('select', { class: 'chirper-selector', id: 'chirper-encargado' },
      c.afiliados.map((a) => el('option', { value: a.id, selected: a.id === c.escritor_id || null },
        a.es_lider ? `${a.nombre} (tú)` : a.nombre)));
    selector.addEventListener('change', async () => {
      mostrarError(aviso, '');
      selector.disabled = true;
      const { error: err } = await supabase.rpc('designar_encargado_chirper', { p_personaje: selector.value });
      selector.disabled = false;
      if (err) { sonido.error(); return mostrarError(aviso, err.message); }
      sonido.exito();
      alRecargar();
    });
    encargado = el('div', { class: 'chirper-encargado' },
      el('label', { for: 'chirper-encargado' }, 'Quién escribe en la cuenta'),
      selector);
  } else {
    encargado = el('p', { class: 'chirper-encargado' },
      'Escribe en la cuenta: ', el('strong', {}, c.soy_escritor ? 'tú' : c.escritor),
      c.escritor_es_lider && !c.soy_escritor ? ' (el líder)' : '');
  }

  return el('section', { class: 'tarjeta tarjeta-chirper' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Chirper'),
      el('span', { class: 'tictac-seguidores' }, el('strong', {}, num(c.posts)), c.posts === 1 ? ' post' : ' posts')),
    el('p', { class: 'nota' }, 'La cuenta del partido en Chirper. Lo que se publica lo leen todos los jugadores.'),
    encargado,
    aviso,
    el('button', { type: 'button', class: 'boton', onclick: alIrAChirper }, c.soy_escritor ? 'Escribir en Chirper' : 'Abrir Chirper'));
}

// =====================================================================
// Sección «Chirper»
// =====================================================================
const HORA = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });

function cuando(fecha) {
  const segundos = (Date.now() - new Date(fecha).getTime()) / 1000;
  if (segundos < 60) return 'ahora';
  if (segundos < 3600) return `hace ${Math.floor(segundos / 60)} min`;
  if (segundos < 86400) return `hace ${Math.floor(segundos / 3600)} h`;
  return HORA.format(new Date(fecha));
}

let canalAbierto = null;
let numeroCanal = 0;

export async function contenidoChirper(personaje) {
  const [{ data: yo, error: e1 }, primeros] = await Promise.all([
    personaje.partido_id ? supabase.rpc('chirper_mi_partido') : Promise.resolve({ data: null, error: null }),
    cargarPosts(),
  ]);
  if (e1) throw e1;

  const vistos = new Set();
  const lista = el('ol', { class: 'chirper-lista', 'aria-label': 'Posts de Chirper', 'aria-live': 'polite' });
  const vacio = el('p', { class: 'nota chirper-vacio' }, 'Todavía no ha publicado nadie.');
  const mas = el('button', { type: 'button', class: 'boton boton-secundario chirper-mas' }, 'Cargar más');
  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const puedoBorrar = (p) => yo && p.partido_id === yo.partido_id && (yo.soy_escritor || yo.soy_lider);

  function post(p) {
    const texto = el('p', { class: 'chirp-texto' });
    const largo = p.texto.length > LARGO_RECORTE;
    let abierto = !largo;
    const leer = largo ? el('button', { type: 'button', class: 'boton-enlace chirp-leer' }) : null;
    const pintarTexto = () => {
      texto.textContent = abierto ? p.texto : `${p.texto.slice(0, LARGO_RECORTE).trimEnd()}…`;
      if (leer) leer.textContent = abierto ? 'Leer menos' : 'Leer más';
    };
    leer?.addEventListener('click', () => { abierto = !abierto; pintarTexto(); });
    pintarTexto();

    const borrar = puedoBorrar(p)
      ? botonDoble('Borrar', 'Pulsa otra vez', async () => {
        const { error } = await supabase.rpc('borrar_chirp', { p_id: p.id });
        if (error) { sonido.error(); return mostrarError(aviso, error.message); }
        quitar(p.id);
      }, 'boton-enlace chirp-borrar')
      : null;

    return el('li', { class: 'chirp', 'data-id': String(p.id) },
      el('div', { class: 'chirp-logo', 'aria-hidden': 'true' }, logoPartido(p.partidos, { clase: 'logo-partido', titulo: '' })),
      el('div', { class: 'chirp-cuerpo' },
        el('header', { class: 'chirp-cabecera' },
          el('strong', {}, p.partidos.nombre),
          el('span', { class: 'chirp-usuario' }, `@${p.partidos.siglas}`),
          el('time', { datetime: p.creado_en, title: HORA.format(new Date(p.creado_en)) }, cuando(p.creado_en)),
          borrar),
        texto,
        leer));
  }

  function anadir(posts, { arriba = false } = {}) {
    for (const p of posts) {
      if (vistos.has(p.id)) continue;
      vistos.add(p.id);
      const nodo = post(p);
      if (arriba) lista.prepend(nodo); else lista.append(nodo);
    }
    vacio.hidden = vistos.size > 0;
  }

  function quitar(id) {
    lista.querySelector(`[data-id="${id}"]`)?.remove();
    vistos.delete(id);
    vacio.hidden = vistos.size > 0;
  }

  anadir(primeros);
  mas.hidden = primeros.length < POR_PAGINA;
  mas.addEventListener('click', async () => {
    const ultimo = lista.lastElementChild;
    mas.disabled = true;
    try {
      const antes = ultimo?.querySelector('time')?.getAttribute('datetime');
      const siguientes = await cargarPosts(antes);
      anadir(siguientes);
      mas.hidden = siguientes.length < POR_PAGINA;
    } catch (err) {
      mostrarError(aviso, err.message);
    }
    mas.disabled = false;
  });

  // ------------------------------------------------------------ escribir
  let escribir = null;
  if (yo?.soy_escritor) {
    const campo = el('textarea', {
      class: 'chat-campo chirper-campo', rows: '4', maxlength: String(MAXIMO_CHIRP), id: 'chirp-nuevo',
      placeholder: '¿Qué quiere contar el partido?',
    });
    const contador = el('span', { class: 'chirper-contador' });
    const publicar = el('button', { type: 'submit', class: 'boton' }, 'Publicar');
    const pintarContador = () => {
      contador.textContent = `${num(campo.value.length)} / ${num(MAXIMO_CHIRP)}`;
      publicar.disabled = !campo.value.trim();
    };
    campo.addEventListener('input', pintarContador);
    pintarContador();
    escribir = el('form', {
      class: 'tarjeta chirper-escribir',
      onsubmit: async (e) => {
        e.preventDefault();
        mostrarError(aviso, '');
        publicar.disabled = true;
        const { data: id, error } = await supabase.rpc('publicar_chirp', { p_texto: campo.value });
        if (error) { sonido.error(); pintarContador(); return mostrarError(aviso, error.message); }
        sonido.exito();
        campo.value = '';
        pintarContador();
        const nuevo = await cargarPost(id);
        if (nuevo) anadir([nuevo], { arriba: true });
      },
    },
    el('label', { for: 'chirp-nuevo', class: 'subtitulo' }, 'Publicar en la cuenta del partido'),
    campo,
    el('div', { class: 'chirper-acciones' }, contador, publicar));
  }

  // ------------------------------------------------------------ en directo
  if (canalAbierto) supabase.removeChannel(canalAbierto);
  const canal = supabase
    .channel(`chirper-${++numeroCanal}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chirps' }, async (cambio) => {
      const nuevo = await cargarPost(cambio.new.id);
      if (nuevo) anadir([nuevo], { arriba: true });
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chirps' }, (cambio) => quitar(cambio.old.id))
    .subscribe();
  canalAbierto = canal;

  const nodo = el('div', { class: 'chirper' },
    el('header', { class: 'seccion-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, 'Red social'),
        el('h2', {}, 'Chirper'),
        el('p', { class: 'nota' }, 'Lo que publican las cuentas de los partidos. Cada partido tiene una y escribe en ella quien elige su líder.'))),
    el('div', { class: 'chirper-cuerpo' },
      escribir,
      aviso,
      el('section', { class: 'tarjeta chirper-muro' }, vacio, lista, mas)));

  // Al salir de la sección se cierra la conexión en directo
  let estuvo = false;
  const vigilante = setInterval(() => {
    if (nodo.isConnected) { estuvo = true; return; }
    if (!estuvo) return;
    clearInterval(vigilante);
    if (canalAbierto === canal) canalAbierto = null;
    supabase.removeChannel(canal);
  }, 3000);

  return nodo;
}

const CAMPOS_POST = 'id, partido_id, texto, creado_en, partidos(nombre, siglas, color, logo)';

async function cargarPosts(antes) {
  let consulta = supabase.from('chirps').select(CAMPOS_POST).order('creado_en', { ascending: false }).limit(POR_PAGINA);
  if (antes) consulta = consulta.lt('creado_en', antes);
  const { data, error } = await consulta;
  if (error) throw error;
  return data;
}

async function cargarPost(id) {
  const { data } = await supabase.from('chirps').select(CAMPOS_POST).eq('id', id).maybeSingle();
  return data;
}
