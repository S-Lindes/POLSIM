import { supabase } from '../supabase.js';
import { el, num, coronas, mostrarError } from '../util.js';
import { sonido } from '../sonido.js';
import { logoPartido } from '../logo-partido.js';

/**
 * Sección «Financiación» (docs/DISENO.md §7.4): el jugador pasa parte de su
 * patrimonio a la caja de su partido. El servidor comprueba que tiene el dinero.
 */
export async function contenidoFinanciacion(personaje, { alIrAPartido, alRecargar }) {
  const cabecera = (titulo, nota) => el('header', { class: 'seccion-cabecera' },
    el('div', {},
      el('p', { class: 'antetitulo' }, 'Financiación'),
      el('h2', {}, titulo),
      el('p', { class: 'nota' }, nota)));

  if (!personaje.partido_id) {
    return el('div', { class: 'financiacion' },
      cabecera('Aún no tienes partido', 'Para financiar a un partido primero tienes que afiliarte a uno o fundar el tuyo.'),
      el('button', { type: 'button', class: 'boton', onclick: alIrAPartido }, 'Ir a Mi partido'));
  }

  const [partidoR, aportacionesR] = await Promise.all([
    supabase.from('partidos').select('nombre, siglas, color, logo, fondo').eq('id', personaje.partido_id).single(),
    supabase.rpc('aportaciones_partido'),
  ]);
  if (partidoR.error) throw partidoR.error;
  if (aportacionesR.error) throw aportacionesR.error;
  const p = partidoR.data;
  const patrimonio = Number(personaje.patrimonio);
  const fondo = Number(p.fondo);

  // ------------------------------------------------------------ formulario
  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const entrada = el('input', {
    id: 'aportacion', class: 'campo-cantidad', type: 'number', inputmode: 'numeric',
    min: '1', max: String(patrimonio), step: '1', value: '', placeholder: '0',
    disabled: patrimonio < 1, 'aria-describedby': 'aportacion-resumen',
  });
  const deslizador = el('input', {
    type: 'range', class: 'volumen deslizador-cantidad', min: '0', max: String(Math.max(patrimonio, 1)), step: '1', value: '0',
    disabled: patrimonio < 1, 'aria-label': 'Cantidad que aportas',
  });
  const resumen = el('p', { id: 'aportacion-resumen', class: 'aportacion-resumen', 'aria-live': 'polite' });
  const boton = el('button', { type: 'button', class: 'boton', disabled: true }, 'Aportar');

  const cantidad = () => {
    const n = Math.floor(Number(entrada.value));
    return Number.isFinite(n) ? n : 0;
  };

  let armado = false;
  let temporizador;
  const desarmar = () => { armado = false; clearTimeout(temporizador); boton.classList.remove('confirmando'); };

  function pintar(origen) {
    const n = Math.min(Math.max(cantidad(), 0), patrimonio);
    if (origen !== 'entrada') entrada.value = n ? String(n) : '';
    if (origen !== 'deslizador') deslizador.value = String(n);
    deslizador.style.setProperty('--p', `${patrimonio ? (n / patrimonio) * 100 : 0}%`);
    desarmar();
    const valida = n >= 1 && cantidad() <= patrimonio;
    boton.disabled = !valida;
    boton.textContent = valida ? `Aportar ${coronas(n)}` : 'Aportar';
    resumen.replaceChildren(...(cantidad() > patrimonio
      ? [`No tienes tanto: tu patrimonio es de ${coronas(patrimonio)}.`]
      : valida
        ? ['Te quedarán ', el('strong', {}, coronas(patrimonio - n)), ` y la caja de ${p.siglas} tendrá `, el('strong', {}, coronas(fondo + n)), '.']
        : ['Elige cuánto quieres aportar.']));
    resumen.classList.toggle('aviso', cantidad() > patrimonio);
  }

  entrada.addEventListener('input', () => { mostrarError(aviso, ''); pintar('entrada'); });
  deslizador.addEventListener('input', () => { entrada.value = deslizador.value; mostrarError(aviso, ''); pintar('deslizador'); });

  const rapidos = el('div', { class: 'aportacion-rapida', role: 'group', 'aria-label': 'Cantidades rápidas' },
    [[0.1, '10 %'], [0.25, '25 %'], [0.5, '50 %'], [1, 'Todo']].map(([parte, texto]) => el('button', {
      type: 'button', class: 'boton boton-secundario', disabled: patrimonio < 1,
      onclick: () => { entrada.value = String(Math.max(1, Math.floor(patrimonio * parte))); pintar(); entrada.focus(); },
    }, texto)));

  boton.addEventListener('click', async () => {
    const n = cantidad();
    if (n < 1 || n > patrimonio) return;
    if (!armado) {
      armado = true;
      boton.textContent = `Pulsa otra vez para confirmar`;
      boton.classList.add('confirmando');
      temporizador = setTimeout(() => pintar(), 4000);
      return;
    }
    desarmar();
    boton.disabled = true;
    const { error } = await supabase.rpc('aportar_al_partido', { p_cantidad: n });
    if (error) {
      sonido.error();
      boton.disabled = false;
      pintar();
      return mostrarError(aviso, error.message);
    }
    sonido.exito();
    alRecargar();
  });

  pintar();

  const aportar = el('section', { class: 'tarjeta tarjeta-aportar' },
    el('h3', { class: 'subtitulo' }, 'Aportar a la caja del partido'),
    el('div', { class: 'recursos' },
      el('div', { class: 'recurso' }, el('span', {}, 'Tu patrimonio'),
        el('strong', {}, num(patrimonio), el('small', { class: 'unidad' }, patrimonio === 1 ? ' corona' : ' coronas'))),
      el('div', { class: 'recurso' }, el('span', {}, `Caja de ${p.siglas}`),
        el('strong', {}, num(fondo), el('small', { class: 'unidad' }, fondo === 1 ? ' corona' : ' coronas'))),
    ),
    patrimonio < 1
      ? el('p', { class: 'nota' }, 'No tienes patrimonio que aportar.')
      : el('div', { class: 'aportacion' },
        el('label', { class: 'aportacion-etiqueta', for: 'aportacion' }, 'Cantidad'),
        el('div', { class: 'aportacion-campo' }, entrada, el('span', { class: 'unidad' }, 'coronas')),
        deslizador,
        rapidos,
        resumen,
        aviso,
        boton,
      ),
    el('p', { class: 'nota' }, 'El dinero sale de tu patrimonio y pasa al fondo del partido, que el líder usará para recoger avales y hacer campaña. Una aportación no se puede deshacer.'),
  );

  // ------------------------------------------------------------ últimas aportaciones
  const fecha = (t) => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const lista = aportacionesR.data;
  const historial = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Últimas aportaciones', el('span', { class: 'contador' }, String(lista.length))),
    lista.length
      ? el('ol', { class: 'lista-aportaciones' }, lista.map((a) => el('li', { class: a.mia ? 'mia' : null },
        el('div', {}, el('strong', {}, a.mia ? `${a.nombre} (tú)` : a.nombre), el('span', { class: 'nota' }, fecha(a.creada_en))),
        el('span', { class: 'aportacion-cantidad' }, `+${coronas(Number(a.cantidad))}`))))
      : el('p', { class: 'nota' }, 'Todavía nadie ha aportado dinero al partido.'),
  );

  return el('div', { class: 'financiacion' },
    el('header', { class: 'seccion-cabecera' },
      el('div', { class: 'financiacion-titulo' },
        logoPartido(p, { clase: 'logo-partido logo-pequeno' }),
        el('div', {},
          el('p', { class: 'antetitulo' }, 'Financiación'),
          el('h2', {}, `Financia a ${p.siglas}`),
          el('p', { class: 'nota' }, `Pasa parte de tu patrimonio a la caja de ${p.nombre}.`)))),
    el('div', { class: 'panel financiacion-panel' },
      el('div', { class: 'panel-columna' }, aportar),
      el('div', { class: 'panel-columna' }, historial),
    ),
  );
}
