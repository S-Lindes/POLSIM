import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Modelo 3D sencillo del Congreso de Astoria (docs/DISENO.md §7.2):
 * hemiciclo en herradura con 52 escaños en 4 filas escalonadas, mirando a la
 * mesa de la presidencia, con la tribuna de oradores delante.
 *
 * Este archivo solo se descarga al entrar en «Congreso» (lleva Three.js dentro).
 */

// Filas del hemiciclo: radio (m) y escaños. 9 + 12 + 14 + 17 = 52
export const FILAS = [
  { radio: 5.0, escanos: 9 },
  { radio: 6.25, escanos: 12 },
  { radio: 7.5, escanos: 14 },
  { radio: 8.75, escanos: 17 },
];
const ABERTURA = THREE.MathUtils.degToRad(100); // la herradura abarca 200°
const ALTO_FILA = 0.42;                          // cada fila está un escalón más alta

const COLOR = {
  fondo: 0xf7f7f8,
  suelo: 0xe9e9ec,
  moqueta: 0xd4d4d9,
  grada: 0xffffff,
  pupitre: 0x1c1c1f,
  sillon: 0x3a3a40,
  encima: 0xff5c72,
  elegido: 0xe4002b,
  presidencia: 0xe4002b,
  pared: 0xf2f2f4,
  laton: 0xc9a253,      // placa y campanilla
  latonOscuro: 0x7a5a24,
  metal: 0x2a2a2e,      // micrófonos
  marco: 0x8d8d95,      // estructura de los sillones (aluminio)
  luzMicro: 0xe4002b,
  papel: 0xfafafa,
  figura: 0xcdc3b3,     // arena: neutro, no es el color de ningún partido
};

/** Material de caras planas: da el aspecto low poly. */
const plano = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, ...extra });

// Posiciones de cámara para los botones de vista
export const VISTAS = {
  general: { posicion: [0, 13.5, 20.5], objetivo: [0, 0.4, 1.4] },
  // Desde arriba del todo, con la presidencia abajo y el hemiciclo arriba. La cámara se
  // separa un poco hacia la presidencia (−z) para que la pantalla quede orientada así.
  planta: { posicion: [0, 27, 1.35], objetivo: [0, 0, 1.6] },
};

