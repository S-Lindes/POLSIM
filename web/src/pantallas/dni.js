import { supabase } from '../supabase.js';
import { el, esperar, reducirMovimiento, iconos } from '../util.js';
import { sonido } from '../sonido.js';
import { tarjetaDni } from '../tarjeta-dni.js';

/**
 * Al terminar la creación: el DNI ya sellado entra girando y, a los 2 segundos,
 * aparece el botón para pasar al test ideológico.
 */
export async function pantallaDni(personaje, perfil, alContinuar) {
  const [{ data: ciudad, error: e1 }, { data: pais, error: e2 }] = await Promise.all([
    supabase.from('ciudades').select('nombre').eq('id', personaje.ciudad_id).single(),
    supabase.from('paises').select('codigo, nombre').eq('id', personaje.pais_id).single(),
  ]);
  if (e1 || e2) throw e1 || e2;

  const tarjeta = tarjetaDni({
    pais,
    numeroJugador: perfil.numero,
    datos: {
      nombre: personaje.nombre,
      apellidos: personaje.apellidos,
      genero: personaje.genero,
      // Año de nacimiento: año en que se creó el personaje menos su edad
      nacimiento: new Date(personaje.creado_en).getFullYear() - personaje.edad,
      residencia: ciudad.nombre,
    },
  });
  tarjeta.classList.add('carne-giro');

  const pie = el('div', { class: 'dni-pie', hidden: true },
    el('p', { class: 'dni-frase' }, 'Ahora falta saber qué piensas.'),
    el('button', { class: 'boton', onclick: alContinuar }, 'Continuar con el test ideológico', iconos.adelante()),
  );

  // A los 2 segundos de aparecer (más los 0,18 s que tarda en irse la pantalla anterior).
  esperar(reducirMovimiento() ? 0 : 2180).then(() => {
    pie.hidden = false;
    sonido.elegir();
    pie.querySelector('button').focus({ preventScroll: true });
  });

  return el('section', { class: 'pantalla-dni', 'data-entrada': 'propia' },
    el('p', { class: 'antetitulo' }, 'Registro civil'),
    el('h2', {}, 'Ya sabemos quién eres.'),
    tarjeta,
    pie,
  );
}
