import { supabase } from './supabase.js';
import { el, icono } from './util.js';
import { sonido } from './sonido.js';
import { preferencias } from './preferencias.js';

/**
 * Notificaciones (docs/DISENO.md §6.3): campana de la cabecera con el número de
 * avisos sin leer y una lista desplegable. De momento solo avisa de mensajes
 * nuevos en el chat del partido. Lo leído se guarda en el servidor.
 */

const TITULO = 'POLSIM';

let personajeId = null;
let partidoId = null;
let canal = null;
let numeroCanal = 0;
let avisos = [];       // [{ id, autor, texto, creado_en }], los más recientes primero
let total = 0;
let alAbrirChat = () => {};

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
const marcarTodo = el('button', { type: 'button', class: 'boton-enlace', onclick: () => marcarChatLeido() }, 'Marcar como leídas');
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
    : 'Has desactivado los avisos del chat del partido. Puedes activarlos en Opciones › Notificaciones.';
  marcarTodo.hidden = total === 0;
  lista.replaceChildren(...avisos.map((a) => el('li', {},
    el('button', {
      type: 'button', class: 'notificacion',
      onclick: () => { abrir(false); alAbrirChat(); },
    },
    el('span', { class: 'notificacion-icono', 'aria-hidden': 'true' },
      icono(['path', { d: 'M4 5h16v11H9l-5 4z' }])),
    el('span', { class: 'notificacion-cuerpo' },
      el('span', { class: 'notificacion-titulo' }, el('strong', {}, a.autor), ' escribió en el chat del partido'),
      el('span', { class: 'notificacion-texto' }, `«${a.texto}»`),
      el('time', { class: 'notificacion-hora', datetime: a.creado_en }, hora(a.creado_en))),
    ))));
}

/** ¿Está el chat del partido a la vista ahora mismo? Entonces lo nuevo ya se está leyendo. */
const chatALaVista = () => document.visibilityState === 'visible' && !!document.querySelector('.chat');

let marcando = null;
/** Marca el chat como leído en el servidor y vacía la campana. */
export function marcarChatLeido() {
  if (!personajeId) return;
  avisos = [];
  total = 0;
  pintar();
  clearTimeout(marcando);
  marcando = setTimeout(() => { supabase.rpc('marcar_chat_leido').then(({ error }) => { if (error) console.error(error); }); }, 300);
}

async function cargar() {
  const { data, error } = await supabase.rpc('mis_notificaciones');
  if (error) { console.error(error); return; }
  avisos = data.map(({ id, autor, texto, creado_en }) => ({ id, autor, texto, creado_en }));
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
 * chat del partido del personaje. Llamarla varias veces con el mismo personaje
 * no abre conexiones nuevas.
 */
export function campanaNotificaciones(personaje, { alAbrirChatPartido }) {
  alAbrirChat = alAbrirChatPartido;
  const mismo = personaje.id === personajeId && (personaje.partido_id ?? null) === partidoId;
  personajeActual = personaje;
  if (!mismo) {
    parar();
    personajeId = personaje.id;
    partidoId = personaje.partido_id ?? null;
    if (partidoId && avisosChatActivados()) {
      cargar();
      canal = supabase
        .channel(`avisos-partido-${partidoId}-${++numeroCanal}`)
        .on('postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'mensajes_partido', filter: `partido_id=eq.${partidoId}` },
          ({ new: m }) => {
            if (m.personaje_id === personajeId) return;
            if (chatALaVista()) return marcarChatLeido();
            if (avisos.some((a) => a.id === m.id)) return;
            avisos = [{ id: m.id, autor: m.autor, texto: m.texto.slice(0, 160), creado_en: m.creado_en }, ...avisos].slice(0, 30);
            total += 1;
            pintar();
            sonido.exito();
            boton.classList.remove('sonando');
            void boton.offsetWidth; // reinicia la animación
            boton.classList.add('sonando');
          })
        .subscribe();
    }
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
  campanaNotificaciones(personaje, { alAbrirChatPartido: alAbrirChat });
});

/** Al cerrar sesión: deja de escuchar y vacía la campana. */
export function pararNotificaciones() {
  personajeActual = null;
  parar();
}

// Al volver a la pestaña con el chat abierto, lo pendiente se da por leído.
document.addEventListener('visibilitychange', () => { if (total && chatALaVista()) marcarChatLeido(); });