/** Sector de corona circular extruido hacia arriba (gradas, pupitres). */
function sectorAnular(rDentro, rFuera, alto, abertura = ABERTURA, base = 0) {
  const forma = new THREE.Shape();
  const pasos = 64;
  for (let i = 0; i <= pasos; i++) {
    const a = -abertura + (2 * abertura * i) / pasos;
    const p = [rFuera * Math.sin(a), -rFuera * Math.cos(a)];
    if (i === 0) forma.moveTo(...p); else forma.lineTo(...p);
  }
  for (let i = pasos; i >= 0; i--) {
    const a = -abertura + (2 * abertura * i) / pasos;
    forma.lineTo(rDentro * Math.sin(a), -rDentro * Math.cos(a));
  }
  const g = new THREE.ExtrudeGeometry(forma, { depth: alto, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); // la forma queda en el suelo y la altura hacia arriba
  g.translate(0, base, 0);
  return g;
}

/** Textura de la placa: latón con el texto grabado y un filete alrededor. */
function texturaPlaca(texto, ancho, alto) {
  const lienzo = document.createElement('canvas');
  lienzo.width = 2048;
  lienzo.height = Math.round(2048 * (alto / ancho));
  const c = lienzo.getContext('2d');
  const { width: w, height: h } = lienzo;
  // Latón con un degradado suave, como pulido
  const brillo = c.createLinearGradient(0, 0, w, h);
  brillo.addColorStop(0, '#d8b46a');
  brillo.addColorStop(0.5, '#c9a253');
  brillo.addColorStop(1, '#b38c40');
  c.fillStyle = brillo;
  c.fillRect(0, 0, w, h);
  // Filete grabado
  c.strokeStyle = '#6e5020';
  c.lineWidth = h * 0.025;
  c.strokeRect(h * 0.09, h * 0.09, w - h * 0.18, h - h * 0.18);
  // Letras grabadas: sombra clara debajo y tinta oscura encima
  c.font = `700 ${Math.round(h * 0.4)}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if ('letterSpacing' in c) c.letterSpacing = `${Math.round(h * 0.05)}px`;
  c.fillStyle = 'rgba(255, 240, 200, .55)';
  c.fillText(texto, w / 2, h * 0.53 + 3, w * 0.86);
  c.fillStyle = '#4a3410';
  c.fillText(texto, w / 2, h * 0.53, w * 0.86);
  const t = new THREE.CanvasTexture(lienzo);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Micrófono de cuello de cisne: base, cuello en tres tramos, cabeza facetada y luz roja. */
let materialesMicro = null;
function microfono(escala = 1) {
  const g = new THREE.Group();
  materialesMicro ??= {
    metal: plano(COLOR.metal, { roughness: 0.45, metalness: 0.3 }),
    luz: plano(COLOR.luzMicro, { emissive: COLOR.luzMicro, emissiveIntensity: 0.6 }),
  };
  const { metal, luz } = materialesMicro;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.03, 8), metal);
  base.position.y = 0.015;
  g.add(base);
  // El cuello se curva hacia −z (hacia quien habla)
  let punto = new THREE.Vector3(0, 0.03, 0);
  const tramos = [[0, 0.16], [-0.35, 0.13], [-0.8, 0.11]]; // [inclinación, largo]
  for (const [inclina, largo] of tramos) {
    const tramo = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, largo, 5), metal);
    const dir = new THREE.Vector3(0, Math.cos(inclina), Math.sin(inclina));
    tramo.position.copy(punto).addScaledVector(dir, largo / 2);
    tramo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(tramo);
    punto = punto.clone().addScaledVector(dir, largo);
  }
  const anillo = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 6), luz);
  anillo.position.copy(punto);
  anillo.rotation.x = -1.2;
  const cabeza = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032, 0), metal);
  cabeza.scale.set(1, 1.5, 1);
  cabeza.position.copy(punto).add(new THREE.Vector3(0, -0.012, -0.035));
  cabeza.rotation.x = -1.2;
  g.add(anillo, cabeza);
  g.scale.setScalar(escala);
  for (const m of g.children) m.castShadow = true;
  return g;
}

/** Campanilla de la presidencia: copa facetada y mango. */
function campanilla() {
  const g = new THREE.Group();
  const laton = plano(COLOR.laton, { roughness: 0.35, metalness: 0.5 });
  const copa = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.075, 0.09, 7, 1, true), laton);
  copa.position.y = 0.045;
  const tapa = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 7), laton);
  tapa.position.y = 0.09;
  const mango = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.1, 6), plano(COLOR.pupitre));
  mango.position.y = 0.145;
  const pomo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.022, 0), plano(COLOR.pupitre));
  pomo.position.y = 0.205;
  g.add(copa, tapa, mango, pomo);
  for (const m of g.children) m.castShadow = true;
  return g;
}

/** Vaso de agua facetado (seis caras), medio lleno. */
function vaso() {
  const g = new THREE.Group();
  const cristal = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.11, 6, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xdfeaf0, transparent: true, opacity: 0.45, roughness: 0.1, flatShading: true, side: THREE.DoubleSide }));
  cristal.position.y = 0.055;
  const agua = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.031, 0.06, 6),
    new THREE.MeshStandardMaterial({ color: 0x9cc7dc, transparent: true, opacity: 0.6, flatShading: true }));
  agua.position.y = 0.032;
  g.add(agua, cristal);
  return g;
}

/** Folios sobre una mesa. */
function folios(n = 3) {
  const g = new THREE.Group();
  const papel = plano(COLOR.papel, { roughness: 1 });
  for (let i = 0; i < n; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.004, 0.297), papel);
    f.position.y = 0.002 + i * 0.004;
    f.rotation.y = (i - 1) * 0.12;
    f.receiveShadow = true;
    g.add(f);
  }
  return g;
}

/**
 * Figura sentada, como un peón: cuerpo en tronco de cono y, separada por un hueco,
 * una cabeza redonda. Más lisa que el resto de la sala para que destaque.
 * Queda colocada sobre el asiento de un sillón (en sus coordenadas: mira hacia −z).
 */
// asiento: altura de la parte de arriba del asiento; hueco: separación entre cuerpo y cabeza
const FIGURA = { asiento: 0.52, alto: 0.62, hueco: 0.09, radioCabeza: 0.14 };
let formasFigura = null; // geometrías compartidas por todas las figuras
function figuraSentada(material) {
  const { asiento, alto, hueco, radioCabeza } = FIGURA;
  formasFigura ??= {
    cuerpo: new THREE.CylinderGeometry(0.12, 0.21, alto, 32),
    cabeza: new THREE.SphereGeometry(radioCabeza, 32, 20),
  };
  const g = new THREE.Group();
  const cuerpo = new THREE.Mesh(formasFigura.cuerpo, material);
  cuerpo.position.set(0, asiento + alto / 2, 0.02);
  const cabeza = new THREE.Mesh(formasFigura.cabeza, material);
  cabeza.position.set(0, asiento + alto + hueco + radioCabeza, 0.02);
  for (const m of [cuerpo, cabeza]) {
    m.castShadow = true; m.receiveShadow = true;
    m.userData.figura = true; // al resaltar el sillón, la figura conserva su color
    g.add(m);
  }
  return g;
}

/** Rectángulo de esquinas redondeadas, centrado en el origen (plano XY). */
function rectanguloRedondeado(ancho, alto, radio) {
  const x = ancho / 2, y = alto / 2, f = new THREE.Shape();
  f.moveTo(-x + radio, -y);
  f.lineTo(x - radio, -y); f.quadraticCurveTo(x, -y, x, -y + radio);
  f.lineTo(x, y - radio); f.quadraticCurveTo(x, y, x - radio, y);
  f.lineTo(-x + radio, y); f.quadraticCurveTo(-x, y, -x, y - radio);
  f.lineTo(-x, -y + radio); f.quadraticCurveTo(-x, -y, -x + radio, -y);
  return f;
}

/** Cojín: placa redondeada con el canto biselado, de grosor `grosor` en z (centrada). */
function placaCojin(ancho, alto, grosor, radio) {
  const bisel = Math.min(0.025, grosor / 3);
  const g = new THREE.ExtrudeGeometry(rectanguloRedondeado(ancho - 2 * bisel, alto - 2 * bisel, radio), {
    depth: grosor - 2 * bisel, bevelEnabled: true, bevelThickness: bisel, bevelSize: bisel,
    bevelSegments: 1, curveSegments: 2,
  });
  g.translate(0, 0, -(grosor - 2 * bisel) / 2);
  return g;
}

/**
 * Piezas de un sillón de oficina low poly, unidas en dos geometrías (tapizado y estructura)
 * para que cada sillón sean solo dos mallas. Se comparten entre todos los sillones iguales.
 * Mira hacia −z (el respaldo queda en +z). La parte de arriba del asiento queda a 0.52.
 */
let formasSillon = new Map();
function piezasSillon(alto) {
  if (formasSillon.has(alto)) return formasSillon.get(alto);
  const tapizado = [];
  const marco = [];
  const juntar = (lista) => mergeGeometries(lista.map((g) => (g.index ? g.toNonIndexed() : g)));

  // Asiento: cojín tumbado (de 0.42 a 0.52 de alto)
  const asiento = placaCojin(0.54, 0.5, 0.1, 0.07);
  asiento.rotateX(-Math.PI / 2);
  asiento.translate(0, 0.47, -0.01);
  tapizado.push(asiento);
  // Bandeja bajo el asiento
  const bandeja = new THREE.BoxGeometry(0.46, 0.04, 0.42);
  bandeja.translate(0, 0.4, 0);
  marco.push(bandeja);

  // Respaldo: cojín delante y carcasa detrás, inclinados hacia atrás
  const altoRespaldo = 0.6 * alto;
  const inclinacion = 0.14; // positivo: la parte de arriba va hacia +z (atrás)
  const cojinRespaldo = placaCojin(0.5, altoRespaldo, 0.08, 0.09);
  cojinRespaldo.translate(0, altoRespaldo / 2, 0);
  cojinRespaldo.rotateX(inclinacion);
  cojinRespaldo.translate(0, 0.55, 0.2);
  tapizado.push(cojinRespaldo);
  const carcasa = placaCojin(0.54, altoRespaldo + 0.04, 0.04, 0.1);
  carcasa.translate(0, altoRespaldo / 2 - 0.02, 0.06);
  carcasa.rotateX(inclinacion);
  carcasa.translate(0, 0.55, 0.2);
  marco.push(carcasa);
  // Unión entre el asiento y el respaldo
  const union = new THREE.BoxGeometry(0.16, 0.2, 0.05);
  union.translate(0, 0.47, 0.25);
  marco.push(union);

  // Reposabrazos: un soporte y una almohadilla a cada lado
  for (const lado of [-1, 1]) {
    const soporte = new THREE.BoxGeometry(0.035, 0.2, 0.06);
    soporte.translate(lado * 0.285, 0.6, 0.02);
    marco.push(soporte);
    const brazo = new THREE.BoxGeometry(0.06, 0.035, 0.34);
    brazo.translate(lado * 0.285, 0.715, 0);
    tapizado.push(brazo);
  }

  // Pie giratorio: columna y estrella de cinco patas con ruedas
  const columna = new THREE.CylinderGeometry(0.03, 0.04, 0.3, 8);
  columna.translate(0, 0.24, 0);
  marco.push(columna);
  const cubo = new THREE.CylinderGeometry(0.06, 0.07, 0.05, 8);
  cubo.translate(0, 0.085, 0);
  marco.push(cubo);
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const pata = new THREE.BoxGeometry(0.045, 0.035, 0.25);
    pata.translate(0, 0.075, 0.14);
    pata.rotateY(ang);
    marco.push(pata);
    const rueda = new THREE.CylinderGeometry(0.028, 0.028, 0.03, 6);
    rueda.rotateZ(Math.PI / 2);
    rueda.translate(0, 0.028, 0.255);
    rueda.rotateY(ang);
    marco.push(rueda);
  }

  const piezas = { tapizado: juntar(tapizado), marco: juntar(marco) };
  formasSillon.set(alto, piezas);
  return piezas;
}

let matMarco = null; // aluminio de la estructura, el mismo para todos los sillones
/** Un sillón: tapizado del material dado y estructura de aluminio. */
function sillon(material, { alto = 1 } = {}) {
  const { tapizado, marco } = piezasSillon(alto);
  matMarco ??= plano(COLOR.marco, { roughness: 0.45, metalness: 0.35 });
  const g = new THREE.Group();
  const cojines = new THREE.Mesh(tapizado, material);
  const estructura = new THREE.Mesh(marco, matMarco);
  estructura.userData.marco = true; // al resaltar el sillón solo cambia el tapizado
  for (const m of [cojines, estructura]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  return g;
}

/**
 * Bandera en su mástil, sobre el estrado. Dentro no hay viento: la tela cuelga quieta desde lo
 * alto del mástil, cae hacia `lado` (−1 o 1, lejos de la mesa) y hace pliegues verticales.
 */
function bandera(imagen, aspecto, lado, matMastil) {
  const g = new THREE.Group();
  const altoMastil = 2.6;
  const mastil = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, altoMastil, 8), matMastil);
  mastil.position.y = altoMastil / 2;
  const peana = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.07, 10), matMastil);
  peana.position.y = 0.035;
  const bola = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), matMastil);
  bola.position.y = altoMastil + 0.03;
  const punta = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 6), matMastil);
  punta.position.y = altoMastil + 0.17;

  // Tela colgando, como en el hemiciclo de verdad: el lado del mástil (el borde izquierdo de
  // la imagen) queda recogido arriba, junto al mástil, y el resto de la tela cae hacia abajo.
  // Así las franjas se ven casi verticales. Pliegues verticales que se abren hacia abajo.
  const largo = 1.0 * aspecto;  // lo que cae la tela (más larga cuanto más alargada es la bandera)
  const arriba = 0.14;          // ancho de la tela recogida junto al mástil
  const abajo = 0.66;           // ancho abajo del todo
  const pliegues = 3;           // pliegues a lo ancho
  const fondo = 0.08;           // profundidad de los pliegues
  const tela = new THREE.PlaneGeometry(1, 1, 6, 24);
  const p = tela.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5;  // a lo largo de la bandera: 0 junto al mástil, 1 en la punta
    const v = 0.5 - p.getY(i);  // a lo ancho: 0 la franja de arriba, 1 la de abajo
    const caida = Math.pow(u, 0.85);
    const ancho = arriba + (abajo - arriba) * caida;
    const x = lado * (0.03 + v * ancho);
    const y = -u * largo - v * 0.3 * (1 - 0.5 * u); // sujeta un poco más abajo por el borde
    const z = fondo * Math.sin(v * pliegues * Math.PI) * Math.min(1, u * 3);
    p.setXYZ(i, x, y, z);
  }
  tela.computeVertexNormals();
  const textura = new THREE.TextureLoader().load(imagen, () => g.userData.alCargar?.());
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 8;
  const pano = new THREE.Mesh(tela, new THREE.MeshStandardMaterial({
    map: textura, side: THREE.DoubleSide, roughness: 0.9, flatShading: true,
  }));
  pano.position.y = altoMastil - 0.06;

  for (const m of [mastil, peana, bola, punta, pano]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  return g;
}

/**
 * Crea la escena dentro de `contenedor`. Devuelve funciones para mover la cámara.
 * `alElegir(info | null)` se llama al pulsar un escaño, la presidencia o el vacío.
 * `alPasar(info | null, x, y)` se llama al pasar el ratón por encima.
 */
export function crearCongreso(contenedor, { animar = true, sombras = true, ocupacion = [], alElegir, alPasar }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  } catch (error) {
    throw Object.assign(new Error('Este navegador no puede mostrar gráficos 3D (WebGL).'), { sinWebgl: true, causa: error });
  }
  let pendiente = true; // hay que volver a dibujar la escena
  const pedirDibujo = () => { pendiente = true; };
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = sombras; // se puede quitar en Opciones › Rendimiento
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.classList.add('congreso-lienzo');
  contenedor.prepend(renderer.domElement);

  const escena = new THREE.Scene();
  escena.background = new THREE.Color(COLOR.fondo);
  escena.fog = new THREE.Fog(COLOR.fondo, 34, 70);

  const camara = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

  // ------------------------------------------------------------ luces
  escena.add(new THREE.HemisphereLight(0xffffff, 0xd8d8dc, 1.6));
  const sol = new THREE.DirectionalLight(0xffffff, 2.2);
  sol.position.set(-8, 18, 10);
  sol.castShadow = sombras;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
  sol.shadow.bias = -0.0005;
  sol.shadow.radius = 4;
  escena.add(sol);

  // ------------------------------------------------------------ suelo y sala
  const matSuelo = plano(COLOR.suelo, { roughness: 0.95 });
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(40, 64), matSuelo);
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  escena.add(suelo);

  // Moqueta del centro del hemiciclo, entre la presidencia y la primera fila
  const moqueta = new THREE.Mesh(sectorAnular(0, FILAS[0].radio - 0.95, 0.02, Math.PI), plano(COLOR.moqueta, { roughness: 1 }));
  moqueta.receiveShadow = true;
  escena.add(moqueta);
  const cenefa = new THREE.Mesh(sectorAnular(FILAS[0].radio - 1.2, FILAS[0].radio - 1.05, 0.03, Math.PI), plano(0xb4b4bb, { roughness: 1 }));
  cenefa.receiveShadow = true;
  escena.add(cenefa);

  // ------------------------------------------------------------ gradas, pupitres y escaños
  const matGrada = plano(COLOR.grada, { roughness: 0.8 });
  const matPupitre = plano(COLOR.pupitre, { roughness: 0.55 });
  const matSillon = plano(COLOR.sillon, { roughness: 0.7 });
  const matEncima = plano(COLOR.encima, { roughness: 0.6 });
  const matElegido = plano(COLOR.elegido, { roughness: 0.5 });

  const pulsables = [];   // mallas que reaccionan al ratón
  const objetos = [];     // { grupo, material, info }
  const sillonesEscano = new Map(); // número de escaño → { grupo, objeto }
  let numero = 0;

  FILAS.forEach((fila, f) => {
    const altura = (f + 1) * ALTO_FILA;
    // Escalón de la grada (macizo desde el suelo)
    const grada = new THREE.Mesh(sectorAnular(fila.radio - 0.95, fila.radio + 0.6, altura), matGrada);
    grada.receiveShadow = true;
    grada.castShadow = true;
    escena.add(grada);
    // Pupitre corrido delante de los sillones: frente blanco y tapa oscura
    const pupitre = new THREE.Mesh(sectorAnular(fila.radio - 0.8, fila.radio - 0.55, 0.7, ABERTURA, altura), matGrada);
    const tapa = new THREE.Mesh(sectorAnular(fila.radio - 0.84, fila.radio - 0.42, 0.05, ABERTURA, altura + 0.7), matPupitre);
    for (const m of [pupitre, tapa]) { m.castShadow = true; m.receiveShadow = true; escena.add(m); }

    for (let i = 0; i < fila.escanos; i++) {
      numero += 1;
      const a = -ABERTURA + ((i + 0.5) * 2 * ABERTURA) / fila.escanos;
      const s = sillon(matSillon);
      s.position.set(fila.radio * Math.sin(a), altura, fila.radio * Math.cos(a));
      s.rotation.y = a; // el respaldo hacia fuera, mirando al centro
      // Micrófono en el pupitre, delante del sillón y curvado hacia él
      const micro = microfono(0.85);
      const rm = fila.radio - 0.6;
      micro.position.set(rm * Math.sin(a), altura + 0.75, rm * Math.cos(a));
      micro.rotation.y = a + Math.PI;
      escena.add(micro);
      const info = { tipo: 'escano', numero, fila: f + 1, filas: FILAS.length };
      const o = { grupo: s, material: matSillon, info };
      s.traverse((m) => { if (m.isMesh) { m.userData.objeto = o; pulsables.push(m); } });
      objetos.push(o);
      sillonesEscano.set(numero, { grupo: s, objeto: o });
      escena.add(s);
    }
  });

  // ------------------------------------------------------------ presidencia
  const matEstrado = plano(COLOR.grada, { roughness: 0.8 });
  const estrado = new THREE.Mesh(new THREE.BoxGeometry(9, 1.2, 2.8), matEstrado);
  estrado.position.set(0, 0.6, -3.9);
  estrado.castShadow = true;
  estrado.receiveShadow = true;
  escena.add(estrado);
  // Escalón delante del estrado
  const escalon = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 0.6), matEstrado);
  escalon.position.set(0, 0.3, -2.2);
  escalon.receiveShadow = true;
  escena.add(escalon);
  // Mesa larga
  const mesa = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.8, 0.9), matPupitre);
  mesa.position.set(0, 1.6, -3.4);
  mesa.castShadow = true;
  mesa.receiveShadow = true;
  escena.add(mesa);
  const sobreMesa = (objeto, x, z) => { objeto.position.set(x, 2.0, z); escena.add(objeto); return objeto; };
  sobreMesa(microfono(1.1), 0, -3.62);      // presidencia
  sobreMesa(microfono(), -2.2, -3.62);      // secretarios de la Mesa
  sobreMesa(microfono(), 2.2, -3.62);
  sobreMesa(campanilla(), 0.62, -3.55);
  sobreMesa(vaso(), -0.55, -3.6);
  sobreMesa(folios(), -0.28, -3.55);
  // Sillón de la presidencia: más alto y en rojo
  const matPresidencia = plano(COLOR.presidencia, { roughness: 0.5 });
  const presidente = sillon(matPresidencia, { alto: 1.7 });
  presidente.scale.setScalar(1.15);
  presidente.position.set(0, 1.2, -4.25);
  presidente.rotation.y = Math.PI; // mira al hemiciclo
  const oPresidencia = { grupo: presidente, material: matPresidencia, info: { tipo: 'presidencia' } };
  presidente.traverse((m) => { if (m.isMesh) { m.userData.objeto = oPresidencia; pulsables.push(m); } });
  objetos.push(oPresidencia);
  escena.add(presidente);

  // A los lados, detrás de los otros dos micrófonos: vicepresidencia (a la derecha de la
  // presidencia, −x) y letrado mayor (a su izquierda, +x). Son solo decoración: no los
  // ocupa ningún jugador; al pasar el ratón se ve su nombre, pero no se pueden pulsar.
  // Mismo sillón que los diputados.
  const matFigura = new THREE.MeshStandardMaterial({ color: COLOR.figura, roughness: 0.6 }); // liso
  for (const [x, etiqueta] of [[-2.2, 'Vicepresidente del Congreso'], [2.2, 'Letrado mayor']]) {
    const s = sillon(matSillon);
    s.add(figuraSentada(matFigura)); // alguien sentado, de color neutro
    s.position.set(x, 1.2, -4.25);
    s.rotation.y = Math.PI; // mira al hemiciclo
    const o = { grupo: null, material: null, info: { tipo: 'decorado', etiqueta } };
    s.traverse((m) => { if (m.isMesh) { m.userData.objeto = o; pulsables.push(m); } });
    escena.add(s);
  }

  // Banderas a los lados de la mesa (hasta las Cortes Constituyentes no hay bandera nueva):
  // a la derecha de la presidencia (−x) la tricolor del régimen y a su izquierda (+x)
  // la del águila, del Directorio Militar. Al pasar el ratón se ve su nombre.
  const matMastil = plano(COLOR.laton, { roughness: 0.4, metalness: 0.45 });
  for (const [x, imagen, aspecto, etiqueta] of [
    [-4.15, '/banderas/regimen.png', 1500 / 1000, 'Bandera del régimen'],
    [4.15, '/banderas/directorio-militar.png', 1665 / 999, 'Bandera del Directorio Militar'],
  ]) {
    const b = bandera(imagen, aspecto, Math.sign(x), matMastil);
    b.userData.alCargar = pedirDibujo;
    b.position.set(x, 1.2, -4.75);
    const o = { grupo: null, material: null, info: { tipo: 'decorado', etiqueta } };
    b.traverse((m) => { if (m.isMesh) { m.userData.objeto = o; pulsables.push(m); } });
    escena.add(b);
  }

  // Tribuna de oradores, delante de la mesa
  // Cuerpo: tronco de pirámide (cilindro de 4 lados girado 45°), más ancho arriba
  const cuerpo = new THREE.CylinderGeometry(0.56, 0.42, 1.12, 4);
  cuerpo.rotateY(Math.PI / 4); // primero se gira (caras rectas) y luego se estira
  const tribuna = new THREE.Mesh(cuerpo, matPupitre);
  tribuna.scale.set(1.45, 1, 0.8);
  tribuna.position.set(0, 0.56, -1.35);
  tribuna.castShadow = true;
  tribuna.receiveShadow = true;
  // Peana y franja roja delante
  const peana = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.8), matGrada);
  peana.position.set(0, 0.04, -1.35);
  const franja = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.02), plano(COLOR.presidencia, { roughness: 0.5 }));
  franja.position.set(0, 0.95, -1.03);
  franja.rotation.x = -0.11;
  // Atril inclinado hacia quien habla (que está del lado de la presidencia)
  const atril = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.62), matGrada);
  atril.position.set(0, 1.15, -1.35);
  atril.rotation.x = -0.22;
  const papeles = folios();
  papeles.position.set(-0.15, 0.03, -0.04);
  atril.add(papeles);
  const microTribuna = microfono(1.25);
  microTribuna.position.set(0, 1.2, -1.12);
  const oTribuna = { grupo: null, material: null, info: { tipo: 'tribuna' } };
  for (const m of [tribuna, peana, franja, atril]) { m.userData.objeto = oTribuna; pulsables.push(m); escena.add(m); }
  escena.add(microTribuna);

  // ------------------------------------------------------------ pared del fondo
  const matPared = plano(COLOR.pared, { roughness: 0.9 });
  const pieza = (geometria, material, x, y, z) => {
    const m = new THREE.Mesh(geometria, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    escena.add(m);
    return m;
  };
  pieza(new THREE.BoxGeometry(14, 5.5, 0.4), matPared, 0, 2.75, -5.6);
  pieza(new THREE.BoxGeometry(14, 0.35, 0.5), matGrada, 0, 0.175, -5.4);            // zócalo
  pieza(new THREE.BoxGeometry(14.6, 0.3, 0.75), matGrada, 0, 5.62, -5.45);          // cornisa
  pieza(new THREE.BoxGeometry(14.3, 0.12, 0.6), matPared, 0, 5.42, -5.42);
  // Pilastras hexagonales con basa y capitel
  for (const x of [-6.3, -4.5, 4.5, 6.3]) {
    pieza(new THREE.CylinderGeometry(0.24, 0.26, 5.0, 6), matGrada, x, 2.75, -5.36);
    pieza(new THREE.BoxGeometry(0.66, 0.2, 0.55), matGrada, x, 5.25, -5.36);
    pieza(new THREE.BoxGeometry(0.66, 0.24, 0.55), matGrada, x, 0.12, -5.36);
  }
  // Placa de latón: marco, plancha grabada y cuatro remaches
  const matLaton = plano(COLOR.laton, { roughness: 0.4, metalness: 0.45 });
  const matLatonOscuro = plano(COLOR.latonOscuro, { roughness: 0.5, metalness: 0.4 });
  pieza(new THREE.BoxGeometry(7.5, 1.5, 0.1), matLatonOscuro, 0, 4.15, -5.35);
  const plancha = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.22),
    new THREE.MeshStandardMaterial({ map: texturaPlaca('CONGRESO DE ASTORIA', 7.2, 1.22), roughness: 0.4, metalness: 0.35 }));
  plancha.position.set(0, 4.15, -5.295);
  plancha.receiveShadow = true;
  escena.add(plancha);
  for (const [x, y] of [[-3.47, 4.64], [3.47, 4.64], [-3.47, 3.66], [3.47, 3.66]]) {
    const remache = pieza(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 6), matLaton, x, y, -5.28);
    remache.rotation.x = Math.PI / 2;
  }

  // ------------------------------------------------------------ cámara y controles
  const controles = new OrbitControls(camara, renderer.domElement);
  controles.enableDamping = true;
  controles.dampingFactor = 0.08;
  // Clic izquierdo: desplazarse por el suelo; clic derecho: girar; rueda: acercar.
  // En pantallas táctiles: un dedo desplaza y dos dedos acercan y giran.
  controles.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controles.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  controles.screenSpacePanning = false; // se desplaza en horizontal, sin subir ni bajar
  controles.panSpeed = 0.9;
  controles.minDistance = 5;
  controles.maxDistance = 34;
  controles.maxPolarAngle = THREE.MathUtils.degToRad(84);
  controles.rotateSpeed = 0.7;

  const ponerVista = (v) => {
    camara.position.set(...v.posicion);
    controles.target.set(...v.objetivo);
    controles.update();
  };

  // Viaje de cámara suave entre dos vistas
  let viaje = null;
  function irAVista(nombre) {
    const v = VISTAS[nombre];
    if (!v) return;
    if (!animar) { ponerVista(v); pedirDibujo(); return; }
    viaje = {
      inicio: performance.now(), duracion: 1100,
      desdeP: camara.position.clone(), hastaP: new THREE.Vector3(...v.posicion),
      desdeO: controles.target.clone(), hastaO: new THREE.Vector3(...v.objetivo),
    };
    pedirDibujo();
  }

  // Entrada: la cámara llega desde lejos hasta la vista general
  if (animar) {
    ponerVista({ posicion: [14, 20, 26], objetivo: VISTAS.general.objetivo });
    irAVista('general');
  } else {
    ponerVista(VISTAS.general);
  }

  // ------------------------------------------------------------ ratón: pasar y elegir
  const rayo = new THREE.Raycaster();
  const puntero = new THREE.Vector2();
  let encima = null;
  let elegido = null;

  const pintarObjeto = (o) => {
    if (!o?.grupo) return;
    const mat = o === elegido ? matElegido : o === encima ? (o === oPresidencia ? matElegido : matEncima) : o.material;
    o.grupo.traverse((m) => { if (m.isMesh && !m.userData.figura && !m.userData.marco) m.material = mat; });
  };

  function buscar(e) {
    const r = renderer.domElement.getBoundingClientRect();
    puntero.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    rayo.setFromCamera(puntero, camara);
    return rayo.intersectObjects(pulsables, false)[0]?.object.userData.objeto ?? null;
  }

  function alMover(e) {
    if (e.buttons) return; // arrastrando para girar
    const o = buscar(e);
    if (o !== encima) {
      const antes = encima;
      encima = o;
      pintarObjeto(antes);
      pintarObjeto(o);
      renderer.domElement.style.cursor = o && o.info.tipo !== 'decorado' ? 'pointer' : '';
      pedirDibujo();
    }
    const r = contenedor.getBoundingClientRect();
    alPasar?.(o?.info ?? null, e.clientX - r.left, e.clientY - r.top);
  }

  // Un clic sin arrastrar elige; arrastrar solo gira
  let pulsado = null;
  // Solo el clic izquierdo (o un toque) elige; el derecho es para girar
  renderer.domElement.addEventListener('pointerdown', (e) => { pulsado = e.button === 0 ? [e.clientX, e.clientY] : null; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!pulsado || Math.hypot(e.clientX - pulsado[0], e.clientY - pulsado[1]) > 5) return;
    const o = buscar(e);
    if (o?.info.tipo === 'decorado') return; // solo decoración: no se elige
    const antes = elegido;
    elegido = o?.grupo ? o : null;
    pintarObjeto(antes);
    pintarObjeto(elegido);
    alElegir?.(o?.info ?? null);
    pedirDibujo();
  });
  renderer.domElement.addEventListener('pointermove', alMover);
  renderer.domElement.addEventListener('pointerleave', () => {
    const antes = encima;
    encima = null;
    pintarObjeto(antes);
    renderer.domElement.style.cursor = '';
    alPasar?.(null);
    pedirDibujo();
  });

  // ------------------------------------------------------------ tamaño y dibujo
  // Que no se pueda desplazar lejos del hemiciclo: si el punto al que mira se sale de
  // esta caja, se devuelve dentro y la cámara se mueve lo mismo (no gira de golpe).
  const LIMITE_MIN = new THREE.Vector3(-11, -1, -6);
  const LIMITE_MAX = new THREE.Vector3(11, 4, 11);
  const corregido = new THREE.Vector3();
  controles.addEventListener('change', () => {
    corregido.copy(controles.target).clamp(LIMITE_MIN, LIMITE_MAX).sub(controles.target);
    if (corregido.lengthSq() > 0) { controles.target.add(corregido); camara.position.add(corregido); }
    pedirDibujo();
  });

  function ajustarTamano() {
    const { clientWidth: w, clientHeight: h } = contenedor;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camara.aspect = w / h;
    // Se mantiene el ancho visible: en pantallas estrechas se abre el ángulo vertical
    const aspecto = w / h;
    const ANCHO = THREE.MathUtils.degToRad(50); // ángulo horizontal mínimo
    camara.fov = Math.min(75, Math.max(38, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(ANCHO / 2) / aspecto))));
    camara.updateProjectionMatrix();
    pedirDibujo();
  }
  const observador = new ResizeObserver(ajustarTamano);
  observador.observe(contenedor);
  ajustarTamano();

  const suave = (t) => 1 - (1 - t) ** 3;
  let estuvo = false;
  let cuadro = 0;
  function bucle(ahora) {
    if (!renderer.domElement.isConnected) {
      if (estuvo) return destruir();
    } else estuvo = true;
    cuadro = requestAnimationFrame(bucle);
    if (viaje) {
      const t = Math.min((ahora - viaje.inicio) / viaje.duracion, 1);
      const k = suave(t);
      camara.position.lerpVectors(viaje.desdeP, viaje.hastaP, k);
      controles.target.lerpVectors(viaje.desdeO, viaje.hastaO, k);
      if (t >= 1) viaje = null;
      pendiente = true;
    }
    if (controles.update()) pendiente = true;
    if (pendiente) {
      pendiente = false;
      renderer.render(escena, camara);
    }
  }
  cuadro = requestAnimationFrame(bucle);

  // ------------------------------------------------------------ quién se sienta dónde
  // Una figura del color del partido en cada escaño ocupado. Quien preside el Congreso
  // se sienta en la presidencia, así que su escaño se ve vacío.
  const coloresFigura = new Map();
  const materialFigura = (color) => {
    if (!coloresFigura.has(color)) coloresFigura.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
    return coloresFigura.get(color);
  };
  let figuras = [];
  function ocupar(lista) {
    for (const f of figuras) {
      f.parent?.remove(f);
      f.traverse((m) => { const i = pulsables.indexOf(m); if (i >= 0) pulsables.splice(i, 1); });
    }
    figuras = [];
    for (const e of lista ?? []) {
      const sitio = e.preside ? { grupo: presidente, objeto: oPresidencia } : sillonesEscano.get(e.numero);
      if (!sitio || !e.color) continue;
      const f = figuraSentada(materialFigura(e.color));
      f.traverse((m) => { if (m.isMesh) { m.userData.objeto = sitio.objeto; pulsables.push(m); } });
      sitio.grupo.add(f);
      figuras.push(f);
    }
    pedirDibujo();
  }
  ocupar(ocupacion);

  function destruir() {
    formasFigura = null;
    formasSillon = new Map();
    matMarco = null;
    for (const m of coloresFigura.values()) m.dispose();
    cancelAnimationFrame(cuadro);
    observador.disconnect();
    controles.dispose();
    escena.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); }
    });
    renderer.dispose();
    renderer.forceContextLoss(); // libera la tarjeta gráfica al salir de la sección
  }

  return {
    irAVista,
    ocupar,
    deseleccionar() {
      const antes = elegido;
      elegido = null;
      pintarObjeto(antes);
      pedirDibujo();
    },
    total: numero,
  };
}
