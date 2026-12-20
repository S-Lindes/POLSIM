import { supabase } from '../supabase.js';
import { el, num, mostrarError, icono, iconos } from '../util.js';
import { sonido } from '../sonido.js';
import { logoPartido } from '../logo-partido.js';
import { retrato } from '../tarjeta-dni.js';
import { botonDoble } from './redes.js';

/**
 * Chirper (docs/DISENO.md §7.4): la red social del juego. No tiene efecto en el juego.
 *  · Cuentas: la del partido (la crea el líder; escribe el encargado que elige) y la personal
 *    de cada personaje (su foto es la del DNI). Se elige @usuario, nombre y biografía.
 *  · Muro con todo, «Siguiendo» (solo las cuentas que sigues), perfil de cada cuenta y
 *    páginas de etiquetas (#algo). Las menciones (@usuario) llevan a la cuenta.
 *  · Para publicar se pulsa el «+»; quien lleva la cuenta del partido elige si publica
 *    como partido o como persona.
 * El servidor comprueba todo (quién puede escribir, crear o editar cada cuenta).
 */

const MAXIMO_CHIRP = 10000;
const MAXIMO_BIO = 160;
const LARGO_RECORTE = 600;   // a partir de aquí, el post se recorta con «Leer más»
const POR_PAGINA = 30;
const HORA = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
const TROZOS = /(@[A-Za-z0-9_]{3,15}|#[\p{L}\p{N}_]{1,50})/gu;
const USUARIO_VALIDO = /^[A-Za-z0-9_]{3,15}$/;

const iconoMas = () => icono(['path', { d: 'M12 5v14M5 12h14' }]);
const iconoCerrar = () => icono(['path', { d: 'M6 6l12 12M18 6L6 18' }]);
const iconoCasa = () => icono(['path', { d: 'M3 11l9-7 9 7' }], ['path', { d: 'M5 9.5V20h14V9.5' }]);
const iconoSiguiendo = () => icono(['circle', { cx: '9', cy: '8', r: '3.5' }], ['path', { d: 'M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6' }], ['path', { d: 'M16 11l2 2 4-4' }]);
const iconoRecargar = () => icono(['path', { d: 'M20 12a8 8 0 1 1-2.3-5.6' }], ['path', { d: 'M20 4v5h-5' }]);
const iconoCandado = () => icono(['rect', { x: '5', y: '11', width: '14', height: '10', rx: '1.5' }], ['path', { d: 'M8 11V8a4 4 0 0 1 8 0v3' }]);
const iconoChirper = () => icono(['path', { d: 'M4 5h16v11H9l-5 4z' }]);
const iconoPersona = () => icono(['circle', { cx: '12', cy: '8', r: '4' }], ['path', { d: 'M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7' }]);

function cuando(fecha) {
  const segundos = (Date.now() - new Date(fecha).getTime()) / 1000;
  if (segundos < 60) return 'ahora';
  if (segundos < 3600) return `${Math.floor(segundos / 60)} min`;
  if (segundos < 86400) return `${Math.floor(segundos / 3600)} h`;
  return HORA.format(new Date(fecha));
}

/**
 * Foto de una cuenta, siempre redonda y llena: el logo del partido (sea de la forma que sea,
 * se dibuja como círculo sobre su color, así no quedan esquinas vacías) o la foto del DNI.
 */
function avatar(c, clase = 'chirp-avatar') {
  if (c.tipo === 'partido') {
    return el('span', { class: `${clase} foto-partido`, style: `background:${c.color}`, 'aria-hidden': 'true' },
      logoPartido({ color: c.color, logo: { ...c.logo, forma: 'circulo' }, siglas: c.siglas }, { titulo: '' }));
  }
  return el('span', { class: `${clase} foto-personal`, 'aria-hidden': 'true' }, retrato(c.genero));
}

/** Si al entrar en Chirper hay que abrir directamente la ventana de crear cuenta. */
let crearAlEntrar = null;

// =====================================================================
// Tarjeta de «Actos de campaña»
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

  const sinCuenta = !c.cuenta_id;
  let boton;
  if (sinCuenta && c.soy_lider) {
    boton = el('button', { type: 'button', class: 'boton', onclick: () => { crearAlEntrar = 'partido'; alIrAChirper(); } }, 'Crear la cuenta del partido');
  } else {
    boton = el('button', { type: 'button', class: 'boton', onclick: alIrAChirper }, 'Abrir Chirper');
  }

  return el('section', { class: 'tarjeta tarjeta-chirper' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Chirper'),
      sinCuenta
        ? el('span', { class: 'etiqueta-tipo' }, 'Sin cuenta')
        : el('span', { class: 'tictac-seguidores' }, el('strong', {}, `@${c.usuario}`))),
    el('p', { class: 'nota' }, sinCuenta
      ? (c.soy_lider
        ? 'El partido todavía no tiene cuenta en Chirper. Créala eligiendo su @usuario, su nombre y su biografía.'
        : 'El partido todavía no tiene cuenta en Chirper. La crea el líder.')
      : `${num(c.posts)} ${c.posts === 1 ? 'post' : 'posts'} · ${num(c.seguidores)} ${c.seguidores === 1 ? 'seguidor' : 'seguidores'}. Lo que publica lo leen todos los jugadores.`),
    encargado,
    aviso,
    boton);
}

// =====================================================================
// Sección «Chirper»
// =====================================================================
let canalAbierto = null;
let numeroCanal = 0;

