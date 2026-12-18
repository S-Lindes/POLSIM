import { supabase, mensajeError } from '../supabase.js';
import { el, mostrarError, iconos } from '../util.js';

/** Requisitos de la contraseña al crear cuenta. */
const REQUISITOS = [
  { texto: '8 o más caracteres', ok: (c) => [...c].length >= 8 },
  { texto: 'Un número', ok: (c) => /\p{N}/u.test(c) },
  { texto: 'Una mayúscula', ok: (c) => /\p{Lu}/u.test(c) },
  { texto: 'Una minúscula', ok: (c) => /\p{Ll}/u.test(c) },
  { texto: 'Un símbolo (por ejemplo ! ? @ # $ % & *)', ok: (c) => /[^\p{L}\p{N}\s]/u.test(c) },
];
export const claveValida = (c) => REQUISITOS.every((r) => r.ok(c));

/** Formato de nombre de usuario (igual que en la base de datos). */
export const USUARIO_PATRON = /^[\p{L}\p{N}_.]{3,20}$/u;

/** Campo de contraseña con botón para mostrarla u ocultarla. */
function campoClave(id, autocomplete) {
  const input = el('input', { type: 'password', id, autocomplete, required: true });
  const boton = el('button', {
    type: 'button', class: 'boton-ojo', 'aria-label': 'Mostrar contraseña', 'aria-pressed': 'false',
    onclick: () => {
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      boton.textContent = visible ? 'Ocultar' : 'Mostrar';
      boton.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
      boton.setAttribute('aria-pressed', String(visible));
    },
  }, 'Mostrar');
  return { input, nodo: el('div', { class: 'campo-clave' }, input, boton) };
}

