import { supabase } from '../supabase.js';
import { el, num, coronas, mostrarError, nombreOcupacion } from '../util.js';
import { sonido } from '../sonido.js';

/**
 * Creación de personaje: nombre, apellidos, género, edad, ocupación y
 * circunscripción en la que vive (docs/DISENO.md §3.2).
 */
export async function pantallaPersonaje(paisCodigo, { alCrear, alVolver }) {
  const { data: pais, error: e1 } = await supabase
    .from('paises').select('id, nombre').eq('codigo', paisCodigo).single();
  if (e1) throw e1;
  const [{ data: ocupaciones, error: e2 }, { data: circs, error: e3 }] = await Promise.all([
    supabase.from('ocupaciones').select('*').order('orden'),
    supabase.from('circunscripciones')
      .select('codigo, nombre, descripcion, poblacion')
      .eq('pais_id', pais.id)
      .order('poblacion', { ascending: false }),
  ]);
  if (e2 || e3) throw e2 || e3;

  let genero = 'hombre';

  // --- Nombre y apellidos -------------------------------------------------
  const nombre = el('input', { id: 'nombre', maxlength: '30', autocomplete: 'off', required: true });
  const apellidos = el('input', { id: 'apellidos', maxlength: '50', autocomplete: 'off', required: true });

  // --- Género: interruptor hombre (azul) / mujer (rosa) ----------------------
  const etiquetaHombre = el('span', { class: 'genero-opcion hombre activo' }, 'Hombre');
  const etiquetaMujer = el('span', { class: 'genero-opcion mujer' }, 'Mujer');
  const interruptor = el('button', {
    type: 'button',
    id: 'genero',
    class: 'interruptor hombre',
    role: 'switch',
    'aria-checked': 'false',
    'aria-label': 'Género: hombre',
    'data-sonido': 'propio',
    onclick: () => cambiarGenero(genero === 'hombre' ? 'mujer' : 'hombre'),
  }, el('span', { class: 'interruptor-bola' }));

  function cambiarGenero(nuevo) {
    if (nuevo === genero) return;
    genero = nuevo;
    sonido.interruptor(genero === 'mujer');
    const mujer = genero === 'mujer';
    interruptor.className = `interruptor ${genero}`;
    interruptor.setAttribute('aria-checked', String(mujer));
    interruptor.setAttribute('aria-label', `Género: ${genero}`);
    etiquetaHombre.classList.toggle('activo', !mujer);
    etiquetaMujer.classList.toggle('activo', mujer);
    for (const [codigo, texto] of nombresOcupacion) {
      texto.textContent = nombreOcupacion(ocupaciones.find((o) => o.codigo === codigo), genero);
    }
  }
  etiquetaHombre.addEventListener('click', () => cambiarGenero('hombre'));
  etiquetaMujer.addEventListener('click', () => cambiarGenero('mujer'));

  // --- Edad: deslizador 18–80 -------------------------------------------------
  const edadValor = el('strong', { class: 'edad-valor' }, '35');
  const edad = el('input', {
    id: 'edad', type: 'range', min: '18', max: '80', step: '1', value: '35', class: 'deslizador',
    oninput: () => {
      edadValor.textContent = edad.value;
      pintarRelleno();
      // pequeño "salto" del número
      edadValor.classList.remove('salto');
      void edadValor.offsetWidth;
      edadValor.classList.add('salto');
    },
  });
  // La parte recorrida del deslizador se pinta de color
  const pintarRelleno = () => edad.style.setProperty('--pct', `${((edad.value - 18) / (80 - 18)) * 100}%`);
  pintarRelleno();

  // --- Ocupación ----------------------------------------------------------------
  const nombresOcupacion = new Map();
  const listaOcupaciones = el('div', { class: 'opciones opciones-ocupacion' },
    ocupaciones.map((o) => {
      const texto = el('span', { class: 'opcion-titulo' }, nombreOcupacion(o, genero));
      nombresOcupacion.set(o.codigo, texto);
      return el('label', { class: 'opcion' },
        el('input', { type: 'radio', name: 'ocupacion', value: o.codigo, required: true }),
        el('span', { class: 'opcion-cuerpo' },
          texto,
          el('span', { class: 'opcion-datos' },
            el('span', {}, `+${num(o.influencia_inicial)} influencia`),
            el('span', {}, coronas(o.patrimonio_inicial)),
          ),
        ),
      );
    }),
  );

  // --- Circunscripción de residencia -------------------------------------------
  const listaCircs = el('div', { class: 'opciones opciones-circ' },
    circs.map((c) => el('label', { class: 'opcion' },
      el('input', { type: 'radio', name: 'circunscripcion', value: c.codigo, required: true }),
      el('span', { class: 'opcion-cuerpo' },
        el('span', { class: 'opcion-titulo' }, c.nombre),
        el('span', { class: 'opcion-texto' }, c.descripcion),
        el('span', { class: 'opcion-datos' }, el('span', {}, `${num(c.poblacion)} habitantes`)),
      ),
    )),
  );

  const error = el('p', { class: 'error', role: 'alert', hidden: true });
  const enviar = el('button', { class: 'boton', type: 'submit' }, 'Crear personaje');

  async function alEnviar(e) {
    e.preventDefault();
    mostrarError(error, '');
    const formulario = e.currentTarget;
    enviar.disabled = true;
    const { error: err } = await supabase.rpc('crear_personaje', {
      p_pais: paisCodigo,
      p_nombre: nombre.value,
      p_apellidos: apellidos.value,
      p_genero: genero,
      p_edad: Number(edad.value),
      p_ocupacion: formulario.elements.ocupacion.value,
      p_circunscripcion: formulario.elements.circunscripcion.value,
    });
    enviar.disabled = false;
    if (err) return mostrarError(error, err.message);
    sonido.exito();
    alCrear();
  }

  return el('section', {},
    el('button', { class: 'boton-enlace', onclick: alVolver }, '← Cambiar de país'),
    el('h2', {}, `Tu vida en ${pais.nombre}`),
    el('p', {}, 'Así te conocerán los demás. Elige bien: solo puedes tener un personaje.'),
    el('form', { class: 'tarjeta formulario formulario-ancho', onsubmit: alEnviar },
      el('fieldset', { class: 'grupo' },
        el('legend', {}, 'Quién eres'),
        el('div', { class: 'fila-campos' },
          el('div', { class: 'campo' }, el('label', { for: 'nombre' }, 'Nombre'), nombre),
          el('div', { class: 'campo' }, el('label', { for: 'apellidos' }, 'Apellidos'), apellidos),
        ),
        el('div', { class: 'fila-campos' },
          el('div', { class: 'campo' },
            el('label', { for: 'genero' }, 'Género'),
            el('div', { class: 'genero' }, etiquetaHombre, interruptor, etiquetaMujer),
          ),
          el('div', { class: 'campo' },
            el('label', { for: 'edad' }, 'Edad: ', edadValor, ' años'),
            edad,
            el('div', { class: 'deslizador-extremos' }, el('span', {}, '18'), el('span', {}, '80')),
          ),
        ),
      ),
      el('fieldset', { class: 'grupo' },
        el('legend', {}, 'A qué te dedicas'),
        el('p', { class: 'nota' }, 'Tu ocupación decide con cuánta influencia y cuántas coronas empiezas.'),
        listaOcupaciones,
      ),
      el('fieldset', { class: 'grupo' },
        el('legend', {}, 'Dónde vives'),
        el('p', { class: 'nota' }, 'Votarás en esta circunscripción. Podrás mudarte más adelante.'),
        listaCircs,
      ),
      error,
      enviar,
    ),
  );
}
