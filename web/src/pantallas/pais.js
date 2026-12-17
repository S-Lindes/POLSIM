import { supabase } from '../supabase.js';
import { el, num } from '../util.js';

/** Elegir en qué país jugar. De momento solo existe Astoria. */
export async function pantallaPais(alElegir) {
  const [{ data: paises, error }, { data: circ, error: err2 }] = await Promise.all([
    supabase.from('paises').select('id, codigo, nombre, forma_estado').eq('activo', true).order('id'),
    supabase.from('circunscripciones').select('pais_id, poblacion, escanos'),
  ]);
  if (error || err2) throw error || err2;

  const tarjetas = paises.map((p) => {
    const suyas = circ.filter((c) => c.pais_id === p.id);
    const poblacion = suyas.reduce((a, c) => a + c.poblacion, 0);
    const escanos = suyas.reduce((a, c) => a + c.escanos, 0);
    return el('button', { class: 'tarjeta tarjeta-pais', onclick: () => alElegir(p.codigo) },
      el('h3', {}, p.nombre),
      el('p', { class: 'nota' }, p.forma_estado),
      el('ul', { class: 'datos' },
        el('li', {}, el('strong', {}, num(poblacion)), ' habitantes'),
        el('li', {}, el('strong', {}, suyas.length), ' circunscripciones'),
        el('li', {}, el('strong', {}, escanos), ' escaños en las Cortes'),
      ),
      el('span', { class: 'boton' }, `Jugar en ${p.nombre}`),
    );
  });

  return el('section', {},
    el('h2', {}, '¿Dónde quieres vivir?'),
    el('p', {}, 'Elige el país en el que vivirá tu personaje. Con el tiempo se abrirán nuevos países.'),
    el('div', { class: 'rejilla' }, tarjetas),
  );
}
