import { supabase } from '../supabase.js';
import { el, num, mostrarError, esperar, reducirMovimiento, icono } from '../util.js';
import { sonido } from '../sonido.js';
import { EJES, etiquetaEje } from '../ideologia.js';
import { COLORES, COLORES_SIMBOLO, FORMAS, SIMBOLOS, logoPartido } from '../logo-partido.js';
import { selector } from './opciones.js';
import { cruz } from './test.js';

/**
 * Fundar un partido (docs/DISENO.md §6.1), en tres pasos con flechas ← →:
 *   1. Inscripción: hoja del Registro de Partidos (nombre, siglas, sede y tipo).
 *   2. Logo: forma, símbolo, colores y siglas.
 *   3. Programa: una propuesta en cada uno de los 12 temas → posición en los 3 ejes.
 * El servidor vuelve a comprobarlo todo y calcula los ejes (fundar_partido).
 */

const limpiar = (t) => t.trim().replace(/\s+/g, ' ');
const PATRON_NOMBRE = /^[\p{L}\p{N}]+([ '.-]+[\p{L}\p{N}]+)*\.?$/u;
const PATRON_SIGLAS = /^[\p{L}\p{N}]{2,8}$/u;

/** Catálogo del programa: temas (con sus propuestas) agrupados por eje. */
async function cargarCatalogo() {
  const [temas, propuestas] = await Promise.all([
    supabase.from('temas_programa').select('id, orden, eje, titulo').order('orden'),
    supabase.from('propuestas_programa').select('id, tema_id, orden, texto, valor').order('orden'),
  ]);
  if (temas.error) throw temas.error;
  if (propuestas.error) throw propuestas.error;
  return temas.data.map((t) => ({ ...t, propuestas: propuestas.data.filter((p) => p.tema_id === t.id) }));
}

/** Posición en los ejes de un programa (media de las propuestas de cada eje). Solo para la vista previa. */
function ejesDelPrograma(temas, elegidas) {
  const ejes = {};
  for (const { clave } of EJES) {
    const valores = temas.filter((t) => t.eje === clave && elegidas.has(t.id))
      .map((t) => t.propuestas.find((p) => p.id === elegidas.get(t.id)).valor);
    // Redondeo como el del servidor (los medios se alejan del cero)
    const media = valores.reduce((a, v) => a + v, 0) / valores.length;
    ejes[clave] = valores.length ? Math.sign(media) * Math.round(Math.abs(media)) : null;
  }
  return ejes;
}

/** Tres barras de ideología que se mueven al cambiar el programa. */
function barrasVivas() {
  const filas = EJES.map((eje) => {
    const valor = el('strong', {}, '—');
    const relleno = el('span', { class: 'eje-relleno', style: 'left: 50%; width: 0%' });
    const marca = el('span', { class: 'eje-marca', style: 'left: 50%' });
    const fila = el('div', { class: 'eje' },
      el('div', { class: 'eje-cabecera' }, el('span', { class: 'eje-nombre' }, eje.nombre), valor),
      el('div', { class: 'eje-barra' }, relleno, el('span', { class: 'eje-centro' }), marca),
      el('div', { class: 'eje-extremos' }, el('span', {}, eje.negativo[0]), el('span', {}, eje.positivo[0])),
    );
    return { eje, fila, valor, relleno, marca };
  });
  const nodo = el('div', { class: 'ideologia programa-ejes' }, filas.map((f) => f.fila));
  nodo.actualizar = (ejes) => {
    for (const f of filas) {
      const v = ejes[f.eje.clave];
      f.fila.classList.toggle('sin-datos', v === null);
      f.valor.textContent = v === null ? '—' : etiquetaEje(f.eje, v, 'hombre');
      const pos = ((v ?? 0) + 100) / 2;
      f.relleno.style.left = `${Math.min(50, pos)}%`;
      f.relleno.style.width = `${Math.abs(pos - 50)}%`;
      f.marca.style.left = `${pos}%`;
    }
  };
  return nodo;
}

/**
 * Lista de temas del programa con sus propuestas. `elegidas` (Map tema → propuesta) se
 * modifica al pulsar; `alCambiar` se llama después.
 */
function listaPrograma(temas, elegidas, alCambiar) {
  const bloques = EJES.map((eje, e) => el('section', { class: 'programa-eje' },
    el('h3', { class: 'programa-eje-titulo' },
      el('span', { class: 'programa-eje-num' }, String(e + 1).padStart(2, '0')), eje.nombre,
      el('small', {}, `${eje.negativo[0]} ↔ ${eje.positivo[0]}`)),
    temas.filter((t) => t.eje === eje.clave).map((t) => {
      const botones = t.propuestas.map((p) => el('button', {
        type: 'button', role: 'radio', class: 'propuesta', 'data-sonido': 'propio',
        'data-propuesta': String(p.id),
        onclick: () => { elegidas.set(t.id, p.id); sonido.elegir(); marcar(); alCambiar(); },
      }, el('span', { class: 'propuesta-punto', 'aria-hidden': 'true' }), el('span', {}, p.texto)));
      const marcar = () => botones.forEach((b) => {
        const si = Number(b.dataset.propuesta) === elegidas.get(t.id);
        b.classList.toggle('elegida', si);
        b.setAttribute('aria-checked', String(si));
      });
      marcar();
      const tema = el('fieldset', { class: 'tema', 'data-tema': String(t.id) },
        el('legend', { class: 'tema-titulo' }, t.titulo),
        el('div', { class: 'tema-propuestas', role: 'radiogroup', 'aria-label': t.titulo }, botones));
      tema.marcar = marcar;
      return tema;
    }),
  ));
  const nodo = el('div', { class: 'programa-lista' }, bloques);
  nodo.repintar = () => nodo.querySelectorAll('.tema').forEach((t) => t.marcar());
  return nodo;
}

/** Elige en cada tema la propuesta más cercana a la ideología del test del personaje. */
function programaSegunIdeologia(temas, personaje, elegidas) {
  for (const t of temas) {
    const objetivo = personaje[`eje_${t.eje}`] ?? 0;
    const mejor = t.propuestas.reduce((a, p) => (Math.abs(p.valor - objetivo) < Math.abs(a.valor - objetivo) ? p : a));
    elegidas.set(t.id, mejor.id);
  }
}

/** Vista del programa: lista de temas + resumen fijo con el logo y los ejes. */
function vistaPrograma({ temas, elegidas, personaje, cabeceraResumen, alCambiar = () => {} }) {
  const barras = barrasVivas();
  const contador = el('p', { class: 'programa-contador' });
  const pintar = () => {
    barras.actualizar(ejesDelPrograma(temas, elegidas));
    contador.textContent = `${elegidas.size} de ${temas.length} temas`;
    contador.classList.toggle('completo', elegidas.size === temas.length);
  };
  const lista = listaPrograma(temas, elegidas, () => { pintar(); alCambiar(); });
  const resumen = el('aside', { class: 'programa-resumen' },
    cabeceraResumen,
    contador,
    barras,
    personaje.test_hecho_en
      ? el('button', {
        type: 'button', class: 'boton boton-secundario',
        onclick: () => { programaSegunIdeologia(temas, personaje, elegidas); lista.repintar(); pintar(); alCambiar(); },
      }, 'Partir de mi ideología')
      : null,
    el('p', { class: 'nota' }, 'La posición del partido en cada eje es la media de las propuestas de ese eje.'),
  );
  pintar();
  return el('div', { class: 'programa' }, lista, resumen);
}

// =====================================================================
// Fundar un partido
// =====================================================================
export async function pantallaFundar({ personaje, alSalir, alFundar }) {
  const [ciudadesR, temas] = await Promise.all([
    supabase.from('ciudades')
      .select('codigo, nombre, poblacion, circunscripcion_id, circunscripciones!inner(pais_id)')
      .order('poblacion', { ascending: false }),
    cargarCatalogo(),
  ]);
  if (ciudadesR.error) throw ciudadesR.error;
  const ciudades = ciudadesR.data.filter((c) => c.circunscripciones.pais_id === personaje.pais_id);
  const ciudadPropia = ciudades.find((c) => c.circunscripcion_id === personaje.circunscripcion_id);

  // Borrador del partido
  const b = {
    nombre: '',
    siglas: '',
    sede: ciudadPropia?.codigo ?? ciudades[0]?.codigo,
    abierto: true,
    color: COLORES[0][0],
    logo: { forma: 'circulo', simbolo: 'estrella', secundario: '#FFFFFF', siglas: true },
    programa: new Map(),
  };
  const partidoBorrador = () => ({ color: b.color, logo: b.logo, siglas: limpiar(b.siglas).toUpperCase() || 'SIGLAS' });

  const PASOS = ['Inscripción', 'Logo', 'Programa'];
  let paso = 0;
  let ocupado = false;

  // ------------------------------------------------------------ estructura (como el editor de personaje)
  const indicador = el('ol', { class: 'editor-pasos' });
  const folioNumero = el('span', { class: 'folio-numero' });
  const folio = el('p', { class: 'editor-folio', 'aria-hidden': 'true' }, folioNumero, el('span', { class: 'folio-total' }, `/ ${String(PASOS.length).padStart(2, '0')}`));
  const contenido = el('div', { class: 'editor-contenido' });
  const error = el('p', { class: 'error editor-error', role: 'alert', hidden: true });

  const flecha = (lado) => {
    const izquierda = lado === 'izquierda';
    const texto = el('span', { class: 'flecha-texto' });
    const boton = el('button', {
      type: 'button', class: `flecha flecha-${lado}`, 'data-sonido': 'propio',
      onclick: () => (izquierda ? atras() : adelante()),
    },
      el('span', { class: 'flecha-circulo' }, icono(['path', { d: izquierda ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6' }])),
      texto,
    );
    return { boton, texto };
  };
  const izq = flecha('izquierda');
  const der = flecha('derecha');

  const seccion = el('section', { class: 'editor fundar' },
    el('header', { class: 'editor-cabecera' }, folio, indicador),
    el('div', { class: 'editor-escena' }, izq.boton, contenido, der.boton),
    error,
  );

  const alTeclado = (e) => {
    if (!seccion.isConnected) return document.removeEventListener('keydown', alTeclado);
    if (e.target.closest?.('input, select, textarea, [role="radiogroup"]')) return;
    if (e.key === 'ArrowLeft') atras();
    if (e.key === 'ArrowRight') adelante();
  };
  document.addEventListener('keydown', alTeclado);

  function pintar(direccion = 0) {
    folioNumero.textContent = String(paso + 1).padStart(2, '0');
    if (direccion) { folioNumero.classList.remove('cambia'); void folioNumero.offsetWidth; folioNumero.classList.add('cambia'); }
    indicador.replaceChildren(...PASOS.map((t, i) => el('li', {
      class: i === paso ? 'actual' : i < paso ? 'hecho' : '',
      'aria-current': i === paso ? 'step' : null,
    }, el('span', {}, String(i + 1)), t)));
    const ultimo = paso === PASOS.length - 1;
    izq.texto.textContent = paso === 0 ? 'Panel' : 'Atrás';
    izq.boton.setAttribute('aria-label', paso === 0 ? 'Volver al panel' : 'Paso anterior');
    der.texto.textContent = ultimo ? 'Registrar' : 'Siguiente';
    der.boton.setAttribute('aria-label', ultimo ? 'Registrar el partido' : 'Paso siguiente');
    der.boton.classList.toggle('final', ultimo);

    const vista = [pasoInscripcion, pasoLogo, pasoPrograma][paso]();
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
    const problema = [validarInscripcion, () => '', validarPrograma][paso]();
    if (problema) { sonido.error(); return mostrarError(error, problema); }
    if (paso < PASOS.length - 1) return ir(paso + 1);
    registrar();
  }

  // ------------------------------------------------------------ validación
  function validarInscripcion() {
    const nombre = limpiar(b.nombre);
    const siglas = limpiar(b.siglas);
    if (nombre.length < 4 || nombre.length > 60 || !PATRON_NOMBRE.test(nombre)) {
      return 'Escribe el nombre del partido (de 4 a 60 caracteres: letras, números, espacios y guiones).';
    }
    if (!PATRON_SIGLAS.test(siglas)) return 'Escribe las siglas: de 2 a 8 letras o números, sin espacios.';
    if (!b.sede) return 'Marca la ciudad donde estará la sede.';
    return '';
  }

  const validarPrograma = () => {
    const faltan = temas.filter((t) => !b.programa.has(t.id));
    if (!faltan.length) return '';
    contenido.querySelector(`.tema[data-tema="${faltan[0].id}"]`)?.scrollIntoView({ behavior: reducirMovimiento() ? 'auto' : 'smooth', block: 'center' });
    return faltan.length === 1
      ? `Falta elegir una propuesta en «${faltan[0].titulo}».`
      : `Faltan ${faltan.length} temas por completar, empezando por «${faltan[0].titulo}».`;
  };

  async function registrar() {
    ocupado = true;
    der.boton.disabled = true;
    const { data, error: err } = await supabase.rpc('fundar_partido', {
      p_nombre: limpiar(b.nombre),
      p_siglas: limpiar(b.siglas).toUpperCase(),
      p_color: b.color,
      p_logo: b.logo,
      p_sede: b.sede,
      p_abierto: b.abierto,
      p_propuestas: [...b.programa.values()],
    });
    ocupado = false;
    der.boton.disabled = false;
    if (err) {
      sonido.error();
      if (/nombre|siglas|sede|ciudad|abierto/i.test(err.message)) await ir(0);
      else if (/logo|símbolo|color/i.test(err.message)) await ir(1);
      return mostrarError(error, err.message);
    }
    sonido.exito();
    alFundar(data);
  }

  // ------------------------------------------------------------ paso 1: hoja del Registro
  function pasoInscripcion() {
    const campo = (numero, etiqueta, control, ayuda) => el('div', { class: 'registro-campo' },
      el('p', { class: 'registro-etiqueta' }, el('span', { class: 'registro-num' }, `${numero}.`), etiqueta),
      control,
      ayuda ? el('p', { class: 'registro-ayuda' }, ayuda) : null,
    );

    const entradaNombre = el('input', {
      id: 'partido-nombre', class: 'registro-entrada', type: 'text', maxlength: '60', autocomplete: 'off',
      spellcheck: 'false', value: b.nombre, placeholder: 'Partido …', 'aria-label': 'Denominación del partido',
      oninput: (e) => { b.nombre = e.target.value; },
    });
    const entradaSiglas = el('input', {
      id: 'partido-siglas', class: 'registro-entrada registro-siglas', type: 'text', maxlength: '8', autocomplete: 'off',
      spellcheck: 'false', value: b.siglas, placeholder: 'ABC', 'aria-label': 'Siglas',
      oninput: (e) => {
        const pos = e.target.selectionStart;
        e.target.value = e.target.value.toUpperCase().replace(/\s/g, '');
        e.target.setSelectionRange(pos, pos);
        b.siglas = e.target.value;
      },
    });

    // Casillas de examen: se marca una con una X
    const grupoCasillas = (nombre, opciones, actual, alElegir, clase = '') => {
      const grupo = el('div', { class: `hoja-casillas registro-casillas ${clase}`, role: 'radiogroup', 'aria-label': nombre });
      const botones = opciones.map(([valor, texto, detalle]) => el('button', {
        type: 'button', role: 'radio', class: 'casilla', 'data-sonido': 'propio',
        onclick: () => {
          alElegir(valor);
          sonido.elegir();
          botones.forEach((x) => {
            const si = x === botonDe(valor);
            x.classList.toggle('marcada', si);
            x.classList.toggle('recien', si && !reducirMovimiento());
            x.setAttribute('aria-checked', String(si));
          });
        },
      },
        el('span', { class: 'casilla-caja', 'aria-hidden': 'true' }, cruz()),
        el('span', { class: 'casilla-texto' }, texto, detalle ? el('small', {}, detalle) : null),
      ));
      const botonDe = (valor) => botones[opciones.findIndex(([v]) => v === valor)];
      botones.forEach((x, i) => {
        const si = opciones[i][0] === actual;
        x.classList.toggle('marcada', si);
        x.setAttribute('aria-checked', String(si));
      });
      grupo.append(...botones);
      return grupo;
    };

    const fecha = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });

    return el('div', { class: 'paso paso-registro' },
      el('h2', {}, 'Inscribe tu partido'),
      el('p', { class: 'editor-nota' }, 'Rellena la hoja del Registro de Partidos. Fundar un partido es gratis.'),
      el('article', { class: 'hoja hoja-registro' },
        el('header', { class: 'hoja-membrete' },
          el('span', { class: 'hoja-escudo', 'aria-hidden': 'true' }, 'RP'),
          el('span', { class: 'hoja-organismo' },
            el('strong', {}, 'Registro de Partidos Políticos'),
            el('span', {}, 'Junta Electoral de Astoria')),
          el('span', { class: 'hoja-numero' }, 'Modelo P-1'),
        ),
        el('p', { class: 'hoja-aspirante' },
          el('span', {}, 'Promotor: ', el('strong', {}, `${personaje.apellidos.toUpperCase()}, ${personaje.nombre}`)),
          el('span', {}, `Solicitud de inscripción · ${fecha}`),
        ),
        campo(1, 'Denominación del partido', entradaNombre),
        el('div', { class: 'registro-fila' },
          campo(2, 'Siglas', entradaSiglas, 'Hasta 8 letras o números.'),
        ),
        campo(3, 'Domicilio social (marque una ciudad)',
          grupoCasillas('Sede del partido', ciudades.map((c) => [c.codigo, c.nombre, `${num(c.poblacion)} hab.`]), b.sede, (v) => { b.sede = v; }, 'registro-ciudades')),
        campo(4, 'Régimen de afiliación (marque una casilla)',
          grupoCasillas('Tipo de partido', [
            [true, 'Partido abierto', 'Cualquier ciudadano puede afiliarse libremente.'],
            [false, 'Organización privada', 'El líder aprueba o rechaza cada solicitud de afiliación.'],
          ], b.abierto, (v) => { b.abierto = v; })),
        el('footer', { class: 'hoja-pie' },
          el('span', {}, 'Escriba con letra clara.'),
          el('span', {}, 'Hoja 1 / 1'),
        ),
      ),
    );
  }

  // ------------------------------------------------------------ paso 2: logo
  function pasoLogo() {
    const vista = el('div', { class: 'logo-vista' });
    const pie = el('p', { class: 'logo-vista-nombre' });
    const pintarLogo = () => {
      vista.replaceChildren(logoPartido(partidoBorrador(), { clase: 'logo-partido logo-grande' }));
      pie.replaceChildren(el('strong', {}, limpiar(b.siglas).toUpperCase()), el('span', {}, limpiar(b.nombre)));
    };

    /** Rejilla de botones con una miniatura cada uno. */
    const rejilla = (nombre, opciones, actual, miniatura, alElegir, clase) => {
      const grupo = el('div', { class: `logo-opciones ${clase}`, role: 'radiogroup', 'aria-label': nombre });
      const botones = opciones.map(([valor, texto]) => el('button', {
        type: 'button', role: 'radio', class: 'logo-opcion', title: texto, 'aria-label': texto, 'data-sonido': 'propio',
        'data-valor': valor,
        onclick: () => { alElegir(valor); sonido.elegir(); marcar(valor); pintarLogo(); repintarMiniaturas(); },
      }, miniatura(valor)));
      const marcar = (valor) => botones.forEach((x) => {
        const si = x.dataset.valor === valor;
        x.classList.toggle('activo', si);
        x.setAttribute('aria-checked', String(si));
        x.tabIndex = si ? 0 : -1;
      });
      grupo.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        const i = botones.findIndex((x) => x.classList.contains('activo'));
        const sig = botones[(i + d + botones.length) % botones.length];
        sig.click();
        sig.focus();
      });
      grupo.append(...botones);
      grupo.botones = botones;
      grupo.miniatura = miniatura;
      marcar(actual);
      return grupo;
    };

    // Las miniaturas de formas y símbolos usan los colores elegidos
    const miniForma = (forma) => logoPartido({ color: b.color, logo: { ...b.logo, forma, simbolo: 'ninguno', siglas: false }, siglas: '' }, { clase: 'logo-mini', titulo: '' });
    const miniSimbolo = (simbolo) => (simbolo === 'ninguno'
      ? el('span', { class: 'logo-mini-texto' }, 'Sin símbolo')
      : logoPartido({ color: b.color, logo: { ...b.logo, forma: 'cuadrado', simbolo, siglas: false }, siglas: '' }, { clase: 'logo-mini', titulo: '' }));
    const muestra = (color) => el('span', { class: 'muestra', style: `background: ${color}` });

    const formas = rejilla('Forma', FORMAS, b.logo.forma, miniForma, (v) => { b.logo = { ...b.logo, forma: v }; }, 'logo-formas');
    const simbolos = rejilla('Símbolo', SIMBOLOS, b.logo.simbolo, miniSimbolo, (v) => {
      b.logo = { ...b.logo, simbolo: v };
      if (v === 'ninguno' && !b.logo.siglas) { b.logo.siglas = true; siglas.marcar('si'); }
    }, 'logo-simbolos');
    const colores = rejilla('Color del partido', COLORES, b.color, muestra, (v) => {
      b.color = v;
      // El símbolo no puede ser del mismo color que el fondo
      if (b.logo.secundario === v) { b.logo = { ...b.logo, secundario: v === '#FFFFFF' ? '#1A1A1A' : '#FFFFFF' }; }
    }, 'logo-colores');
    const secundarios = rejilla('Color del símbolo', COLORES_SIMBOLO, b.logo.secundario, muestra, (v) => {
      if (v === b.color) return;
      b.logo = { ...b.logo, secundario: v };
    }, 'logo-colores');
    const siglas = selector('Siglas en el logo', [['si', 'Sí'], ['no', 'No']], b.logo.siglas ? 'si' : 'no', (v) => {
      b.logo = { ...b.logo, siglas: v === 'si' };
      if (!b.logo.siglas && b.logo.simbolo === 'ninguno') {
        b.logo.simbolo = 'estrella';
        simbolos.botones.forEach((x) => x.classList.toggle('activo', x.dataset.valor === 'estrella'));
      }
      pintarLogo();
    });

    function repintarMiniaturas() {
      for (const g of [formas, simbolos]) for (const x of g.botones) x.replaceChildren(g.miniatura(x.dataset.valor));
      // El color del fondo no se puede usar para el símbolo
      for (const x of secundarios.botones) {
        const igual = x.dataset.valor === b.color;
        x.disabled = igual;
        x.classList.toggle('activo', x.dataset.valor === b.logo.secundario);
      }
    }
    repintarMiniaturas();
    pintarLogo();

    const grupo = (titulo, control) => el('div', { class: 'logo-grupo' }, el('h3', {}, titulo), control);
    return el('div', { class: 'paso paso-logo' },
      el('h2', {}, 'Diseña el logo'),
      el('p', { class: 'editor-nota' }, 'El color del partido saldrá también en los gráficos de escaños y en los resultados.'),
      el('div', { class: 'logo-editor' },
        el('div', { class: 'logo-escaparate' }, vista, pie),
        el('div', { class: 'logo-controles' },
          grupo('Forma', formas),
          grupo('Símbolo', simbolos),
          grupo('Color del partido', colores),
          grupo('Color del símbolo y las siglas', secundarios),
          grupo('Siglas en el logo', siglas),
        ),
      ),
    );
  }

  // ------------------------------------------------------------ paso 3: programa
  function pasoPrograma() {
    const cabecera = el('div', { class: 'programa-partido' },
      logoPartido(partidoBorrador(), { clase: 'logo-partido logo-pequeno' }),
      el('div', {}, el('strong', {}, limpiar(b.nombre)), el('span', {}, limpiar(b.siglas).toUpperCase())));
    return el('div', { class: 'paso paso-programa' },
      el('h2', {}, 'Escribe el programa'),
      el('p', { class: 'editor-nota' }, 'Elige una propuesta en cada tema. Como líder podrás cambiarlo cuando quieras.'),
      vistaPrograma({ temas, elegidas: b.programa, personaje, cabeceraResumen: cabecera, alCambiar: () => mostrarError(error, '') }),
    );
  }

  pintar();
  return seccion;
}

// =====================================================================
// Cambiar el programa (solo el líder)
// =====================================================================
export async function pantallaPrograma({ personaje, alVolver, alGuardar }) {
  const [partidoR, programaR, temas] = await Promise.all([
    supabase.from('partidos').select('*').eq('id', personaje.partido_id).single(),
    supabase.from('programa_partido').select('tema_id, propuesta_id').eq('partido_id', personaje.partido_id),
    cargarCatalogo(),
  ]);
  if (partidoR.error) throw partidoR.error;
  if (programaR.error) throw programaR.error;
  const partido = partidoR.data;
  const elegidas = new Map(programaR.data.map((f) => [f.tema_id, f.propuesta_id]));

  const error = el('p', { class: 'error', role: 'alert', hidden: true });
  const guardar = el('button', {
    type: 'button', class: 'boton',
    onclick: async () => {
      if (elegidas.size !== temas.length) return mostrarError(error, 'Elige una propuesta en cada tema.');
      guardar.disabled = true;
      const { error: err } = await supabase.rpc('cambiar_programa', { p_propuestas: [...elegidas.values()] });
      guardar.disabled = false;
      if (err) { sonido.error(); return mostrarError(error, err.message); }
      sonido.exito();
      alGuardar();
    },
  }, 'Guardar el programa');

  const cabecera = el('div', { class: 'programa-partido' },
    logoPartido(partido, { clase: 'logo-partido logo-pequeno' }),
    el('div', {}, el('strong', {}, partido.nombre), el('span', {}, partido.siglas)));

  return el('section', { class: 'programa-edicion' },
    el('header', { class: 'programa-edicion-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, partido.siglas),
        el('h2', {}, 'Programa del partido'),
        el('p', { class: 'nota' }, 'Los cambios se aplican en cuanto los guardes.'),
      ),
      el('div', { class: 'botonera' },
        el('button', { type: 'button', class: 'boton boton-secundario', onclick: alVolver }, 'Cancelar'),
        guardar,
      ),
    ),
    error,
    vistaPrograma({ temas, elegidas, personaje, cabeceraResumen: cabecera, alCambiar: () => mostrarError(error, '') }),
  );
}
