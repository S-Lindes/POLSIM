import { supabase } from '../supabase.js';
import { el, num, coronas, mostrarError } from '../util.js';
import { sonido } from '../sonido.js';

/**
 * TicTac (docs/DISENO.md §7.4): el líder contrata un community manager; la cuenta gana
 * seguidores sola cada noche (10.000 seguidores = 1 % de popularidad en todas las
 * circunscripciones). El rendimiento de cada CM es secreto: solo se ve su experiencia y su
 * sueldo. El servidor comprueba todo (líder, dinero). Chirper está en chirper.js.
 */

const PORCENTAJE = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const EXPERIENCIA = { baja: 'Experiencia baja', media: 'Experiencia media', profesional: 'Profesional' };

/** Botón que pide una segunda pulsación antes de hacer algo. */
export function botonDoble(texto, textoConfirmar, alConfirmar, clase = 'boton boton-secundario') {
  const boton = el('button', { type: 'button', class: clase }, texto);
  let armado = null;
  const desarmar = () => { armado = null; boton.textContent = texto; boton.classList.remove('confirmando'); };
  boton.addEventListener('click', async () => {
    if (!armado) {
      armado = setTimeout(desarmar, 4000);
      boton.textContent = textoConfirmar;
      boton.classList.add('confirmando');
      return;
    }
    clearTimeout(armado);
    desarmar();
    boton.disabled = true;
    await alConfirmar();
    if (boton.isConnected) boton.disabled = false;
  });
  return boton;
}

// =====================================================================
// TicTac (tarjeta de «Actos de campaña»)
// =====================================================================
export async function tarjetaTicTac({ alRecargar }) {
  const { data: t, error } = await supabase.rpc('tictac_mi_partido');
  if (error) throw error;
  if (!t) return null;

  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const actual = t.cms.find((c) => c.codigo === t.cm);
  const llamar = async (cm) => {
    mostrarError(aviso, '');
    const { error: err } = await supabase.rpc('contratar_cm', { p_cm: cm });
    if (err) { sonido.error(); return mostrarError(aviso, err.message); }
    sonido.exito();
    alRecargar();
  };

  const cmActual = actual
    ? el('div', { class: 'tictac-cm activo' },
      el('div', {},
        el('strong', {}, actual.nombre),
        el('span', { class: 'nota' }, `${EXPERIENCIA[actual.experiencia]} · ${coronas(actual.coste_dia)} al día`)),
      t.soy_lider ? botonDoble('Despedir', 'Pulsa otra vez', () => llamar(null)) : null)
    : el('p', { class: 'tictac-sin-cm' },
      el('strong', {}, 'Sin community manager. '),
      t.seguidores ? 'La cuenta no publica y pierde seguidores poco a poco cada día.' : 'La cuenta no publica nada.');

  const lista = t.soy_lider
    ? el('ul', { class: 'tictac-lista', 'aria-label': 'Community managers que se pueden contratar' },
      t.cms.filter((c) => c.codigo !== t.cm).map((c) => {
        const boton = botonDoble(actual ? 'Cambiar por este' : 'Contratar', 'Pulsa otra vez', () => llamar(c.codigo));
        if (c.coste_dia > Number(t.fondo)) boton.disabled = true;
        return el('li', {},
          el('div', {},
            el('strong', {}, c.nombre),
            el('span', { class: 'nota' }, `${EXPERIENCIA[c.experiencia]} · ${coronas(c.coste_dia)} al día`)),
          boton);
      }))
    : null;

  return el('section', { class: 'tarjeta tarjeta-tictac' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'TicTac'),
      el('span', { class: 'tictac-seguidores' }, el('strong', {}, num(t.seguidores)), t.seguidores === 1 ? ' seguidor' : ' seguidores')),
    el('p', { class: 'nota' }, t.seguidores
      ? `Dan +${PORCENTAJE.format(Number(t.popularidad))} % de popularidad en todas las circunscripciones (cada 10.000 seguidores, un 1 %).`
      : 'Cada 10.000 seguidores dan un 1 % de popularidad en todas las circunscripciones.'),
    t.se_fue_sin_dinero
      ? el('p', { class: 'error', role: 'alert' }, 'El community manager se ha ido: anoche no había dinero en la caja para pagarle.')
      : null,
    cmActual,
    lista,
    aviso,
    el('p', { class: 'nota tictac-nota' },
      'Los posts de TicTac son automáticos: los hace el community manager. Su sueldo sale de la caja del partido cada noche; si no hay dinero, se va. ',
      t.soy_lider ? 'Puedes despedirlo o cambiarlo por otro cuando quieras.' : 'Solo el líder contrata y despide al community manager.'));
}
