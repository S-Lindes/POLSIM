import { supabase } from '../supabase.js';
import { el, num, coronas, mostrarError, esperar, reducirMovimiento, nombreOcupacion, icono } from '../util.js';
import { sonido } from '../sonido.js';
import { tarjetaDni } from '../tarjeta-dni.js';

/**
 * Creación de personaje, un paso por pantalla (docs/DISENO.md §3.2):
 *   1. DNI: nombre, apellidos, género y año de nacimiento (flechas ↑↓ para cambiar de país).
 *   2. Postales: dónde vives.
 *   3. Anuncios de trabajo: tu ocupación.
 * Las flechas ← → llevan al paso anterior o al siguiente.
 */

// Imágenes de las postales (en web/public/postales/). Una circunscripción nueva sin imagen
// usa un paisaje provisional dibujado con sus colores.
const IMAGENES_POSTALES = {
  alcacer: '/postales/alcacer.webp',
  aldama: '/postales/aldama.webp',
  silves: '/postales/silves.webp',
  haria: '/postales/haria.webp',
  monsaraz: '/postales/monsaraz.webp',
  monreal: '/postales/monreal.webp',
};

// Colores del paisaje provisional (cielo arriba, tierra abajo)
const COLORES_POSTALES = {
  alcacer: ['#f3b27a', '#c9573f', '#6b5a7a'],
  aldama: ['#f6e3a1', '#a7c26b', '#5f7d3a'],
  silves: ['#9fd3e6', '#4f9cc2', '#e3cf9a'],
  haria: ['#bfe8e2', '#53b3a8', '#f0dfae'],
  monsaraz: ['#c9cfe8', '#7d7fb0', '#4d5170'],
  monreal: ['#efe1b8', '#b9a46a', '#7c6a3d'],
};

const ANUNCIOS = [
  ['SE ALQUILA', 'piso luminoso en el centro de Alcácer. Tres habitaciones y balcón a la plaza. Razón: portería.'],
  ['CLASES DE ORATORIA', 'Aprenda a hablar en público antes de las elecciones. Primera clase gratuita.'],
  ['SE VENDE', 'máquina de escribir en perfecto estado. Ideal para redactar programas electorales.'],
  ['IMPRENTA SILVES', 'Carteles, panfletos y papeletas. Precios especiales para partidos nuevos.'],
  ['PERDIDO', 'paraguas negro en la plaza mayor de Monreal. Se gratificará su devolución.'],
  ['SASTRERÍA ALDAMA', 'Trajes a medida para su primera aparición en público. Entrega en 48 horas.'],
];

