import { supabase } from './supabase.js';
import { el } from './util.js';

/**
 * Reloj del juego (docs/DISENO.md §3): un turno = un día; una semana = un año.
 * El día 1 es el lunes del año I. El servidor guarda el día en la tabla `reloj`
 * y avisa en directo cuando cambia.
 */

export const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Número romano (para los años: I, II, III…). */
export function romano(n) {
  const tabla = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = '';
  for (const [v, r] of tabla) while (n >= v) { s += r; n -= v; }
  return s;
}

/** Qué día de la semana y qué año del juego es el día `dia`. */
export function fechaJuego(dia) {
  const anio = Math.floor((dia - 1) / 7) + 1;
  return { dia, anio, anioRomano: romano(anio), diaSemana: DIAS_SEMANA[(dia - 1) % 7] };
}

let actual = null;          // { dia, dia_empezado_en }
let canal = null;
const oyentes = new Set();

function avisar() {
  for (const f of oyentes) f(actual);
}

/** Día actual (o null si aún no se ha cargado). */
export const relojActual = () => actual;

/** Llama a `f(reloj)` ahora (si ya se sabe el día) y cada vez que cambie. Devuelve cómo dejar de escuchar. */
export function alCambiarDia(f) {
  oyentes.add(f);
  if (actual) f(actual);
  return () => oyentes.delete(f);
}

/** Vuelve a leer el día del servidor (p. ej. justo después de pasar de día). */
export async function recargarReloj() {
  const { data, error } = await supabase.from('reloj').select('dia, dia_empezado_en').single();
  if (error) { console.error(error); return; }
  actual = data;
  avisar();
}

/** Empieza a escuchar el reloj (una sola conexión aunque se llame varias veces). */
export function escucharReloj() {
  if (canal) return;
  recargarReloj();
  canal = supabase
    .channel('reloj')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'reloj' }, ({ new: r }) => {
      actual = { dia: r.dia, dia_empezado_en: r.dia_empezado_en };
      avisar();
    })
    .subscribe();
}

/** Al cerrar sesión. */
export function pararReloj() {
  if (canal) supabase.removeChannel(canal);
  canal = null;
  actual = null;
}

// ------------------------------------------------------------ fecha de la cabecera
const textoCabecera = el('span', { class: 'reloj-texto' });
const fechaCabecera = el('span', { class: 'reloj-cabecera', role: 'status', title: 'Día del juego', hidden: true }, textoCabecera);
alCambiarDia(({ dia }) => {
  const f = fechaJuego(dia);
  fechaCabecera.hidden = false;
  textoCabecera.replaceChildren(el('strong', {}, f.diaSemana), ` · Año ${f.anioRomano}`);
  fechaCabecera.setAttribute('aria-label', `${f.diaSemana}, día ${dia}, año ${f.anioRomano}`);
});

/** La fecha del juego para la cabecera («Lunes · Año I»), siempre al día. */
export function relojCabecera() {
  escucharReloj();
  return fechaCabecera;
}
