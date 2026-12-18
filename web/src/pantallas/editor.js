import { supabase } from '../supabase.js';
import { el, num, coronas, mostrarError, esperar, reducirMovimiento, nombreOcupacion, icono } from '../util.js';
import { sonido } from '../sonido.js';
import { tarjetaDni } from '../tarjeta-dni.js';

/**
 * Creación de personaje, un paso por pantalla (docs/DISENO.md §3.2):
 *   1. DNI: nombre, apellidos, género y año de nacimiento (flechas ↑↓ para cambiar de país).
 *   2. Postales: la ciudad donde vives.
 *   3. Anuncios de trabajo: tu ocupación (si no eliges ninguna, desempleado).
 * Las flechas ← → llevan al paso anterior o al siguiente.
 */

// Imágenes de las postales (en web/public/postales/). Una ciudad nueva sin imagen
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
  ['Se alquila', 'piso luminoso en el centro de Alcácer. 3 habitaciones, 1 baño, vistas a la Plaza Generalísimo. 85 m². 950 CR.'],
  ['Clases de guitarra', 'en Silves. Aprende rápido, primera clase de prueba gratis.'],
  ['Se vende', 'Ibishu Pessima rojo del año 98, motor en perfecto estado, 120 mil km.'],
  ['Academia Minerva', 'prepara oposiciones a la administración. Grupos de mañana y tarde en Aldama.'],
  ['Busco', 'compañero de piso en Haría, no fumador. Habitación exterior y luminosa, 300 CR al mes.'],
  ['¡Ofertón!', 'Disfruta del 2x1 en yogures en Supermercados TCR.'],
  ['Perdido', 'gato naranja en el centro de Monsaraz, responde al nombre de Pisi. Se recompensa cualquier información.'],
  ['Sastrería Hermanos Jiménez,', 'trajes a medida en 72 horas a un precio de escándalo.'],
  ['Imprenta La Libertad', 'carteles, octavillas y papeletas. Precios especiales para partidos políticos.'],
  ['Se traspasa', 'bar con licencia en el puerto de Aldama. Clientela fija. Razón: en el propio local.'],
];

// Noticias breves del pie del periódico de empleo
const NOTICIAS_GACETA = [
  ['Vuelven los periódicos prohibidos', 'Una docena de cabeceras cerradas durante la dictadura regresarán a los quioscos este mes. El Directorio asegura que no habrá censura previa.'],
  ['La Plaza Generalísimo busca nombre', 'Vecinos de Alcácer recogen firmas para rebautizar la plaza más conocida de la capital. «Plaza de la Libertad» y «Plaza del Pueblo» encabezan las propuestas.'],
  ['Monreal espera una gran cosecha', 'Los agricultores de la comarca prevén la mejor campaña de cereal en una década gracias a las lluvias de primavera.'],
];

