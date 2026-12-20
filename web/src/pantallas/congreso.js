import { supabase } from '../supabase.js';
import { el, reducirMovimiento } from '../util.js';
import { sonido } from '../sonido.js';
import { preferencias } from '../preferencias.js';

const ESCANOS = 52;
const MAYORIA = 27;

/**
 * Sección «Congreso» (docs/DISENO.md §7.2): modelo 3D del hemiciclo con los 52
 * escaños y la presidencia. Aún no ha habido elecciones, así que todo está vacante.
 */
export async function contenidoCongreso(personaje) {
  // El modelo 3D (y Three.js) solo se descarga al entrar aquí
  const [{ crearCongreso, FILAS }, circR] = await Promise.all([
    import('../congreso3d.js'),
    supabase.from('circunscripciones').select('nombre, escanos').eq('pais_id', personaje.pais_id).order('escanos', { ascending: false }),
  ]);
  if (circR.error) throw circR.error;

  // ------------------------------------------------------------ escena
  const etiqueta = el('div', { class: 'congreso-etiqueta', hidden: true, 'aria-hidden': 'true' });
  const escenaNodo = el('div', { class: 'congreso-escena' }, etiqueta);

  const vistas = [['general', 'General'], ['presidencia', 'Desde la presidencia'], ['planta', 'Planta']];
  let vistaActual = 'general';
  const botonesVista = vistas.map(([clave, texto]) => el('button', {
    type: 'button', class: `congreso-vista${clave === vistaActual ? ' activa' : ''}`, 'aria-pressed': String(clave === vistaActual),
    onclick: () => {
      vistaActual = clave;
      for (const b of botonesVista) {
        const si = b === botonesVista[vistas.findIndex(([c]) => c === clave)];
        b.classList.toggle('activa', si);
        b.setAttribute('aria-pressed', String(si));
      }
      modelo?.irAVista(clave);
    },
  }, texto));
  escenaNodo.append(
    el('div', { class: 'congreso-vistas', role: 'group', 'aria-label': 'Vista de la cámara' }, botonesVista),
    el('p', { class: 'congreso-ayuda' }, 'Arrastra para girar · rueda para acercar · pulsa un escaño'),
  );

  // ------------------------------------------------------------ ficha de lo elegido
  const ficha = el('section', { class: 'tarjeta congreso-ficha', 'aria-live': 'polite' });
  const textos = (info) => {
    if (!info) {
      return [
        el('h3', { class: 'subtitulo' }, 'Escaño seleccionado'),
        el('p', { class: 'nota' }, 'Pulsa un escaño o un sillón de la mesa de la presidencia para ver sus datos.'),
      ];
    }
    if (info.tipo === 'presidencia') {
      return [
        el('h3', { class: 'subtitulo' }, 'Presidencia del Congreso'),
        el('p', { class: 'congreso-ficha-estado' }, 'Vacante'),
        el('p', { class: 'nota' }, 'La eligen los diputados por votación. Fija el orden del día y modera el pleno.'),
      ];
    }
    if (info.tipo === 'vicepresidencia') {
      return [
        el('h3', { class: 'subtitulo' }, 'Vicepresidencia del Congreso'),
        el('p', { class: 'congreso-ficha-estado' }, 'Vacante'),
        el('p', { class: 'nota' }, 'Se sienta a la derecha de la presidencia y la sustituye cuando no está.'),
      ];
    }
    if (info.tipo === 'letrado') {
      return [
        el('h3', { class: 'subtitulo' }, 'Letrado mayor'),
        el('p', { class: 'congreso-ficha-estado' }, 'Sin asignar'),
        el('p', { class: 'nota' }, 'Se sienta a la izquierda de la presidencia y asesora a la Mesa sobre el reglamento y los procedimientos del pleno.'),
      ];
    }
    if (info.tipo === 'tribuna') {
      return [
        el('h3', { class: 'subtitulo' }, 'Tribuna de oradores'),
        el('p', { class: 'nota' }, 'Desde aquí hablan los diputados en los debates del pleno.'),
      ];
    }
    return [
      el('h3', { class: 'subtitulo' }, `Escaño ${info.numero}`),
      el('p', { class: 'congreso-ficha-estado' }, 'Vacante'),
      el('dl', { class: 'congreso-datos' },
        el('dt', {}, 'Fila'), el('dd', {}, `${info.fila} de ${info.filas}`),
        el('dt', {}, 'Diputado'), el('dd', {}, 'Sin asignar')),
      el('p', { class: 'nota' }, 'Los 52 escaños se ocuparán en las primeras elecciones.'),
    ];
  };
  const pintarFicha = (info) => ficha.replaceChildren(...textos(info));
  pintarFicha(null);

  // ------------------------------------------------------------ composición
  const composicion = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Composición'),
    el('div', { class: 'recursos' },
      el('div', { class: 'recurso' }, el('span', {}, 'Escaños'), el('strong', {}, String(ESCANOS))),
      el('div', { class: 'recurso' }, el('span', {}, 'Mayoría absoluta'), el('strong', {}, String(MAYORIA))),
    ),
    el('dl', { class: 'congreso-datos' },
      el('dt', {}, 'Ocupados'), el('dd', {}, `0 de ${ESCANOS}`),
      el('dt', {}, 'Presidencia'), el('dd', {}, 'Vacante'),
      el('dt', {}, 'Filas'), el('dd', {}, FILAS.map((f) => f.escanos).join(' + '))),
    el('p', { class: 'nota' }, 'Aún no se han celebrado elecciones: el Congreso está vacío.'),
  );

  const reparto = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Escaños por circunscripción'),
    el('ol', { class: 'congreso-reparto' }, circR.data.map((c) => el('li', {},
      el('span', {}, c.nombre),
      el('span', { class: 'congreso-barra', 'aria-hidden': 'true' }, el('span', { style: `width:${(c.escanos / ESCANOS) * 100}%` })),
      el('strong', {}, String(c.escanos))))),
  );

  const nodo = el('div', { class: 'congreso' },
    el('header', { class: 'seccion-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, 'Congreso'),
        el('h2', {}, 'Congreso de Astoria'),
        el('p', { class: 'nota' }, `El hemiciclo tiene ${ESCANOS} escaños en ${FILAS.length} filas, frente a la mesa de la presidencia y la tribuna de oradores.`))),
    el('div', { class: 'congreso-cuerpo' },
      escenaNodo,
      el('div', { class: 'congreso-lado' }, ficha, composicion, reparto)),
  );

  // ------------------------------------------------------------ montar el 3D
  let modelo = null;
  try {
    modelo = crearCongreso(escenaNodo, {
      animar: !reducirMovimiento(),
      sombras: preferencias.sombras === 'si',
      alElegir: (info) => { if (info) sonido.click(); pintarFicha(info); },
      alPasar: (info, x, y) => {
        etiqueta.hidden = !info;
        if (!info) return;
        etiqueta.textContent = {
          presidencia: 'Presidencia del Congreso · Vacante',
          vicepresidencia: 'Vicepresidencia del Congreso · Vacante',
          letrado: 'Letrado mayor · Sin asignar',
          tribuna: 'Tribuna de oradores',
        }[info.tipo] ?? `Escaño ${info.numero} · Vacante`;
        etiqueta.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y + 14)}px)`;
      },
    });
  } catch (error) {
    if (!error.sinWebgl) throw error;
    console.error(error.causa);
    escenaNodo.replaceChildren(el('div', { class: 'congreso-sin-3d' },
      el('p', {}, el('strong', {}, 'Tu navegador no puede mostrar el modelo 3D.')),
      el('p', { class: 'nota' }, 'Activa la aceleración por hardware (WebGL) en los ajustes del navegador y vuelve a entrar.')));
  }

  return nodo;
}
