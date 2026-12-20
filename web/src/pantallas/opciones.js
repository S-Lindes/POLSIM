import { el, iconos, mostrarError } from '../util.js';
import { ajustes, cambiarAjuste, cambiarVolumen } from '../sonido.js';
import { preferencias, cambiarPreferencia, sistemaReduceMovimiento } from '../preferencias.js';

/**
 * Selector de una opción entre varias (botones pegados, uno marcado).
 * Se maneja con el ratón o con las flechas del teclado.
 */
export function selector(nombre, opciones, actual, alElegir) {
  const grupo = el('div', { class: 'selector', role: 'radiogroup', 'aria-label': nombre });
  const botones = opciones.map(([valor, texto]) => el('button', {
    type: 'button', role: 'radio', 'data-valor': valor,
    onclick: () => { if (valor !== grupo.dataset.valor) { marcar(valor); alElegir(valor); } },
  }, texto));
  function marcar(valor) {
    grupo.dataset.valor = valor;
    for (const b of botones) {
      const activo = b.dataset.valor === valor;
      b.classList.toggle('activo', activo);
      b.setAttribute('aria-checked', String(activo));
      b.tabIndex = activo ? 0 : -1;
    }
  }
  grupo.addEventListener('keydown', (e) => {
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!paso) return;
    e.preventDefault();
    const i = botones.findIndex((b) => b.dataset.valor === grupo.dataset.valor);
    const siguiente = botones[(i + paso + botones.length) % botones.length];
    siguiente.click();
    siguiente.focus();
  });
  grupo.append(...botones);
  marcar(actual);
  grupo.marcar = marcar;
  return grupo;
}

/** Deslizador de volumen (0–100 %). */
function deslizadorVolumen(clave, nombre) {
  const propiedad = clave === 'musica' ? 'volumenMusica' : 'volumenEfectos';
  const valor = el('output', { class: 'volumen-valor' });
  const rango = el('input', {
    type: 'range', class: 'volumen', min: '0', max: '100', step: '5',
    value: String(ajustes[propiedad]), 'aria-label': `Volumen de ${nombre}`,
  });
  const pintar = () => {
    valor.textContent = `${rango.value} %`;
    rango.style.setProperty('--p', `${rango.value}%`);
  };
  rango.addEventListener('input', () => { cambiarVolumen(clave, Number(rango.value)); pintar(); });
  pintar();
  return el('div', { class: 'volumen-fila' }, rango, valor);
}

/** Una fila de ajuste: nombre y explicación a la izquierda, control a la derecha. */
const ajuste = (nombre, explicacion, ...controles) =>
  el('div', { class: 'ajuste' },
    el('div', { class: 'ajuste-nombre' },
      el('h3', {}, nombre),
      explicacion && el('p', {}, explicacion),
    ),
    el('div', { class: 'ajuste-control' }, ...controles),
  );

const grupo = (numero, titulo, ...filas) =>
  el('section', { class: 'ajustes-grupo', 'aria-labelledby': `ajustes-${numero}` },
    el('header', { class: 'ajustes-titulo' },
      el('span', { class: 'ajustes-numero', 'aria-hidden': 'true' }, String(numero).padStart(2, '0')),
      el('h2', { id: `ajustes-${numero}` }, titulo),
    ),
    ...filas,
  );

