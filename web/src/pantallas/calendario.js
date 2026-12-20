import { supabase } from '../supabase.js';
import { el, icono } from '../util.js';
import { fechaJuego, alCambiarDia, escucharReloj, DIAS_SEMANA, romano } from '../reloj.js';

/**
 * Sección «Calendario» (docs/DISENO.md §3.1): qué hay planeado cada día de la
 * semana (= un año del juego). Se ve la semana actual y se puede ir a las demás.
 * Las horas son de Madrid; el día cambia a las 00:00.
 */

const hm = (t) => t?.slice(0, 5);

/** «20:00–21:00», «Hasta las 20:00», «Desde las 22:00» o nada (todo el día). */
function horario({ desde, hasta }) {
  if (desde && hasta) return `${hm(desde)}–${hm(hasta)}`;
  if (hasta) return `Hasta las ${hm(hasta)}`;
  if (desde) return `Desde las ${hm(desde)}`;
  return null;
}

/** Hora de Madrid ahora mismo, en segundos desde medianoche. */
function segundosMadrid() {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
  }).formatToParts(new Date()).map((p) => [p.type, Number(p.value)]));
  return partes.hour * 3600 + partes.minute * 60 + partes.second;
}

function faltaParaMedianoche() {
  const s = 86400 - segundosMadrid();
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${m} min` : `${Math.max(m, 1)} min`;
}

function actividad(a) {
  const hora = horario(a);
  return el('li', { class: `cal-actividad${hora ? ' con-hora' : ''}`, 'data-codigo': a.codigo },
    hora && el('span', { class: 'cal-hora' }, hora),
    el('span', { class: 'cal-nombre' }, a.nombre),
    el('span', { class: 'cal-descripcion' }, a.descripcion));
}

export async function contenidoCalendario() {
  const [semanasR, actividadesR] = await Promise.all([
    supabase.from('semanas').select('numero, nombre, tipo_semana, tipos_semana(nombre)').order('numero'),
    supabase.from('actividades_semana').select('tipo_semana, dia_semana, orden, codigo, nombre, descripcion, desde, hasta').order('orden'),
  ]);
  if (semanasR.error) throw semanasR.error;
  if (actividadesR.error) throw actividadesR.error;
  const semanas = new Map(semanasR.data.map((s) => [s.numero, s]));
  const actividades = actividadesR.data;

  let hoy = null;      // día actual del juego
  let vista = null;    // número de la semana que se está mirando

  const resumen = el('section', { class: 'tarjeta cal-hoy' });
  const tituloSemana = el('h3', { class: 'cal-semana-titulo' });
  const subtituloSemana = el('p', { class: 'nota' });
  const anterior = el('button', { type: 'button', class: 'boton boton-secundario cal-flecha', 'aria-label': 'Semana anterior', onclick: () => ir(vista - 1) },
    icono(['path', { d: 'M15 6l-6 6 6 6' }]));
  const siguiente = el('button', { type: 'button', class: 'boton boton-secundario cal-flecha', 'aria-label': 'Semana siguiente', onclick: () => ir(vista + 1) },
    icono(['path', { d: 'M9 6l6 6-6 6' }]));
  const volver = el('button', { type: 'button', class: 'boton-enlace', onclick: () => ir(semanaDe(hoy)) }, 'Volver a esta semana');
  const rejilla = el('ol', { class: 'cal-rejilla' });

  const semanaDe = (dia) => Math.floor((dia - 1) / 7) + 1;
  const deDia = (semana, d) => {
    const s = semanas.get(semana);
    return s ? actividades.filter((a) => a.tipo_semana === s.tipo_semana && a.dia_semana === d) : [];
  };

  function pintarResumen() {
    const f = fechaJuego(hoy);
    const s = semanas.get(semanaDe(hoy));
    const deHoy = deDia(semanaDe(hoy), ((hoy - 1) % 7) + 1);
    resumen.replaceChildren(
      el('div', { class: 'cal-hoy-cabecera' },
        el('div', {},
          el('p', { class: 'antetitulo' }, 'Hoy'),
          el('p', { class: 'cal-hoy-fecha' }, el('strong', {}, f.diaSemana), ` · Año ${f.anioRomano} · Día ${hoy}`),
          s && el('p', { class: 'nota' }, s.nombre)),
        el('p', { class: 'cal-cuenta' }, 'El día cambia en ', el('strong', {}, faltaParaMedianoche()),
          el('span', {}, 'a las 00:00, hora de Madrid'))),
      deHoy.length
        ? el('ol', { class: 'cal-actividades cal-hoy-lista' }, deHoy.map(actividad))
        : el('p', { class: 'nota' }, 'Hoy no hay nada planeado todavía.'),
    );
  }

  function ir(semana) {
    vista = Math.max(1, semana);
    const s = semanas.get(vista);
    tituloSemana.textContent = `Año ${romano(vista)}${s ? ` · ${s.nombre}` : ''}`;
    subtituloSemana.textContent = s
      ? `${s.tipos_semana?.nombre ?? ''} · días ${(vista - 1) * 7 + 1} a ${vista * 7}`
      : `Días ${(vista - 1) * 7 + 1} a ${vista * 7} · Sin planificar todavía`;
    anterior.disabled = vista === 1;
    volver.hidden = vista === semanaDe(hoy);

    rejilla.replaceChildren(...DIAS_SEMANA.map((nombre, i) => {
      const dia = (vista - 1) * 7 + i + 1;
      const estado = dia === hoy ? 'hoy' : dia < hoy ? 'pasado' : 'futuro';
      const lista = deDia(vista, i + 1);
      return el('li', { class: `cal-dia ${estado}`, 'aria-current': estado === 'hoy' ? 'date' : null },
        el('header', { class: 'cal-dia-cabecera' },
          el('span', { class: 'cal-dia-nombre' }, nombre),
          el('span', { class: 'cal-dia-numero' }, estado === 'hoy' ? `Hoy · día ${dia}` : `Día ${dia}`)),
        lista.length
          ? el('ol', { class: 'cal-actividades' }, lista.map(actividad))
          : el('p', { class: 'cal-vacio' }, 'Nada planeado'));
    }));
  }

  escucharReloj();
  // El día puede cambiar mientras miras: a medianoche o si un administrador lo pasa
  let primera = true;
  const dejar = alCambiarDia(({ dia }) => {
    if (!primera && !rejilla.isConnected) { dejar(); return; }
    const seguia = vista === null || vista === semanaDe(hoy);
    hoy = dia;
    pintarResumen();
    ir(seguia ? semanaDe(hoy) : vista);
    primera = false;
  });
  // Cuenta atrás hasta medianoche
  const reloj = setInterval(() => {
    if (!rejilla.isConnected) { clearInterval(reloj); return; }
    if (hoy) pintarResumen();
  }, 30000);

  if (hoy === null) {
    resumen.append(el('p', { class: 'nota' }, 'Cargando el día del juego…'));
  }

  return el('div', { class: 'calendario' },
    el('header', { class: 'seccion-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, 'Calendario'),
        el('h2', {}, 'Qué hay planeado cada día'),
        el('p', { class: 'nota' }, 'Un día real es un día del juego y cada semana es un año. Las horas son de Madrid.'))),
    resumen,
    el('section', { class: 'tarjeta cal-semana' },
      el('div', { class: 'cal-semana-cabecera' },
        el('div', {}, tituloSemana, subtituloSemana, volver),
        el('div', { class: 'cal-navegacion' }, anterior, siguiente)),
      rejilla),
  );
}
