import { supabase } from '../supabase.js';
import { el, num, coronas, mostrarError } from '../util.js';
import { sonido } from '../sonido.js';

/**
 * Recogida de avales (docs/DISENO.md §7.3), dentro de «Mi partido». El líder monta
 * stands en las circunscripciones con el dinero del fondo; cuántos avales recogen
 * depende de la popularidad del partido allí. Los avales del día se cuentan al
 * cambiar de día. El servidor comprueba todo (líder, día, dinero).
 */

/** Cómo se ve la popularidad (factor de 0,5 a 2). */
function popularidad(f) {
  if (f >= 1.5) return ['alta', 'Alta'];
  if (f >= 1) return ['media', 'Media'];
  return ['baja', 'Baja'];
}

/**
 * Estimación de los avales que dan N stands el mismo día (la misma fórmula que el
 * servidor, solo para orientar al líder; el recuento de verdad lo hace el servidor).
 * Los electores son ~100 veces los avales necesarios.
 */
function estimar(stands, factor, necesarios) {
  if (!stands) return 0;
  const s = Math.max((necesarios * 100) / 2500, 1);
  return Math.round(100 * factor * s * (1 - Math.exp(-stands / s)));
}

export async function tarjetaAvales(p, { alRecargar }) {
  const { data: filas, error } = await supabase.rpc('avales_mi_partido');
  if (error) throw error;
  if (!filas.length) return null;

  const { abierta, soy_lider: lider, coste_stand: coste, dias_restantes: diasRestantes } = filas[0];
  let fondo = Number(filas[0].fondo);
  const necesariasTodas = filas.reduce((a, f) => a + f.necesarios, 0);
  const conseguidosTodos = filas.reduce((a, f) => a + Math.min(f.conseguidos, f.necesarios), 0);
  const completas = filas.filter((f) => f.conseguidos >= f.necesarios).length;

  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const caja = el('strong', {});
  const pintarCaja = () => caja.replaceChildren(num(fondo), el('small', { class: 'unidad' }, fondo === 1 ? ' corona' : ' coronas'));
  pintarCaja();

  const filasNodos = filas.map((f) => {
    const [clasePop, textoPop] = popularidad(Number(f.factor));
    const pct = Math.min(100, (f.conseguidos / f.necesarios) * 100);
    const pctHoy = Math.min(100 - pct, (f.previstos_hoy / f.necesarios) * 100);
    const hecho = f.conseguidos >= f.necesarios;

    // Controles del líder: cuántos stands montar ahora
    let controles = null;
    if (lider && abierta && !hecho) {
      let n = 1;
      const cifra = el('span', { class: 'avales-n', 'aria-live': 'polite' }, '1');
      const extra = el('span', { class: 'avales-extra' });
      const montar = el('button', { type: 'button', class: 'boton boton-secundario avales-montar' });
      let armado = null;
      const pintarBoton = () => {
        montar.textContent = armado ? 'Pulsa otra vez' : `Montar · ${coronas(n * coste)}`;
        montar.disabled = n * coste > fondo;
        montar.classList.toggle('confirmando', !!armado);
        const f2 = Number(f.factor);
        extra.textContent = `≈ +${num(estimar(f.stands_hoy + n, f2, f.necesarios) - estimar(f.stands_hoy, f2, f.necesarios))} avales`;
      };
      const cambiar = (d) => { n = Math.max(1, Math.min(100, n + d)); cifra.textContent = String(n); clearTimeout(armado); armado = null; pintarBoton(); };
      montar.addEventListener('click', async () => {
        mostrarError(aviso, '');
        if (!armado) { armado = setTimeout(() => { armado = null; pintarBoton(); }, 4000); pintarBoton(); return; }
        clearTimeout(armado); armado = null;
        montar.disabled = true;
        const { error: err } = await supabase.rpc('montar_stands', { p_circunscripcion: f.circunscripcion_id, p_stands: n });
        if (err) { sonido.error(); pintarBoton(); return mostrarError(aviso, err.message); }
        sonido.exito();
        alRecargar();
      });
      pintarBoton();
      controles = el('div', { class: 'avales-controles' },
        extra,
        el('div', { class: 'avales-contador', role: 'group', 'aria-label': `Stands para ${f.nombre}` },
          el('button', { type: 'button', class: 'avales-mas-menos', 'aria-label': 'Un stand menos', onclick: () => cambiar(-1) }, '−'),
          cifra,
          el('button', { type: 'button', class: 'avales-mas-menos', 'aria-label': 'Un stand más', onclick: () => cambiar(1) }, '+')),
        montar);
    }

    return el('li', { class: `avales-fila${hecho ? ' completa' : ''}` },
      el('div', { class: 'avales-titulo' },
        el('strong', {}, f.nombre),
        el('span', { class: `avales-popularidad pop-${clasePop}`, title: `Factor ${String(f.factor).replace('.', ',')}` }, `Popularidad ${textoPop.toLowerCase()}`)),
      el('div', { class: 'avales-barra', role: 'img',
        'aria-label': `${num(f.conseguidos)} de ${num(f.necesarios)} avales${f.previstos_hoy ? `, y unos ${num(f.previstos_hoy)} más esta noche` : ''}` },
      el('span', { class: 'avales-hecho', style: `width:${pct}%` }),
      el('span', { class: 'avales-hoy', style: `width:${pctHoy}%` })),
      el('p', { class: 'avales-cifras' },
        el('span', {}, el('strong', {}, num(f.conseguidos)), ` de ${num(f.necesarios)}`, hecho ? ' · ¡conseguidos!' : ''),
        f.stands_hoy
          ? el('span', { class: 'avales-previstos' }, `Hoy ${f.stands_hoy} ${f.stands_hoy === 1 ? 'stand' : 'stands'} · unos +${num(f.previstos_hoy)} esta noche`)
          : null),
      controles);
  });

  let estado;
  if (abierta) {
    estado = `Recogida abierta: ${diasRestantes === 1 ? 'hoy es el último día' : `quedan ${diasRestantes} días, contando hoy`}. Los avales del día se cuentan a medianoche.`;
  } else {
    estado = 'Hoy no hay recogida de avales. Se recogen de lunes a jueves de la semana electoral (mira el Calendario).';
  }

  return el('section', { class: 'tarjeta tarjeta-avales' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Recogida de avales'),
      el('span', { class: 'avales-resumen' }, el('strong', {}, String(completas)), ` de ${filas.length} circunscripciones`)),
    el('p', { class: `nota avales-estado${abierta ? ' abierta' : ''}` }, estado),
    lider && abierta
      ? el('div', { class: 'recurso avales-caja' }, el('span', {}, `Caja de ${p.siglas}`), caja,
        el('small', { class: 'nota' }, `Cada stand cuesta ${coronas(coste)}.`))
      : null,
    aviso,
    el('ol', { class: 'avales-lista' }, filasNodos),
    el('p', { class: 'nota' },
      `Para presentarse en una circunscripción hacen falta avales del 1 % de sus electores (${num(conseguidosTodos)} de ${num(necesariasTodas)} en total). `,
      'Los avales no se compran: se montan stands para recoger firmas, y un stand recoge más donde el partido es más popular. ',
      'Cada stand de más el mismo día rinde un poco menos. ',
      lider ? 'Montar stands no se puede deshacer.' : 'Solo el líder puede montar stands, con el dinero de la caja del partido.'),
  );
}