/** Pantalla de Opciones (se llega desde el menú de inicio). */
export function pantallaOpciones({
  sesion, perfil, personaje,
  alVolver, alEntrar, alCerrarSesion, alBorrarPersonaje, alBorrarCuenta,
}) {
  // --- Sonido ---------------------------------------------------------------
  const interruptor = (clave, nombre, [si, no]) => selector(nombre, [['si', si], ['no', no]],
    ajustes[clave] ? 'si' : 'no',
    (v) => cambiarAjuste(clave, v === 'si'));
  const selMusica = interruptor('musica', 'Música', ['Activada', 'Desactivada']);
  const selEfectos = interruptor('efectos', 'Efectos', ['Activados', 'Desactivados']);

  // --- Gráficos ---------------------------------------------------------------
  const notaSistema = sistemaReduceMovimiento()
    ? 'Tu sistema ya pide menos movimiento, así que verás las animaciones reducidas de todas formas.'
    : 'Reducidas: las pantallas cambian sin giros ni deslizamientos. Útil si te mareas o el ordenador va lento.';

  // --- Cuenta -----------------------------------------------------------------
  const filasCuenta = [];
  if (!sesion) {
    filasCuenta.push(ajuste('Sin iniciar sesión', 'Entra para crear tu personaje y empezar a jugar.',
      el('button', { type: 'button', class: 'boton', onclick: alEntrar }, 'Entrar a POLSIM')));
  } else {
    const nombreCuenta = perfil?.usuario ? `${perfil.usuario}#${perfil.numero}` : sesion.user.email;
    filasCuenta.push(personaje
      ? filaPeligrosa({
          nombre: 'Borrar personaje',
          explicacion: `${personaje.nombre} ${personaje.apellidos}. Tu cuenta se conserva y podrás crear otro.`,
          boton: 'Borrar personaje',
          pregunta: `¿Seguro que quieres borrar a ${personaje.nombre} ${personaje.apellidos}? No se puede deshacer.`,
          confirmar: 'Sí, borrarlo',
          hecho: 'Personaje borrado. Al entrar podrás crear uno nuevo.',
          alConfirmar: alBorrarPersonaje,
        })
      : ajuste('Borrar personaje', 'Aún no tienes personaje. Al entrar podrás crearlo.'));
    filasCuenta.push(ajuste('Cerrar sesión', `Has entrado como ${nombreCuenta}.`,
      el('button', { type: 'button', class: 'boton boton-secundario', onclick: alCerrarSesion }, 'Cerrar sesión')));
    filasCuenta.push(filaPeligrosa({
      nombre: 'Borrar cuenta',
      explicacion: `Borra tu cuenta ${nombreCuenta}${personaje ? ' y tu personaje' : ''} para siempre.`,
      boton: 'Borrar cuenta',
      pregunta: 'Se borrarán tu cuenta, tu nombre de usuario y tu personaje. No se puede deshacer.',
      palabra: perfil?.usuario || 'BORRAR',
      confirmar: 'Borrar mi cuenta',
      alConfirmar: alBorrarCuenta,
    }));
  }

  const seccion = el('section', { class: 'opciones' },
    el('button', { class: 'boton-enlace volver-menu', type: 'button', onclick: alVolver }, iconos.atras(), 'Volver al menú'),
    el('header', { class: 'opciones-cabecera' },
      el('h1', {}, 'Opciones'),
      el('p', {}, 'Los ajustes se guardan en este navegador.'),
    ),
    grupo(1, 'Sonido',
      ajuste('Música', 'Música de fondo tranquila.', selMusica, deslizadorVolumen('musica', 'la música')),
      ajuste('Efectos', 'Clics, páginas y avisos de la interfaz.', selEfectos, deslizadorVolumen('efectos', 'los efectos')),
    ),
    grupo(2, 'Gráficos',
      ajuste('Animaciones', notaSistema,
        selector('Animaciones', [['reducidas', 'Reducidas'], ['completas', 'Completas']], preferencias.animaciones,
          (v) => cambiarPreferencia('animaciones', v))),
      ajuste('Tamaño del texto', 'Cambia el tamaño de los textos de la interfaz.',
        selector('Tamaño del texto', [['pequeno', 'Pequeño'], ['normal', 'Normal'], ['grande', 'Grande']], preferencias.texto,
          (v) => cambiarPreferencia('texto', v))),
    ),
    grupo(3, 'Rendimiento',
      ajuste('Sombras', 'Sombras en los modelos 3D, como el Congreso. Desactívalas si el ordenador va lento.',
        selector('Sombras', [['si', 'Sí'], ['no', 'No']], preferencias.sombras,
          (v) => cambiarPreferencia('sombras', v))),
      ajuste('Borrar caché',
        'Borra los ajustes y datos que POLSIM guarda en este navegador y recarga el juego con su versión más reciente. No cierra tu sesión ni borra tu personaje.',
        el('button', { type: 'button', class: 'boton boton-secundario', onclick: borrarCache }, 'Borrar caché')),
    ),
    grupo(4, 'Notificaciones',
      ajuste('Chat del partido', 'Aviso en la campana, con sonido, cuando otro afiliado escribe en el chat de tu partido.',
        selector('Chat del partido', [['si', 'Sí'], ['no', 'No']], preferencias.avisosChat,
          (v) => cambiarPreferencia('avisosChat', v))),
    ),
    grupo(5, 'Cuenta', ...filasCuenta),
  );
  return seccion;
}

/** Borra lo que POLSIM guarda en el navegador (no la sesión) y recarga la página. */
async function borrarCache(e) {
  e.currentTarget.disabled = true;
  try {
    for (const clave of Object.keys(localStorage)) {
      if (clave.startsWith('polsim.')) localStorage.removeItem(clave);
    }
    sessionStorage.clear();
    if ('caches' in window) await Promise.all((await caches.keys()).map((c) => caches.delete(c)));
    if (navigator.serviceWorker) {
      await Promise.all((await navigator.serviceWorker.getRegistrations()).map((r) => r.unregister()));
    }
  } finally {
    location.reload();
  }
}

/**
 * Fila con una acción que no se puede deshacer: pide confirmación y,
 * si se indica `palabra`, que el jugador la escriba antes.
 */
function filaPeligrosa({ nombre, explicacion, boton, pregunta, confirmar, palabra, hecho, alConfirmar }) {
  const control = el('div', { class: 'borrado' });
  const error = el('p', { class: 'error', hidden: true, role: 'alert' });
  const fila = ajuste(nombre, explicacion, control, error);

  const inicial = () => control.replaceChildren(
    el('button', { type: 'button', class: 'boton boton-peligro', onclick: preguntar }, boton),
  );
  function preguntar() {
    const si = el('button', { type: 'button', class: 'boton', onclick: ejecutar }, confirmar);
    const partes = [el('p', { class: 'borrado-pregunta' }, pregunta)];
    let entrada = null;
    if (palabra) {
      si.disabled = true;
      entrada = el('input', {
        type: 'text', class: 'borrado-entrada', autocomplete: 'off', spellcheck: 'false',
        'aria-label': `Escribe ${palabra} para confirmar`,
        oninput: () => { si.disabled = entrada.value.trim() !== palabra; },
      });
      partes.push(el('label', { class: 'borrado-etiqueta' }, el('span', {}, 'Para confirmar, escribe ', el('strong', {}, palabra), ':'), entrada));
    }
    partes.push(el('div', { class: 'borrado-botones' },
      si,
      el('button', { type: 'button', class: 'boton boton-secundario', onclick: () => { error.hidden = true; inicial(); } }, 'Cancelar'),
    ));
    control.replaceChildren(...partes);
    (entrada || si).focus();
  }
  async function ejecutar(e) {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      await alConfirmar();
      if (hecho) fila.replaceWith(ajuste(nombre, hecho));
    } catch (err) {
      mostrarError(error, err.message || 'No se ha podido completar.');
      b.disabled = false;
    }
  }
  inicial();
  return fila;
}
