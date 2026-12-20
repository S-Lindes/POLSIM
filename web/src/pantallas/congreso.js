import { supabase } from '../supabase.js';
import { el, reducirMovimiento } from '../util.js';
import { sonido } from '../sonido.js';
import { preferencias } from '../preferencias.js';
import { tarjetaVotaciones } from './votaciones.js';

const ESCANOS = 52;
const MAYORIA = 27;

/**
 * Sección «Congreso» (docs/DISENO.md §7.2): modelo 3D del hemiciclo con los 52
 * escaños y la presidencia. En cada escaño ocupado se sienta una figura del color de
 * su partido; quien preside el Congreso se sienta en la presidencia.
 */
export async function contenidoCongreso(personaje) {
  // El modelo 3D (y Three.js) solo se descarga al entrar aquí
  const [{ crearCongreso, FILAS }, compR, votaciones] = await Promise.all([
    import('../congreso3d.js'),
    supabase.rpc('composicion_congreso'),
    tarjetaVotaciones(),
  ]);
  if (compR.error) throw compR.error;

  // Escaños ocupados (los vacíos no vienen)
  const ocupados = compR.data ?? [];
  const porNumero = new Map(ocupados.map((e) => [e.numero, e]));
  const presidente = ocupados.find((e) => e.preside) ?? null;
  const quien = (e) => e.diputado ?? `Diputado IA de ${e.siglas}`;
  const conColor = (e, texto) => el('span', { class: 'congreso-partido' },
    el('span', { class: 'congreso-punto', style: `background:${e.color}`, 'aria-hidden': 'true' }), texto);

  // Partidos con escaños, de más a menos
  const partidos = [];
  for (const e of ocupados) {
    let p = partidos.find((x) => x.id === e.partido_id);
    if (!p) partidos.push(p = { id: e.partido_id, siglas: e.siglas, nombre: e.partido, color: e.color, escanos: 0 });
    p.escanos += 1;
  }
  partidos.sort((a, b) => b.escanos - a.escanos || a.siglas.localeCompare(b.siglas));

  // ------------------------------------------------------------ escena
  const etiqueta = el('div', { class: 'congreso-etiqueta', hidden: true, 'aria-hidden': 'true' });
  const escenaNodo = el('div', { class: 'congreso-escena' }, etiqueta);

  const vistas = [['general', 'General'], ['planta', 'Planta']];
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
    el('p', { class: 'congreso-ayuda' }, 'Clic izquierdo: desplazar · clic derecho: girar · rueda: acercar · pulsa un escaño'),
  );

  // ------------------------------------------------------------ ficha de lo elegido
  const ficha = el('section', { class: 'tarjeta congreso-ficha', 'aria-live': 'polite' });
  const textos = (info) => {
    if (!info) {
      return [
        el('h3', { class: 'subtitulo' }, 'Escaño seleccionado'),
        el('p', { class: 'nota' }, 'Pulsa un escaño o el sillón de la presidencia para ver sus datos.'),
      ];
    }
    if (info.tipo === 'presidencia') {
      return [
        el('h3', { class: 'subtitulo' }, 'Presidencia del Congreso'),
        presidente
          ? el('p', { class: 'congreso-ficha-estado' }, conColor(presidente, quien(presidente)))
          : el('p', { class: 'congreso-ficha-estado' }, 'Vacante'),
        presidente && el('dl', { class: 'congreso-datos' },
          el('dt', {}, 'Partido'), el('dd', {}, `${presidente.partido} (${presidente.siglas})`),
          el('dt', {}, 'Escaño'), el('dd', {}, String(presidente.numero))),
        el('p', { class: 'nota' }, 'La eligen los diputados por votación. Fija el orden del día y modera el pleno.'),
      ];
    }
    if (info.tipo === 'tribuna') {
      return [
        el('h3', { class: 'subtitulo' }, 'Tribuna de oradores'),
        el('p', { class: 'nota' }, 'Desde aquí hablan los diputados en los debates del pleno.'),
      ];
    }
    const e = porNumero.get(info.numero);
    if (!e) {
      return [
        el('h3', { class: 'subtitulo' }, `Escaño ${info.numero}`),
        el('p', { class: 'congreso-ficha-estado' }, 'Vacante'),
        el('dl', { class: 'congreso-datos' },
          el('dt', {}, 'Fila'), el('dd', {}, `${info.fila} de ${info.filas}`),
          el('dt', {}, 'Diputado'), el('dd', {}, 'Sin asignar')),
        el('p', { class: 'nota' }, ocupados.length ? 'Nadie ocupa este escaño.' : 'Los 52 escaños se ocuparán en las primeras elecciones.'),
      ];
    }
    return [
      el('h3', { class: 'subtitulo' }, `Escaño ${info.numero}`),
      el('p', { class: 'congreso-ficha-estado' }, conColor(e, e.siglas)),
      el('dl', { class: 'congreso-datos' },
        el('dt', {}, 'Partido'), el('dd', {}, e.partido),
        el('dt', {}, 'Diputado'), el('dd', {}, quien(e)),
        el('dt', {}, 'Fila'), el('dd', {}, `${info.fila} de ${info.filas}`)),
      e.preside && el('p', { class: 'nota' }, 'Preside el Congreso: se sienta en la mesa de la presidencia.'),
    ];
  };
  const pintarFicha = (info) => ficha.replaceChildren(...textos(info).filter(Boolean));
  pintarFicha(null);

  // ------------------------------------------------------------ composición
  const composicion = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Composición'),
    el('div', { class: 'recursos' },
      el('div', { class: 'recurso' }, el('span', {}, 'Escaños'), el('strong', {}, String(ESCANOS))),
      el('div', { class: 'recurso' }, el('span', {}, 'Mayoría absoluta'), el('strong', {}, String(MAYORIA))),
    ),
    el('dl', { class: 'congreso-datos' },
      el('dt', {}, 'Ocupados'), el('dd', {}, `${ocupados.length} de ${ESCANOS}`),
      el('dt', {}, 'Presidencia'), el('dd', {}, presidente ? conColor(presidente, quien(presidente)) : 'Vacante')),
    partidos.length
      ? el('ol', { class: 'congreso-reparto congreso-partidos' }, partidos.map((p) => el('li', {},
        conColor(p, p.siglas),
        el('span', { class: 'congreso-barra', 'aria-hidden': 'true' }, el('span', { style: `width:${(p.escanos / ESCANOS) * 100}%;background:${p.color}` })),
        el('strong', {}, String(p.escanos)))))
      : el('p', { class: 'nota' }, 'Aún no se han celebrado elecciones: el Congreso está vacío.'),
  );

  const nodo = el('div', { class: 'congreso' },
    el('header', { class: 'seccion-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, 'Congreso'),
        el('h2', {}, 'Congreso de Astoria'),
        el('p', { class: 'nota' }, `El hemiciclo tiene ${ESCANOS} escaños en ${FILAS.length} filas, frente a la mesa de la presidencia y la tribuna de oradores.`))),
    el('div', { class: 'congreso-cuerpo' },
      escenaNodo,
      el('div', { class: 'congreso-lado' }, ficha, composicion, votaciones)),
  );

  // ------------------------------------------------------------ montar el 3D
  let modelo = null;
  try {
    modelo = crearCongreso(escenaNodo, {
      animar: !reducirMovimiento(),
      sombras: preferencias.sombras === 'si',
      ocupacion: ocupados,
      alElegir: (info) => { if (info) sonido.click(); pintarFicha(info); },
      alPasar: (info, x, y) => {
        etiqueta.hidden = !info;
        if (!info) return;
        const e = porNumero.get(info.numero);
        etiqueta.textContent = {
          presidencia: `Presidencia del Congreso · ${presidente ? `${quien(presidente)} (${presidente.siglas})` : 'Vacante'}`,
          tribuna: 'Tribuna de oradores',
          decorado: info.etiqueta,
        }[info.tipo] ?? `Escaño ${info.numero} · ${e ? `${e.siglas} · ${quien(e)}${e.preside ? ' (en la presidencia)' : ''}` : 'Vacante'}`;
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

  ajustarAlto(escenaNodo);
  return nodo;
}

/**
 * El recuadro del 3D llega hasta el borde de abajo de la ventana (con un pequeño margen).
 * Se recalcula al cambiar el tamaño de la ventana y se deja de escuchar al salir de la sección.
 */
function ajustarAlto(escena) {
  const MARGEN = 20;   // px libres bajo el recuadro
  const MINIMO = 380;
  const calcular = () => {
    if (!escena.isConnected) { removeEventListener('resize', calcular); return; }
    const arriba = escena.getBoundingClientRect().top + scrollY;
    // En el cuerpo: lo usan el 3D y la columna lateral, que baja por su cuenta
    escena.parentElement.style.setProperty('--alto-escena', `${Math.max(MINIMO, Math.round(innerHeight - arriba - MARGEN))}px`);
  };
  // Espera a que la sección esté en la página para medir dónde empieza
  let intentos = 0;
  const esperar = () => {
    if (escena.isConnected) { calcular(); addEventListener('resize', calcular); }
    else if (++intentos < 300) requestAnimationFrame(esperar); // si nunca entra en la página, se rinde
  };
  requestAnimationFrame(esperar);
}