export async function contenidoChirper() {
  const [{ data: yo, error: e1 }, { data: listaCuentas, error: e2 }] = await Promise.all([
    supabase.rpc('chirper_yo'),
    supabase.rpc('cuentas_chirper_lista'),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  if (!yo) {
    return el('section', { class: 'tarjeta' }, el('h2', {}, 'Chirper'), el('p', { class: 'nota' }, 'Necesitas un personaje para entrar en Chirper.'));
  }

  // ------------------------------------------------------------ cuentas en memoria
  const cuentas = new Map();
  const porUsuario = new Map();
  const sigo = new Set(yo.sigo);
  function guardarCuentas(lista) {
    cuentas.clear();
    porUsuario.clear();
    for (const c of lista) { cuentas.set(c.id, c); porUsuario.set(c.usuario.toLowerCase(), c); }
  }
  guardarCuentas(listaCuentas);
  async function recargarCuentas() {
    const { data, error } = await supabase.rpc('cuentas_chirper_lista');
    if (!error) guardarCuentas(data);
  }
  const misCuentas = () => [...cuentas.values()].filter((c) => c.puedo_escribir)
    .sort((a, b) => (a.tipo === 'personal' ? -1 : 1) - (b.tipo === 'personal' ? -1 : 1));

  // ------------------------------------------------------------ columna central
  const barra = el('header', { class: 'chirper-barra' });
  const pestanas = el('div', { class: 'chirper-pestanas', role: 'tablist', hidden: true });
  const perfil = el('div', { class: 'chirper-perfil', hidden: true });
  const lista = el('ol', { class: 'chirper-lista', 'aria-live': 'polite' });
  const vacio = el('div', { class: 'chirper-vacio', hidden: true });
  const mas = el('button', { type: 'button', class: 'boton boton-secundario chirper-mas', hidden: true }, 'Cargar más');
  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const columna = el('div', { class: 'chirper-columna' }, barra, pestanas, perfil, aviso, lista, vacio, mas);

  let vista = { tipo: 'inicio' };
  const vistos = new Set();

  /** Texto del post con las @menciones y #etiquetas como enlaces. */
  function textoConEnlaces(texto) {
    const partes = [];
    let ultimo = 0;
    for (const m of texto.matchAll(TROZOS)) {
      if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
      const trozo = m[0];
      if (trozo[0] === '@') {
        const c = porUsuario.get(trozo.slice(1).toLowerCase());
        partes.push(c
          ? el('button', { type: 'button', class: 'chirp-enlace', onclick: () => abrirCuenta(c.id) }, trozo)
          : trozo);
      } else {
        const etiqueta = trozo.slice(1).toLowerCase();
        partes.push(el('button', { type: 'button', class: 'chirp-enlace', onclick: () => abrirEtiqueta(etiqueta) }, trozo));
      }
      ultimo = m.index + trozo.length;
    }
    if (ultimo < texto.length) partes.push(texto.slice(ultimo));
    return partes;
  }

  function post(p) {
    const c = cuentas.get(p.cuenta_id);
    if (!c) return null;
    const texto = el('p', { class: 'chirp-texto' });
    const largo = p.texto.length > LARGO_RECORTE;
    let abierto = !largo;
    const leer = largo ? el('button', { type: 'button', class: 'boton-enlace chirp-leer' }) : null;
    const pintarTexto = () => {
      texto.replaceChildren(...textoConEnlaces(abierto ? p.texto : `${p.texto.slice(0, LARGO_RECORTE).trimEnd()}…`));
      if (leer) leer.textContent = abierto ? 'Leer menos' : 'Leer más';
    };
    leer?.addEventListener('click', () => { abierto = !abierto; pintarTexto(); });
    pintarTexto();

    const irACuenta = () => abrirCuenta(c.id);
    const borrar = c.puedo_escribir || c.puedo_editar
      ? botonDoble('Borrar', 'Pulsa otra vez', async () => {
        const { error } = await supabase.rpc('borrar_chirp', { p_id: p.id });
        if (error) { sonido.error(); return mostrarError(aviso, error.message); }
        quitar(p.id);
      }, 'boton-enlace chirp-borrar')
      : null;

    return el('li', { class: 'chirp', 'data-id': String(p.id), 'data-fecha': p.creado_en },
      el('button', { type: 'button', class: 'chirp-boton-avatar', onclick: irACuenta, 'aria-label': `Ver la cuenta @${c.usuario}` }, avatar(c)),
      el('div', { class: 'chirp-cuerpo' },
        el('header', { class: 'chirp-cabecera' },
          el('button', { type: 'button', class: 'chirp-nombre', onclick: irACuenta }, c.nombre),
          el('span', { class: 'chirp-usuario' }, `@${c.usuario}`),
          el('span', { class: 'chirp-punto', 'aria-hidden': 'true' }, '·'),
          el('time', { datetime: p.creado_en, title: HORA.format(new Date(p.creado_en)) }, cuando(p.creado_en)),
          borrar),
        texto,
        leer));
  }

  async function anadir(posts, { arriba = false } = {}) {
    if (posts.some((p) => !cuentas.has(p.cuenta_id))) await recargarCuentas();
    for (const p of posts) {
      if (vistos.has(p.id)) continue;
      const nodo = post(p);
      if (!nodo) continue;
      vistos.add(p.id);
      if (arriba) { nodo.classList.add('nuevo'); lista.prepend(nodo); } else lista.append(nodo);
    }
    vacio.hidden = vistos.size > 0;
  }

  function quitar(id) {
    lista.querySelector(`[data-id="${id}"]`)?.remove();
    vistos.delete(id);
    vacio.hidden = vistos.size > 0;
  }

  /** ¿El post encaja en lo que se está viendo? (para los que llegan en directo) */
  function encaja(p) {
    if (vista.tipo === 'inicio') return true;
    if (vista.tipo === 'siguiendo') return sigo.has(p.cuenta_id);
    if (vista.tipo === 'cuenta') return vista.cuenta === p.cuenta_id;
    if (vista.tipo === 'etiqueta') return [...p.texto.matchAll(TROZOS)].some((m) => m[0].toLowerCase() === `#${vista.etiqueta}`);
    return false;
  }

  async function consulta(antes) {
    if (vista.tipo === 'siguiendo' && !sigo.size) return [];
    let q = vista.tipo === 'etiqueta'
      ? supabase.from('chirps').select('id, cuenta_id, texto, creado_en, etiquetas_chirp!inner(etiqueta)').eq('etiquetas_chirp.etiqueta', vista.etiqueta)
      : supabase.from('chirps').select('id, cuenta_id, texto, creado_en');
    if (vista.tipo === 'cuenta') q = q.eq('cuenta_id', vista.cuenta);
    if (vista.tipo === 'siguiendo') q = q.in('cuenta_id', [...sigo]);
    if (antes) q = q.lt('creado_en', antes);
    const { data, error } = await q.order('creado_en', { ascending: false }).limit(POR_PAGINA);
    if (error) throw error;
    return data;
  }

  async function cargarVista() {
    vistos.clear();
    lista.replaceChildren();
    mostrarError(aviso, '');
    mas.hidden = true;
    vacio.hidden = true;
    try {
      const posts = await consulta();
      await anadir(posts);
      mas.hidden = posts.length < POR_PAGINA;
    } catch (err) {
      mostrarError(aviso, err.message);
    }
  }

  mas.addEventListener('click', async () => {
    mas.disabled = true;
    try {
      const siguientes = await consulta(lista.lastElementChild?.dataset.fecha);
      await anadir(siguientes);
      mas.hidden = siguientes.length < POR_PAGINA;
    } catch (err) {
      mostrarError(aviso, err.message);
    }
    mas.disabled = false;
  });

  // ------------------------------------------------------------ vistas
  function pintarPestanas() {
    pestanas.hidden = !(vista.tipo === 'inicio' || vista.tipo === 'siguiendo');
    pestanas.replaceChildren(...[['inicio', 'Para ti'], ['siguiendo', 'Siguiendo']].map(([tipo, texto]) => el('button', {
      type: 'button', role: 'tab', class: `chirper-pestana${vista.tipo === tipo ? ' activa' : ''}`,
      'aria-selected': String(vista.tipo === tipo),
      onclick: () => (tipo === 'inicio' ? abrirInicio() : abrirSiguiendo()),
    }, texto)));
  }

  // Historial del «navegador» (atrás / adelante)
  const historial = [];
  let posicion = -1;
  let desdeHistorial = false;

  function cambiarVista(nueva) {
    vista = nueva;
    if (!desdeHistorial) {
      historial.splice(posicion + 1);
      historial.push(nueva);
      posicion = historial.length - 1;
    }
    pintarPestanas();
    pintarLado();
    pintarNavegador();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function abrirVista(v) {
    if (v.tipo === 'siguiendo') abrirSiguiendo();
    else if (v.tipo === 'etiqueta') abrirEtiqueta(v.etiqueta);
    else if (v.tipo === 'cuenta' && cuentas.has(v.cuenta)) abrirCuenta(v.cuenta);
    else abrirInicio();
  }

  function moverHistorial(paso) {
    const nueva = posicion + paso;
    if (nueva < 0 || nueva >= historial.length) return;
    posicion = nueva;
    desdeHistorial = true;
    try { abrirVista(historial[posicion]); } finally { desdeHistorial = false; }
  }

  function abrirInicio() {
    cambiarVista({ tipo: 'inicio' });
    barra.replaceChildren(el('div', {}, el('h2', { class: 'chirper-titulo' }, 'Inicio')));
    perfil.hidden = true;
    vacio.replaceChildren(el('p', {}, 'Todavía no ha publicado nadie.'));
    cargarVista();
  }

  function abrirSiguiendo() {
    cambiarVista({ tipo: 'siguiendo' });
    barra.replaceChildren(el('div', {}, el('h2', { class: 'chirper-titulo' }, 'Inicio')));
    perfil.hidden = true;
    if (!yo.tiene_personal) {
      vacio.replaceChildren(
        el('p', {}, el('strong', {}, 'Para seguir cuentas necesitas tu propia cuenta.'), el('br'), 'Créala y sigue a quien quieras: aquí verás solo sus posts.'),
        el('button', { type: 'button', class: 'boton chirper-vacio-boton', onclick: () => ventanaCuenta({ tipo: 'personal' }) }, 'Crear mi cuenta'));
    } else {
      vacio.replaceChildren(sigo.size
        ? el('p', {}, 'Las cuentas que sigues todavía no han publicado nada.')
        : el('p', {}, el('strong', {}, 'Todavía no sigues a ninguna cuenta.'), el('br'), 'Entra en una cuenta y pulsa «Seguir» para ver aquí sus posts.'));
    }
    cargarVista();
  }

  function abrirEtiqueta(etiqueta) {
    cambiarVista({ tipo: 'etiqueta', etiqueta });
    barra.replaceChildren(
      el('button', { type: 'button', class: 'chirper-atras', onclick: abrirInicio, 'aria-label': 'Volver al inicio' }, iconos.atras()),
      el('div', {}, el('h2', { class: 'chirper-titulo' }, `#${etiqueta}`), el('span', { class: 'chirper-subtitulo' }, 'Posts con esta etiqueta')));
    perfil.hidden = true;
    vacio.replaceChildren(el('p', {}, `Nadie ha usado #${etiqueta} todavía.`));
    cargarVista();
  }

  function abrirCuenta(id) {
    const c = cuentas.get(id);
    if (!c) return;
    sonido.pagina();
    cambiarVista({ tipo: 'cuenta', cuenta: id });
    pintarPerfil(c);
    vacio.replaceChildren(el('p', {}, `@${c.usuario} todavía no ha publicado nada.`));
    cargarVista();
  }

  function pintarPerfil(c) {
    barra.replaceChildren(
      el('button', { type: 'button', class: 'chirper-atras', onclick: abrirInicio, 'aria-label': 'Volver al inicio' }, iconos.atras()),
      el('div', {},
        el('h2', { class: 'chirper-titulo' }, c.nombre),
        el('span', { class: 'chirper-subtitulo' }, `${num(c.posts)} ${c.posts === 1 ? 'post' : 'posts'}`)));

    const propia = c.puedo_editar || c.puedo_escribir;
    let accion = null;
    if (c.puedo_editar) {
      accion = el('button', { type: 'button', class: 'boton boton-secundario', onclick: () => ventanaCuenta({ editar: c }) }, 'Editar perfil');
    } else if (!propia) {
      const siguiendo = sigo.has(c.id);
      accion = el('button', {
        type: 'button', class: siguiendo ? 'boton boton-secundario chirper-seguir siguiendo' : 'boton chirper-seguir',
        onclick: async (e) => {
          if (!yo.tiene_personal) {
            return ventanaCuenta({ tipo: 'personal', motivo: `Para seguir a @${c.usuario} necesitas tu propia cuenta de Chirper.` });
          }
          e.currentTarget.disabled = true;
          const { error } = await supabase.rpc('seguir_cuenta', { p_cuenta: c.id, p_seguir: !siguiendo });
          if (error) { sonido.error(); e.currentTarget.disabled = false; return mostrarError(aviso, error.message); }
          sonido.click();
          if (siguiendo) { sigo.delete(c.id); c.seguidores -= 1; c.sigo = false; } else { sigo.add(c.id); c.seguidores += 1; c.sigo = true; }
          pintarPerfil(c);
        },
      }, siguiendo ? 'Siguiendo' : 'Seguir');
    }

    perfil.replaceChildren(
      el('div', { class: `chirper-portada${c.tipo === 'personal' ? ' portada-personal' : ''}`, style: c.tipo === 'partido' ? `background:${c.color}` : null }),
      el('div', { class: 'chirper-perfil-cuerpo' },
        el('div', { class: 'chirper-perfil-fila' }, avatar(c, 'chirper-perfil-foto'), accion),
        el('h3', { class: 'chirper-perfil-nombre' }, c.nombre,
          el('span', { class: 'chirper-tipo' }, c.tipo === 'partido' ? `Partido · ${c.siglas}` : 'Personal')),
        el('p', { class: 'chirp-usuario' }, `@${c.usuario}`),
        c.biografia ? el('p', { class: 'chirper-bio' }, ...textoConEnlaces(c.biografia)) : null,
        el('p', { class: 'chirper-perfil-datos' },
          el('span', {}, el('strong', {}, num(c.seguidores)), c.seguidores === 1 ? ' seguidor' : ' seguidores'),
          c.siguiendo != null ? el('span', {}, el('strong', {}, num(c.siguiendo)), ' siguiendo') : null),
        c.puedo_escribir && c.tipo === 'partido'
          ? el('p', { class: 'chirper-perfil-tuya' }, 'Es la cuenta de tu partido y la llevas tú.')
          : null));
    perfil.hidden = false;
  }

  // ------------------------------------------------------------ lateral
  const lado = el('aside', { class: 'chirper-lado' });
  const tendencias = el('section', { class: 'chirper-caja' });

  async function pintarTendencias() {
    const { data } = await supabase.rpc('tendencias_chirper');
    tendencias.replaceChildren(el('h3', { class: 'subtitulo' }, 'Etiquetas del momento'),
      data?.length
        ? el('ul', {}, data.map((t) => el('li', {}, el('button', { type: 'button', class: 'chirper-tendencia', onclick: () => abrirEtiqueta(t.etiqueta) },
          el('strong', {}, `#${t.etiqueta}`), el('span', {}, `${num(t.posts)} ${t.posts === 1 ? 'post' : 'posts'}`)))))
        : el('p', { class: 'nota' }, 'Escribe #algo en un post para crear una etiqueta.'));
  }

  function pintarLado() {
    const opcion = (activa, onclick, dibujo, texto) => el('button', { type: 'button', class: `chirper-nav${activa ? ' activa' : ''}`, onclick }, dibujo, texto);
    const mias = misCuentas();
    const puedoCrear = !yo.tiene_personal || yo.puede_crear_partido;
    const otras = [...cuentas.values()].filter((c) => !c.puedo_escribir);

    lado.replaceChildren(...[
      el('div', { class: 'chirper-marca' },
        el('span', { class: 'chirper-logo-marca' }, 'Chirper'),
        el('span', { class: 'nota' }, 'La red social de Astoria.')),
      el('nav', { class: 'chirper-navegacion', 'aria-label': 'Chirper' },
        opcion(vista.tipo === 'inicio', abrirInicio, iconoCasa(), 'Inicio'),
        opcion(vista.tipo === 'siguiendo', abrirSiguiendo, iconoSiguiendo(), 'Siguiendo'),
        ...mias.map((c) => opcion(vista.tipo === 'cuenta' && vista.cuenta === c.id, () => abrirCuenta(c.id),
          c.tipo === 'personal' ? iconoPersona() : avatar(c, 'chirper-nav-logo'),
          c.tipo === 'personal' ? 'Tu perfil' : `@${c.usuario}`))),
      puedoCrear
        ? el('button', { type: 'button', class: 'boton boton-secundario chirper-crear', onclick: () => ventanaCuenta({}) }, 'Crear una cuenta')
        : null,
      tendencias,
      el('section', { class: 'chirper-caja' },
        el('h3', { class: 'subtitulo' }, 'Cuentas'),
        otras.length
          ? el('ul', {}, otras.map((c) => el('li', {},
            el('button', { type: 'button', class: `chirper-cuenta${vista.tipo === 'cuenta' && vista.cuenta === c.id ? ' activa' : ''}`, onclick: () => abrirCuenta(c.id) },
              avatar(c, 'chirper-cuenta-logo'),
              el('span', { class: 'chirper-cuenta-texto' }, el('strong', {}, c.nombre), el('span', {}, `@${c.usuario}`)),
              sigo.has(c.id) ? el('span', { class: 'chirper-sigues' }, 'Sigues') : null))))
          : el('p', { class: 'nota' }, 'Todavía no hay más cuentas.')),
    ].filter(Boolean));
  }

  // ------------------------------------------------------------ ventana: crear o editar cuenta
  const ventana = el('dialog', { class: 'chirper-ventana' });
  ventana.addEventListener('click', (e) => { if (e.target === ventana) ventana.close(); });

  function cabeceraVentana(titulo) {
    return el('header', { class: 'chirper-ventana-cabecera' },
      el('h2', {}, titulo),
      el('button', { type: 'button', class: 'chirper-cerrar', 'aria-label': 'Cerrar', onclick: () => ventana.close() }, iconoCerrar()));
  }

  function ventanaCuenta({ editar = null, tipo = null, motivo = null }) {
    const opciones = [];
    if (!editar) {
      if (!yo.tiene_personal) opciones.push('personal');
      if (yo.puede_crear_partido) opciones.push('partido');
    }
    let elegido = editar ? editar.tipo : (tipo && opciones.includes(tipo) ? tipo : opciones[0]);
    if (!elegido) return;

    const datosDe = (t) => (t === 'partido'
      ? { tipo: 'partido', color: yo.partido.color, logo: yo.partido.logo, siglas: yo.partido.siglas }
      : { tipo: 'personal', genero: yo.genero });
    const fotoCaja = el('div', { class: 'chirper-ventana-foto' });
    const pintarFoto = () => fotoCaja.replaceChildren(avatar(editar ?? datosDe(elegido), 'chirper-perfil-foto'));

    const usuario = el('input', { id: 'cuenta-usuario', maxlength: '15', autocomplete: 'off', spellcheck: 'false', required: true, value: editar?.usuario ?? '' });
    const nombre = el('input', { id: 'cuenta-nombre', maxlength: '50', required: true, value: editar?.nombre ?? '' });
    const bio = el('textarea', { id: 'cuenta-bio', rows: '3', maxlength: String(MAXIMO_BIO) });
    bio.value = editar?.biografia ?? '';
    const contadorBio = el('span', { class: 'chirper-contador' });
    const pintarBio = () => { contadorBio.textContent = `${bio.value.length} / ${MAXIMO_BIO}`; };
    const sugerenciasBio = autocompletado(bio, pintarBio);
    const pistaUsuario = el('span', { class: 'chirper-pista' }, 'De 3 a 15 letras sin tildes, números o _. No se puede repetir.');
    usuario.addEventListener('input', () => {
      usuario.value = usuario.value.replace(/[^A-Za-z0-9_]/g, '');
      const ocupado = porUsuario.get(usuario.value.toLowerCase());
      pistaUsuario.textContent = ocupado && ocupado.id !== editar?.id
        ? `@${usuario.value} ya lo usa otra cuenta.`
        : 'De 3 a 15 letras sin tildes, números o _. No se puede repetir.';
      pistaUsuario.classList.toggle('mal', !!(ocupado && ocupado.id !== editar?.id));
    });

    const rellenarPorDefecto = () => {
      if (editar) return;
      if (elegido === 'partido') { nombre.value = yo.partido.nombre.slice(0, 50); usuario.value = yo.partido.siglas.replace(/[^A-Za-z0-9_]/g, '').slice(0, 15); }
      else { nombre.value = yo.nombre.slice(0, 50); usuario.value = ''; }
    };

    const selectorTipo = opciones.length > 1
      ? el('div', { class: 'chirper-tipos', role: 'radiogroup', 'aria-label': 'Tipo de cuenta' }, opciones.map((t) => {
        const b = el('button', {
          type: 'button', role: 'radio', class: 'chirper-tipo-opcion', 'aria-checked': String(t === elegido),
          onclick: () => {
            elegido = t;
            for (const o of selectorTipo.children) o.setAttribute('aria-checked', String(o === b));
            pintarFoto();
            rellenarPorDefecto();
          },
        }, el('strong', {}, t === 'personal' ? 'Cuenta personal' : 'Cuenta del partido'),
        el('span', {}, t === 'personal' ? 'Tuya. Tu foto es la del DNI.' : `De ${yo.partido.siglas}, que lideras. Su foto es el logo.`));
        return b;
      }))
      : el('p', { class: 'chirper-tipo-unico' }, elegido === 'personal'
        ? 'Cuenta personal. Tu foto es la del DNI.'
        : `Cuenta del partido ${yo.partido.siglas}. Su foto es el logo del partido.`);

    const avisoVentana = el('p', { class: 'error', role: 'alert', hidden: true });
    const guardar = el('button', { type: 'submit', class: 'boton' }, editar ? 'Guardar' : 'Crear la cuenta');
    const formulario = el('form', {
      class: 'chirper-formulario',
      onsubmit: async (e) => {
        e.preventDefault();
        mostrarError(avisoVentana, '');
        if (!USUARIO_VALIDO.test(usuario.value)) return mostrarError(avisoVentana, 'El @usuario tiene que tener de 3 a 15 letras sin tildes, números o _.');
        guardar.disabled = true;
        const { data: id, error } = editar
          ? await supabase.rpc('editar_cuenta_chirper', { p_cuenta: editar.id, p_usuario: usuario.value, p_nombre: nombre.value, p_biografia: bio.value })
          : await supabase.rpc('crear_cuenta_chirper', { p_tipo: elegido, p_usuario: usuario.value, p_nombre: nombre.value, p_biografia: bio.value });
        guardar.disabled = false;
        if (error) { sonido.error(); return mostrarError(avisoVentana, error.message); }
        sonido.exito();
        ventana.close();
        if (!editar) {
          if (elegido === 'personal') yo.tiene_personal = true; else yo.puede_crear_partido = false;
        }
        await recargarCuentas();
        pintarMas();
        abrirCuenta(editar ? editar.id : id);
      },
    },
    cabeceraVentana(editar ? 'Editar perfil' : 'Crear una cuenta en Chirper'),
    motivo ? el('p', { class: 'chirper-motivo' }, motivo) : null,
    selectorTipo,
    fotoCaja,
    el('label', { class: 'chirper-campo-etiqueta', for: 'cuenta-usuario' }, 'Usuario'),
    el('div', { class: 'chirper-arroba' }, el('span', { 'aria-hidden': 'true' }, '@'), usuario),
    pistaUsuario,
    el('label', { class: 'chirper-campo-etiqueta', for: 'cuenta-nombre' }, 'Nombre'),
    nombre,
    el('label', { class: 'chirper-campo-etiqueta', for: 'cuenta-bio' }, 'Biografía'),
    el('div', { class: 'chirper-escribir' }, bio, sugerenciasBio),
    el('span', { class: 'chirper-pista' }, 'Puedes mencionar cuentas con @ (por ejemplo, «Miembro de @partido») y usar #etiquetas.'),
    el('div', { class: 'chirper-acciones' }, contadorBio),
    avisoVentana,
    el('footer', { class: 'chirper-acciones' }, guardar));

    rellenarPorDefecto();
    pintarFoto();
    pintarBio();
    ventana.replaceChildren(formulario);
    ventana.showModal();
    (editar ? nombre : usuario).focus();
  }

  // ------------------------------------------------------------ autocompletar @cuentas y #etiquetas
  let peticion = 0;
  function autocompletado(campo, alCambiar = () => {}) {
    const sugerencias = el('ul', { class: 'chirper-sugerencias', role: 'listbox', hidden: true });
    async function sugerir() {
      const antes = campo.value.slice(0, campo.selectionStart);
      const m = antes.match(/(^|[\s(])([@#])([\p{L}\p{N}_]{0,50})$/u);
      if (!m) { sugerencias.hidden = true; return; }
      const [, , signo, trozo] = m;
      const buscado = trozo.toLowerCase();
      let opciones;
      if (signo === '@') {
        opciones = [...cuentas.values()]
          .filter((c) => c.usuario.toLowerCase().startsWith(buscado) || c.nombre.toLowerCase().includes(buscado))
          .slice(0, 6)
          .map((c) => ({ texto: `@${c.usuario}`, nodo: [avatar(c, 'chirper-sugerencia-foto'), el('strong', {}, c.nombre), el('span', {}, `@${c.usuario}`)] }));
      } else {
        const yaPedido = ++peticion;
        let q = supabase.from('etiquetas_chirp').select('etiqueta').limit(60);
        if (buscado) q = q.like('etiqueta', `${buscado.replace(/[%_\\]/g, '\\$&')}%`);
        const { data } = await q;
        if (yaPedido !== peticion) return;
        const contadas = new Map();
        for (const { etiqueta } of data ?? []) contadas.set(etiqueta, (contadas.get(etiqueta) ?? 0) + 1);
        opciones = [...contadas].sort((a, b) => b[1] - a[1]).slice(0, 6)
          .map(([etiqueta, n]) => ({ texto: `#${etiqueta}`, nodo: [el('strong', {}, `#${etiqueta}`), el('span', {}, `${n} ${n === 1 ? 'post' : 'posts'}`)] }));
        if (buscado && !contadas.has(buscado)) opciones.push({ texto: `#${buscado}`, nodo: [el('strong', {}, `#${buscado}`), el('span', {}, 'Etiqueta nueva')] });
      }
      if (!opciones.length) { sugerencias.hidden = true; return; }
      sugerencias.replaceChildren(...opciones.map((o, i) => el('li', {},
        el('button', {
          type: 'button', role: 'option', class: `chirper-sugerencia${i === 0 ? ' elegida' : ''}`,
          onmousedown: (e) => e.preventDefault(),
          onclick: () => completar(o.texto, signo.length + trozo.length),
        }, ...o.nodo))));
      sugerencias.hidden = false;
    }
    function completar(texto, largo) {
      const inicio = campo.selectionStart - largo;
      campo.setRangeText(`${texto} `, inicio, campo.selectionStart, 'end');
      sugerencias.hidden = true;
      campo.focus();
      alCambiar();
    }
    campo.addEventListener('input', () => { alCambiar(); sugerir(); });
    campo.addEventListener('click', sugerir);
    campo.addEventListener('keydown', (e) => {
      if (sugerencias.hidden) return;
      const botones = [...sugerencias.querySelectorAll('button')];
      const i = botones.findIndex((b) => b.classList.contains('elegida'));
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const j = (i + (e.key === 'ArrowDown' ? 1 : -1) + botones.length) % botones.length;
        botones.forEach((b, k) => b.classList.toggle('elegida', k === j));
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        botones[Math.max(0, i)]?.click();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        sugerencias.hidden = true;
      }
    });
    campo.addEventListener('blur', () => { sugerencias.hidden = true; });
    return sugerencias;
  }

  // ------------------------------------------------------------ ventana: publicar
  function ventanaPublicar() {
    const mias = misCuentas();
    if (!mias.length) return ventanaCuenta({});
    let cuenta = mias[0];

    const campo = el('textarea', {
      class: 'chirper-campo', rows: '6', maxlength: String(MAXIMO_CHIRP), id: 'chirp-nuevo',
      placeholder: '¿Qué está pasando?', 'aria-label': 'Texto del post', autocomplete: 'off',
    });
    const contador = el('span', { class: 'chirper-contador' });
    const publicar = el('button', { type: 'submit', class: 'boton' }, 'Publicar');
    const avisoVentana = el('p', { class: 'error', role: 'alert', hidden: true });
    const pintarContador = () => {
      contador.textContent = `${num(campo.value.length)} / ${num(MAXIMO_CHIRP)}`;
      contador.classList.toggle('casi', campo.value.length > MAXIMO_CHIRP * 0.9);
      publicar.disabled = !campo.value.trim();
    };

    const sugerencias = autocompletado(campo, pintarContador);
    pintarContador();

    const fotoCuenta = el('div', {});
    const nombreCuenta = el('p', { class: 'chirper-ventana-cuenta' });
    const pintarCuenta = () => {
      fotoCuenta.replaceChildren(avatar(cuenta));
      nombreCuenta.replaceChildren(el('strong', {}, cuenta.nombre), ' ', el('span', { class: 'chirp-usuario' }, `@${cuenta.usuario}`));
    };
    pintarCuenta();

    const selector = mias.length > 1
      ? el('div', { class: 'chirper-como', role: 'radiogroup', 'aria-label': 'Publicar como' },
        el('span', {}, 'Publicar como'),
        ...mias.map((c) => {
          const b = el('button', {
            type: 'button', role: 'radio', class: 'chirper-como-opcion', 'aria-checked': String(c === cuenta),
            onclick: () => {
              cuenta = c;
              for (const o of selector.querySelectorAll('button')) o.setAttribute('aria-checked', String(o === b));
              pintarCuenta();
            },
          }, avatar(c, 'chirper-como-foto'), c.tipo === 'personal' ? 'Personal' : `Partido · @${c.usuario}`);
          return b;
        }))
      : null;

    const formulario = el('form', {
      class: 'chirper-formulario',
      onsubmit: async (e) => {
        e.preventDefault();
        mostrarError(avisoVentana, '');
        publicar.disabled = true;
        const { data: id, error } = await supabase.rpc('publicar_chirp', { p_cuenta: cuenta.id, p_texto: campo.value });
        if (error) { sonido.error(); pintarContador(); return mostrarError(avisoVentana, error.message); }
        sonido.exito();
        cuenta.posts += 1;
        ventana.close();
        const nuevo = await cargarPost(id);
        if (nuevo && encaja(nuevo)) await anadir([nuevo], { arriba: true });
        pintarTendencias();
      },
    },
    cabeceraVentana('Nuevo post'),
    selector,
    el('div', { class: 'chirper-ventana-cuerpo' },
      fotoCuenta,
      el('div', { class: 'chirper-escribir' }, nombreCuenta, campo, sugerencias)),
    avisoVentana,
    el('footer', { class: 'chirper-acciones' },
      el('span', { class: 'chirper-pista' }, 'Usa @ para mencionar una cuenta y # para las etiquetas.'),
      contador, publicar));

    ventana.replaceChildren(formulario);
    ventana.showModal();
    campo.focus();
  }

  // ------------------------------------------------------------ botón «+»
  const botonMas = el('button', { type: 'button', class: 'chirper-mas-boton', title: 'Escribir un post', onclick: ventanaPublicar }, iconoMas());
  function pintarMas() {
    const mias = misCuentas();
    botonMas.hidden = !mias.length && !(!yo.tiene_personal || yo.puede_crear_partido);
    botonMas.setAttribute('aria-label', mias.length ? 'Escribir un post' : 'Crear una cuenta para publicar');
    botonMas.title = mias.length ? 'Escribir un post' : 'Crea una cuenta para publicar';
  }
  pintarMas();

  // ------------------------------------------------------------ en directo
  if (canalAbierto) supabase.removeChannel(canalAbierto);
  const canal = supabase
    .channel(`chirper-${++numeroCanal}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chirps' }, async (cambio) => {
      const nuevo = await cargarPost(cambio.new.id);
      if (nuevo && encaja(nuevo)) anadir([nuevo], { arriba: true });
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chirps' }, (cambio) => quitar(cambio.old.id))
    .subscribe();
  canalAbierto = canal;

  // ------------------------------------------------------------ marco de navegador
  const DOMINIO = 'chirper.as';
  const ruta = (v) => {
    if (v.tipo === 'siguiendo') return '/siguiendo';
    if (v.tipo === 'etiqueta') return `/etiqueta/${v.etiqueta}`;
    if (v.tipo === 'cuenta') return `/${cuentas.get(v.cuenta)?.usuario ?? ''}`;
    return '';
  };
  const tituloPestana = el('span', { class: 'navegador-titulo' });
  const direccion = el('input', {
    class: 'navegador-direccion', type: 'text', spellcheck: 'false', autocomplete: 'off',
    'aria-label': 'Dirección', onfocus: (e) => e.target.select(),
  });
  const atras = el('button', { type: 'button', class: 'navegador-boton', 'aria-label': 'Atrás', title: 'Atrás', onclick: () => moverHistorial(-1) }, iconos.atras());
  const adelante = el('button', { type: 'button', class: 'navegador-boton', 'aria-label': 'Adelante', title: 'Adelante', onclick: () => moverHistorial(1) }, iconos.adelante());
  const recargar = el('button', {
    type: 'button', class: 'navegador-boton', 'aria-label': 'Recargar', title: 'Recargar',
    onclick: async () => { await recargarCuentas(); pintarLado(); pintarTendencias(); if (vista.tipo === 'cuenta') pintarPerfil(cuentas.get(vista.cuenta)); cargarVista(); },
  }, iconoRecargar());

  function pintarNavegador() {
    direccion.value = `https://${DOMINIO}${ruta(vista)}`;
    const c = vista.tipo === 'cuenta' ? cuentas.get(vista.cuenta) : null;
    const titulo = c ? `${c.nombre} (@${c.usuario}) · Chirper`
      : vista.tipo === 'etiqueta' ? `#${vista.etiqueta} · Chirper`
        : vista.tipo === 'siguiendo' ? 'Siguiendo · Chirper' : 'Chirper';
    tituloPestana.textContent = titulo;
    tituloPestana.title = titulo;
    atras.disabled = posicion <= 0;
    adelante.disabled = posicion >= historial.length - 1;
  }

  // Escribir en la barra: chirper.as/usuario, @usuario, #etiqueta, /etiqueta/x o /siguiendo
  const barraDireccion = el('form', {
    class: 'navegador-campo', role: 'search',
    onsubmit: (e) => {
      e.preventDefault();
      const t = direccion.value.trim()
        .replace(/^https?:\/\//i, '').replace(/^(www\.)?chirper\.as/i, '').replace(/^\/+|\/+$/g, '');
      direccion.blur();
      if (!t) return abrirInicio();
      if (t.toLowerCase() === 'siguiendo') return abrirSiguiendo();
      if (/^(etiqueta\/|#)/i.test(t)) return abrirEtiqueta(t.replace(/^(etiqueta\/|#)/i, '').toLowerCase());
      const c = porUsuario.get(t.replace(/^@/, '').toLowerCase());
      if (c) return abrirCuenta(c.id);
      pintarNavegador();
      mostrarError(aviso, `Esta página no existe: ${DOMINIO}/${t}`);
    },
  }, el('span', { class: 'navegador-candado', title: 'Conexión segura' }, iconoCandado()), direccion);

  const navegador = el('div', { class: 'navegador-cabecera' },
    el('div', { class: 'navegador-pestanas' },
      el('div', { class: 'navegador-pestana' }, el('span', { class: 'navegador-favicon', 'aria-hidden': 'true' }, iconoChirper()), tituloPestana)),
    el('div', { class: 'navegador-barra' }, atras, adelante, recargar, barraDireccion));

  const nodo = el('div', { class: 'chirper' },
    el('div', { class: 'navegador' },
      navegador,
      el('div', { class: 'navegador-pagina' }, el('div', { class: 'chirper-app' }, columna, lado))),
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

  abrirInicio();
  pintarTendencias();

  // Si se llegó desde «Crear la cuenta del partido», se abre la ventana nada más entrar
  if (crearAlEntrar) {
    const tipo = crearAlEntrar;
    crearAlEntrar = null;
    requestAnimationFrame(() => { if (nodo.isConnected) ventanaCuenta({ tipo }); });
  }
  return nodo;
}

async function cargarPost(id) {
  const { data } = await supabase.from('chirps').select('id, cuenta_id, texto, creado_en').eq('id', id).maybeSingle();
  return data;
}
