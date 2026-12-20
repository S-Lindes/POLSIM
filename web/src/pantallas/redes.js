import { supabase } from '../supabase.js';
import { el, num, coronas, mostrarError, icono, iconos } from '../util.js';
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
// Sección «Chirper»: muro con los posts de todos los partidos, perfil de
// cada cuenta y, para el encargado de su partido, el botón «+» para publicar.
// =====================================================================
const HORA = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });

function cuando(fecha) {
  const segundos = (Date.now() - new Date(fecha).getTime()) / 1000;
  if (segundos < 60) return 'ahora';
  if (segundos < 3600) return `${Math.floor(segundos / 60)} min`;
  if (segundos < 86400) return `${Math.floor(segundos / 3600)} h`;
  return HORA.format(new Date(fecha));
}

const iconoMas = () => icono(['path', { d: 'M12 5v14M5 12h14' }]);
const iconoCerrar = () => icono(['path', { d: 'M6 6l12 12M18 6L6 18' }]);
const iconoCasa = () => icono(['path', { d: 'M3 11l9-7 9 7' }], ['path', { d: 'M5 9.5V20h14V9.5' }]);

let canalAbierto = null;
let numeroCanal = 0;

export async function contenidoChirper(personaje) {
  const [{ data: yo, error: e1 }, { data: cuentas, error: e2 }] = await Promise.all([
    personaje.partido_id ? supabase.rpc('chirper_mi_partido') : Promise.resolve({ data: null, error: null }),
    supabase.from('partidos').select('id, nombre, siglas, color, logo').order('nombre'),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  const miCuenta = yo ? cuentas.find((c) => c.id === yo.partido_id) : null;
  const puedoBorrar = (p) => yo && p.partido_id === yo.partido_id && (yo.soy_escritor || yo.soy_lider);

  // ------------------------------------------------------------ columna central
  const barra = el('header', { class: 'chirper-barra' });
  const perfil = el('div', { class: 'chirper-perfil', hidden: true });
  const lista = el('ol', { class: 'chirper-lista', 'aria-live': 'polite' });
  const vacio = el('p', { class: 'chirper-vacio', hidden: true });
  const mas = el('button', { type: 'button', class: 'boton boton-secundario chirper-mas', hidden: true }, 'Cargar más');
  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const columna = el('div', { class: 'chirper-columna' }, barra, perfil, aviso, lista, vacio, mas);

  let vista = { cuenta: null };   // null = el muro con todos los partidos
  const vistos = new Set();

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

    const irACuenta = () => abrirCuenta(p.partido_id);
    const borrar = puedoBorrar(p)
      ? botonDoble('Borrar', 'Pulsa otra vez', async () => {
        const { error } = await supabase.rpc('borrar_chirp', { p_id: p.id });
        if (error) { sonido.error(); return mostrarError(aviso, error.message); }
        quitar(p.id);
      }, 'boton-enlace chirp-borrar')
      : null;

    return el('li', { class: 'chirp', 'data-id': String(p.id), 'data-fecha': p.creado_en },
      el('button', { type: 'button', class: 'chirp-avatar', onclick: irACuenta, 'aria-label': `Ver la cuenta de ${p.partidos.nombre}` },
        logoPartido(p.partidos, { titulo: '' })),
      el('div', { class: 'chirp-cuerpo' },
        el('header', { class: 'chirp-cabecera' },
          el('button', { type: 'button', class: 'chirp-nombre', onclick: irACuenta }, p.partidos.nombre),
          el('span', { class: 'chirp-usuario' }, `@${p.partidos.siglas}`),
          el('span', { class: 'chirp-punto', 'aria-hidden': 'true' }, '·'),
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
      if (arriba) { nodo.classList.add('nuevo'); lista.prepend(nodo); } else lista.append(nodo);
    }
    vacio.hidden = vistos.size > 0;
  }

  function quitar(id) {
    lista.querySelector(`[data-id="${id}"]`)?.remove();
    vistos.delete(id);
    vacio.hidden = vistos.size > 0;
  }

  async function cargarVista() {
    vistos.clear();
    lista.replaceChildren();
    mostrarError(aviso, '');
    mas.hidden = true;
    vacio.hidden = true;
    try {
      const posts = await cargarPosts({ partido: vista.cuenta?.id });
      anadir(posts);
      mas.hidden = posts.length < POR_PAGINA;
    } catch (err) {
      mostrarError(aviso, err.message);
    }
  }

  mas.addEventListener('click', async () => {
    mas.disabled = true;
    try {
      const siguientes = await cargarPosts({ partido: vista.cuenta?.id, antes: lista.lastElementChild?.dataset.fecha });
      anadir(siguientes);
      mas.hidden = siguientes.length < POR_PAGINA;
    } catch (err) {
      mostrarError(aviso, err.message);
    }
    mas.disabled = false;
  });

  // ------------------------------------------------------------ muro y cuentas
  function abrirMuro() {
    vista = { cuenta: null };
    barra.replaceChildren(el('h2', { class: 'chirper-titulo' }, 'Inicio'),
      el('span', { class: 'chirper-subtitulo' }, 'Lo último de todas las cuentas'));
    perfil.hidden = true;
    vacio.textContent = 'Todavía no ha publicado nadie.';
    marcarCuenta();
    cargarVista();
  }

  async function abrirCuenta(id) {
    sonido.pagina?.();
    const [{ data: c, error }, { count }] = await Promise.all([
      supabase.from('partidos').select('id, nombre, siglas, color, logo, ciudades(nombre)').eq('id', id).single(),
      supabase.from('chirps').select('id', { count: 'exact', head: true }).eq('partido_id', id),
    ]);
    if (error) return mostrarError(aviso, error.message);
    vista = { cuenta: c };
    barra.replaceChildren(
      el('button', { type: 'button', class: 'chirper-atras', onclick: abrirMuro, 'aria-label': 'Volver al inicio' }, iconos.atras()),
      el('div', {},
        el('h2', { class: 'chirper-titulo' }, c.nombre),
        el('span', { class: 'chirper-subtitulo' }, `${num(count ?? 0)} ${count === 1 ? 'post' : 'posts'}`)));
    perfil.replaceChildren(
      el('div', { class: 'chirper-portada', style: `background:${c.color}` }),
      el('div', { class: 'chirper-perfil-cuerpo' },
        el('div', { class: 'chirper-perfil-logo' }, logoPartido(c, { titulo: `Logo de ${c.siglas}` })),
        el('h3', { class: 'chirper-perfil-nombre' }, c.nombre),
        el('p', { class: 'chirp-usuario' }, `@${c.siglas}`),
        c.ciudades ? el('p', { class: 'chirper-perfil-datos' }, `Sede en ${c.ciudades.nombre}`) : null,
        miCuenta?.id === c.id && yo.soy_escritor
          ? el('p', { class: 'chirper-perfil-tuya' }, 'Es la cuenta de tu partido y la llevas tú.')
          : null));
    perfil.hidden = false;
    vacio.textContent = `${c.siglas} todavía no ha publicado nada.`;
    marcarCuenta();
    window.scrollTo({ top: 0, behavior: 'auto' });
    cargarVista();
  }

  const botonesCuentas = cuentas.map((c) => el('li', {},
    el('button', { type: 'button', class: 'chirper-cuenta', 'data-id': String(c.id), onclick: () => abrirCuenta(c.id) },
      el('span', { class: 'chirper-cuenta-logo' }, logoPartido(c, { titulo: '' })),
      el('span', { class: 'chirper-cuenta-texto' }, el('strong', {}, c.nombre), el('span', {}, `@${c.siglas}`)))));

  function marcarCuenta() {
    for (const li of botonesCuentas) {
      const b = li.firstChild;
      const si = vista.cuenta && b.dataset.id === String(vista.cuenta.id);
      b.classList.toggle('activa', !!si);
      if (si) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    inicio.classList.toggle('activa', !vista.cuenta);
  }

  const inicio = el('button', { type: 'button', class: 'chirper-inicio', onclick: abrirMuro }, iconoCasa(), 'Inicio');
  const lado = el('aside', { class: 'chirper-lado' },
    el('div', { class: 'chirper-marca' },
      el('span', { class: 'chirper-logo-marca' }, 'Chirper'),
      el('span', { class: 'nota' }, 'La red social de los partidos de Astoria.')),
    inicio,
    el('section', { class: 'chirper-cuentas' },
      el('h3', { class: 'subtitulo' }, 'Cuentas'),
      cuentas.length
        ? el('ul', {}, botonesCuentas)
        : el('p', { class: 'nota' }, 'Todavía no hay partidos.')));

  // ------------------------------------------------------------ publicar (botón «+»)
  let botonMas = null;
  let ventana = null;
  if (yo?.soy_escritor && miCuenta) {
    const campo = el('textarea', {
      class: 'chirper-campo', rows: '6', maxlength: String(MAXIMO_CHIRP), id: 'chirp-nuevo',
      placeholder: '¿Qué está pasando?', 'aria-label': 'Texto del post',
    });
    const contador = el('span', { class: 'chirper-contador' });
    const publicar = el('button', { type: 'submit', class: 'boton' }, 'Publicar');
    const avisoVentana = el('p', { class: 'error', role: 'alert', hidden: true });
    const pintarContador = () => {
      contador.textContent = `${num(campo.value.length)} / ${num(MAXIMO_CHIRP)}`;
      contador.classList.toggle('casi', campo.value.length > MAXIMO_CHIRP * 0.9);
      publicar.disabled = !campo.value.trim();
    };
    campo.addEventListener('input', pintarContador);
    pintarContador();

    ventana = el('dialog', { class: 'chirper-ventana', 'aria-labelledby': 'chirper-ventana-titulo' },
      el('form', {
        method: 'dialog',
        onsubmit: async (e) => {
          e.preventDefault();
          mostrarError(avisoVentana, '');
          publicar.disabled = true;
          const { data: id, error } = await supabase.rpc('publicar_chirp', { p_texto: campo.value });
          if (error) { sonido.error(); pintarContador(); return mostrarError(avisoVentana, error.message); }
          sonido.exito();
          campo.value = '';
          pintarContador();
          ventana.close();
          const nuevo = await cargarPost(id);
          if (nuevo && (!vista.cuenta || vista.cuenta.id === nuevo.partido_id)) anadir([nuevo], { arriba: true });
        },
      },
      el('header', { class: 'chirper-ventana-cabecera' },
        el('h2', { id: 'chirper-ventana-titulo' }, 'Nuevo post'),
        el('button', { type: 'button', class: 'chirper-cerrar', 'aria-label': 'Cerrar', onclick: () => ventana.close() }, iconoCerrar())),
      el('div', { class: 'chirper-ventana-cuerpo' },
        el('div', { class: 'chirp-avatar' }, logoPartido(miCuenta, { titulo: '' })),
        el('div', {},
          el('p', { class: 'chirper-ventana-cuenta' }, el('strong', {}, miCuenta.nombre), ' ', el('span', { class: 'chirp-usuario' }, `@${miCuenta.siglas}`)),
          campo)),
      avisoVentana,
      el('footer', { class: 'chirper-acciones' }, contador, publicar)));
    ventana.addEventListener('click', (e) => { if (e.target === ventana) ventana.close(); });

    botonMas = el('button', {
      type: 'button', class: 'chirper-mas-boton', 'aria-label': `Escribir un post en la cuenta de ${miCuenta.siglas}`,
      title: 'Escribir un post',
      onclick: () => { ventana.showModal(); campo.focus(); },
    }, iconoMas());
  }

  // ------------------------------------------------------------ en directo
  if (canalAbierto) supabase.removeChannel(canalAbierto);
  const canal = supabase
    .channel(`chirper-${++numeroCanal}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chirps' }, async (cambio) => {
      if (vista.cuenta && vista.cuenta.id !== cambio.new.partido_id) return;
      const nuevo = await cargarPost(cambio.new.id);
      if (nuevo) anadir([nuevo], { arriba: true });
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chirps' }, (cambio) => quitar(cambio.old.id))
    .subscribe();
  canalAbierto = canal;

  const nodo = el('div', { class: 'chirper' },
    el('div', { class: 'chirper-app' }, columna, lado),
    botonMas,
    ventana);

  // Al salir de la sección se cierra la conexión en directo
  let estuvo = false;
  const vigilante = setInterval(() => {
    if (nodo.isConnected) { estuvo = true; return; }
    if (!estuvo) return;
    clearInterval(vigilante);
    if (canalAbierto === canal) canalAbierto = null;
    supabase.removeChannel(canal);
  }, 3000);

  abrirMuro();
  return nodo;
}

const CAMPOS_POST = 'id, partido_id, texto, creado_en, partidos(nombre, siglas, color, logo)';

async function cargarPosts({ partido, antes } = {}) {
  let consulta = supabase.from('chirps').select(CAMPOS_POST).order('creado_en', { ascending: false }).limit(POR_PAGINA);
  if (partido) consulta = consulta.eq('partido_id', partido);
  if (antes) consulta = consulta.lt('creado_en', antes);
  const { data, error } = await consulta;
  if (error) throw error;
  return data;
}

async function cargarPost(id) {
  const { data } = await supabase.from('chirps').select(CAMPOS_POST).eq('id', id).maybeSingle();
  return data;
}
