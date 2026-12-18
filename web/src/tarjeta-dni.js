import { el, segunGenero } from './util.js';
import { sonido } from './sonido.js';

/**
 * Documento de identidad del personaje.
 * Se usa editable (primer paso de la creación) y de solo lectura (al terminar).
 */

const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, ...hijos) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  for (const h of hijos) if (h) n.append(h);
  return n;
}

/** Foto provisional: un hombre o una mujer con traje. */
export function retrato(genero) {
  const mujer = genero === 'mujer';
  const piel = '#d8bfa6';
  const sombraPiel = '#c4a78c';
  const pelo = mujer ? '#4b3124' : '#2f2620';
  const traje = mujer ? '#3a3d4f' : '#24324f';
  const solapa = mujer ? '#2c2e3d' : '#1a2540';
  return svg('svg', { viewBox: '0 0 120 150', class: 'retrato', role: 'img', 'aria-label': mujer ? 'Foto: mujer con traje' : 'Foto: hombre con traje' },
    svg('rect', { width: '120', height: '150', fill: mujer ? '#ecdde3' : '#dde4ec' }),
    // melena por detrás
    mujer && svg('path', { d: 'M33 66C31 38 45 27 60 27s29 11 27 39l3 44H30z', fill: pelo }),
    // cuello
    svg('rect', { x: '52', y: '84', width: '16', height: '26', rx: '5', fill: sombraPiel }),
    // chaqueta
    svg('path', { d: 'M8 150c2-30 20-43 52-43s50 13 52 43z', fill: traje }),
    // camisa / blusa
    svg('path', { d: mujer ? 'M47 107l13 26 13-26z' : 'M48 106l12 28 12-28z', fill: '#f4f4f2' }),
    // corbata (él) o collar (ella)
    mujer
      ? svg('circle', { cx: '60', cy: '118', r: '2.2', fill: '#c9a24a' })
      : svg('path', { d: 'M57.5 109h5l1.8 4-2.3 20-2 3-2-3-2.3-20z', fill: '#8c1c13' }),
    // solapas
    svg('path', { d: 'M46 106l14 28-7 6-15-29z', fill: solapa }),
    svg('path', { d: 'M74 106l-14 28 7 6 15-29z', fill: solapa }),
    // orejas
    svg('ellipse', { cx: '38.5', cy: '66', rx: '3.5', ry: '6', fill: sombraPiel }),
    svg('ellipse', { cx: '81.5', cy: '66', rx: '3.5', ry: '6', fill: sombraPiel }),
    // cabeza
    svg('ellipse', { cx: '60', cy: '63', rx: '21', ry: '26', fill: piel }),
    // pelo por delante
    mujer
      ? svg('path', { d: 'M38 64c0-22 10-32 23-32s22 10 22 30c-6-9-13-15-21-16-4 7-13 14-24 18z', fill: pelo })
      : svg('path', { d: 'M38.5 60c-1-18 9-27 21.5-27s23 9 21.5 27c-2-7-6-11-10-12-8 2-20 2-28 0-3 2-4 6-5 12z', fill: pelo }),
  );
}

/** Número de documento a partir del número de jugador (único y estable), con letra de control. */
export function numeroDocumento(numeroJugador) {
  const n = (Number(numeroJugador) * 7919 + 12345678) % 100000000;
  return `${String(n).padStart(8, '0')}-${'TRWAGMYFPDXBNJZSQVHLCKE'[n % 23]}`;
}

/** Código de barras decorativo (siempre el mismo para el mismo documento). */
function codigoBarras(semilla) {
  let x = (semilla % 2147483646) + 1;
  const tramos = [];
  let pos = 0;
  let negro = true;
  while (pos < 100) {
    x = (x * 16807) % 2147483647;
    const ancho = (negro ? 0.25 : 0.3) + (x % 4) * 0.22;
    tramos.push(`${negro ? '#1d1b18' : 'transparent'} ${pos.toFixed(2)}% ${Math.min(100, pos + ancho).toFixed(2)}%`);
    pos += ancho;
    negro = !negro;
  }
  return `linear-gradient(90deg, ${tramos.join(', ')})`;
}

/** Siglas del país para el emblema: "astoria" → "AS". */
const siglas = (pais) => pais.codigo.slice(0, 2).toUpperCase();

/**
 * @param pais           { codigo, nombre }
 * @param numeroJugador  para el número de documento
 * @param datos          { nombre, apellidos, genero, nacimiento, residencia }
 * @param editable       si se pueden escribir los datos dentro del DNI
 * @param alCambiar      se llama cada vez que el jugador cambia algo (modo editable)
 */
