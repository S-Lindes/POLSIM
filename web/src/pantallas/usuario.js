import { supabase } from '../supabase.js';
import { el, mostrarError } from '../util.js';
import { USUARIO_PATRON } from './acceso.js';

/** Elegir nombre de usuario (cuentas creadas con Google o anteriores a los nombres de usuario). */
export function pantallaUsuario(perfil, alElegir) {
  const usuario = el('input', { id: 'usuario', maxlength: '20', autocomplete: 'nickname', required: true });
  const error = el('p', { class: 'error', role: 'alert', hidden: true });
  const enviar = el('button', { class: 'boton', type: 'submit' }, 'Guardar');
  const vista = el('strong', {}, `…#${perfil.numero}`);

  usuario.addEventListener('input', () => {
    vista.textContent = `${usuario.value.trim() || '…'}#${perfil.numero}`;
  });

  async function alEnviar(e) {
    e.preventDefault();
    mostrarError(error, '');
    const nombre = usuario.value.trim();
    if (!USUARIO_PATRON.test(nombre)) {
      return mostrarError(error, 'El nombre de usuario debe tener entre 3 y 20 caracteres: letras, números, "_" o ".".');
    }
    enviar.disabled = true;
    const { error: err } = await supabase.rpc('elegir_usuario', { p_usuario: nombre });
    enviar.disabled = false;
    if (err) return mostrarError(error, err.message);
    alElegir();
  }

  return el('section', {},
    el('h2', {}, 'Elige tu nombre de usuario'),
    el('p', {}, 'Es tu nombre como jugador (no el de tu personaje). Otros jugadores pueden usar el mismo: lo que te identifica es tu número.'),
    el('form', { class: 'tarjeta formulario', onsubmit: alEnviar },
      el('label', { for: 'usuario' }, 'Nombre de usuario'), usuario,
      el('p', { class: 'nota ayuda' }, 'Así te verán los demás: ', vista),
      error,
      enviar,
    ),
  );
}
