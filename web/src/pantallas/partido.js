import { supabase } from '../supabase.js';
import { el, num, segunGenero, mostrarError } from '../util.js';
import { sonido } from '../sonido.js';
import { EJES, etiquetaEje, barrasIdeologia } from '../ideologia.js';
import { logoPartido } from '../logo-partido.js';
import { tarjetasFinanciacion } from './financiacion.js';
import { tarjetaCampana } from './avales.js';
import { tarjetaPrimarias, tarjetaListas, tarjetaInscripcion } from './elecciones.js';
import { chatPartido } from './chat.js';

/**
 * Sección «Mi partido» (docs/DISENO.md §6.2).
 *   · Sin partido: lista de partidos para afiliarse y botón para fundar uno.
 *   · Con partido: ficha, programa (el líder lo puede cambiar), fondo del partido,
 *     afiliados y, en las organizaciones privadas, las solicitudes pendientes.
 */
export async function contenidoMiPartido(personaje, opciones) {
  return personaje.partido_id ? conPartido(personaje, opciones) : sinPartido(personaje, opciones);
}

/** Botón que pide una segunda pulsación para confirmar. */
function botonConfirmar(texto, confirmar, alConfirmar, clase = 'boton') {
  let armado = false;
  let temporizador;
  const boton = el('button', {
    type: 'button', class: clase,
    onclick: async () => {
      if (!armado) {
        armado = true;
        boton.textContent = confirmar;
        boton.classList.add('confirmando');
        temporizador = setTimeout(() => { armado = false; boton.textContent = texto; boton.classList.remove('confirmando'); }, 4000);
        return;
      }
      clearTimeout(temporizador);
      boton.disabled = true;
      await alConfirmar(boton);
      if (boton.isConnected) {
        boton.disabled = false;
        armado = false;
        boton.textContent = texto;
        boton.classList.remove('confirmando');
      }
    },
  }, texto);
  return boton;
}

// =====================================================================
// Sin partido: lista de partidos
// =====================================================================
async function sinPartido(personaje, { alFundar, alRecargar }) {
  const { data: partidos, error } = await supabase.rpc('lista_partidos');
  if (error) throw error;

  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const pendiente = partidos.find((p) => p.mi_solicitud);
  const g = personaje.genero;

  const solicitud = pendiente
    ? el('div', { class: 'aviso-solicitud' },
      logoPartido(pendiente, { clase: 'logo-partido logo-pequeno' }),
      el('p', {},
        el('strong', {}, `Has pedido entrar en ${pendiente.siglas}.`),
        ' Esperando la respuesta de su líder.'),
      botonConfirmar('Cancelar solicitud', '¿Seguro? Pulsa otra vez', async () => {
        const { error: err } = await supabase.rpc('cancelar_solicitud');
        if (err) { sonido.error(); return mostrarError(aviso, err.message); }
        alRecargar();
      }, 'boton boton-secundario'),
    )
    : null;

  const fila = (p) => {
    let accion;
    if (p.mi_solicitud) {
      accion = el('button', { type: 'button', class: 'boton boton-secundario', disabled: true }, 'Solicitud enviada');
    } else {
      const texto = p.abierto ? 'Afiliarse' : 'Solicitar entrada';
      accion = botonConfirmar(texto, p.abierto ? `¿Entrar en ${p.siglas}?` : '¿Enviar solicitud?', async () => {
        const { data, error: err } = await supabase.rpc('afiliarse', { p_partido: p.id });
        if (err) { sonido.error(); return mostrarError(aviso, err.message); }
        sonido.exito();
        alRecargar(data === 'afiliado' ? 'afiliado' : 'solicitud');
      }, 'boton boton-secundario');
      if (pendiente && !p.abierto) {
        accion.disabled = true;
        accion.title = 'Ya tienes una solicitud pendiente en otro partido.';
      }
    }

    return el('li', { class: 'fila-partido', style: `--color-partido: ${p.color}` },
      logoPartido(p, { clase: 'logo-partido logo-mediano' }),
      el('div', { class: 'fila-partido-datos' },
        el('h3', {}, p.nombre, ' ', el('span', { class: 'fila-partido-siglas' }, p.siglas)),
        el('p', { class: 'nota' },
          `Sede en ${p.sede} · ${p.lider ? `Liderado por ${p.lider}` : 'Sin líder'} · `,
          el('strong', {}, `${num(p.afiliados)} ${p.afiliados === 1 ? 'afiliado' : 'afiliados'}`)),
        el('ul', { class: 'ejes-mini' }, EJES.map((eje) => el('li', {},
          el('span', {}, eje.nombre), ' ', el('strong', {}, etiquetaEje(eje, p[`eje_${eje.clave}`], 'hombre'))))),
      ),
      el('div', { class: 'fila-partido-accion' },
        el('span', { class: `etiqueta-tipo ${p.abierto ? 'abierto' : 'privado'}` }, p.abierto ? 'Partido abierto' : 'Organización privada'),
        accion,
      ),
    );
  };

  return el('div', { class: 'mi-partido' },
    el('header', { class: 'seccion-cabecera' },
      el('div', {},
        el('p', { class: 'antetitulo' }, 'Mi partido'),
        el('h2', {}, 'Aún no tienes partido'),
        el('p', { class: 'nota' }, `Únete a uno de los partidos de Astoria o funda el tuyo. Mientras, sigues siendo ${segunGenero(g, 'un ciudadano', 'una ciudadana')} de a pie.`),
      ),
      el('button', { type: 'button', class: 'boton', onclick: alFundar }, 'Fundar un partido'),
    ),
    solicitud,
    aviso,
    el('h3', { class: 'lista-titulo' }, 'Partidos de Astoria', el('span', {}, String(partidos.length))),
    partidos.length
      ? el('ul', { class: 'lista-partidos' }, partidos.map(fila))
      : el('p', { class: 'lista-vacia' }, 'Todavía no hay ningún partido. Funda el primero.'),
    el('p', { class: 'nota' }, 'En un partido abierto entras al momento. En una organización privada, el líder tiene que aceptar tu solicitud. Solo puedes tener una solicitud pendiente.'),
  );
}

