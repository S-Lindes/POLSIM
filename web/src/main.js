// Tipografías (van dentro de la web, sin pedir nada a servicios externos)
import '@fontsource-variable/fraunces/opsz.css';          // títulos
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource-variable/source-sans-3/wght.css';     // texto
import '@fontsource-variable/source-sans-3/wght-italic.css';
import '@fontsource/courier-prime/400.css';               // máquina de escribir (DNI, examen)
import '@fontsource/courier-prime/700.css';
import '@fontsource/mrs-saint-delafield/400.css';        // firmas

import './preferencias.js'; // aplica animaciones y tamaño de texto antes de pintar nada
import { supabase } from './supabase.js';
import { el, icono, esperar, reducirMovimiento } from './util.js';
import { ajustes, cambiarAjuste, instalarSonido, sonido } from './sonido.js';
import { pantallaOpciones } from './pantallas/opciones.js';
import { pantallaMenu } from './pantallas/menu.js';
import { pantallaAcceso } from './pantallas/acceso.js';
import { pantallaUsuario } from './pantallas/usuario.js';
import { pantallaEditor } from './pantallas/editor.js';
import { pantallaDni } from './pantallas/dni.js';
import { pantallaTest } from './pantallas/test.js';
import { pantallaPeriodico } from './pantallas/periodico.js';
import { pantallaPanel } from './pantallas/panel.js';

const app = document.getElementById('app');
const cabeceraDerecha = document.getElementById('cabecera-derecha');

/** Estado de la partida del jugador en este navegador. */
const estado = {
  sesion: null,
  perfil: null,      // { numero, usuario }
  personaje: null,
  enMenu: true,          // al abrir POLSIM se ve primero el menú de inicio
  enOpciones: false,     // pantalla de Opciones (desde el menú)
  repitiendoTest: false, // el jugador ha pulsado "Repetir el test" en el panel
  dniVisto: false,       // ya ha visto su documento de identidad y ha pulsado "Continuar"
};

/** Cambia la pantalla visible: la anterior se desvanece y la nueva entra suavemente. */
async function mostrar(nodo) {
  const anterior = app.firstElementChild;
  if (anterior && !reducirMovimiento()) {
    anterior.classList.add('pantalla-salida');
    await esperar(180);
  }
  // El periódico y el DNI tienen su propia entrada (girando).
  if (nodo.dataset.entrada !== 'propia') nodo.classList.add('pantalla-entrada');
  app.replaceChildren(nodo);
  window.scrollTo(0, 0);
}

/** Botones de música y sonidos de la cabecera. */
function pintarControlesSonido() {
  const ICONOS = {
    musica: () => icono(['path', { d: 'M9 18V5l12-2v13' }], ['circle', { cx: '6', cy: '18', r: '3' }], ['circle', { cx: '18', cy: '16', r: '3' }]),
    efectos: () => icono(['path', { d: 'M11 5 6 9H2v6h4l5 4z' }], ['path', { d: 'M15.5 8.5a5 5 0 0 1 0 7' }], ['path', { d: 'M19 5a10 10 0 0 1 0 14' }]),
  };
  const NOMBRES = { musica: 'Música', efectos: 'Efectos' };
  const TITULOS = {
    musica: ['Música activada (pulsa para quitarla)', 'Música desactivada (pulsa para ponerla)'],
    efectos: ['Efectos de sonido activados (pulsa para quitarlos)', 'Efectos de sonido desactivados (pulsa para ponerlos)'],
  };
  const botones = Object.keys(ICONOS).map((clave) => {
    const boton = el('button', {
      type: 'button',
      class: 'control-sonido',
      'data-sonido': 'propio',
      onclick: () => {
        cambiarAjuste(clave, !ajustes[clave]);
        actualizar();
        document.dispatchEvent(new Event('polsim:sonido')); // por si Opciones está abierta
      },
    }, ICONOS[clave](), el('span', { class: 'control-texto' }, NOMBRES[clave]));
    const actualizar = () => {
      const activo = ajustes[clave];
      boton.classList.toggle('apagado', !activo);
      boton.setAttribute('aria-pressed', String(activo));
      boton.title = TITULOS[clave][activo ? 0 : 1];
    };
    actualizar();
    return boton;
  });
  document.getElementById('controles-sonido').replaceChildren(...botones);
}

function pintarCabecera() {
  cabeceraDerecha.replaceChildren();
  if (!estado.sesion) return;
  const etiqueta = estado.perfil?.usuario
    ? `${estado.perfil.usuario}#${estado.perfil.numero}`
    : estado.sesion.user.email;
  cabeceraDerecha.append(
    el('span', { class: 'cabecera-usuario' }, etiqueta),
    el('button', { class: 'boton-enlace', onclick: cerrarSesion }, 'Salir'),
  );
}

async function cerrarSesion() {
  await supabase.auth.signOut();
}

/** Vuelve al menú de inicio. */
function irAlMenu() {
  estado.enMenu = true;
  estado.enOpciones = false;
  avanzar();
}

