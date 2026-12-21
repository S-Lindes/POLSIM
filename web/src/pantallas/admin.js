import { supabase } from '../supabase.js';
import { el, mostrarError } from '../util.js';
import { sonido } from '../sonido.js';
import { fechaJuego, alCambiarDia, recargarReloj } from '../reloj.js';

const HORA = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid',
});

/**
 * Sección «Administración», solo para administradores. El servidor comprueba
 * que lo eres: aunque alguien pinte este botón, no puede pasar de día.
 */
export async function contenidoAdmin(_personaje, { alRecargar, alIrADebate, alIrAElecciones } = {}) {
  // ------------------------------------------------------------ día actual
  const diaGrande = el('strong', { class: 'admin-dia-numero' });
  const diaTexto = el('p', { class: 'admin-dia-texto' });
  const diaDesde = el('p', { class: 'nota' });
  const error = el('p', { class: 'error', role: 'alert', hidden: true });

  const boton = el('button', { type: 'button', class: 'boton' }, 'Pasar al día siguiente');
  let confirmando = null;
  boton.addEventListener('click', async () => {
    error.hidden = true;
    if (!confirmando) {
      boton.textContent = 'Pulsa otra vez para pasar de día';
      boton.classList.add('confirmando');
      confirmando = setTimeout(reiniciar, 4000);
      return;
    }
    clearTimeout(confirmando);
    boton.disabled = true;
    boton.textContent = 'Pasando de día…';
    const { error: fallo } = await supabase.rpc('pasar_dia');
    boton.disabled = false;
    reiniciar();
    if (fallo) return mostrarError(error, fallo.message);
    sonido.exito();
    await recargarReloj();
    pintarHistorial();
  });
  function reiniciar() {
    confirmando = null;
    boton.textContent = 'Pasar al día siguiente';
    boton.classList.remove('confirmando');
  }

  let pintado = false;
  // ------------------------------------------------------------ reiniciar la partida
  const errorReinicio = el('p', { class: 'error', role: 'alert', hidden: true });
  const botonReinicio = el('button', { type: 'button', class: 'boton boton-secundario' }, 'Reiniciar la partida');
  let armadoReinicio = null;
  const desarmarReinicio = () => {
    armadoReinicio = null;
    botonReinicio.textContent = 'Reiniciar la partida';
    botonReinicio.classList.remove('confirmando');
  };
  botonReinicio.addEventListener('click', async () => {
    errorReinicio.hidden = true;
    if (!armadoReinicio) {
      botonReinicio.textContent = 'Pulsa otra vez: se borrará todo menos los personajes';
      botonReinicio.classList.add('confirmando');
      armadoReinicio = setTimeout(desarmarReinicio, 5000);
      return;
    }
    clearTimeout(armadoReinicio);
    botonReinicio.disabled = true;
    botonReinicio.textContent = 'Reiniciando…';
    const { error: fallo } = await supabase.rpc('reiniciar_partida');
    botonReinicio.disabled = false;
    desarmarReinicio();
    if (fallo) return mostrarError(errorReinicio, fallo.message);
    sonido.exito();
    await recargarReloj();
    // Tu personaje también ha cambiado (sin partido, dinero de partida): recargar todo
    if (alRecargar) alRecargar(); else pintarHistorial();
  });

  const dejar = alCambiarDia(({ dia, dia_empezado_en: desde }) => {
    // Al salir de esta sección deja de escuchar el reloj
    if (pintado && !diaGrande.isConnected) { dejar(); return; }
    pintado = true;
    const f = fechaJuego(dia);
    diaGrande.textContent = String(dia);
    diaTexto.replaceChildren(el('strong', {}, f.diaSemana), ` · Año ${f.anioRomano}`);
    diaDesde.textContent = `Empezó el ${HORA.format(new Date(desde))} (hora de Madrid).`;
  });

  const reloj = el('section', { class: 'tarjeta admin-reloj' },
    el('h3', { class: 'subtitulo' }, 'Reloj del juego'),
    el('div', { class: 'admin-dia' },
      el('div', {}, el('span', { class: 'admin-etiqueta' }, 'Día'), diaGrande),
      el('div', {}, diaTexto, diaDesde)),
    boton,
    error,
    el('p', { class: 'nota' },
      'Pasa al día siguiente ahora mismo, aunque el día actual no haya terminado. Todos los jugadores lo ven al instante. ',
      'Además, el día cambia solo cada noche a las 00:00 (hora de Madrid).'),
  );

  const tarjetaReinicio = el('section', { class: 'tarjeta admin-reiniciar' },
    el('h3', { class: 'subtitulo' }, 'Reiniciar la partida'),
    el('p', { class: 'nota' },
      'Para pruebas. Deja el juego como al principio y solo conserva las cuentas y los personajes:'),
    el('ul', { class: 'admin-lista' },
      el('li', {}, 'Borra todos los partidos, con sus afiliados, programas, chat, aportaciones, stands, avales y popularidad.'),
      el('li', {}, 'Vacía el Congreso y borra las votaciones.'),
      el('li', {}, 'Borra los logros conseguidos.'),
      el('li', {}, 'Cada personaje vuelve a la influencia y el patrimonio de su ocupación, sin partido.'),
      el('li', {}, 'El reloj vuelve al día 1, lunes del año I.')),
    el('p', { class: 'nota' }, 'Se conservan el nombre, la ocupación, la ciudad y el test de cada personaje. No se puede deshacer.'),
    botonReinicio,
    errorReinicio);

  // ------------------------------------------------------------ debate ahora
  const errorDebate = el('p', { class: 'error', role: 'alert', hidden: true });
  const botonDebate = el('button', { type: 'button', class: 'boton boton-secundario' }, 'Empezar un debate ahora');
  let armadoDebate = null;
  const desarmarDebate = () => {
    armadoDebate = null;
    botonDebate.textContent = 'Empezar un debate ahora';
    botonDebate.classList.remove('confirmando');
  };
  botonDebate.addEventListener('click', async () => {
    errorDebate.hidden = true;
    if (!armadoDebate) {
      botonDebate.textContent = 'Pulsa otra vez: empieza en 30 segundos';
      botonDebate.classList.add('confirmando');
      armadoDebate = setTimeout(desarmarDebate, 4000);
      return;
    }
    clearTimeout(armadoDebate);
    botonDebate.disabled = true;
    const { error: fallo } = await supabase.rpc('empezar_debate_ahora');
    botonDebate.disabled = false;
    desarmarDebate();
    if (fallo) return mostrarError(errorDebate, fallo.message);
    sonido.exito();
    alIrADebate?.();
  });

  const tarjetaDebate = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Debate electoral'),
    el('p', { class: 'nota' },
      'Para probar el audio. Empieza el debate de hoy dentro de 30 segundos, con los líderes de los partidos con más voto en la encuesta de hoy (si ya había uno hoy, vuelve a empezar). ',
      'Si hoy no es el sábado electoral, es de prueba: basta un participante y no cambia la popularidad.'),
    el('p', { class: 'nota' }, 'Para oírte, abre el debate en otra pestaña o en otro dispositivo y pulsa «Escuchar en directo».'),
    botonDebate,
    errorDebate);

  // ------------------------------------------------------------ cerrar las urnas ahora
  const errorUrnas = el('p', { class: 'error', role: 'alert', hidden: true });
  const botonUrnas = el('button', { type: 'button', class: 'boton boton-secundario' }, 'Cerrar las urnas ahora');
  let armadoUrnas = null;
  const desarmarUrnas = () => {
    armadoUrnas = null;
    botonUrnas.textContent = 'Cerrar las urnas ahora';
    botonUrnas.classList.remove('confirmando');
  };
  botonUrnas.addEventListener('click', async () => {
    errorUrnas.hidden = true;
    if (!armadoUrnas) {
      botonUrnas.textContent = 'Pulsa otra vez: nadie más podrá votar';
      botonUrnas.classList.add('confirmando');
      armadoUrnas = setTimeout(desarmarUrnas, 4000);
      return;
    }
    clearTimeout(armadoUrnas);
    botonUrnas.disabled = true;
    const { error: fallo } = await supabase.rpc('cerrar_urnas_ahora');
    botonUrnas.disabled = false;
    desarmarUrnas();
    if (fallo) return mostrarError(errorUrnas, fallo.message);
    sonido.exito();
    alIrAElecciones?.();
  });

  const tarjetaUrnas = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Elecciones'),
    el('p', { class: 'nota' },
      'Solo el domingo de la semana electoral. Cierra las urnas ya (en vez de a las 20:00): los ciudadanos IA votan, ',
      'el escrutinio empieza en 30 segundos y dura 10 minutos, y al terminar se reparten los escaños del Congreso de verdad.'),
    botonUrnas,
    errorUrnas);

  // ------------------------------------------------------------ personas y partidos IA
  const avisoIa = el('p', { class: 'error', role: 'alert', hidden: true });
  const hechoIa = el('p', { class: 'nota admin-hecho', role: 'status' });
  function botonIa(texto, confirmar, rpc, args, alAcabar) {
    const b = el('button', { type: 'button', class: 'boton boton-secundario' }, texto);
    let armado = null;
    const desarmar = () => { armado = null; b.textContent = texto; b.classList.remove('confirmando'); };
    b.addEventListener('click', async () => {
      avisoIa.hidden = true;
      if (!armado) {
        armado = setTimeout(desarmar, 4000);
        b.textContent = confirmar;
        b.classList.add('confirmando');
        return;
      }
      clearTimeout(armado);
      desarmar();
      b.disabled = true;
      const { data, error: fallo } = await supabase.rpc(rpc, args);
      b.disabled = false;
      if (fallo) return mostrarError(avisoIa, fallo.message);
      sonido.exito();
      hechoIa.textContent = alAcabar(data);
    });
    return b;
  }

  const tarjetaIa = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Personas y partidos IA'),
    el('p', { class: 'nota' },
      'Para probar la partida. Los partidos IA tienen de 6 a 9 afiliados IA y hacen solos la semana electoral: ',
      'recogen avales, hacen campaña, sus listas y se inscriben. En el debate están presentes, pero no hablan. ',
      'Los afiliados IA votan en las primarias de su partido si hay candidatos.'),
    el('div', { class: 'admin-botones' },
      botonIa('Crear 3 partidos IA', 'Pulsa otra vez para crearlos', 'crear_partidos_ia', { p_cuantos: 3 },
        (n) => `Creados ${n} ${n === 1 ? 'partido IA' : 'partidos IA'}.`),
      botonIa('Añadir 5 afiliados IA a mi partido', 'Pulsa otra vez para añadirlos', 'anadir_afiliados_ia', { p_cuantos: 5 },
        (n) => `Añadidos ${n} afiliados IA a tu partido.`),
      botonIa('Borrar todo lo IA', 'Pulsa otra vez: se borran partidos y personas IA', 'borrar_ia', {},
        () => 'Borrados los partidos IA y todas las personas IA.')),
    hechoIa,
    avisoIa);

  // ------------------------------------------------------------ historial
  const lista = el('ol', { class: 'admin-historial' });
  async function pintarHistorial() {
    const { data, error: fallo } = await supabase.rpc('historial_reloj');
    if (fallo) { lista.replaceChildren(el('li', { class: 'nota' }, fallo.message)); return; }
    lista.replaceChildren(...data.map((h) => {
      const f = fechaJuego(h.dia);
      return el('li', {},
        el('span', { class: 'admin-historial-dia' }, `Día ${h.dia}`),
        el('span', {}, `${f.diaSemana} · Año ${f.anioRomano}`),
        el('span', { class: 'nota' }, HORA.format(new Date(h.empezado_en))),
        el('span', { class: 'nota' }, h.como));
    }));
  }
  await pintarHistorial();

  const historial = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Últimos días'),
    lista);

  return el('div', { class: 'admin' },
    el('header', { class: 'seccion-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, 'Administración'),
        el('h2', {}, 'Herramientas de administrador'),
        el('p', { class: 'nota' }, 'Solo lo ven las cuentas con permisos de administrador.'))),
    el('div', { class: 'panel admin-cuerpo' },
      el('div', { class: 'panel-columna' }, reloj, tarjetaIa, tarjetaReinicio),
      el('div', { class: 'panel-columna' }, tarjetaDebate, tarjetaUrnas, historial)),
  );
}