const PATRON_NOMBRE = /^\p{L}+([ '-]\p{L}+)*$/u;
const limpiar = (t) => t.trim().replace(/\s+/g, ' ');
/** "Abogada" → "abogada" para ir dentro de una frase; las siglas ("CEO…") se dejan igual. */
const enFrase = (t) => (/^\p{Lu}\p{Lu}/u.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));

export async function pantallaEditor({ perfil, alSalir, alCrear }) {
  const [paisesR, ciudadesR, ocupR] = await Promise.all([
    supabase.from('paises').select('id, codigo, nombre').eq('activo', true).order('id'),
    supabase.from('ciudades')
      .select('codigo, nombre, descripcion, poblacion, circunscripciones!inner(pais_id)')
      .order('poblacion', { ascending: false }),
    supabase.from('ocupaciones').select('*').order('orden'),
  ]);
  for (const r of [paisesR, ciudadesR, ocupR]) if (r.error) throw r.error;
  const paises = paisesR.data;
  // «Desempleado» no sale en la lista: es lo que eres si no eliges ningún trabajo.
  const desempleo = ocupR.data.find((o) => o.codigo === 'desempleado');
  const ocupaciones = ocupR.data.filter((o) => o.codigo !== 'desempleado');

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
    ciudad: null,
    ocupacion: '', // vacío = desempleado
  };
  const pais = () => paises[b.pais];
  const ciudades = () => ciudadesR.data.filter((c) => c.circunscripciones.pais_id === pais().id);
  const residencia = () => ciudades().find((c) => c.codigo === b.ciudad)?.nombre ?? null;

  const PASOS = ['Tu identidad', 'Dónde vives', 'Tu trabajo'];
  let paso = 0;
  let ocupado = false;

  // ------------------------------------------------------------ estructura
  const indicador = el('ol', { class: 'editor-pasos' });
  // Folio grande con el número de paso (01 / 03)
  const folioNumero = el('span', { class: 'folio-numero' });
  const folio = el('p', { class: 'editor-folio', 'aria-hidden': 'true' }, folioNumero, el('span', { class: 'folio-total' }, `/ ${String(PASOS.length).padStart(2, '0')}`));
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
    el('header', { class: 'editor-cabecera' }, folio, indicador),
    el('div', { class: 'editor-escena' }, izq.boton, contenido, der.boton),
    error,
  );

  // Teclado: ← → para moverse (si no se está escribiendo ni usando el desplegable)
  const alTeclado = (e) => {
    if (!seccion.isConnected) return document.removeEventListener('keydown', alTeclado);
    if (e.target.closest?.('input, select, textarea, .desplegable')) return;
    if (e.key === 'ArrowLeft') atras();
    if (e.key === 'ArrowRight') adelante();
  };
  document.addEventListener('keydown', alTeclado);

  // ------------------------------------------------------------ navegación
  function pintar(direccion = 0) {
    folioNumero.textContent = String(paso + 1).padStart(2, '0');
    if (direccion) { folioNumero.classList.remove('cambia'); void folioNumero.offsetWidth; folioNumero.classList.add('cambia'); }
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
    const problema = [validarIdentidad, validarCiudad, () => ''][paso]();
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
    return problemaEdad();
  }

  /** Aviso si con el año escrito el personaje tendría menos de 18 o más de 80 años. */
  function problemaEdad() {
    if (!Number.isInteger(b.nacimiento) || b.nacimiento < 1000) return 'Escribe tu año de nacimiento en el DNI.';
    const anos = anio - b.nacimiento;
    const rango = `Elige otro año, entre ${anioMin} y ${anioMax}.`;
    if (anos < 18) return `Con ese año tendrías ${Math.max(anos, 0)} años, y hay que tener al menos 18. ${rango}`;
    if (anos > 80) return `Con ese año tendrías ${anos} años, y el máximo son 80. ${rango}`;
    return '';
  }

  const validarCiudad = () => (b.ciudad ? '' : 'Elige una postal: la de la ciudad donde vives.');

  async function crear() {
    ocupado = true;
    der.boton.disabled = true;
    const { error: err } = await supabase.rpc('crear_personaje', {
      p_pais: pais().codigo,
      p_nombre: limpiar(b.nombre),
      p_apellidos: limpiar(b.apellidos),
      p_genero: b.genero,
      p_edad: anio - b.nacimiento,
      p_ocupacion: b.ocupacion || null,
      p_ciudad: b.ciudad,
    });
    ocupado = false;
    der.boton.disabled = false;
    if (err) {
      // Si el problema está en el DNI, se vuelve a él.
      if (/nombre|apellidos|años/i.test(err.message)) await ir(0);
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
      b.ciudad = null;
      pintar();
    };
    const flechaPais = (arriba) => el('button', {
      type: 'button', class: 'flecha-pais', disabled: !masPaises,
      title: masPaises ? (arriba ? 'País anterior' : 'País siguiente') : 'Pronto habrá más países',
      'aria-label': arriba ? 'País anterior' : 'País siguiente',
      onclick: () => cambiarPais(arriba ? -1 : 1),
    }, icono(['path', { d: arriba ? 'M18 15l-6-6-6 6' : 'M6 9l6 6 6-6' }]));

    // Debajo del DNI: la edad que tendrás, o un aviso si el año no vale.
    const edad = el('p', { class: 'editor-nota nota-edad', 'aria-live': 'polite' });
    const pintarEdad = () => {
      const problema = problemaEdad();
      const antes = edad.classList.contains('aviso');
      edad.classList.toggle('aviso', !!problema);
      edad.textContent = problema || `Tendrás ${anio - b.nacimiento} años.`;
      if (problema && !antes) { edad.classList.remove('sacudir'); void edad.offsetWidth; edad.classList.add('sacudir'); }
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
    const postales = ciudades().map((c, i) => {
      const [cielo, medio, tierra] = COLORES_POSTALES[c.codigo] ?? ['#ddd', '#aaa', '#888'];
      const imagen = IMAGENES_POSTALES[c.codigo];
      const elegida = b.ciudad === c.codigo;
      const postal = el('button', {
        type: 'button',
        class: `postal${elegida ? ' elegida' : ''}`,
        role: 'radio',
        'aria-checked': String(elegida),
        'data-sonido': 'propio',
        style: `--giro: ${[-2, 1.5, -1, 2, -1.5, 1][i % 6]}deg; --retraso: ${i * 0.06}s`,
        onclick: () => {
          b.ciudad = c.codigo;
          sonido.elegir();
          mostrarError(error, '');
          contenido.querySelectorAll('.postal').forEach((p) => {
            p.classList.toggle('elegida', p === postal);
            p.setAttribute('aria-checked', String(p === postal));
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
      return postal;
    });
    return el('div', { class: 'paso paso-ciudad' },
      el('h2', {}, '¿Dónde vives?'),
      el('p', { class: 'editor-nota' }, 'Elige la postal de tu ciudad. Podrás mudarte más adelante.'),
      el('div', { class: 'postales', role: 'radiogroup', 'aria-label': 'Ciudad donde vives' }, postales),
    );
  }

  // ------------------------------------------------------------ paso 3: anuncios de trabajo
  function pasoTrabajo() {
    const detalle = el('p', { class: 'anuncio-detalle', 'aria-live': 'polite' });
    const pintarDetalle = (animar = false) => {
      const o = ocupaciones.find((x) => x.codigo === b.ocupacion);
      const condiciones = (x) => [el('strong', {}, `+${num(x.influencia_inicial)} de influencia`),
        ' y un patrimonio inicial de ', el('strong', {}, coronas(x.patrimonio_inicial)), '.'];
      detalle.replaceChildren(...(o
        ? ['Se ofrece: ', ...condiciones(o)]
        : [`Si no eliges ningún puesto, seguirás ${enFrase(nombreOcupacion(desempleo, b.genero))}: `, ...condiciones(desempleo)]));
      if (animar) { detalle.classList.remove('cambia'); void detalle.offsetWidth; detalle.classList.add('cambia'); }
    };
    pintarDetalle();

    const lista = desplegableTrabajo((codigo) => {
      b.ocupacion = codigo;
      pintarDetalle(true);
      sonido.elegir();
      mostrarError(error, '');
    });

    const anuncio = ([titulo, texto]) => el('p', { class: 'anuncio-breve' }, el('strong', {}, titulo), ' ', texto);

    return el('div', { class: 'paso paso-trabajo' },
      el('article', { class: 'gaceta-anuncios' },
        el('header', { class: 'gaceta-cabecera' },
          el('p', { class: 'periodico-fecha' }, 'Semana 1 · Año 1'),
          el('p', { class: 'gaceta-nombre' }, `El Diario de ${pais().nombre}`),
          el('p', { class: 'gaceta-seccion' }, 'Anuncios y ofertas de empleo'),
        ),
        el('div', { class: 'gaceta-columnas' },
          el('div', { class: 'gaceta-breves' }, ANUNCIOS.slice(0, 5).map(anuncio)),
          el('div', { class: 'gaceta-central' },
            el('div', { class: 'anuncio-principal' },
              el('p', { class: 'anuncio-titulo' }, 'Se busca'),
              el('p', { class: 'anuncio-texto' }, `Importante entidad de ${pais().nombre} busca `, lista, ' para incorporación inmediata. Interesados, firmar a la derecha.'),
              detalle,
            ),
            el('section', { class: 'gaceta-noticia gaceta-noticia-central' },
              el('h3', {}, 'Colas en las oficinas de empleo'),
              el('p', {}, `Con la caída del régimen, empresas y comercios de todo ${pais().nombre} se preparan para una nueva etapa. Las oficinas de empleo de Alcácer y Aldama registraron ayer largas colas desde primera hora, y muchos negocios han vuelto a colgar el cartel de «Se necesita personal».`),
            ),
          ),
          el('div', { class: 'gaceta-breves' }, ANUNCIOS.slice(5).map(anuncio)),
        ),
        el('div', { class: 'gaceta-actualidad' },
          el('p', { class: 'gaceta-seccion' }, 'Actualidad'),
          el('div', { class: 'gaceta-noticias' },
            NOTICIAS_GACETA.map(([titulo, texto]) => el('section', { class: 'gaceta-noticia' },
              el('h3', {}, titulo),
              el('p', {}, texto),
            )),
          ),
        ),
        el('footer', { class: 'gaceta-pie' },
          el('span', {}, 'Edición de Alcácer'),
          el('span', {}, 'Precio: 1 corona'),
        ),
      ),
    );
  }

  /**
   * Desplegable propio de puestos de trabajo: se abre en dos columnas para no llenar la
   * página hacia abajo. Se maneja con ratón o teclado (flechas, Inicio/Fin, Escape).
   */
  function desplegableTrabajo(alElegir) {
    const valor = el('span', { class: 'desplegable-valor' });
    const boton = el('button', {
      type: 'button', id: 'trabajo', class: 'anuncio-lista',
      'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'data-sonido': 'propio',
    }, valor, el('span', { class: 'desplegable-chevron', 'aria-hidden': 'true' }, icono(['path', { d: 'M6 9l6 6 6-6' }])));

    const opcion = (codigo, texto, clase = '') => el('button', {
      type: 'button', role: 'option', class: `desplegable-opcion ${clase}`, 'data-codigo': codigo,
      'data-sonido': 'propio', tabindex: '-1',
      onclick: () => { elegir(codigo); cerrar(true); },
    }, texto);
    const opciones = [
      ...ocupaciones.map((o, i) => {
        const op = opcion(o.codigo, enFrase(nombreOcupacion(o, b.genero)));
        op.style.setProperty('--retraso', `${Math.floor(i / 2) * 0.012}s`);
        return op;
      }),
      opcion('', `ninguno: sigo ${enFrase(nombreOcupacion(desempleo, b.genero))}`, 'desplegable-ninguno'),
    ];
    const panel = el('div', {
      class: 'desplegable-panel', role: 'listbox', 'aria-label': 'Puestos de trabajo', hidden: true,
    }, opciones);
    const caja = el('span', { class: 'desplegable' }, boton, panel);

    const pintarValor = () => {
      const o = ocupaciones.find((x) => x.codigo === b.ocupacion);
      valor.textContent = o ? enFrase(nombreOcupacion(o, b.genero)) : '— elige un puesto —';
      boton.classList.toggle('vacio', !o);
      opciones.forEach((op) => op.setAttribute('aria-selected', String(op.dataset.codigo === b.ocupacion)));
    };
    const elegir = (codigo) => {
      if (codigo !== b.ocupacion) {
        b.ocupacion = codigo;
        pintarValor();
        valor.classList.remove('cambia'); void valor.offsetWidth; valor.classList.add('cambia');
      }
      alElegir(codigo);
    };

    let abierto = false;
    const fuera = (e) => { if (!caja.contains(e.target)) cerrar(false); };

    function abrir() {
      if (abierto) return;
      abierto = true;
      sonido.click();
      panel.hidden = false;
      panel.style.setProperty('--desvio', '0px');
      // Que el panel no se salga por los lados de la pantalla
      const r = panel.getBoundingClientRect();
      const margen = 12;
      const desvio = r.left < margen ? margen - r.left
        : r.right > window.innerWidth - margen ? window.innerWidth - margen - r.right : 0;
      panel.style.setProperty('--desvio', `${desvio}px`);
      void panel.offsetWidth;
      caja.classList.add('abierto');
      boton.setAttribute('aria-expanded', 'true');
      (opciones.find((op) => op.dataset.codigo === b.ocupacion && b.ocupacion) ?? opciones[0]).focus({ preventScroll: true });
      if (panel.getBoundingClientRect().bottom > window.innerHeight) {
        panel.scrollIntoView({ block: 'nearest', behavior: reducirMovimiento() ? 'auto' : 'smooth' });
      }
      document.addEventListener('pointerdown', fuera);
    }

    function cerrar(devolverFoco) {
      if (!abierto) return;
      abierto = false;
      caja.classList.remove('abierto');
      boton.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', fuera);
      if (devolverFoco) boton.focus({ preventScroll: true });
      setTimeout(() => { if (!abierto) panel.hidden = true; }, reducirMovimiento() ? 0 : 200);
    }

    boton.addEventListener('click', () => (abierto ? cerrar(true) : abrir()));
    boton.addEventListener('keydown', (e) => {
      if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); abrir(); }
    });
    panel.addEventListener('keydown', (e) => {
      const i = opciones.indexOf(document.activeElement);
      const ultimo = opciones.length - 1;
      const mover = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[e.key];
      if (mover) {
        e.preventDefault();
        opciones[Math.min(ultimo, Math.max(0, i + mover))].focus();
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        opciones[e.key === 'Home' ? 0 : ultimo].focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cerrar(true);
      } else if (e.key === 'Tab') {
        cerrar(false);
      }
    });

    pintarValor();
    return caja;
  }

  pintar();
  return seccion;
}
