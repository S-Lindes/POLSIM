import { supabase } from '../supabase.js';
import { el, num, coronas, mostrarError, iconos } from '../util.js';
import { sonido } from '../sonido.js';

/**
 * Actos de campaña (docs/DISENO.md §7.3 y §7.4). En «Mi partido» hay una tarjeta corta
 * que lleva a esta pantalla, donde está la recogida de avales. El líder monta
 * stands en las circunscripciones con el dinero del fondo; cuántos avales recogen
 * depende de la popularidad del partido allí (cuánta gente lo conoce) y de su
 * afinidad con la circunscripción (interna: no se muestra). También puede montar una página web,
 * que recoge avales sola (más despacio) en todas las circunscripciones. Los avales
 * del día se cuentan al cambiar de día. El servidor comprueba todo (líder, día, dinero).
 */

const PORCENTAJE = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });

/** Popularidad = % de los electores que conoce al partido en esa circunscripción. */
function popularidad(p) {
  if (p >= 15) return 'alta';
  if (p >= 5) return 'media';
  return 'baja';
}

async function piezasCampana(p, { alRecargar }) {
  const [{ data: filas, error }, { data: inf, error: errorInf }] = await Promise.all([
    supabase.rpc('avales_mi_partido'),
    supabase.rpc('influencia_mi_partido'),
  ]);
  if (error) throw error;
  if (errorInf) throw errorInf;
  if (!filas.length) return null;
  const influencia = inf?.[0]?.influencia ?? 0;
  const popInfluencia = Number(inf?.[0]?.popularidad_al_dia ?? 0);

  const {
    abierta, soy_lider: lider, coste_stand: coste, dias_restantes: diasRestantes,
    tiene_web: tieneWeb, coste_web: costeWeb, popularidad_por_stand: popPorStand,
  } = filas[0];
  let fondo = Number(filas[0].fondo);
  const necesariasTodas = filas.reduce((a, f) => a + f.necesarios, 0);
  const conseguidosTodos = filas.reduce((a, f) => a + Math.min(f.conseguidos, f.necesarios), 0);
  const completas = filas.filter((f) => f.conseguidos >= f.necesarios).length;

  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const caja = el('strong', {});
  const pintarCaja = () => caja.replaceChildren(num(fondo), el('small', { class: 'unidad' }, fondo === 1 ? ' corona' : ' coronas'));
  pintarCaja();

  const filasNodos = filas.map((f) => {
    const pop = Number(f.popularidad);
    const pct = Math.min(100, (f.conseguidos / f.necesarios) * 100);
    const hoyTotal = f.previstos_hoy + f.web_hoy;
    const pctHoy = Math.min(100 - pct, (hoyTotal / f.necesarios) * 100);
    const hecho = f.conseguidos >= f.necesarios;

    // Controles del líder: cuántos stands montar ahora
    let controles = null;
    // (Aunque ya tenga los avales, más stands siguen dando a conocer el partido)
    if (lider && abierta) {
      let n = 1;
      const cifra = el('span', { class: 'avales-n', 'aria-live': 'polite' }, '1');
      const extra = el('span', { class: 'avales-extra' });
      const montar = el('button', { type: 'button', class: 'boton boton-secundario avales-montar' });
      let armado = null;
      const pintarBoton = () => {
        montar.textContent = armado ? 'Pulsa otra vez' : `Montar · ${coronas(n * coste)}`;
        montar.disabled = n * coste > fondo;
        montar.classList.toggle('confirmando', !!armado);
        extra.textContent = `≈ +${num(f.estimaciones[n - 1] ?? 0)} avales y +${PORCENTAJE.format(n * popPorStand)} % al día`;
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
        el('span', { class: `avales-popularidad pop-${popularidad(pop)}`, title: 'Porcentaje de los electores de esta circunscripción que conoce al partido' },
          `Popularidad ${PORCENTAJE.format(pop)} %`)),
      el('div', { class: 'avales-barra', role: 'img',
        'aria-label': `${num(f.conseguidos)} de ${num(f.necesarios)} avales${hoyTotal ? `, y unos ${num(hoyTotal)} más esta noche` : ''}` },
      el('span', { class: 'avales-hecho', style: `width:${pct}%` }),
      el('span', { class: 'avales-hoy', style: `width:${pctHoy}%` })),
      el('p', { class: 'avales-cifras' },
        el('span', {}, el('strong', {}, num(f.conseguidos)), ` de ${num(f.necesarios)}`, hecho ? ' · ¡conseguidos!' : ''),
        hoyTotal && !hecho
          ? el('span', { class: 'avales-previstos' }, [
            f.previstos_hoy ? 'stands' : null,
            f.web_hoy ? 'web' : null,
          ].filter(Boolean).join(' y ') + ` · unos +${num(hoyTotal)} esta noche`)
          : null),
      f.stands_puestos
        ? el('p', { class: 'avales-puestos' },
          `${f.stands_puestos} ${f.stands_puestos === 1 ? 'stand puesto' : 'stands puestos'} hasta el domingo · +${PORCENTAJE.format(f.stands_puestos * popPorStand)} % de popularidad cada día`)
        : null,
      controles);
  });

  // ------------------------------------------------------------ página web
  let web;
  const avisoWeb = el('p', { class: 'error', role: 'alert', hidden: true });
  const webHoy = filas.reduce((a, f) => a + f.web_hoy, 0);
  if (tieneWeb) {
    web = el('div', { class: 'avales-web activa' },
      el('strong', {}, 'Página web activa'),
      el('span', { class: 'nota' }, abierta
        ? `Hoy recoge unos +${num(webHoy)} avales en total, repartidos por todas las circunscripciones.`
        : 'Recoge avales sola cada día de recogida, en todas las circunscripciones.'));
  } else if (lider) {
    const boton = el('button', { type: 'button', class: 'boton boton-secundario avales-montar' });
    let armado = null;
    const pintar = () => {
      boton.textContent = armado ? 'Pulsa otra vez' : `Montar la página web · ${coronas(costeWeb)}`;
      boton.disabled = costeWeb > fondo;
      boton.classList.toggle('confirmando', !!armado);
    };
    boton.addEventListener('click', async () => {
      mostrarError(avisoWeb, '');
      if (!armado) { armado = setTimeout(() => { armado = null; pintar(); }, 4000); pintar(); return; }
      clearTimeout(armado); armado = null;
      boton.disabled = true;
      const { error: err } = await supabase.rpc('montar_pagina_web');
      if (err) { sonido.error(); pintar(); return mostrarError(avisoWeb, err.message); }
      sonido.exito();
      alRecargar();
    });
    pintar();
    web = el('div', { class: 'avales-web' },
      el('strong', {}, 'Página web de recogida de avales'),
      el('span', { class: 'nota' }, 'Se paga una vez y recoge avales sola cada día de recogida, en todas las circunscripciones, según la popularidad del partido. Mucho más despacio que los stands.'),
      boton);
  } else {
    web = el('div', { class: 'avales-web' },
      el('strong', {}, 'Sin página web'),
      el('span', { class: 'nota' }, 'El líder puede montar una página web que recoge avales sola, más despacio que los stands.'));
  }

  const tarjetaWeb = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Página web'),
    web,
    avisoWeb);

  // ------------------------------------------------------------ influencia de los afiliados
  const tarjetaInfluencia = el('section', { class: 'tarjeta campana-influencia' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Influencia de los afiliados'),
      el('strong', { class: 'campana-cifra' }, num(influencia))),
    el('p', { class: 'nota' }, influencia
      ? `Cada noche suma +${PORCENTAJE.format(popInfluencia)} % de popularidad al partido en todas las circunscripciones (0,01 por cada punto de influencia de sus afiliados).`
      : 'Ningún afiliado tiene influencia todavía, así que no suma popularidad. Cada punto de influencia de los afiliados suma 0,01 % de popularidad al día en todas las circunscripciones.'));

  // ------------------------------------------------------------ redes sociales (pendiente)
  const tarjetaRedes = el('section', { class: 'tarjeta campana-pronto' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Redes sociales'),
      el('span', { class: 'etiqueta-tipo' }, 'Próximamente')),
    el('p', { class: 'nota' }, 'Crear perfiles del partido en redes sociales para darlo a conocer.'));

  let estado;
  if (abierta) {
    estado = `Recogida abierta: ${diasRestantes === 1 ? 'hoy es el último día' : `quedan ${diasRestantes} días, contando hoy`}. Los avales del día se cuentan a medianoche.`;
  } else {
    estado = 'Hoy no hay recogida de avales. Se recogen de lunes a jueves de la semana electoral (mira el Calendario).';
  }

  const tarjetaAvales = el('section', { class: 'tarjeta tarjeta-avales' },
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
      'Los avales no se compran: se montan stands para recoger firmas. Un stand recoge más donde más gente conoce al partido (su popularidad) y donde más encaja su programa. ',
      'Un stand se queda puesto hasta el final de la semana electoral: recoge avales cada día de recogida y sube la popularidad 0,5 puntos cada día. Solo se paga al montar uno nuevo. Cuantos más stands hay en un sitio, menos rinde cada uno. ',
      lider ? 'Montar stands no se puede deshacer.' : 'Solo el líder puede montar stands, con el dinero de la caja del partido.'),
  );

  return { tarjetaAvales, tarjetaWeb, tarjetaInfluencia, tarjetaRedes };
}