/** Pantalla de inicio de sesión y registro. */
export function pantallaAcceso({ alVolver } = {}) {
  let modo = 'entrar'; // 'entrar' | 'registro'

  const contenedor = el('div', { class: 'tarjeta formulario-contenedor' });

  function pintar() {
    const formulario = modo === 'entrar' ? formularioEntrar() : formularioRegistro();
    if (contenedor.firstChild) formulario.classList.add('cambio-suave'); // al cambiar entre entrar y registro
    contenedor.replaceChildren(formulario);
  }
  function cambiarA(nuevo) { modo = nuevo; pintar(); }

  // ----------------------------------------------------------- Google
  function botonGoogle() {
    const error = el('p', { class: 'error', role: 'alert', hidden: true });
    const boton = el('button', {
      type: 'button', class: 'boton boton-google',
      onclick: async () => {
        mostrarError(error, '');
        const { error: err } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: window.location.origin },
        });
        if (err) {
          mostrarError(error, /not enabled|unsupported provider/i.test(err.message)
            ? 'El acceso con Google todavía no está activado.'
            : mensajeError(err));
        }
      },
    }, el('span', { class: 'logo-google', 'aria-hidden': 'true' }, 'G'), 'Continuar con Google');
    return [boton, error, el('div', { class: 'separador' }, el('span', {}, 'o'))];
  }

  // ----------------------------------------------------------- Entrar
  function formularioEntrar() {
    const ident = el('input', { id: 'ident', autocomplete: 'username', required: true,
      placeholder: 'tu@email.com  o  Usuario#123' });
    const clave = campoClave('clave', 'current-password');
    const error = el('p', { class: 'error', role: 'alert', hidden: true });
    const enviar = el('button', { class: 'boton', type: 'submit' }, 'Entrar');

    async function alEnviar(e) {
      e.preventDefault();
      mostrarError(error, '');
      enviar.disabled = true;
      try {
        let email = ident.value.trim();
        if (!email.includes('@')) {
          // Es un nombre de usuario: pedir al servidor el email (solo si la contraseña es correcta)
          const { data, error: err } = await supabase.rpc('email_para_login', {
            p_identificador: email, p_clave: clave.input.value,
          });
          if (err) throw err;
          if (!data.ok) return mostrarError(error, data.error);
          email = data.email;
        }
        const { error: err } = await supabase.auth.signInWithPassword({ email, password: clave.input.value });
        if (err) throw err;
        // main.js cambia de pantalla al detectar la sesión.
      } catch (err) {
        mostrarError(error, mensajeError(err));
      } finally {
        enviar.disabled = false;
      }
    }

    return el('form', { class: 'formulario', onsubmit: alEnviar },
      el('h2', {}, 'Iniciar sesión'),
      ...botonGoogle(),
      el('label', { for: 'ident' }, 'Email o nombre de usuario'), ident,
      el('label', { for: 'clave' }, 'Contraseña'), clave.nodo,
      error,
      enviar,
      el('p', { class: 'nota' }, '¿Es tu primera vez? ',
        el('button', { class: 'boton-enlace', type: 'button', onclick: () => cambiarA('registro') }, 'Crea una cuenta')),
    );
  }

  // ----------------------------------------------------------- Registro
  function formularioRegistro() {
    const usuario = el('input', { id: 'usuario', maxlength: '20', autocomplete: 'nickname', required: true });
    const email = el('input', { type: 'email', id: 'email', autocomplete: 'email', required: true });
    const clave = campoClave('clave', 'new-password');
    const lista = el('ul', { class: 'requisitos', 'aria-live': 'polite' });
    const error = el('p', { class: 'error', role: 'alert', hidden: true });
    const aviso = el('p', { class: 'aviso', hidden: true });
    const enviar = el('button', { class: 'boton', type: 'submit' }, 'Crear cuenta');

    function pintarRequisitos() {
      const c = clave.input.value;
      lista.replaceChildren(...REQUISITOS.map((r) => {
        const ok = r.ok(c);
        return el('li', { class: ok ? 'cumple' : '' }, el('span', { class: 'req-icono' }, ok ? iconos.hecho() : iconos.pendiente()),
          r.texto, el('span', { class: 'solo-lector' }, ok ? ' (cumplido)' : ' (pendiente)'));
      }));
    }
    clave.input.addEventListener('input', pintarRequisitos);
    pintarRequisitos();

    async function alEnviar(e) {
      e.preventDefault();
      mostrarError(error, '');
      aviso.hidden = true;
      const nombre = usuario.value.trim();
      if (!USUARIO_PATRON.test(nombre)) {
        return mostrarError(error, 'El nombre de usuario debe tener entre 3 y 20 caracteres: letras, números, "_" o ".".');
      }
      if (!claveValida(clave.input.value)) {
        return mostrarError(error, 'La contraseña no cumple todos los requisitos.');
      }
      enviar.disabled = true;
      try {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.value.trim(),
          password: clave.input.value,
          options: { data: { usuario: nombre }, emailRedirectTo: window.location.origin },
        });
        if (err) throw err;
        if (!data.session) {
          aviso.textContent = 'Te hemos enviado un email para confirmar tu cuenta. Ábrelo en este mismo ordenador y volverás aquí.';
          aviso.hidden = false;
        }
      } catch (err) {
        mostrarError(error, mensajeError(err));
      } finally {
        enviar.disabled = false;
      }
    }

    return el('form', { class: 'formulario', onsubmit: alEnviar },
      el('h2', {}, 'Crear cuenta'),
      ...botonGoogle(),
      el('label', { for: 'usuario' }, 'Nombre de usuario'), usuario,
      el('p', { class: 'nota ayuda' }, 'Puede repetirse: te identificará tu número de jugador (por ejemplo, Sergio#0).'),
      el('label', { for: 'email' }, 'Email'), email,
      el('label', { for: 'clave' }, 'Contraseña'), clave.nodo,
      lista,
      error, aviso,
      enviar,
      el('p', { class: 'nota' }, '¿Ya tienes cuenta? ',
        el('button', { class: 'boton-enlace', type: 'button', onclick: () => cambiarA('entrar') }, 'Inicia sesión')),
    );
  }

  pintar();

  return el('section', { class: 'portada-acceso' },
    el('div', { class: 'portada-texto' },
      alVolver && el('button', { class: 'boton-enlace volver-menu', type: 'button', onclick: alVolver }, iconos.atras(), 'Volver al menú'),
      el('p', { class: 'antetitulo' }, 'Astoria · Año I de la Transición'),
      el('h1', {}, 'La dictadura ha caído.', el('br'), 'Ahora gobierna el pueblo.'),
      el('p', {}, 'POLSIM es un simulador político por turnos diarios. Crea tu personaje, funda un partido o únete a uno, haz campaña y lucha por un escaño en las primeras Cortes Constituyentes de Astoria. O quédate en casa y sufre lo que decidan los demás.'),
    ),
    contenedor,
  );
}