async function cargarDatos() {
  const [perfil, personaje] = await Promise.all([
    supabase.from('perfiles').select('numero, usuario').maybeSingle(),
    supabase.from('personajes').select('*').maybeSingle(),
  ]);
  if (perfil.error) throw perfil.error;
  if (personaje.error) throw personaje.error;
  estado.perfil = perfil.data;
  estado.personaje = personaje.data;
}

/** Decide qué pantalla toca según el progreso del jugador. */
export async function avanzar() {
  try {
    if (estado.enOpciones) {
      if (estado.sesion) { await cargarDatos(); pintarCabecera(); }
      return mostrar(pantallaOpciones({
        sesion: estado.sesion,
        perfil: estado.perfil,
        personaje: estado.personaje,
        alVolver: irAlMenu,
        alEntrar: () => { estado.enOpciones = false; estado.enMenu = false; avanzar(); },
        alCambiarSonido: pintarControlesSonido,
        alCerrarSesion: cerrarSesion,
        alBorrarPersonaje: async () => {
          const { error } = await supabase.rpc('borrar_mi_personaje');
          if (error) throw error;
          estado.personaje = null;
          estado.dniVisto = false;
          estado.repitiendoTest = false;
        },
        alBorrarCuenta: async () => {
          const { error } = await supabase.rpc('borrar_mi_cuenta');
          if (error) throw error;
          // La cuenta ya no existe: se cierra la sesión en este navegador y se vuelve al menú.
          await supabase.auth.signOut({ scope: 'local' });
        },
      }));
    }

    if (estado.enMenu) {
      return mostrar(pantallaMenu({
        alEntrar: () => { estado.enMenu = false; avanzar(); },
        alOpciones: () => { estado.enOpciones = true; avanzar(); },
      }));
    }

    if (!estado.sesion) {
      estado.perfil = null;
      estado.personaje = null;
      pintarCabecera();
      return mostrar(pantallaAcceso({ alVolver: irAlMenu }));
    }

    await cargarDatos();
    pintarCabecera();

    if (!estado.perfil) {
      throw new Error('Tu cuenta no tiene perfil de jugador. Sal y vuelve a entrar; si sigue pasando, avisa al administrador.');
    }
    if (!estado.perfil.usuario) {
      return mostrar(pantallaUsuario(estado.perfil, () => avanzar()));
    }

    if (!estado.personaje) {
      return mostrar(await pantallaEditor({
        perfil: estado.perfil,
        alSalir: irAlMenu,
        alCrear: () => avanzar(),
      }));
    }

    // Documento de identidad: se enseña al terminar de crear el personaje, antes del test.
    if (!estado.personaje.test_hecho_en && !estado.dniVisto) {
      await mostrar(await pantallaDni(estado.personaje, estado.perfil, () => { estado.dniVisto = true; avanzar(); }));
      return sonido.periodico();
    }

    // Test ideológico: obligatorio la primera vez, repetible desde el panel.
    if (!estado.personaje.test_hecho_en || estado.repitiendoTest) {
      const terminar = () => { estado.repitiendoTest = false; avanzar(); };
      return mostrar(await pantallaTest(estado.personaje, {
        alTerminar: terminar,
        alCancelar: estado.repitiendoTest ? terminar : null,
      }));
    }

    if (!estado.personaje.bienvenida_vista) {
      await mostrar(await pantallaPeriodico(async () => {
        await supabase.rpc('marcar_bienvenida_vista');
        avanzar();
      }));
      return sonido.periodico();
    }

    return mostrar(await pantallaPanel(estado.personaje, {
      alRepetirTest: () => { estado.repitiendoTest = true; avanzar(); },
    }));
  } catch (error) {
    console.error(error);
    mostrar(el('section', { class: 'tarjeta' },
      el('h2', {}, 'Algo ha fallado'),
      el('p', {}, 'No se ha podido cargar el juego. Comprueba tu conexión y vuelve a intentarlo.'),
      el('p', { class: 'nota' }, error.message || String(error)),
      el('button', { class: 'boton', onclick: () => avanzar() }, 'Reintentar'),
    ));
  }
}

// Arranque: sonido y controles de la cabecera.
instalarSonido();
pintarControlesSonido();
// Pulsar el nombre POLSIM de la cabecera lleva al menú de inicio.
const marca = document.querySelector('.marca');
marca.setAttribute('role', 'button');
marca.setAttribute('tabindex', '0');
marca.title = 'Volver al menú de inicio';
marca.addEventListener('click', irAlMenu);
marca.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); irAlMenu(); } });

// Escuchar cambios de sesión (entrar / salir / confirmar email).
let ultimoUsuario;
supabase.auth.onAuthStateChange((_evento, sesion) => {
  estado.sesion = sesion;
  const usuario = sesion?.user?.id ?? null;
  if (usuario === ultimoUsuario) return; // refresco de token: no hace falta repintar
  // Al cerrar sesión se vuelve al menú de inicio.
  if (!usuario && ultimoUsuario) { estado.enMenu = true; estado.enOpciones = false; }
  ultimoUsuario = usuario;
  estado.repitiendoTest = false;
  estado.dniVisto = false;
  // Fuera del callback para no bloquear el cliente de Supabase.
  setTimeout(avanzar, 0);
});
