// Tipografías (van dentro de la web, sin pedir nada a servicios externos)
import './fuentes.css';                                  // títulos y texto (solo letras latinas)
import '@fontsource/courier-prime/latin-400.css';         // máquina de escribir (DNI, examen)
import '@fontsource/courier-prime/latin-ext-400.css';
import '@fontsource/courier-prime/latin-700.css';
import '@fontsource/courier-prime/latin-ext-700.css';
import '@fontsource/mrs-saint-delafield/latin-400.css';   // firmas
import '@fontsource/mrs-saint-delafield/latin-ext-400.css';

import './preferencias.js'; // aplica animaciones y tamaño de texto antes de pintar nada
import { supabase } from './supabase.js';
import { el, esperar, reducirMovimiento } from './util.js';
import { instalarSonido, sonido } from './sonido.js';
import { pantallaOpciones } from './pantallas/opciones.js';
import { pantallaMenu } from './pantallas/menu.js';
import { pantallaAcceso } from './pantallas/acceso.js';
import { pantallaUsuario } from './pantallas/usuario.js';
import { pantallaEditor } from './pantallas/editor.js';
import { pantallaDni } from './pantallas/dni.js';
import { pantallaTest } from './pantallas/test.js';
import { pantallaPeriodico } from './pantallas/periodico.js';
import { pantallaJuego } from './pantallas/juego.js';
import { pantallaFundar, pantallaPrograma } from './pantallas/fundar.js';
import { campanaNotificaciones, pararNotificaciones } from './notificaciones.js';
import { relojCabecera, pararReloj } from './reloj.js';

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
  fundando: false,       // está rellenando la fundación de un partido
  editandoPrograma: false, // el líder está cambiando el programa de su partido
  seccion: 'inicio',     // sección de la barra lateral: 'inicio' | 'perfil' | 'partido' | 'congreso' | 'admin'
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

function pintarCabecera() {
  cabeceraDerecha.replaceChildren();
  if (!estado.sesion) { pararReloj(); return pararNotificaciones(); }
  if (estado.personaje) cabeceraDerecha.append(relojCabecera());
  const etiqueta = estado.perfil?.usuario
    ? `${estado.perfil.usuario}#${estado.perfil.numero}`
    : estado.sesion.user.email;
  if (estado.personaje) cabeceraDerecha.append(campanaNotificaciones(estado.personaje, { alAbrirChatPartido: irAlChatPartido, alAbrirPerfil: irAlPerfil }));
  else pararNotificaciones();
  cabeceraDerecha.append(
    el('span', { class: 'cabecera-usuario' }, etiqueta),
    el('button', { class: 'boton-enlace', onclick: cerrarSesion }, 'Salir'),
  );
}

async function cerrarSesion() {
  await supabase.auth.signOut();
}

/** Desde una notificación: abre Mi partido, donde está el chat. */
function irAlChatPartido() {
  irASeccion('partido');
}

/** Desde el aviso de un logro: abre el Perfil (con la influencia ya al día). */
function irAlPerfil() {
  irASeccion('perfil');
}

function irASeccion(seccion) {
  estado.enMenu = false;
  estado.enOpciones = false;
  estado.fundando = false;
  estado.editandoPrograma = false;
  estado.repitiendoTest = false;
  estado.seccion = seccion;
  avanzar();
}

/** Vuelve al menú de inicio. */
function irAlMenu() {
  estado.enMenu = true;
  estado.enOpciones = false;
  estado.fundando = false;
  estado.editandoPrograma = false;
  avanzar();
}

async function cargarDatos() {
  const [perfil, personaje] = await Promise.all([
    supabase.from('perfiles').select('numero, usuario, admin').maybeSingle(),
    supabase.from('personajes').select('*').maybeSingle(),
  ]);
  if (perfil.error) throw perfil.error;
  if (personaje.error) throw personaje.error;
  estado.perfil = perfil.data;
  estado.personaje = personaje.data;
}

/** Decide qué pantalla toca según el progreso del jugador. */
async function avanzar() {
  try {
    if (estado.enOpciones) {
      if (estado.sesion) { await cargarDatos(); pintarCabecera(); }
      return mostrar(pantallaOpciones({
        sesion: estado.sesion,
        perfil: estado.perfil,
        personaje: estado.personaje,
        alVolver: irAlMenu,
        alEntrar: () => { estado.enOpciones = false; estado.enMenu = false; avanzar(); },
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

    const alPanel = () => { estado.fundando = false; estado.editandoPrograma = false; avanzar(); };

    if (estado.fundando && !estado.personaje.partido_id) {
      return mostrar(await pantallaFundar({
        personaje: estado.personaje,
        alSalir: alPanel,
        alFundar: () => { estado.seccion = 'partido'; alPanel(); },
      }));
    }

    if (estado.editandoPrograma && estado.personaje.partido_id) {
      return mostrar(await pantallaPrograma({ personaje: estado.personaje, alVolver: alPanel, alGuardar: alPanel }));
    }

    return mostrar(await pantallaJuego(estado.personaje, {
      seccion: estado.seccion,
      perfil: estado.perfil,
      alCambiarSeccion: (s) => { estado.seccion = s; },
      alRepetirTest: () => { estado.repitiendoTest = true; avanzar(); },
      alFundar: () => { estado.fundando = true; avanzar(); },
      alCambiarPrograma: () => { estado.editandoPrograma = true; avanzar(); },
      alRecargar: () => avanzar(),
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

// Arranque: sonido (se ajusta en Opciones).
instalarSonido();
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
  estado.fundando = false;
  estado.editandoPrograma = false;
  estado.seccion = 'inicio';
  // Fuera del callback para no bloquear el cliente de Supabase.
  setTimeout(avanzar, 0);
});