// =====================================================================
// Con partido
// =====================================================================
async function conPartido(personaje, { alCambiarPrograma, alRecargar, alIrACampana, alIrAListas }) {
  const [partidoR, afiliadosR, programaR] = await Promise.all([
    supabase.from('partidos').select('*, ciudades(nombre)').eq('id', personaje.partido_id).single(),
    supabase.rpc('afiliados_partido', { p_partido: personaje.partido_id }),
    supabase.from('programa_partido')
      .select('temas_programa(orden, titulo), propuestas_programa(texto)')
      .eq('partido_id', personaje.partido_id),
  ]);
  for (const r of [partidoR, afiliadosR, programaR]) if (r.error) throw r.error;
  const p = partidoR.data;
  const esLider = p.lider_id === personaje.id;
  const afiliados = afiliadosR.data;
  const programa = programaR.data.sort((a, b) => a.temas_programa.orden - b.temas_programa.orden);
  const g = personaje.genero;

  // Ficha del partido
  const ficha = el('section', { class: 'tarjeta tarjeta-partido', style: `--color-partido: ${p.color}` },
    el('p', { class: 'antetitulo' }, esLider ? segunGenero(g, 'Mi partido · eres el líder', 'Mi partido · eres la líder') : 'Mi partido'),
    el('div', { class: 'partido-cabecera' },
      logoPartido(p, { clase: 'logo-partido logo-grande-ficha' }),
      el('div', {},
        el('h2', {}, p.nombre),
        el('p', { class: 'nota' },
          el('strong', {}, p.siglas), ` · Sede en ${p.ciudades.nombre}`, el('br'),
          p.abierto ? 'Partido abierto: cualquiera puede afiliarse.' : 'Organización privada: el líder aprueba cada solicitud.'),
      ),
    ),
    el('h3', { class: 'subtitulo' }, 'Ideología'),
    barrasIdeologia(p),
  );

  // Programa
  const programaTarjeta = el('section', { class: 'tarjeta' },
    el('div', { class: 'tarjeta-cabecera' },
      el('h3', { class: 'subtitulo' }, 'Programa'),
      esLider ? el('button', { type: 'button', class: 'boton boton-secundario', onclick: alCambiarPrograma }, 'Cambiar el programa') : null,
    ),
    el('dl', { class: 'programa-lista-final' }, programa.flatMap((f) => [
      el('dt', {}, f.temas_programa.titulo), el('dd', {}, f.propuestas_programa.texto)])),
    esLider ? null : el('p', { class: 'nota' }, 'Solo el líder puede cambiar el programa.'),
  );

  // Fondo y financiación (aportar parte del patrimonio a la caja) y chat del partido
  const [financiacion, chat, campana, primarias, listas, inscripcion] = await Promise.all([
    tarjetasFinanciacion(personaje, p, { alRecargar }),
    chatPartido(personaje, p),
    tarjetaCampana({ alAbrir: alIrACampana }),
    tarjetaPrimarias({ alRecargar }),
    tarjetaListas({ alAbrir: alIrAListas }),
    tarjetaInscripcion({ alRecargar }),
  ]);

  // Afiliados
  const influenciaTotal = afiliados.reduce((s, a) => s + (a.influencia ?? 0), 0);
  const listaAfiliados = el('section', { class: 'tarjeta' },
    el('h3', { class: 'subtitulo' }, 'Afiliados', el('span', { class: 'contador' }, String(afiliados.length))),
    el('ol', { class: 'lista-afiliados' }, afiliados.map((a) => el('li', {},
      el('span', {}, `${a.nombre} ${a.apellidos}`),
      a.es_lider ? el('span', { class: 'etiqueta-tipo' }, 'Líder') : null,
      a.es_ia ? el('span', { class: 'etiqueta-tipo etiqueta-ia', title: 'Persona IA: no hay un jugador detrás' }, 'IA') : null,
      el('span', { class: 'afiliado-influencia' }, `${num(a.influencia ?? 0)} de influencia`)))),
    el('p', { class: 'nota' }, `Influencia total: ${num(influenciaTotal)}. Cada noche suma ${(influenciaTotal * 0.01).toLocaleString('es-ES', { maximumFractionDigits: 2 })} puntos de popularidad en todas las circunscripciones.`),
  );

  // Solicitudes (solo el líder de una organización privada)
  let solicitudes = null;
  if (esLider && !p.abierto) {
    const { data: pendientes, error } = await supabase.rpc('solicitudes_partido');
    if (error) throw error;
    const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
    const responder = async (s, aceptar, fila) => {
      fila.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      const { data, error: err } = await supabase.rpc('responder_solicitud', { p_solicitud: s.id, p_aceptar: aceptar });
      if (err) {
        sonido.error();
        fila.querySelectorAll('button').forEach((b) => { b.disabled = false; });
        return mostrarError(aviso, err.message);
      }
      if (data === 'ocupado') mostrarError(aviso, `${s.nombre} ${s.apellidos} ya se había unido a otro partido.`);
      else sonido.exito();
      alRecargar();
    };
    solicitudes = el('section', { class: 'tarjeta' },
      el('h3', { class: 'subtitulo' }, 'Solicitudes de afiliación', el('span', { class: 'contador' }, String(pendientes.length))),
      aviso,
      pendientes.length
        ? el('ul', { class: 'lista-solicitudes' }, pendientes.map((s) => {
          const fila = el('li', {},
            el('div', {}, el('strong', {}, `${s.nombre} ${s.apellidos}`), el('span', { class: 'nota' }, `Vive en ${s.ciudad}`)));
          fila.append(el('div', { class: 'botonera' },
            el('button', { type: 'button', class: 'boton', onclick: () => responder(s, true, fila) }, 'Aceptar'),
            el('button', { type: 'button', class: 'boton boton-secundario', onclick: () => responder(s, false, fila) }, 'Rechazar')));
          return fila;
        }))
        : el('p', { class: 'nota' }, 'No hay solicitudes pendientes.'),
    );
  }

  // Dejar el partido (si es el líder, se explica qué pasará)
  const avisoSalida = el('p', { class: 'error', role: 'alert', hidden: true });
  const sucesor = afiliados.find((a) => !a.es_lider);
  const explicacion = !esLider
    ? `Volverás a ser ${segunGenero(g, 'un ciudadano', 'una ciudadana')} de a pie. Podrás afiliarte a otro partido o fundar el tuyo.`
    : sucesor
      ? `Eres ${segunGenero(g, 'el líder', 'la líder')}: si te vas, el liderazgo pasará a ${sucesor.nombre} ${sucesor.apellidos}, que es quien lleva más tiempo en el partido.`
      : `${segunGenero(g, 'Eres el único afiliado', 'Eres la única afiliada')}: si te vas, ${p.siglas} se disolverá y desaparecerá con su programa.`;
  const salida = el('section', { class: 'tarjeta tarjeta-salida' },
    el('h3', { class: 'subtitulo' }, 'Dejar el partido'),
    el('p', { class: 'nota' }, explicacion),
    avisoSalida,
    botonConfirmar(esLider && !sucesor ? 'Disolver y salir' : 'Dejar el partido', '¿Seguro? Pulsa otra vez', async () => {
      const { error: err } = await supabase.rpc('dejar_partido');
      if (err) { sonido.error(); return mostrarError(avisoSalida, err.message); }
      sonido.click();
      alRecargar();
    }, 'boton boton-peligro'),
  );

  return el('div', { class: 'panel mi-partido-con' },
    el('div', { class: 'panel-columna' }, ficha, programaTarjeta),
    el('div', { class: 'panel-columna' }, primarias, listas, inscripcion, campana, financiacion.aportar, financiacion.historial, solicitudes, listaAfiliados, salida),
    el('div', { class: 'panel-columna columna-chat' }, chat),
  );
}

