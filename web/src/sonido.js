/**
 * Sonido de POLSIM: música de fondo tranquila y efectos de la interfaz.
 *
 * Todo se genera en el navegador con Web Audio: no hay archivos de audio que descargar.
 * Los navegadores no dejan sonar nada hasta que el jugador interactúa con la página,
 * así que el audio arranca con el primer clic o tecla.
 */

const CLAVES = { musica: 'polsim.musica', efectos: 'polsim.efectos' };
const CLAVES_VOLUMEN = { musica: 'polsim.volumen-musica', efectos: 'polsim.volumen-efectos' };
// Volumen de referencia (el que suena con el deslizador en 70 %)
const VOL_MUSICA = 0.5;
const VOL_EFECTOS = 0.6;
const VOLUMEN_INICIAL = 70;

function leerPreferencia(clave) {
  try { return localStorage.getItem(clave) !== 'no'; } catch { return true; }
}
function guardarPreferencia(clave, valor) {
  try { localStorage.setItem(clave, valor ? 'si' : 'no'); } catch { /* modo privado */ }
}

function leerVolumen(clave) {
  try {
    const v = Number(localStorage.getItem(clave));
    return localStorage.getItem(clave) !== null && v >= 0 && v <= 100 ? v : VOLUMEN_INICIAL;
  } catch { return VOLUMEN_INICIAL; }
}

/** Preferencias del jugador (se recuerdan en este navegador). Volúmenes de 0 a 100. */
export const ajustes = {
  musica: leerPreferencia(CLAVES.musica),
  efectos: leerPreferencia(CLAVES.efectos),
  volumenMusica: leerVolumen(CLAVES_VOLUMEN.musica),
  volumenEfectos: leerVolumen(CLAVES_VOLUMEN.efectos),
};
const ganancia = {
  musica: () => VOL_MUSICA * ajustes.volumenMusica / VOLUMEN_INICIAL,
  efectos: () => VOL_EFECTOS * ajustes.volumenEfectos / VOLUMEN_INICIAL,
};

let ctx = null;
let salida, busMusica, busEfectos, reverb, ruido;

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function crearContexto() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();

  // Compresor final: evita picos de volumen.
  salida = ctx.createDynamicsCompressor();
  salida.connect(ctx.destination);

  // Reverberación sencilla (eco de sala) hecha con ruido que se apaga.
  reverb = ctx.createConvolver();
  reverb.buffer = respuestaSala(3.2, 2.8);
  const volReverb = ctx.createGain();
  volReverb.gain.value = 0.4;
  reverb.connect(volReverb).connect(salida);

  busMusica = ctx.createGain();
  busMusica.gain.value = 0;
  busMusica.connect(salida);
  busMusica.connect(reverb);

  busEfectos = ctx.createGain();
  busEfectos.gain.value = ganancia.efectos();
  busEfectos.connect(salida);

  ruido = bufferRuido(1);
  return ctx;
}

function respuestaSala(segundos, caida) {
  const n = Math.floor(ctx.sampleRate * segundos);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let canal = 0; canal < 2; canal++) {
    const datos = buffer.getChannelData(canal);
    for (let i = 0; i < n; i++) datos[i] = (Math.random() * 2 - 1) * (1 - i / n) ** caida;
  }
  return buffer;
}

function bufferRuido(segundos) {
  const n = Math.floor(ctx.sampleRate * segundos);
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const datos = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) datos[i] = Math.random() * 2 - 1;
  return buffer;
}

function fundido(nodo, valor, segundos) {
  const ahora = ctx.currentTime;
  nodo.gain.cancelScheduledValues(ahora);
  nodo.gain.setValueAtTime(nodo.gain.value, ahora);
  nodo.gain.linearRampToValueAtTime(valor, ahora + segundos);
}

/** Una nota corta con ataque y caída. `t` es el momento exacto (por defecto, ya). */
function tono({ frec, frecFin, tipo = 'sine', t, inicio = 0, ataque = 0.005, duracion = 0.2, vol = 0.1, eco = 0, destino = busEfectos }) {
  const t0 = (t ?? ctx.currentTime) + inicio;
  const osc = ctx.createOscillator();
  osc.type = tipo;
  osc.frequency.setValueAtTime(frec, t0);
  if (frecFin) osc.frequency.exponentialRampToValueAtTime(frecFin, t0 + duracion);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(vol, t0 + ataque);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duracion);
  osc.connect(env).connect(destino);
  if (eco) {
    const envio = ctx.createGain();
    envio.gain.value = eco;
    env.connect(envio).connect(reverb);
  }
  osc.start(t0);
  osc.stop(t0 + duracion + 0.05);
}

