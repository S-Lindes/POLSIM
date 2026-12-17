import { supabase } from '../supabase.js';
import { el, num, mostrarError } from '../util.js';

/** Creación de personaje: nombre, apellidos, edad y ocupación. */
export async function pantallaPersonaje(paisCodigo, { alCrear, alVolver }) {
  const [{ data: pais, error: e1 }, { data: ocupaciones, error: e2 }] = await Promise.all([
    supabase.from('paises').select('nombre').eq('codigo', paisCodigo).single(),
    supabase.from('ocupaciones').select('*').order('orden'),
  ]);
  if (e1 || e2) throw e1 || e2;

  const nombre = el('input', { id: 'nombre', maxlength: '30', autocomplete: 'off', required: true });
  const apellidos = el('input', { id: 'apellidos', maxlength: '50', autocomplete: 'off', required: true });
  const edad = el('input', { id: 'edad', type: 'number', min: '18', max: '80', value: '35', required: true });
  const ocupacion = el('select', { id: 'ocupacion', required: true },
    el('option', { value: '' }, 'Elige una ocupación…'),
    ocupaciones.map((o) => el('option', { value: o.codigo }, o.nombre)),
  );
  const detalle = el('div', { class: 'detalle-ocupacion', hidden: true });
  const error = el('p', { class: 'error', role: 'alert', hidden: true });
  const enviar = el('button', { class: 'boton', type: 'submit' }, 'Crear personaje');

  ocupacion.addEventListener('change', () => {
    const o = ocupaciones.find((x) => x.codigo === ocupacion.value);
    detalle.hidden = !o;
    if (!o) return;
    detalle.replaceChildren(
      el('p', { class: 'nota' }, o.descripcion),
      el('ul', { class: 'datos' },
        el('li', {}, 'Influencia inicial: ', el('strong', {}, num(o.influencia_inicial))),
        el('li', {}, 'Patrimonio inicial: ', el('strong', {}, num(o.patrimonio_inicial))),
      ),
    );
  });

  async function alEnviar(e) {
    e.preventDefault();
    mostrarError(error, '');
    enviar.disabled = true;
    const { error: err } = await supabase.rpc('crear_personaje', {
      p_pais: paisCodigo,
      p_nombre: nombre.value,
      p_apellidos: apellidos.value,
      p_edad: Number(edad.value),
      p_ocupacion: ocupacion.value,
    });
    enviar.disabled = false;
    if (err) return mostrarError(error, err.message);
    alCrear();
  }

  return el('section', {},
    el('button', { class: 'boton-enlace', onclick: alVolver }, '← Cambiar de país'),
    el('h2', {}, `Tu vida en ${pais.nombre}`),
    el('p', {}, 'Así te conocerán los demás. Elige bien: solo puedes tener un personaje.'),
    el('form', { class: 'tarjeta formulario', onsubmit: alEnviar },
      el('label', { for: 'nombre' }, 'Nombre'), nombre,
      el('label', { for: 'apellidos' }, 'Apellidos'), apellidos,
      el('label', { for: 'edad' }, 'Edad (18–80)'), edad,
      el('label', { for: 'ocupacion' }, 'Ocupación'), ocupacion,
      detalle,
      error,
      enviar,
    ),
  );
}
