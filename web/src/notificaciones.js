import { supabase } from './supabase.js';
import { el, icono } from './util.js';
import { sonido } from './sonido.js';
import { preferencias } from './preferencias.js';

/**
 * Notificaciones (docs/DISENO.md §6.3): campana de la cabecera con el número de
 * avisos sin leer y una lista desplegable. Avisa de mensajes nuevos en el chat del
 * partido y de los logros conseguidos. Lo leído se guarda en el servidor.
 */

const TITULO = 'POLSIM';

let personajeId = null;
let partidoId = null;
let canal = null;
let numeroCanal = 0;
let avisos = [];       // [{ clave, tipo, autor, texto, influencia, creado_en }], los más recientes primero
let total = 0;
let alAbrirChat = () => {};
let alAbrirPerfil = () => {};

/** ¿Quiere el jugador avisos del chat del partido? (Opciones › Notificaciones) */
const avisosChatActivados = () => preferencias.avisosChat === 'si';

// ------------------------------------------------------------ elementos de la cabecera
const insignia = el('span', { class: 'avisos-insignia', hidden: true, 'aria-hidden': 'true' });
const boton = el('button', {
  type: 'button', class: 'avisos-boton', 'aria-haspopup': 'true', 'aria-expanded': 'false',
  'aria-controls': 'avisos-panel', title: 'Notificaciones',
},
icono(['path', { d: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z' }], ['path', { d: 'M10 20.5a2 2 0 0 0 4 0' }]),
insignia);
const lista = el('ol', { class: 'avisos-lista' });
const vacio = el('p', { class: 'avisos-vacio' }, 'No tienes notificaciones nuevas.');
const marcarTodo = el('button', { type: 'button', class: 'boton-enlace', onclick: () => marcarTodoLeido() }, 'Marcar como leídas');
const panel = el('div', { id: 'avisos-panel', class: 'avisos-panel', role: 'dialog', 'aria-label': 'Notificaciones', hidden: true },
  el('header', { class: 'avisos-cabecera' }, el('h2', {}, 'Notificaciones'), marcarTodo),
  vacio,
  lista,
);
const contenedor = el('div', { class: 'avisos' }, boton, panel);

function abrir(si) {
  panel.hidden = !si;
  boton.setAttribute('aria-expanded', String(si));
  boton.classList.toggle('abierto', si);
}
boton.addEventListener('click', () => abrir(panel.hidden));
document.addEventListener('click', (e) => { if (!panel.hidden && !contenedor.contains(e.target)) abrir(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { abrir(false); boton.focus(); } });

const hora = (t) => {
  const d = new Date(t);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

function pintar() {
  insignia.hidden = total === 0;
  insignia.textContent = total > 99 ? '99+' : String(total);
  boton.setAttribute('aria-label', total ? `Notificaciones: ${total} sin leer` : 'Notificaciones');
  document.title = total ? `(${total}) ${TITULO}` : TITULO;
  vacio.hidden = avisos.length > 0;
  vacio.textContent = avisosChatActivados()
    ? 'No tienes notificaciones nuevas.'
    : 'No tienes notificaciones nuevas. Has desactivado los avisos del chat del partido: puedes activarlos en Opciones › Notificaciones.';
  marcarTodo.hidden = total === 0;
  lista.replaceChildren(...avisos.map((a) => el('li', {}, a.tipo === 'logro'
    ? el('button', {
      type: 'button', class: 'notificacion notificacion-logro',
      onclick: () => { abrir(false); alAbrirPerfil(); },
    },
    el('span', { class: 'notificacion-icono', 'aria-hidden': 'true' },
      icono(['path', { d: 'M8 3l2.5 6M16 3l-2.5 6' }], ['circle', { cx: '12', cy: '15', r: '5.5' }])),
    el('span', { class: 'notificacion-cuerpo' },
      el('span', { class: 'notificacion-titulo' }, 'Logro conseguido: ', el('strong', {}, a.autor)),
      el('span', { class: 'notificacion-texto' }, `+${a.influencia} de influencia · ${a.texto}`),
      el('time', { class: 'notificacion-hora', datetime: a.creado_en }, hora(a.creado_en))))
    : el('button', {
      type: 'button', class: 'notificacion',
      onclick: () => { abrir(false); alAbrirChat(); },
    },
    el('span', { class: 'notificacion-icono', 'aria-hidden': 'true' },
      icono(['path', { d: 'M4 5h16v11H9l-5 4z' }])),
    el('span', { class: 'notificacion-cuerpo' },
      el('span', { class: 'notificacion-titulo' }, el('strong', {}, a.autor), ' escribió en el chat del partido'),
      el('span', { class: 'notificacion-texto' }, `«${a.texto}»`),
      el('time', { class: 'notificacion-hora', datetime: a.creado_en }, hora(a.creado_en)))))));
}

/** La campana suena y se mueve. */
function sonar() {
  sonido.exito();
  boton.classList.remove('sonando');
  void boton.offsetWidth; // reinicia la animación
  boton.classList.add('sonando');
}

/** ¿Está el chat del partido a la vista ahora mismo? Entonces lo nuevo ya se está leyendo. */
const chatALaVista = () => document.visibilityState === 'visible' && !!document.querySelector('.chat');
/** ¿Está el perfil (con los logros) a la vista? */
const perfilALaVista = () => document.visibilityState === 'visible' && !!document.querySelector('.perfil-logros');

/** Quita de la campana los avisos de un tipo (o todos) sin esperar al servidor. */
function quitar(tipo) {
  const antes = avisos.length;
  avisos = tipo ? avisos.filter((a) => a.tipo !== tipo) : [];
  total = Math.max(0, total - (antes - avisos.length));
  if (!avisos.length) total = 0;
  pintar();
}

const temporizadores = {};
/** Llama a una función del servidor que marca algo como leído y luego se pone al día. */
function marcarEnServidor(funcion) {
  clearTimeout(temporizadores[funcion]);
  temporizadores[funcion] = setTimeout(async () => {
    const { error } = await supabase.rpc(funcion);
    if (error) console.error(error);
    cargar();
  }, 300);
}

/** Marca el chat como leído (al tenerlo a la vista): solo quita los avisos del chat. */
export function marcarChatLeido() {
  if (!personajeId) return;
  quitar('chat');
  marcarEnServidor('marcar_chat_leido');
}

/** Marca los logros como vistos (al abrir el perfil). */
export function marcarLogrosLeidos() {
  if (!personajeId) return;
  quitar('logro');
  marcarEnServidor('marcar_logros_leidos');
}

function marcarTodoLeido() {
  if (!personajeId) return;
  quitar(null);
  marcarEnServidor('marcar_notificaciones_leidas');
}

async function cargar() {
  if (!personajeId) return;
  const { data, error } = await supabase.rpc('mis_notificaciones', { p_chat: avisosChatActivados() });
  if (error) { console.error(error); return; }
  avisos = data.map((a) => ({
    clave: a.tipo === 'logro' ? `logro-${a.codigo}` : `chat-${a.id}`,
    tipo: a.tipo, autor: a.autor, texto: a.texto, influencia: a.influencia, creado_en: a.creado_en,
  }));
  total = Number(data[0]?.total ?? 0);
  pintar();
}

function parar() {
  if (canal) supabase.removeChannel(canal);
  canal = null;
  personajeId = null;
  partidoId = null;
  avisos = [];
  total = 0;
  pintar();
  abrir(false);
}

/**
 * Devuelve la campana para la cabecera y, si hace falta, empieza a escuchar el
 * chat del partido y los logros del personaje. Llamarla varias veces con el mismo
 * personaje no abre conexiones nuevas.
 */
export function campanaNotificaciones(personaje, { alAbrirChatPartido, alAbrirPerfil: perfil }) {
  alAbrirChat = alAbrirChatPartido;
  alAbrirPerfil = perfil ?? (() => {});
  const mismo = personaje.id === personajeId && (personaje.partido_id ?? null) === partidoId;
  personajeActual = personaje;
  if (!mismo) {
    parar();
    personajeId = personaje.id;
    partidoId = personaje.partido_id ?? null;
    cargar();
    // Un solo canal: logros propios siempre; chat del partido si hay partido y se quiere
    canal = supabase.channel(`avisos-${personajeId}-${++numeroCanal}`);
    canal.on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'logros_personaje', filter: `personaje_id=eq.${personajeId}` },
      () => {
        // Con el perfil a la vista, el logro ya se está viendo
        if (perfilALaVista()) { marcarLogrosLeidos(); return; }
        cargar().then(sonar);
      });
    if (partidoId && avisosChatActivados()) {
      canal.on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'mensajes_partido', filter: `partido_id=eq.${partidoId}` },
        ({ new: m }) => {
          if (m.personaje_id === personajeId) return;
          if (chatALaVista()) return marcarChatLeido();
          if (avisos.some((x) => x.clave === `chat-${m.id}`)) return;
          avisos = [{ clave: `chat-${m.id}`, tipo: 'chat', autor: m.autor, texto: m.texto.slice(0, 160), creado_en: m.creado_en }, ...avisos].slice(0, 30);
          total += 1;
          pintar();
          sonar();
        });
    }
    canal.subscribe();
  }
  pintar();
  return contenedor;
}

let personajeActual = null;

// Al activar o desactivar los avisos del chat en Opciones, la campana se pone al día
window.addEventListener('polsim:preferencia', ({ detail }) => {
  if (detail.clave !== 'avisosChat' || !personajeActual) return;
  const personaje = personajeActual;
  parar(); // deja de escuchar y vacía la campana
  campanaNotificaciones(personaje, { alAbrirChatPartido: alAbrirChat, alAbrirPerfil });
});

/** Al cerrar sesión: deja de escuchar y vacía la campana. */
export function pararNotificaciones() {
  personajeActual = null;
  parar();
}

// Al volver a la pestaña con el chat abierto, lo pendiente se da por leído.
document.addEventListener('visibilitychange', () => { if (total && chatALaVista()) marcarChatLeido(); });