// =====================================================================
// Tarjeta corta en «Mi partido»
// =====================================================================
export async function tarjetaCampana({ alAbrir }) {
  const { data: filas, error } = await supabase.rpc('avales_mi_partido');
  if (error) throw error;
  if (!filas.length) return null;
  const completas = filas.filter((f) => f.conseguidos >= f.necesarios).length;
  const abierta = filas[0].abierta;
  return el('section', { class: 'tarjeta tarjeta-campana' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Actos de campaña'),
      el('span', { class: 'avales-resumen' }, el('strong', {}, String(completas)), ` de ${filas.length} con avales`)),
    el('p', { class: 'nota' },
      'Stands para recoger avales, la página web y más formas de dar a conocer el partido.',
      abierta ? el('strong', { class: 'campana-abierta' }, ' Hoy hay recogida de avales.') : null),
    el('button', { type: 'button', class: 'boton', onclick: alAbrir }, 'Actos de campaña'));
}

// =====================================================================
// Pantalla «Actos de campaña»
// =====================================================================
export async function contenidoCampana(personaje, { alIrAPartido, alRecargar }) {
  const volver = el('button', { type: 'button', class: 'boton-enlace volver-menu', onclick: alIrAPartido }, iconos.atras(), 'Volver a Mi partido');
  if (!personaje.partido_id) {
    return el('section', { class: 'tarjeta' },
      el('h2', {}, 'Actos de campaña'),
      el('p', { class: 'nota' }, 'Necesitas estar en un partido para hacer campaña.'),
      volver);
  }
  const { data: p, error } = await supabase.from('partidos').select('siglas, nombre').eq('id', personaje.partido_id).single();
  if (error) throw error;
  const piezas = await piezasCampana(p, { alRecargar });
  if (!piezas) return el('section', { class: 'tarjeta' }, el('p', { class: 'nota' }, 'No hay datos de campaña.'), volver);

  return el('div', { class: 'campana' },
    el('header', { class: 'seccion-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, `Mi partido · ${p.siglas}`),
        el('h2', {}, 'Actos de campaña'),
        el('p', { class: 'nota' }, `Cómo da a conocer ${p.nombre} su nombre y recoge los avales para presentarse a las elecciones.`)),
      volver),
    el('div', { class: 'panel campana-cuerpo' },
      el('div', { class: 'panel-columna' }, piezas.tarjetaAvales),
      el('div', { class: 'panel-columna' }, piezas.tarjetaInfluencia, piezas.tarjetaWeb, piezas.tarjetaRedes)));
}
