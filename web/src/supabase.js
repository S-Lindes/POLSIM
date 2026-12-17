import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

/** Traduce los errores más habituales de Supabase Auth al español. */
export function mensajeError(error) {
  if (!error) return '';
  const m = error.message || String(error);
  const traducciones = [
    [/invalid login credentials/i, 'Email o contraseña incorrectos.'],
    [/email not confirmed/i, 'Tienes que confirmar tu email antes de entrar. Revisa tu correo.'],
    [/user already registered/i, 'Ya existe una cuenta con ese email.'],
    [/password should be at least/i, 'La contraseña es demasiado corta (mínimo 8 caracteres).'],
    [/password should contain/i, 'La contraseña debe contener minúsculas, mayúsculas, números y símbolos.'],
    [/weak.?password|pwned|known to be weak/i, 'Esa contraseña es demasiado común. Elige otra.'],
    [/unable to validate email address|invalid format/i, 'Ese email no es válido.'],
    [/rate limit|too many requests/i, 'Demasiados intentos. Espera unos minutos y vuelve a probar.'],
    [/failed to fetch|network/i, 'No se puede conectar con el servidor. Revisa tu conexión.'],
  ];
  for (const [patron, texto] of traducciones) if (patron.test(m)) return texto;
  return m;
}