const PATRON_NOMBRE = /^\p{L}+([ '-]\p{L}+)*$/u;
const limpiar = (t) => t.trim().replace(/\s+/g, ' ');
/** "Abogada" → "abogada" para ir dentro de una frase; las siglas ("CEO…") se dejan igual. */
const enFrase = (t) => (/^\p{Lu}\p{Lu}/u.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));

export async function pantallaEditor({ perfil, alSalir, alCrear }) {
  const [paisesR, circsR, ocupR] = await Promise.all([
    supabase.from('paises').select('id, codigo, nombre').eq('activo', true).order('id'),
    supabase.from('circunscripciones').select('id, pais_id, codigo, nombre, descripcion, poblacion').order('poblacion', { ascending: false }),
    supabase.from('ocupaciones').select('*').order('orden'),
  ]);
  for (const r of [paisesR, circsR, ocupR]) if (r.error) throw r.error;
  const paises = paisesR.data;
  const ocupaciones = ocupR.data;

  const anio = new Date().getFullYear();
  const anioMin = anio - 80;
  const anioMax = anio - 18;

  // Borrador del personaje: se va rellenando paso a paso.
  const b = {
    pais: 0,
    nombre: '',
    apellidos: '',
    genero: 'hombre',
    nacimiento: anio - 35,
    circunscripcion: null,
    ocupacion: '',
  };
  const pais = () => paises[b.pais];
  const circs = () => circsR.data.filter((c) => c.pais_id === pais().id);
  const residencia = () => circs().find((c) => c.codigo === b.circunscripcion)?.nombre ?? null;

  const PASOS = ['Tu identidad', 'Dónde vives', 'Tu trabajo'];
  let paso = 0;
  let ocupado = false;

  // ------------------------------------------------------------ estructura
  const indicador = el('ol', { class: 'editor-pasos' });
  const contenido = el('div', { class: 'editor-contenido' });
  const error = el('p', { class: 'error editor-error', role: 'alert', hidden: true });

  const flecha = (lado) => {
    const izquierda = lado === 'izquierda';
    const texto = el('span', { class: 'flecha-texto' });
    const boton = el('button', {
      type: 'button',
      class: `flecha flecha-${lado}`,
      'data-sonido': 'propio',
      onclick: () => (izquierda ? atras() : adelante()),
    },
      el('span', { class: 'flecha-circulo' }, icono(['path', { d: izquierda ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6' }])),
      texto,
    );
    return { boton, texto };
  };
  const izq = flecha('izquierda');
  const der = flecha('derecha');

  const seccion = el('section', { class: 'editor' },
    indicador,
    el('div', { class: 'editor-escena' }, izq.boton, contenido, der.boton),
    error,
  );

  // Teclado: ← → para moverse (si no se está escribiendo)
  const alTeclado = (e) => {
    if (!seccion.isConnected) return document.removeEventListener('keydown', alTeclado);
    if (e.target.closest('input, select, textarea')) return;
    if (e.key === 'ArrowLeft') atras();
    if (e.key === 'ArrowRight') adelante();
  };
  document.addEventListener('keydown', alTeclado);

  // ------------------------------------------------------------ navegación
  function pintar(direccion = 0) {
    indicador.replaceChildren(...PASOS.map((t, i) => el('li', {
      class: i === paso ? 'actual' : i < paso ? 'hecho' : '',
      'aria-current': i === paso ? 'step' : null,
    }, el('span', {}, String(i + 1)), t)));
    izq.texto.textContent = paso === 0 ? 'Menú' : 'Atrás';
    izq.boton.setAttribute('aria-label', paso === 0 ? 'Volver al menú' : 'Paso anterior');
    der.texto.textContent = paso === PASOS.length - 1 ? 'Firmar' : 'Siguiente';
    der.boton.setAttribute('aria-label', paso === PASOS.length - 1 ? 'Crear el personaje' : 'Paso siguiente');
    der.boton.classList.toggle('final', paso === PASOS.length - 1);

    const vista = [pasoDni, pasoCiudad, pasoTrabajo][paso]();
    if (direccion) vista.classList.add(direccion > 0 ? 'entra-derecha' : 'entra-izquierda');
    contenido.replaceChildren(vista);
  }

  async function ir(nuevo) {
    if (ocupado || nuevo === paso) return;
    const direccion = nuevo > paso ? 1 : -1;
    mostrarError(error, '');
    sonido.pagina();
    if (!reducirMovimiento()) {
      ocupado = true;
      contenido.firstElementChild?.classList.add(direccion > 0 ? 'sale-izquierda' : 'sale-derecha');
      await esperar(190);
      ocupado = false;
    }
    paso = nuevo;
    pintar(direccion);
  }

  function atras() {
    if (ocupado) return;
    if (paso === 0) { sonido.click(); return alSalir(); }
    ir(paso - 1);
  }

  function adelante() {
    if (ocupado) return;
    const problema = [validarIdentidad, validarCiudad, validarTrabajo][paso]();
    if (problema) return mostrarError(error, problema);
    if (paso < PASOS.length - 1) return ir(paso + 1);
    crear();
  }

  // ------------------------------------------------------------ validación
  function validarIdentidad() {
    const n = limpiar(b.nombre);
    const a = limpiar(b.apellidos);
    if (n.length < 2 || n.length > 30 || !PATRON_NOMBRE.test(n)) return 'Escribe tu nombre en el DNI (de 2 a 30 letras).';
    if (a.length < 2 || a.length > 50 || !PATRON_NOMBRE.test(a)) return 'Escribe tus apellidos en el DNI (de 2 a 50 letras).';
    if (!Number.isInteger(b.nacimiento) || b.nacimiento < anioMin || b.nacimiento > anioMax) {
      return `El año de nacimiento debe estar entre ${anioMin} y ${anioMax} (de 18 a 80 años).`;
    }
    return '';
  }
  const validarCiudad = () => (b.circunscripcion ? '' : 'Elige una postal: la del lugar donde vives.');
  const validarTrabajo = () => (b.ocupacion ? '' : 'Elige un trabajo en el anuncio.');

  async function crear() {
    ocupado = true;
    der.boton.disabled = true;
    const { error: err } = await supabase.rpc('crear_personaje', {
      p_pais: pais().codigo,
      p_nombre: limpiar(b.nombre),
      p_apellidos: limpiar(b.apellidos),
      p_genero: b.genero,
      p_edad: anio - b.nacimiento,
      p_ocupacion: b.ocupacion,
      p_circunscripcion: b.circunscripcion,
    });
    ocupado = false;
    der.boton.disabled = false;
    if (err) {
      // Si el nombre ya existe, se vuelve al DNI para cambiarlo.
      if (/nombre/i.test(err.message)) await ir(0);
      return mostrarError(error, err.message);
    }
    sonido.exito();
    alCrear();
  }

  // ------------------------------------------------------------ paso 1: DNI
  function pasoDni() {
    const masPaises = paises.length > 1;
    const cambiarPais = (d) => {
      if (!masPaises) return;
      b.pais = (b.pais + d + paises.length) % paises.length;
      b.circunscripcion = null;
      pintar();
    };
    const flechaPais = (arriba) => el('button', {
      type: 'button', class: 'flecha-pais', disabled: !masPaises,
      title: masPaises ? (arriba ? 'País anterior' : 'País siguiente') : 'Pronto habrá más países',
      'aria-label': arriba ? 'País anterior' : 'País siguiente',
      onclick: () => cambiarPais(arriba ? -1 : 1),
    }, icono(['path', { d: arriba ? 'M18 15l-6-6-6 6' : 'M6 9l6 6 6-6' }]));

    const edad = el('p', { class: 'editor-nota' });
    const pintarEdad = () => {
      const anos = anio - b.nacimiento;
      edad.textContent = Number.isInteger(b.nacimiento) && anos >= 18 && anos <= 80
        ? `Tendrás ${anos} años.`
        : `Año de nacimiento entre ${anioMin} y ${anioMax}.`;
    };
    pintarEdad();

    return el('div', { class: 'paso paso-dni' },
      el('h2', {}, 'Rellena tu documento de identidad'),
      el('p', { class: 'editor-nota' }, 'Escribe directamente en el DNI. Las flechas de arriba y abajo cambian de país.'),
      el('div', { class: 'dni-con-paises' },
        flechaPais(true),
        tarjetaDni({
          pais: pais(), numeroJugador: perfil.numero, editable: true, anioMin, anioMax,
          datos: Object.assign(b, { residencia: residencia() }),
          alCambiar: () => { pintarEdad(); mostrarError(error, ''); },
        }),
        flechaPais(false),
      ),
      edad,
    );
  }

  // ------------------------------------------------------------ paso 2: postales
  function pasoCiudad() {
    const postales = circs().map((c, i) => {
      const [cielo, medio, tierra] = COLORES_POSTALES[c.codigo] ?? ['#ddd', '#aaa', '#888'];
      const imagen = IMAGENES_POSTALES[c.codigo];
      const elegida = b.circunscripcion === c.codigo;
      return el('button', {
        type: 'button',
        class: `postal${elegida ? ' elegida' : ''}`,
        role: 'radio',
        'aria-checked': String(elegida),
        'data-sonido': 'propio',
        style: `--giro: ${[-2, 1.5, -1, 2, -1.5, 1][i % 6]}deg`,
        onclick: () => {
          b.circunscripcion = c.codigo;
          sonido.elegir();
          mostrarError(error, '');
          contenido.querySelectorAll('.postal').forEach((p) => {
            const es = p === contenido.querySelectorAll('.postal')[i];
            p.classList.toggle('elegida', es);
            p.setAttribute('aria-checked', String(es));
          });
        },
      },
        el('span', {
          class: `postal-imagen${imagen ? ' con-foto' : ''}`,
          style: imagen
            ? `background-image: url("${imagen}")`
            : `--cielo: ${cielo}; --medio: ${medio}; --tierra: ${tierra}`,
        },
          el('span', { class: 'postal-saludo' }, 'Saludos desde'),
          el('span', { class: 'postal-nombre' }, c.nombre),
          el('span', { class: 'postal-sello', 'aria-hidden': 'true' }, 'Aquí vivo'),
        ),
        el('span', { class: 'postal-reverso' },
          el('span', { class: 'postal-texto' }, c.descripcion),
          el('span', { class: 'postal-datos' }, `${num(c.poblacion)} habitantes`),
        ),
      );
    });
    return el('div', { class: 'paso paso-ciudad' },
      el('h2', {}, '¿Dónde vives?'),
      el('p', { class: 'editor-nota' }, 'Elige una postal. Votarás en esa circunscripción; podrás mudarte más adelante.'),
      el('div', { class: 'postales', role: 'radiogroup', 'aria-label': 'Lugar de residencia' }, postales),
    );
  }

  // ------------------------------------------------------------ paso 3: anuncios de trabajo
  function pasoTrabajo() {
    const detalle = el('p', { class: 'anuncio-detalle' });
    const pintarDetalle = () => {
      const o = ocupaciones.find((x) => x.codigo === b.ocupacion);
      detalle.replaceChildren(...(o
        ? ['Se ofrece: ', el('strong', {}, `+${num(o.influencia_inicial)} de influencia`), ' y un patrimonio inicial de ',
          el('strong', {}, coronas(o.patrimonio_inicial)), '.']
        : ['Elija el puesto en la lista para conocer las condiciones.']));
    };
    const lista = el('select', {
      id: 'trabajo', class: 'anuncio-lista', 'aria-label': 'Puesto de trabajo',
      onchange: (e) => { b.ocupacion = e.target.value; pintarDetalle(); sonido.elegir(); mostrarError(error, ''); },
    },
      el('option', { value: '' }, '— elige un puesto —'),
      ocupaciones.map((o) => el('option', { value: o.codigo, selected: o.codigo === b.ocupacion }, enFrase(nombreOcupacion(o, b.genero)))),
    );
    pintarDetalle();

    const anuncio = ([titulo, texto]) => el('p', { class: 'anuncio-breve' }, el('strong', {}, titulo), ' ', texto);

    return el('div', { class: 'paso paso-trabajo' },
      el('article', { class: 'gaceta-anuncios' },
        el('header', { class: 'gaceta-cabecera' },
          el('p', { class: 'periodico-fecha' }, `${pais().nombre} · Año I de la Transición`),
          el('p', { class: 'gaceta-nombre' }, `La Gaceta de ${pais().nombre}`),
          el('p', { class: 'gaceta-seccion' }, 'Anuncios clasificados · Ofertas de empleo'),
        ),
        el('div', { class: 'gaceta-columnas' },
          el('div', { class: 'gaceta-breves' }, ANUNCIOS.slice(0, 3).map(anuncio)),
          el('div', { class: 'anuncio-principal' },
            el('p', { class: 'anuncio-titulo' }, 'Se busca'),
            el('p', { class: 'anuncio-texto' }, `Importante entidad de ${pais().nombre} busca `, lista, ' para incorporación inmediata.'),
            detalle,
            el('p', { class: 'anuncio-pie' }, 'Interesados, firmar en la flecha de la derecha.'),
          ),
          el('div', { class: 'gaceta-breves' }, ANUNCIOS.slice(3).map(anuncio)),
        ),
      ),
    );
  }

  pintar();
  return seccion;
}