export function tarjetaDni({ pais, numeroJugador, datos, editable = false, alCambiar = () => {}, anioMin, anioMax }) {
  const documento = numeroDocumento(numeroJugador);
  const foto = el('div', { class: 'carne-foto' }, retrato(datos.genero));
  const firma = el('span', { class: 'carne-firma' });
  const nacionalidad = el('span', { class: 'carne-valor' });
  const tarjeta = el('div', { class: `carne ${datos.genero}` });

  function refrescar() {
    const nombreFirma = [datos.nombre, (datos.apellidos || '').split(' ')[0]].filter(Boolean).join(' ');
    firma.textContent = nombreFirma || ' ';
    nacionalidad.textContent = segunGenero(datos.genero, 'Astoriano', 'Astoriana');
    tarjeta.className = `carne ${datos.genero}`;
  }

  const campo = (numero, etiqueta, valor, clase = '') =>
    el('div', { class: `carne-campo ${clase}` },
      el('span', { class: 'carne-etiqueta' }, `${numero}. ${etiqueta}`),
      valor,
    );

  let apellidos;
  let nombre;
  let genero;
  let nacimiento;
  if (editable) {
    const entrada = (id, valor, max, placeholder, clave) => el('input', {
      id, value: valor, maxlength: max, placeholder, autocomplete: 'off', spellcheck: 'false',
      class: 'carne-entrada',
      oninput: (e) => { datos[clave] = e.target.value; refrescar(); alCambiar(); },
    });
    apellidos = entrada('dni-apellidos', datos.apellidos, '50', 'Escribe tus apellidos', 'apellidos');
    nombre = entrada('dni-nombre', datos.nombre, '30', 'Escribe tu nombre', 'nombre');

    const interruptor = el('button', {
      type: 'button', class: `interruptor ${datos.genero}`, role: 'switch', 'data-sonido': 'propio',
      'aria-checked': String(datos.genero === 'mujer'), 'aria-label': `Género: ${datos.genero}`,
      onclick: () => cambiarGenero(datos.genero === 'hombre' ? 'mujer' : 'hombre'),
    }, el('span', { class: 'interruptor-bola' }));
    const opH = el('span', { class: `genero-opcion hombre${datos.genero === 'hombre' ? ' activo' : ''}`, onclick: () => cambiarGenero('hombre') }, 'Hombre');
    const opM = el('span', { class: `genero-opcion mujer${datos.genero === 'mujer' ? ' activo' : ''}`, onclick: () => cambiarGenero('mujer') }, 'Mujer');
    function cambiarGenero(nuevo) {
      if (nuevo === datos.genero) return;
      datos.genero = nuevo;
      sonido.interruptor(nuevo === 'mujer');
      interruptor.className = `interruptor ${nuevo}`;
      interruptor.setAttribute('aria-checked', String(nuevo === 'mujer'));
      interruptor.setAttribute('aria-label', `Género: ${nuevo}`);
      opH.classList.toggle('activo', nuevo === 'hombre');
      opM.classList.toggle('activo', nuevo === 'mujer');
      // la foto cambia con un pequeño giro
      const nueva = retrato(nuevo);
      foto.replaceChildren(nueva);
      foto.classList.remove('cambio');
      void foto.offsetWidth;
      foto.classList.add('cambio');
      refrescar();
      alCambiar();
    }
    genero = el('div', { class: 'genero carne-genero' }, opH, interruptor, opM);

    nacimiento = el('input', {
      id: 'dni-nacimiento', type: 'number', inputmode: 'numeric', class: 'carne-entrada carne-anio',
      value: datos.nacimiento, min: anioMin, max: anioMax, step: '1',
      oninput: (e) => { datos.nacimiento = Number(e.target.value); alCambiar(); },
    });
  } else {
    apellidos = el('span', { class: 'carne-valor' }, datos.apellidos);
    nombre = el('span', { class: 'carne-valor' }, datos.nombre);
    genero = el('span', { class: 'carne-valor' }, segunGenero(datos.genero, 'Hombre', 'Mujer'));
    nacimiento = el('span', { class: 'carne-valor' }, String(datos.nacimiento));
  }

  tarjeta.append(
    el('div', { class: 'carne-cabecera' },
      el('div', {},
        el('p', { class: 'carne-titulo' }, 'Documento Nacional de Identidad'),
        el('p', { class: 'carne-subtitulo' }, 'Registro Civil · Cédula de ciudadanía'),
      ),
      el('div', { class: 'carne-pais' },
        el('span', {}, 'República'),
        el('span', { class: 'carne-sello' }, siglas(pais)),
        el('span', {}, pais.nombre),
      ),
    ),
    el('div', { class: 'carne-cuerpo' },
      el('div', { class: 'carne-campos' },
        campo(1, 'Apellidos', apellidos),
        campo(2, 'Nombre', nombre),
        campo(3, 'Nº de documento', el('span', { class: 'carne-valor' }, documento)),
        campo(4, 'Firma del titular', firma, 'carne-campo-firma'),
        el('div', { class: 'carne-fila' },
          campo(5, 'Género', genero),
          campo(6, 'Año de nacimiento', nacimiento),
        ),
        el('div', { class: 'carne-fila' },
          campo(7, 'Nacionalidad', nacionalidad),
          campo(8, 'Domicilio', el('span', { class: 'carne-valor' }, datos.residencia || '—')),
        ),
      ),
      foto,
    ),
    el('div', { class: 'carne-pie' },
      el('div', { class: 'carne-barras', style: `background: ${codigoBarras(Number(documento.slice(0, 8)))}` }),
    ),
  );
  refrescar();
  return tarjeta;
}