/** Un soplido de aire (ruido filtrado que barre de una frecuencia a otra). */
function soplo({ inicio = 0, duracion = 0.3, desde = 400, hasta = 2000, vol = 0.05, q = 1.2 }) {
  const t0 = ctx.currentTime + inicio;
  const fuente = ctx.createBufferSource();
  fuente.buffer = ruido;
  const filtro = ctx.createBiquadFilter();
  filtro.type = 'bandpass';
  filtro.Q.value = q;
  filtro.frequency.setValueAtTime(desde, t0);
  filtro.frequency.exponentialRampToValueAtTime(hasta, t0 + duracion);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(vol, t0 + duracion * 0.4);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duracion);
  fuente.connect(filtro).connect(env).connect(busEfectos);
  fuente.start(t0, Math.random() * 0.5);
  fuente.stop(t0 + duracion + 0.05);
}

// ---------------------------------------------------------------------------
// Efectos
// ---------------------------------------------------------------------------
const ultimaVez = {};
function limitar(nombre, ms) {
  const ahora = performance.now();
  if (ahora - (ultimaVez[nombre] ?? -Infinity) < ms) return false;
  ultimaVez[nombre] = ahora;
  return true;
}
const puedeSonar = () => ajustes.efectos && ctx && ctx.state === 'running';

export const sonido = {
  /** Pasar el ratón por encima de algo pulsable. */
  hover() {
    if (!puedeSonar() || !limitar('hover', 45)) return;
    tono({ frec: 1500, frecFin: 1800, duracion: 0.05, vol: 0.016 });
  },
  /** Pulsar un botón. */
  click() {
    if (!puedeSonar() || !limitar('click', 30)) return;
    tono({ frec: 620, frecFin: 380, tipo: 'triangle', duracion: 0.09, vol: 0.07 });
  },
  /** Elegir una opción (ocupación, circunscripción, respuesta del test…). */
  elegir() {
    if (!puedeSonar() || !limitar('elegir', 40)) return;
    tono({ frec: hz(79), duracion: 0.35, vol: 0.05, eco: 0.3 });
    tono({ frec: hz(86), inicio: 0.07, duracion: 0.5, vol: 0.04, eco: 0.4 });
  },
  /** Mover un deslizador: `p` va de 0 a 1 y sube el tono. */
  deslizador(p) {
    if (!puedeSonar() || !limitar('deslizador', 35)) return;
    tono({ frec: 300 + p * 900, tipo: 'triangle', duracion: 0.035, vol: 0.03 });
  },
  /** Interruptor: sube al encender, baja al apagar. */
  interruptor(encendido) {
    if (!puedeSonar()) return;
    tono({ frec: encendido ? 420 : 760, frecFin: encendido ? 760 : 420, duracion: 0.15, vol: 0.06 });
  },
  /** Pasar de pregunta en el test. */
  pagina() {
    if (!puedeSonar() || !limitar('pagina', 80)) return;
    soplo({ duracion: 0.28, desde: 500, hasta: 2400, vol: 0.05 });
  },
  /** El periódico entra girando y cae sobre la mesa. */
  periodico() {
    if (!puedeSonar()) return;
    for (let i = 0; i < 4; i++) {
      soplo({ inicio: i * 0.22, duracion: 0.26, desde: 300 + i * 150, hasta: 1800 + i * 300, vol: 0.03 + i * 0.012 });
    }
    soplo({ inicio: 0.92, duracion: 0.2, desde: 1400, hasta: 300, vol: 0.12, q: 0.7 });
    tono({ frec: 120, frecFin: 50, inicio: 0.92, duracion: 0.3, vol: 0.14 });
  },
  /** Algo ha salido bien (personaje creado, resultado del test…). */
  exito() {
    if (!puedeSonar()) return;
    [74, 78, 81, 86].forEach((m, i) => tono({ frec: hz(m), inicio: i * 0.09, duracion: 0.7, vol: 0.045, eco: 0.5 }));
  },
  /** Algo ha fallado. */
  error() {
    if (!puedeSonar() || !limitar('error', 200)) return;
    tono({ frec: 330, tipo: 'triangle', duracion: 0.15, vol: 0.06 });
    tono({ frec: 247, tipo: 'triangle', inicio: 0.12, duracion: 0.28, vol: 0.06 });
  },
};

// ---------------------------------------------------------------------------
// Música: acordes suaves que se encadenan y notas de campanilla al azar
// ---------------------------------------------------------------------------
const DURACION_ACORDE = 8; // segundos
const ACORDES = [
  [50, 57, 61, 64, 66], // Re maj9
  [47, 54, 57, 62, 64], // Si m11
  [43, 50, 54, 57, 59], // Sol maj9
  [45, 52, 57, 59, 64], // La sus2
];
const CAMPANILLAS = [74, 76, 78, 81, 83, 86]; // pentatónica de Re

let indiceAcorde = 0;
let siguienteAcorde = 0;
let temporizador = null;

