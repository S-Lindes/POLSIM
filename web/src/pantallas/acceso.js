import { supabase, mensajeError } from '../supabase.js';
import { el, mostrarError } from '../util.js';

/** Pantalla de inicio de sesión y registro. */
export function pantallaAcceso() {
  let modo = 'entrar'; // 'entrar' | 'registro'

  const titulo = el('h2', {});
  const email = el('input', { type: 'email', id: 'email', autocomplete: 'email', required: true });
  const clave = el('input', { type: 'password', id: 'clave', minlength: '6', required: true });
  const error = el('p', { class: 'error', role: 'alert', hidden: true });
  const aviso = el('p', { class: 'aviso', hidden: true });
  const enviar = el('button', { class: 'boton', type: 'submit' });
  const cambiar = el('button', { class: 'boton-enlace', type: 'button', onclick: alternar });
  const pregunta = el('span', {});

  function pintar() {
    const registro = modo === 'registro';
    titulo.textContent = registro ? 'Crear cuenta' : 'Iniciar sesión';
    enviar.textContent = registro ? 'Crear cuenta' : 'Entrar';
    pregunta.textContent = registro ? '¿Ya tienes cuenta? ' : '¿Es tu primera vez? ';
    cambiar.textContent = registro ? 'Inicia sesión' : 'Crea una cuenta';
    clave.autocomplete = registro ? 'new-password' : 'current-password';
    mostrarError(error, '');
    aviso.hidden = true;
  }

  function alternar() {
    modo = modo === 'entrar' ? 'registro' : 'entrar';
    pintar();
  }

  async function alEnviar(e) {
    e.preventDefault();
    mostrarError(error, '');
    aviso.hidden = true;
    enviar.disabled = true;
    try {
      if (modo === 'registro') {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.value.trim(),
          password: clave.value,
          options: { emailRedirectTo: window.location.origin },
        });
        if (err) throw err;
        if (!data.session) {
          aviso.textContent = 'Te hemos enviado un email para confirmar tu cuenta. Ábrelo y vuelve aquí.';
          aviso.hidden = false;
        }
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.value.trim(),
          password: clave.value,
        });
        if (err) throw err;
      }
      // Si hay sesión, main.js cambia de pantalla automáticamente.
    } catch (err) {
      mostrarError(error, mensajeError(err));
    } finally {
      enviar.disabled = false;
    }
  }

  pintar();

  return el('section', { class: 'portada-acceso' },
    el('div', { class: 'portada-texto' },
      el('p', { class: 'antetitulo' }, 'Astoria · Año I de la Transición'),
      el('h1', {}, 'La dictadura ha caído.', el('br'), 'Ahora gobierna el pueblo.'),
      el('p', {}, 'POLSIM es un simulador político por turnos diarios. Crea tu personaje, funda un partido o únete a uno, haz campaña y lucha por un escaño en las primeras Cortes Constituyentes de Astoria. O quédate en casa y sufre lo que decidan los demás.'),
    ),
    el('form', { class: 'tarjeta formulario', onsubmit: alEnviar },
      titulo,
      el('label', { for: 'email' }, 'Email'), email,
      el('label', { for: 'clave' }, 'Contraseña'), clave,
      error, aviso,
      enviar,
      el('p', { class: 'nota' }, pregunta, cambiar),
    ),
  );
}
