import { supabase } from '../supabase.js';
import { el, icono, mostrarError } from '../util.js';
import { logoPartido } from '../logo-partido.js';
import { retrato } from '../tarjeta-dni.js';
import { botonDoble } from './redes.js';

/**
 * Debate electoral en directo (docs/DISENO.md §3.4).
 *
 * El servidor fija los turnos (bloques de 3 minutos por líder y el minuto de
 * oro). Cada cliente sabe qué turno toca mirando la hora del servidor.
 *
 * Voz: quien tiene el turno graba su micrófono en trozos de 2 segundos
 * (cada trozo es un archivo de audio completo) y los envía por un canal
 * privado de Realtime; los espectadores los decodifican y los ponen uno
 * detrás de otro. Además se graba el turno entero y se sube a Storage al
 * terminar, para escucharlo después.
 */

const SEGMENTO_MS = 2000;
const TIPOS_AUDIO = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];

const hora = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
const dos = (n) => String(n).padStart(2, '0');
function cuenta(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${dos(m)}:${dos(s % 60)}` : `${m}:${dos(s % 60)}`;
}
const puntos = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${String(Math.abs(n)).replace('.', ',')}`;

async function cargarDebate() {
  const { data, error } = await supabase.rpc('debate_hoy');
  if (error) throw error;
  return data;
}

/** Reloj del servidor: la hora de cada jugador puede ir adelantada o atrasada. */
function relojServidor(d) {
  const desfase = Date.parse(d.ahora) - Date.now();
  return () => Date.now() + desfase;
}

/** En qué momento está el debate. */
function momento(d, t) {
  if (d.resuelto || !d.hoy) return { fase: 'resuelto' };
  const inicio = Date.parse(d.inicio);
  if (t < inicio) return { fase: 'antes', falta: inicio - t };
  if (t < Date.parse(d.fin)) {
    const turno = d.turnos.find((x) => t >= Date.parse(x.empieza) && t < Date.parse(x.termina));
    return { fase: 'directo', turno, falta: Date.parse(turno.termina) - t };
  }
  const votar = Date.parse(d.votacion_desde);
  if (t < votar) return { fase: 'terminado', falta: votar - t };
  return { fase: 'votacion' };
}

const nombreBloque = (d, bloque) => (bloque > d.bloques.length ? 'Minuto de oro' : d.bloques[bloque - 1].nombre);

function rotuloBloque(d, bloque) {
  return bloque > d.bloques.length ? 'Minuto de oro' : `Bloque ${bloque} de ${d.bloques.length} · ${d.bloques[bloque - 1].nombre}`;
}

const iconoMicro = () => icono(['rect', { x: '9', y: '3', width: '6', height: '11', rx: '3' }], ['path', { d: 'M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7' }]);
const iconoAltavoz = () => icono(['path', { d: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4z' }], ['path', { d: 'M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11' }]);

// =====================================================================
// Tarjeta de Inicio
// =====================================================================
export async function tarjetaDebate({ alAbrir }) {
  const d = await cargarDebate();
  if (!d) return null;
  if (d.cancelado) {
    return el('section', { class: 'tarjeta tarjeta-debate' },
      el('p', { class: 'antetitulo' }, 'Debate electoral'),
      el('h2', {}, 'Hoy no hay debate'),
      el('p', { class: 'nota' }, 'Hacen falta al menos dos partidos con líder y voto en la encuesta de hoy.'));
  }

  const m = momento(d, relojServidor(d)());
  const ganador = d.participantes.find((p) => p.puesto === 1);
  const yo = d.participantes.find((p) => p.soy_yo);
  const [titulo, texto, boton] = {
    antes: [`Hoy a las ${hora(d.inicio)}`,
      yo ? 'Participas. Entra al plató un poco antes y enciende el micrófono: si no te presentas, tu partido pierde popularidad.'
        : 'Los líderes de los partidos con más apoyo debaten en directo, con su voz.',
      yo ? 'Ir al plató' : 'Ver el debate'],
    directo: ['En directo', `${rotuloBloque(d, m.turno?.bloque ?? 1)}.`, yo ? 'Ir al plató' : 'Escuchar'],
    terminado: ['El debate ha terminado', `A las ${hora(d.votacion_desde)} empieza la votación: ¿quién ha ganado?`, 'Ver el debate'],
    votacion: ['¿Quién ha ganado el debate?',
      d.mi_voto ? 'Ya has votado. El resultado se conoce a medianoche.' : 'Vota hasta las 23:59. El ganador gana popularidad en todo el país.',
      d.mi_voto ? 'Ver el debate' : 'Votar'],
    resuelto: [ganador ? `${ganador.nombre} gana el debate` : 'Resultado del debate',
      ganador ? `${ganador.siglas ?? ''} · ${ganador.votos} de ${d.votantes} votos.` : 'Nadie votó al ganador.', 'Ver el resultado'],
  }[m.fase];

  return el('section', { class: `tarjeta tarjeta-debate${m.fase === 'directo' ? ' en-directo' : ''}` },
    el('p', { class: 'antetitulo' }, d.prueba ? 'Debate electoral · prueba' : 'Debate electoral'),
    el('h2', {}, m.fase === 'directo' && el('span', { class: 'debate-punto', 'aria-hidden': 'true' }), titulo),
    el('p', { class: 'nota' }, texto),
    el('ul', { class: 'debate-mini' }, d.participantes.map((p) => el('li', {},
      p.logo && logoPartido(p, { clase: 'logo-partido logo-pequeno', titulo: '' }),
      el('span', {}, el('strong', {}, p.siglas ?? ''), ` ${p.nombre}`)))),
    el('button', { type: 'button', class: 'boton', onclick: alAbrir }, boton));
}

// =====================================================================
// Audio
// =====================================================================

/** Reproduce, uno detrás de otro, los trozos de audio que llegan. */
function crearAltavoz() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const volumen = ctx.createGain();
  const analizador = ctx.createAnalyser();
  analizador.fftSize = 512;
  volumen.connect(analizador);
  analizador.connect(ctx.destination);
  const muestras = new Uint8Array(analizador.fftSize);
  let siguiente = 0;
  let cola = Promise.resolve();

  return {
    ctx,
    reanudar: () => ctx.resume(),
    set volumen(v) { volumen.gain.value = v; },
    reproducir(base64) {
      // En orden de llegada aunque decodificar tarde distinto en cada trozo
      cola = cola.then(async () => {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const audio = await ctx.decodeAudioData(bytes.buffer);
        const ahora = ctx.currentTime;
        // Si nos hemos quedado atrás (o muy adelantados), volver a sincronizar
        if (siguiente < ahora + 0.05 || siguiente > ahora + 6) siguiente = ahora + 0.35;
        const fuente = ctx.createBufferSource();
        fuente.buffer = audio;
        fuente.connect(volumen);
        fuente.start(siguiente);
        siguiente += audio.duration;
      }).catch((e) => console.warn('Trozo de audio descartado', e));
    },
    nivel() {
      analizador.getByteTimeDomainData(muestras);
      let suma = 0;
      for (const v of muestras) suma += ((v - 128) / 128) ** 2;
      return Math.min(1, Math.sqrt(suma / muestras.length) * 4);
    },
    cerrar: () => ctx.close().catch(() => {}),
  };
}

function nivelDe(ctx, stream) {
  const analizador = ctx.createAnalyser();
  analizador.fftSize = 512;
  ctx.createMediaStreamSource(stream).connect(analizador);
  const muestras = new Uint8Array(analizador.fftSize);
  return () => {
    analizador.getByteTimeDomainData(muestras);
    let suma = 0;
    for (const v of muestras) suma += ((v - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(suma / muestras.length) * 4);
  };
}

/** Graba en trozos completos de 2 s: cada trozo se puede reproducir solo. */
function grabarEnTrozos(stream, tipo, alTrozo) {
  let actual = null;
  let n = 0;
  function nueva() {
    const r = new MediaRecorder(stream, { mimeType: tipo, audioBitsPerSecond: 32000 });
    const partes = [];
    const numero = n++;
    r.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
    r.onstop = () => { if (partes.length) alTrozo(new Blob(partes, { type: r.mimeType }), numero); };
    r.start();
    return r;
  }
  actual = nueva();
  const intervalo = setInterval(() => {
    // La nueva empieza antes de parar la vieja: así no quedan huecos
    const vieja = actual;
    actual = nueva();
    vieja.stop();
  }, SEGMENTO_MS);
  return () => { clearInterval(intervalo); if (actual?.state !== 'inactive') actual.stop(); };
}

async function enBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const tipoBase = (tipo) => tipo.split(';')[0];
const extension = (tipo) => ({ 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'mp4' })[tipoBase(tipo)] ?? 'webm';

// =====================================================================
// Pantalla del debate
// =====================================================================
export async function contenidoDebate(_personaje, { alVolver } = {}) {
  let d = await cargarDebate();
  if (!d || d.cancelado) {
    return el('section', { class: 'tarjeta' },
      el('p', { class: 'antetitulo' }, 'Debate electoral'),
      el('h2', {}, 'Hoy no hay debate'),
      el('p', { class: 'nota' }, d?.cancelado
        ? 'Hacen falta al menos dos partidos con líder y voto en la encuesta de hoy.'
        : 'El debate es el sábado de la semana electoral, a las 20:00.'),
      alVolver && el('button', { type: 'button', class: 'boton boton-secundario', onclick: alVolver }, 'Volver a Inicio'));
  }

  const ahora = relojServidor(d);
  const participante = (orden) => d.participantes.find((p) => p.orden === orden);

  // ------------------------------------------------------------ estado
  let canal = null;
  let altavoz = null;          // al escuchar (necesita un clic: lo exigen los navegadores)
  let escuchando = false;
  let micro = null;            // MediaStream del participante
  let nivelMicro = null;
  let silenciado = false;
  let emitiendo = null;        // { turno, parar }
  let conectados = new Map();  // clave de presencia → { orden, micro }
  let grabaciones = new Map(); // turno → nombre del archivo
  let ultimaClave = null;
  let ultimaFase = null;
  const tipoAudio = window.MediaRecorder ? TIPOS_AUDIO.find((t) => MediaRecorder.isTypeSupported(t)) : null;

  // ------------------------------------------------------------ cabecera
  const estado = el('span', { class: 'debate-estado' });
  const oyentes = el('span', { class: 'debate-oyentes', hidden: true });
  const cabecera = el('header', { class: 'debate-cabecera' },
    el('div', {},
      el('p', { class: 'antetitulo' }, d.prueba ? 'Debate electoral · prueba (no cambia la popularidad)' : 'Debate electoral'),
      el('h1', {}, d.participantes.length === 2 ? 'Cara a cara' : `Debate a ${['', '', 'dos', 'tres', 'cuatro'][d.participantes.length] ?? d.participantes.length}`),
      el('p', { class: 'nota' }, `${hora(d.inicio)} – ${hora(d.fin)} · ${d.bloques.map((b) => b.nombre).join(', ')} y minuto de oro`)),
    el('div', { class: 'debate-cabecera-lado' }, estado, oyentes));

  // ------------------------------------------------------------ plató
  const rotulo = el('p', { class: 'debate-rotulo' });
  const quien = el('p', { class: 'debate-quien' });
  const reloj = el('p', { class: 'debate-reloj', 'aria-live': 'off' });
  const barra = el('span');
  const progreso = el('div', { class: 'debate-progreso', 'aria-hidden': 'true' }, barra);

  const atriles = new Map(d.participantes.map((p) => {
    const nivel = el('span');
    const marca = el('span', { class: 'debate-atril-marca' });
    const nodo = el('li', { class: 'debate-atril', style: `--color-partido: ${p.color ?? '#888'}` },
      el('div', { class: 'debate-atril-foto' }, retrato(p.genero), el('div', { class: 'debate-nivel', 'aria-hidden': 'true' }, nivel)),
      el('div', { class: 'debate-atril-placa' },
        p.logo && logoPartido(p, { clase: 'logo-partido logo-pequeno', titulo: '' }),
        el('div', {}, el('strong', {}, p.nombre), el('span', {}, p.siglas ?? 'Sin partido'))),
      marca);
    return [p.orden, { nodo, nivel, marca }];
  }));

  const plato = el('div', { class: 'debate-plato' },
    el('div', { class: 'debate-pantalla' }, rotulo, quien, reloj, progreso),
    el('ol', { class: 'debate-atriles' }, [...atriles.values()].map((a) => a.nodo)));

  // ------------------------------------------------------------ controles
  const aviso = el('p', { class: 'error', role: 'alert', hidden: true });
  const textoControles = el('p', { class: 'nota debate-controles-texto' });
  const botonEscuchar = el('button', { type: 'button', class: 'boton' }, iconoAltavoz(), 'Escuchar en directo');
  const volumen = el('input', { type: 'range', min: '0', max: '1.5', step: '0.05', value: '1', 'aria-label': 'Volumen', class: 'debate-volumen', hidden: true });
  const botonMicro = el('button', { type: 'button', class: 'boton', hidden: true }, iconoMicro(), 'Encender el micrófono');
  const botonSilencio = el('button', { type: 'button', class: 'boton boton-secundario', hidden: true }, 'Silenciar');
  const controles = el('div', { class: 'debate-controles' },
    el('div', { class: 'debate-botones' }, botonMicro, botonSilencio, botonEscuchar, volumen),
    textoControles, aviso);

  async function empezarAEscuchar() {
    if (!altavoz) altavoz = crearAltavoz();
    await altavoz.reanudar();
    altavoz.volumen = Number(volumen.value);
    escuchando = true;
    botonEscuchar.replaceChildren(iconoAltavoz(), 'Dejar de escuchar');
    botonEscuchar.classList.add('boton-secundario');
    volumen.hidden = false;
  }
  botonEscuchar.addEventListener('click', async () => {
    aviso.hidden = true;
    if (escuchando) {
      escuchando = false;
      botonEscuchar.replaceChildren(iconoAltavoz(), 'Escuchar en directo');
      botonEscuchar.classList.remove('boton-secundario');
      volumen.hidden = true;
      return;
    }
    try { await empezarAEscuchar(); } catch (e) { mostrarError(aviso, `No se puede reproducir el audio: ${e.message}`); }
  });
  volumen.addEventListener('input', () => { if (altavoz) altavoz.volumen = Number(volumen.value); });

  botonMicro.addEventListener('click', async () => {
    aviso.hidden = true;
    if (!tipoAudio) return mostrarError(aviso, 'Este navegador no puede grabar audio. Prueba con Chrome, Edge o Firefox actualizados.');
    botonMicro.disabled = true;
    try {
      micro = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      botonMicro.disabled = false;
      return mostrarError(aviso, 'No se ha podido usar el micrófono. Da permiso al navegador para usarlo y vuelve a probar.');
    }
    const { error } = await supabase.rpc('debate_estoy', { p_debate: d.id });
    if (error) {
      micro.getTracks().forEach((t) => t.stop());
      micro = null;
      botonMicro.disabled = false;
      return mostrarError(aviso, error.message);
    }
    try { await empezarAEscuchar(); } catch { /* sin altavoz: sigue pudiendo hablar */ }
    if (altavoz) nivelMicro = nivelDe(altavoz.ctx, micro);
    botonMicro.hidden = true;
    botonSilencio.hidden = false;
    canal?.track({ orden: d.mi_orden, micro: true });
    ultimaClave = null; // que el reloj decida ya si toca emitir
  });

  botonSilencio.addEventListener('click', () => {
    silenciado = !silenciado;
    micro?.getAudioTracks().forEach((t) => { t.enabled = !silenciado; });
    botonSilencio.textContent = silenciado ? 'Activar el sonido' : 'Silenciar';
    botonSilencio.classList.toggle('confirmando', silenciado);
  });

  // ------------------------------------------------------------ escaleta y grabaciones
  const filas = new Map();
  const escaleta = el('section', { class: 'tarjeta debate-escaleta' },
    el('h2', {}, 'Escaleta'),
    el('p', { class: 'nota' }, 'Cada turno se graba: cuando termina, puedes escucharlo aquí.'),
    [...new Set(d.turnos.map((t) => t.bloque))].map((bloque) => el('div', { class: 'debate-bloque' },
      el('h3', {}, nombreBloque(d, bloque)),
      el('ol', {}, d.turnos.filter((t) => t.bloque === bloque).map((t) => {
        const p = participante(t.orden);
        const lado = el('span', { class: 'debate-fila-lado' });
        const fila = el('li', { style: `--color-partido: ${p?.color ?? '#888'}` },
          el('time', {}, hora(t.empieza)),
          el('span', { class: 'debate-fila-quien' }, el('strong', {}, p?.siglas ?? ''), ` ${p?.nombre ?? ''}`),
          lado);
        filas.set(t.turno, { fila, lado, t });
        return fila;
      })))));

  async function cargarGrabaciones() {
    const { data, error } = await supabase.storage.from('debates').list(String(d.id), { limit: 100 });
    if (error) { console.error(error); return; }
    grabaciones = new Map(data.map((f) => [Number(f.name.split('.')[0]), f.name]));
    pintarEscaleta();
  }

  function pintarEscaleta() {
    const t = ahora();
    for (const { fila, lado, t: turno } of filas.values()) {
      const pasado = t >= Date.parse(turno.termina);
      const ahoraMismo = t >= Date.parse(turno.empieza) && !pasado;
      fila.classList.toggle('actual', ahoraMismo);
      fila.classList.toggle('pasado', pasado);
      if (lado.querySelector('audio')) continue;
      const archivo = grabaciones.get(turno.turno);
      if (ahoraMismo) lado.replaceChildren(el('span', { class: 'debate-ahora' }, 'Ahora'));
      else if (pasado && archivo) {
        lado.replaceChildren(el('button', {
          type: 'button', class: 'boton-enlace',
          onclick: async () => {
            const { data, error } = await supabase.storage.from('debates').createSignedUrl(`${d.id}/${archivo}`, 3600);
            if (error) return mostrarError(aviso, error.message);
            lado.replaceChildren(el('audio', { controls: true, autoplay: true, src: data.signedUrl, preload: 'auto' }));
          },
        }, 'Escuchar'));
      } else if (pasado) lado.replaceChildren(el('span', { class: 'nota' }, 'Sin grabación'));
      else lado.replaceChildren();
    }
  }

  // ------------------------------------------------------------ votación y resultado
  const votacion = el('section', { class: 'tarjeta debate-votacion', hidden: true });
  const avisoVoto = el('p', { class: 'error', role: 'alert', hidden: true });

  function pintarVotacion(fase) {
    votacion.hidden = !['terminado', 'votacion', 'resuelto'].includes(fase);
    if (votacion.hidden) return;

    if (fase === 'resuelto') {
      const orden = [...d.participantes].sort((a, b) => (a.puesto ?? 99) - (b.puesto ?? 99) || a.orden - b.orden);
      votacion.replaceChildren(
        el('h2', {}, 'Resultado'),
        el('p', { class: 'nota' }, `${d.votantes ?? 0} ${d.votantes === 1 ? 'jugador ha votado' : 'jugadores han votado'} quién ganó.`),
        el('ol', { class: 'debate-resultado' }, orden.map((p) => el('li', { class: p.puesto === 1 ? 'ganador' : '', style: `--color-partido: ${p.color ?? '#888'}` },
          el('span', { class: 'debate-puesto' }, p.puesto ? `${p.puesto}.º` : '—'),
          p.logo && logoPartido(p, { clase: 'logo-partido logo-pequeno', titulo: '' }),
          el('div', {}, el('strong', {}, p.nombre), el('span', { class: 'nota' }, p.presente ? `${p.votos ?? 0} votos` : 'No se presentó')),
          p.efecto != null && el('span', { class: `debate-efecto ${p.efecto < 0 ? 'baja' : 'sube'}` },
            `${puntos(p.efecto)} popularidad`)))));
      return;
    }

    if (fase === 'terminado') {
      votacion.replaceChildren(el('h2', {}, '¿Quién ha ganado?'),
        el('p', { class: 'nota' }, `La votación empieza a las ${hora(d.votacion_desde)} y dura hasta las 23:59. El ganador gana 3 puntos de popularidad en todas las circunscripciones y el segundo, 1.`));
      return;
    }

    const votado = d.mi_voto != null ? participante(d.mi_voto) : null;
    votacion.replaceChildren(
      el('h2', {}, '¿Quién ha ganado?'),
      el('p', { class: 'nota' }, votado
        ? `Has votado a ${votado.nombre}. El resultado se conoce a medianoche.`
        : 'Un voto por jugador, hasta las 23:59. No se puede cambiar.'),
      el('ul', { class: 'debate-candidatos' }, d.participantes.map((p) => el('li', { class: d.mi_voto === p.orden ? 'votado' : '', style: `--color-partido: ${p.color ?? '#888'}` },
        p.logo && logoPartido(p, { clase: 'logo-partido logo-pequeno', titulo: '' }),
        el('div', {}, el('strong', {}, p.nombre), el('span', { class: 'nota' }, p.siglas ?? '')),
        !p.presente ? el('span', { class: 'nota' }, 'No se presentó')
          : p.soy_yo ? el('span', { class: 'nota' }, 'Eres tú')
            : d.mi_voto === p.orden ? el('span', { class: 'debate-ahora' }, 'Tu voto')
              : d.mi_voto == null && botonDoble('Votar', 'Pulsa otra vez para votar', async () => {
                avisoVoto.hidden = true;
                const { error } = await supabase.rpc('votar_debate', { p_debate: d.id, p_orden: p.orden });
                if (error) return mostrarError(avisoVoto, error.message);
                d = await cargarDebate();
                pintarVotacion('votacion');
              })))),
      avisoVoto);
  }

  // ------------------------------------------------------------ canal en directo
  let abriendo = false;
  async function abrirCanal() {
    if (canal || abriendo) return;
    abriendo = true;
    await supabase.realtime.setAuth();
    abriendo = false;
    if (cerrado) return;
    canal = supabase.channel(`debate-${d.id}`, {
      config: { private: true, broadcast: { self: false }, presence: { key: crypto.randomUUID() } },
    });
    canal
      .on('broadcast', { event: 'audio' }, ({ payload: p }) => {
        if (!escuchando || !altavoz) return;
        const t = d.turnos.find((x) => x.turno === p.turno);
        // Solo se oye a quien tiene el turno (con margen para el último trozo)
        if (!t || t.orden !== p.orden) return;
        const ya = ahora();
        if (ya < Date.parse(t.empieza) - 2000 || ya > Date.parse(t.termina) + 5000) return;
        altavoz.reproducir(p.datos);
      })
      .on('presence', { event: 'sync' }, () => {
        conectados = new Map(Object.entries(canal.presenceState()).map(([k, metas]) => [k, metas[0] ?? {}]));
        oyentes.hidden = false;
        oyentes.textContent = `${conectados.size} ${conectados.size === 1 ? 'conectado' : 'conectados'}`;
        pintarAtriles(momento(d, ahora()));
      })
      .subscribe((estadoCanal) => {
        if (estadoCanal === 'SUBSCRIBED') canal.track({ orden: d.mi_orden ?? null, micro: !!micro });
        if (estadoCanal === 'CHANNEL_ERROR') mostrarError(aviso, 'No se ha podido conectar con el debate en directo. Recarga la página.');
      });
  }

  function cerrarCanal() {
    if (canal) supabase.removeChannel(canal);
    canal = null;
  }

  // ------------------------------------------------------------ emitir (solo el participante, en su turno)
  function empezarEmision(turno) {
    const tipo = tipoAudio;
    const pararTrozos = grabarEnTrozos(micro, tipo, async (blob, n) => {
      const datos = await enBase64(blob);
      canal?.send({ type: 'broadcast', event: 'audio', payload: { turno: turno.turno, orden: turno.orden, n, datos } });
    });
    // El turno entero, para la grabación
    const grabadora = new MediaRecorder(micro, { mimeType: tipo, audioBitsPerSecond: 48000 });
    const partes = [];
    grabadora.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
    grabadora.onstop = async () => {
      if (!partes.length) return;
      const ruta = `${d.id}/${turno.turno}.${extension(tipo)}`;
      const { error } = await supabase.storage.from('debates')
        .upload(ruta, new Blob(partes, { type: tipoBase(tipo) }), { contentType: tipoBase(tipo), upsert: false });
      if (error) console.error('No se ha podido guardar la grabación del turno', error);
      else cargarGrabaciones();
    };
    grabadora.start(1000);
    emitiendo = { turno: turno.turno, parar: () => { pararTrozos(); if (grabadora.state !== 'inactive') grabadora.stop(); } };
  }

  function pararEmision() {
    emitiendo?.parar();
    emitiendo = null;
  }

  // ------------------------------------------------------------ pintar
  function pintarAtriles(m) {
    const habla = m.fase === 'directo' ? m.turno?.orden : null;
    const enLinea = new Set([...conectados.values()].filter((c) => c.micro).map((c) => c.orden));
    for (const [orden, a] of atriles) {
      const p = participante(orden);
      a.nodo.classList.toggle('habla', orden === habla);
      a.nodo.classList.toggle('conectado', enLinea.has(orden) || (p.soy_yo && !!micro) || p.es_ia);
      const texto = p.es_ia ? (orden === habla ? 'Candidato IA · sin voz' : 'Candidato IA')
        : orden === habla ? 'En el aire'
        : enLinea.has(orden) || (p.soy_yo && micro) ? 'Micrófono encendido'
          : (m.fase === 'antes' || m.fase === 'directo') ? (p.soy_yo ? 'Tú' : 'Sin conectar')
            : p.presente ? 'Se presentó' : 'No se presentó';
      a.marca.textContent = texto;
    }
  }

  function alCambiar(m, cambioDeFase) {
    pintarAtriles(m);
    pintarEscaleta();

    // Estado
    estado.className = `debate-estado fase-${m.fase}`;
    estado.textContent = { antes: 'Próximamente', directo: 'En directo', terminado: 'Terminado', votacion: 'Votación abierta', resuelto: 'Resultado' }[m.fase];

    // Rótulo
    if (m.fase === 'directo') {
      const p = participante(m.turno.orden);
      rotulo.textContent = rotuloBloque(d, m.turno.bloque);
      quien.replaceChildren('Turno de ', el('strong', {}, p.nombre), p.siglas ? ` (${p.siglas})` : '',
        p.es_ia ? ': candidato IA, no interviene' : '');
    } else if (m.fase === 'antes') {
      rotulo.textContent = `Empieza a las ${hora(d.inicio)}`;
      quien.textContent = `Primer bloque: ${d.bloques[0].nombre}`;
    } else {
      rotulo.textContent = 'El debate ha terminado';
      quien.textContent = m.fase === 'resuelto' ? 'Resultado de la votación, abajo.' : 'Votad quién lo ha hecho mejor.';
    }

    // Controles: el participante puede encender el micro desde media hora antes
    const enHora = (m.fase === 'antes' && m.falta <= 30 * 60 * 1000) || m.fase === 'directo';
    botonMicro.hidden = !(d.mi_orden && enHora && !micro);
    botonSilencio.hidden = !(micro && m.fase !== 'terminado');
    botonEscuchar.hidden = !(m.fase === 'antes' || m.fase === 'directo') || (micro && escuchando);
    volumen.hidden = !escuchando || !(m.fase === 'antes' || m.fase === 'directo');
    controles.hidden = !(m.fase === 'antes' || m.fase === 'directo');

    if (d.mi_orden) {
      const mios = d.turnos.filter((t) => t.orden === d.mi_orden && Date.parse(t.termina) > ahora());
      textoControles.textContent = !micro
        ? (enHora ? 'Enciende el micrófono para entrar al plató (mejor con auriculares). Si no te presentas, tu partido pierde 1 punto de popularidad.'
          : `Podrás encender el micrófono media hora antes, a las ${hora(new Date(Date.parse(d.inicio) - 30 * 60 * 1000))}.`)
        : m.fase === 'directo' && m.turno.orden === d.mi_orden ? 'Estás en el aire: todos te escuchan.'
          : mios.length ? `Tu próximo turno empieza a las ${hora(mios[0].empieza)}. Mientras, tu micrófono no se emite.`
            : 'Ya has hablado en todos tus turnos.';
    } else {
      textoControles.textContent = 'La voz llega con uno o dos segundos de retraso.';
    }

    // Emitir: solo si es mi turno y tengo el micro encendido
    const mio = m.fase === 'directo' && micro && m.turno.orden === d.mi_orden;
    if (emitiendo && (!mio || emitiendo.turno !== m.turno.turno)) pararEmision();
    if (mio && !emitiendo) empezarEmision(m.turno);

    // Canal: abierto mientras el debate no ha terminado
    if (m.fase === 'antes' || m.fase === 'directo') abrirCanal();
    else cerrarCanal();

    if (m.fase !== 'antes') setTimeout(cargarGrabaciones, 4000);

    if (cambioDeFase) {
      if (['terminado', 'votacion', 'resuelto'].includes(m.fase) && ultimaFase !== null) {
        // Saber quién se presentó (y, si ya se ha resuelto, el resultado)
        cargarDebate().then((nuevo) => { if (nuevo?.id === d.id) { d = nuevo; pintarVotacion(m.fase); pintarAtriles(m); } });
      }
      pintarVotacion(m.fase);
    }
  }

  let cerrado = false;
  function cerrarTodo() {
    cerrado = true;
    clearInterval(intervalo);
    pararEmision();
    micro?.getTracks().forEach((t) => t.stop());
    cerrarCanal();
    altavoz?.cerrar();
  }

  const nodo = el('section', { class: 'debate' }, cabecera, plato, controles,
    el('div', { class: 'debate-columnas' }, votacion, escaleta));

  let estuvo = false;
  function latido() {
    // Al salir de la pantalla: apagar el micro, el audio y el canal
    if (nodo.isConnected) estuvo = true;
    else if (estuvo) { cerrarTodo(); return; }
    const m = momento(d, ahora());
    const clave = `${m.fase}:${m.turno?.turno ?? ''}`;
    if (clave !== ultimaClave) {
      const cambioDeFase = m.fase !== ultimaFase;
      ultimaClave = clave;
      alCambiar(m, cambioDeFase);
      ultimaFase = m.fase;
    }

    // Reloj y barra
    if (m.fase === 'directo') {
      const dura = Date.parse(m.turno.termina) - Date.parse(m.turno.empieza);
      reloj.textContent = cuenta(m.falta);
      barra.style.transform = `scaleX(${1 - m.falta / dura})`;
      reloj.classList.toggle('acaba', m.falta <= 15000);
    } else if (m.fase === 'antes') {
      reloj.textContent = cuenta(m.falta);
      barra.style.transform = 'scaleX(0)';
    } else {
      reloj.textContent = '';
      barra.style.transform = 'scaleX(1)';
    }

    // Niveles de voz
    const habla = m.fase === 'directo' ? m.turno.orden : null;
    for (const [orden, a] of atriles) {
      let v = 0;
      if (orden === d.mi_orden && nivelMicro && !silenciado) v = nivelMicro();
      else if (orden === habla && escuchando && altavoz) v = altavoz.nivel();
      a.nivel.style.transform = `scaleX(${v.toFixed(3)})`;
    }
  }

  const intervalo = setInterval(latido, 200);
  latido();
  return nodo;
}
