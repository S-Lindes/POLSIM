import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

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
};

// Posiciones de cámara para los botones de vista
export const VISTAS = {
  general: { posicion: [0, 13.5, 20.5], objetivo: [0, 0.4, 1.4] },
  presidencia: { posicion: [0, 8, -5.3], objetivo: [0, 0, 3.4] },
  planta: { posicion: [0, 27, 7.4], objetivo: [0, 0, 1.4] },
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

/** Texto pintado en una textura (para el rótulo del fondo). */
function rotulo(texto, ancho, alto) {
  const lienzo = document.createElement('canvas');
  lienzo.width = 1024;
  lienzo.height = Math.round(1024 * (alto / ancho));
  const c = lienzo.getContext('2d');
  c.fillStyle = '#f2f2f4';
  c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.fillStyle = '#e4002b';
  c.fillRect(lienzo.width / 2 - 60, lienzo.height * 0.12, 120, lienzo.height * 0.06);
  c.fillStyle = '#111111';
  c.font = `700 ${Math.round(lienzo.height * 0.36)}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(texto, lienzo.width / 2, lienzo.height * 0.6, lienzo.width * 0.92);
  const t = new THREE.CanvasTexture(lienzo);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Un sillón: asiento, respaldo y pie. Mira hacia −z (el respaldo queda en +z). */
function sillon(material, { alto = 1 } = {}) {
  const g = new THREE.Group();
  const asiento = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.52), material);
  asiento.position.set(0, 0.46, 0);
  // El respaldo sale del borde trasero del asiento (+z) y se inclina hacia atrás
  const altoRespaldo = 0.62 * alto;
  const inclinacion = 0.14;
  const respaldo = new THREE.Mesh(new THREE.BoxGeometry(0.56, altoRespaldo, 0.1), material);
  respaldo.rotation.x = inclinacion; // positivo: la parte de arriba va hacia +z (atrás)
  respaldo.position.set(0, 0.5 + (altoRespaldo / 2) * Math.cos(inclinacion), 0.22 + (altoRespaldo / 2) * Math.sin(inclinacion));
  const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.42, 12), material);
  pie.position.set(0, 0.2, 0);
  for (const m of [asiento, respaldo, pie]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  return g;
}

/**
 * Crea la escena dentro de `contenedor`. Devuelve funciones para mover la cámara.
 * `alElegir(info | null)` se llama al pulsar un escaño, la presidencia o el vacío.
 * `alPasar(info | null, x, y)` se llama al pasar el ratón por encima.
 */
export function crearCongreso(contenedor, { animar = true, sombras = true, alElegir, alPasar }) {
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
  const matSuelo = new THREE.MeshStandardMaterial({ color: COLOR.suelo, roughness: 0.95 });
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(40, 64), matSuelo);
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  escena.add(suelo);

  // Moqueta del centro del hemiciclo, entre la presidencia y la primera fila
  const moqueta = new THREE.Mesh(sectorAnular(0, FILAS[0].radio - 0.95, 0.02, Math.PI), new THREE.MeshStandardMaterial({ color: COLOR.moqueta, roughness: 1 }));
  moqueta.receiveShadow = true;
  escena.add(moqueta);

  // ------------------------------------------------------------ gradas, pupitres y escaños
  const matGrada = new THREE.MeshStandardMaterial({ color: COLOR.grada, roughness: 0.8 });
  const matPupitre = new THREE.MeshStandardMaterial({ color: COLOR.pupitre, roughness: 0.55 });
  const matSillon = new THREE.MeshStandardMaterial({ color: COLOR.sillon, roughness: 0.7 });
  const matEncima = new THREE.MeshStandardMaterial({ color: COLOR.encima, roughness: 0.6 });
  const matElegido = new THREE.MeshStandardMaterial({ color: COLOR.elegido, roughness: 0.5 });

  const pulsables = [];   // mallas que reaccionan al ratón
  const objetos = [];     // { grupo, material, info }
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
      const info = { tipo: 'escano', numero, fila: f + 1, filas: FILAS.length };
      const o = { grupo: s, material: matSillon, info };
      s.traverse((m) => { if (m.isMesh) { m.userData.objeto = o; pulsables.push(m); } });
      objetos.push(o);
      escena.add(s);
    }
  });

  // ------------------------------------------------------------ presidencia
  const matEstrado = new THREE.MeshStandardMaterial({ color: COLOR.grada, roughness: 0.8 });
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
  // Sillón de la presidencia: más alto y en rojo
  const matPresidencia = new THREE.MeshStandardMaterial({ color: COLOR.presidencia, roughness: 0.5 });
  const presidente = sillon(matPresidencia, { alto: 1.7 });
  presidente.scale.setScalar(1.15);
  presidente.position.set(0, 1.2, -4.25);
  presidente.rotation.y = Math.PI; // mira al hemiciclo
  const oPresidencia = { grupo: presidente, material: matPresidencia, info: { tipo: 'presidencia' } };
  presidente.traverse((m) => { if (m.isMesh) { m.userData.objeto = oPresidencia; pulsables.push(m); } });
  objetos.push(oPresidencia);
  escena.add(presidente);

  // Tribuna de oradores, delante de la mesa
  const tribuna = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, 0.7), matPupitre);
  tribuna.position.set(0, 0.575, -1.35);
  tribuna.castShadow = true;
  const atril = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.55), matGrada);
  atril.position.set(0, 1.18, -1.35);
  atril.rotation.x = 0.25;
  const oTribuna = { grupo: null, material: null, info: { tipo: 'tribuna' } };
  for (const m of [tribuna, atril]) { m.userData.objeto = oTribuna; pulsables.push(m); escena.add(m); }

  // Pared del fondo con el rótulo
  const pared = new THREE.Mesh(new THREE.BoxGeometry(14, 5.5, 0.4), new THREE.MeshStandardMaterial({ color: COLOR.pared, roughness: 0.9 }));
  pared.position.set(0, 2.75, -5.6);
  pared.receiveShadow = true;
  escena.add(pared);
  const cartel = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.4), new THREE.MeshStandardMaterial({ map: rotulo('CONGRESO DE ASTORIA', 9, 1.4), roughness: 0.9 }));
  cartel.position.set(0, 4.3, -5.39);
  escena.add(cartel);

  // ------------------------------------------------------------ cámara y controles
  const controles = new OrbitControls(camara, renderer.domElement);
  controles.enableDamping = true;
  controles.dampingFactor = 0.08;
  controles.enablePan = false;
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
    o.grupo.traverse((m) => { if (m.isMesh) m.material = mat; });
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
      renderer.domElement.style.cursor = o ? 'pointer' : '';
      pedirDibujo();
    }
    const r = contenedor.getBoundingClientRect();
    alPasar?.(o?.info ?? null, e.clientX - r.left, e.clientY - r.top);
  }

  // Un clic sin arrastrar elige; arrastrar solo gira
  let pulsado = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { pulsado = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!pulsado || Math.hypot(e.clientX - pulsado[0], e.clientY - pulsado[1]) > 5) return;
    const o = buscar(e);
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
  controles.addEventListener('change', pedirDibujo);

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

  function destruir() {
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
    deseleccionar() {
      const antes = elegido;
      elegido = null;
      pintarObjeto(antes);
      pedirDibujo();
    },
    total: numero,
  };
}