function tocarAcorde(notas, t) {
  const final = t + DURACION_ACORDE;
  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass';
  filtro.frequency.setValueAtTime(700, t);
  filtro.frequency.linearRampToValueAtTime(1300, t + DURACION_ACORDE / 2);
  filtro.frequency.linearRampToValueAtTime(700, final + 3);
  filtro.connect(busMusica);

  for (const nota of notas) {
    for (const [tipo, desafinado, vol] of [['sine', 0, 0.022], ['triangle', 4, 0.012]]) {
      const osc = ctx.createOscillator();
      osc.type = tipo;
      osc.frequency.value = hz(nota);
      osc.detune.value = desafinado;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vol, t + 2.5);
      env.gain.setValueAtTime(vol, final);
      env.gain.linearRampToValueAtTime(0.0001, final + 3.5);
      osc.connect(env).connect(filtro);
      osc.start(t);
      osc.stop(final + 3.6);
    }
  }

  // Unas pocas campanillas sueltas
  const cuantas = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < cuantas; i++) {
    const nota = CAMPANILLAS[Math.floor(Math.random() * CAMPANILLAS.length)];
    const cuando = t + 1 + Math.random() * (DURACION_ACORDE - 2);
    tono({ frec: hz(nota), t: cuando, ataque: 0.01, duracion: 3, vol: 0.018, eco: 0.8, destino: busMusica });
    tono({ frec: hz(nota + 12), t: cuando, ataque: 0.01, duracion: 1.5, vol: 0.005, destino: busMusica });
  }
}

function programarMusica() {
  while (siguienteAcorde < ctx.currentTime + 3) {
    tocarAcorde(ACORDES[indiceAcorde % ACORDES.length], siguienteAcorde);
    indiceAcorde++;
    siguienteAcorde += DURACION_ACORDE;
  }
  temporizador = setTimeout(programarMusica, 1000);
}

function arrancarMusica() {
  if (!ctx || temporizador) return;
  siguienteAcorde = ctx.currentTime + 0.1;
  programarMusica();
  fundido(busMusica, ganancia.musica(), 4);
}

function pararMusica() {
  if (!ctx) return;
  clearTimeout(temporizador);
  temporizador = null;
  fundido(busMusica, 0, 1.5);
}

/** Para depurar: en qué estado está el audio. */
export const estadoAudio = () => ({
  contexto: ctx?.state ?? 'sin crear',
  musicaSonando: Boolean(temporizador),
  volumenMusica: busMusica ? Number(busMusica.gain.value.toFixed(2)) : 0,
});

/** Cambia el volumen de la música o de los efectos (0 a 100) y lo recuerda. */
export function cambiarVolumen(clave, valor) {
  const v = Math.max(0, Math.min(100, Math.round(valor)));
  ajustes[clave === 'musica' ? 'volumenMusica' : 'volumenEfectos'] = v;
  try { localStorage.setItem(CLAVES_VOLUMEN[clave], String(v)); } catch { /* modo privado */ }
  if (!ctx) return;
  const bus = clave === 'musica' ? busMusica : busEfectos;
  // La música solo se ajusta si está sonando (si no, se queda en silencio)
  if (clave === 'musica' && !temporizador) return;
  bus.gain.cancelScheduledValues(ctx.currentTime);
  bus.gain.setTargetAtTime(ganancia[clave](), ctx.currentTime, 0.05);
}

/** Activa o desactiva la música o los efectos (y lo recuerda). */
export function cambiarAjuste(clave, valor) {
  ajustes[clave] = valor;
  guardarPreferencia(CLAVES[clave], valor);
  if (!crearContexto()) return;
  ctx.resume();
  if (clave === 'musica') {
    if (valor && !document.hidden) arrancarMusica();
    else pararMusica();
  } else if (valor) {
    setTimeout(() => sonido.click(), 50);
  }
}

// ---------------------------------------------------------------------------
// Instalación: arranque con la primera interacción y sonidos automáticos
// ---------------------------------------------------------------------------
const PULSABLES = 'button, a[href], .opcion, .genero-opcion, input[type="range"]';

export function instalarSonido() {
  const activar = () => {
    if (!crearContexto()) return;
    ctx.resume().then(() => {
      if (ajustes.musica && !document.hidden) arrancarMusica();
    });
  };
  window.addEventListener('pointerdown', activar, { once: true, capture: true });
  window.addEventListener('keydown', activar, { once: true, capture: true });

  // Si el jugador cambia de pestaña, la música se apaga suavemente y vuelve al regresar.
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !ajustes.musica) return;
    if (document.hidden) pararMusica();
    else arrancarMusica();
  });

  // Pasar el ratón por encima de algo pulsable
  let encima = null;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const objetivo = e.target.closest(PULSABLES);
    if (objetivo !== encima && objetivo && !objetivo.disabled && !objetivo.closest('[disabled]')) sonido.hover();
    encima = objetivo;
  });

  // Pulsar botones (los que tienen sonido propio llevan data-sonido="propio")
  document.addEventListener('click', (e) => {
    const boton = e.target.closest('button');
    if (boton && !boton.disabled && boton.dataset.sonido !== 'propio') sonido.click();
  });

  // Elegir una opción en una lista
  document.addEventListener('change', (e) => {
    if (e.target.matches('input[type="radio"]')) sonido.elegir();
  });

  // Mover deslizadores
  document.addEventListener('input', (e) => {
    const r = e.target;
    if (!r.matches('input[type="range"]')) return;
    const min = Number(r.min || 0);
    const max = Number(r.max || 100);
    sonido.deslizador((Number(r.value) - min) / (max - min));
  });
}
