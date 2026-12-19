import { supabase } from '../supabase.js';
import { el, mostrarError } from '../util.js';
import { sonido } from '../sonido.js';
import { marcarChatLeido } from '../notificaciones.js';

const MAXIMO = 500;      // caracteres por mensaje (igual que en el servidor)
const HISTORIAL = 100;   // mensajes que se cargan al abrir

// Solo hay un chat en pantalla a la vez: al abrir uno nuevo se cierra la conexión del anterior
let canalAbierto = null;
let numeroCanal = 0;

/**
 * Chat interno del partido. Carga los últimos mensajes y recibe los nuevos en
 * directo (Supabase Realtime). Solo los afiliados pueden leerlo: lo asegura el servidor.
 */
export async function chatPartido(personaje, partido) {
  const { data, error } = await supabase
    .from('mensajes_partido')
    .select('id, personaje_id, autor, texto, creado_en')
    .eq('partido_id', partido.id)
    .order('creado_en', { ascending: false })
    .limit(HISTORIAL);
  if (error) throw error;

  const vistos = new Set();
  const lista = el('ol', { class: 'chat-mensajes', 'aria-live': 'polite', 'aria-label': `Mensajes del chat de ${partido.siglas}` });
  const vacio = el('p', { class: 'chat-vacio' }, `Todavía no hay mensajes. Escribe el primero a los afiliados de ${partido.siglas}.`);
  const zona = el('div', { class: 'chat-zona' }, vacio, lista);

  const hoy = new Date().toDateString();
  const hora = (t) => {
    const d = new Date(t);
    return d.toDateString() === hoy
      ? d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  let ultimoAutor = null;
  function anadir(m, { nuevo = false } = {}) {
    if (vistos.has(m.id)) return;
    vistos.add(m.id);
    const mio = m.personaje_id === personaje.id;
    const seguido = ultimoAutor === (m.personaje_id ?? m.autor);
    ultimoAutor = m.personaje_id ?? m.autor;
    const abajo = zona.scrollHeight - zona.scrollTop - zona.clientHeight < 60;
    lista.append(el('li', { class: `chat-mensaje${mio ? ' mio' : ''}${seguido ? ' seguido' : ''}${nuevo ? ' nuevo' : ''}` },
      seguido ? null : el('p', { class: 'chat-autor' }, el('strong', {}, mio ? 'Tú' : m.autor), el('time', { datetime: m.creado_en }, hora(m.creado_en))),
      el('p', { class: 'chat-texto' }, m.texto),
    ));
    vacio.hidden = true;
    // Si estabas leyendo abajo del todo (o es tuyo), el chat baja solo
    if (abajo || mio) zona.scrollTop = zona.scrollHeight;
    if (nuevo && !mio) sonido.hover();
  }

  for (const m of data.reverse()) anadir(m);
  // Al abrir el chat, sus mensajes dejan de contar como notificaciones
  marcarChatLeido();

  // ------------------------------------------------------------ escribir
  const aviso = el('p', { class: 'error chat-error', role: 'alert', hidden: true });
  const contador = el('span', { class: 'chat-contador' });
  const campo = el('textarea', {
    class: 'chat-campo', rows: '2', maxlength: String(MAXIMO), placeholder: 'Escribe a tu partido…',
    'aria-label': 'Mensaje para el chat del partido',
  });
  const enviar = el('button', { type: 'submit', class: 'boton chat-enviar', disabled: true }, 'Enviar');
  const pintarContador = () => {
    const n = campo.value.trim().length;
    contador.textContent = n > MAXIMO - 100 ? `${MAXIMO - campo.value.length}` : '';
    enviar.disabled = n === 0;
  };
  campo.addEventListener('input', () => { mostrarError(aviso, ''); pintarContador(); });
  // Intro envía; Mayús + Intro hace salto de línea
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); formulario.requestSubmit(); }
  });

  const formulario = el('form', {
    class: 'chat-formulario',
    onsubmit: async (e) => {
      e.preventDefault();
      const texto = campo.value.trim();
      if (!texto || enviar.dataset.enviando) return;
      enviar.dataset.enviando = '1';
      enviar.disabled = true;
      const { data: m, error: err } = await supabase.rpc('enviar_mensaje', { p_texto: texto });
      delete enviar.dataset.enviando;
      if (err) { sonido.error(); pintarContador(); return mostrarError(aviso, err.message); }
      campo.value = '';
      pintarContador();
      anadir(m);
      campo.focus();
    },
  }, campo, el('div', { class: 'chat-acciones' }, contador, enviar));

  // ------------------------------------------------------------ tiempo real
  if (canalAbierto) supabase.removeChannel(canalAbierto);
  const canal = supabase
    .channel(`chat-partido-${partido.id}-${++numeroCanal}`)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'mensajes_partido', filter: `partido_id=eq.${partido.id}` },
      (cambio) => anadir(cambio.new, { nuevo: true }))
    .subscribe((estado) => { nodo.dataset.conexion = estado === 'SUBSCRIBED' ? 'directo' : 'conectando'; });
  canalAbierto = canal;

  const nodo = el('section', { class: 'tarjeta chat', 'data-conexion': 'conectando' },
    el('header', { class: 'chat-cabecera' },
      el('h3', { class: 'subtitulo' }, `Chat de ${partido.siglas}`),
      el('span', { class: 'chat-estado' }, el('span', { class: 'chat-punto', 'aria-hidden': 'true' }), 'En directo'),
    ),
    zona,
    aviso,
    formulario,
    el('p', { class: 'chat-nota' }, 'Solo lo leen los afiliados del partido. Intro para enviar, Mayús + Intro para saltar de línea.'),
  );

  // Al salir de la pantalla se cierra la conexión en directo
  let estuvo = false;
  const vigilante = setInterval(() => {
    if (nodo.isConnected) { estuvo = true; return; }
    if (!estuvo) return;
    clearInterval(vigilante);
    if (canalAbierto === canal) canalAbierto = null;
    supabase.removeChannel(canal);
  }, 3000);

  // Al aparecer en pantalla, el chat empieza abajo del todo
  requestAnimationFrame(() => { zona.scrollTop = zona.scrollHeight; });
  pintarContador();
  return nodo;
}
