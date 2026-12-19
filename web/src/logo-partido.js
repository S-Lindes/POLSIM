/**
 * Logos de los partidos: forma de fondo + símbolo + siglas, en dos colores.
 * Las listas tienen que coincidir con las que comprueba el servidor
 * (supabase/migrations/20261219120000_partidos.sql, función fundar_partido).
 */

/** Colores de la paleta: el primero de cada par es el código que se guarda. */
export const COLORES = [
  ['#C8102E', 'Rojo'], ['#7A1F2B', 'Granate'], ['#E8710A', 'Naranja'], ['#F2B705', 'Amarillo'],
  ['#2E8540', 'Verde'], ['#1B4D3E', 'Verde oscuro'], ['#0E8C8C', 'Turquesa'], ['#3BA3D8', 'Celeste'],
  ['#1F5AA6', 'Azul'], ['#13294B', 'Azul marino'], ['#6A2C91', 'Morado'], ['#C2185B', 'Magenta'],
  ['#6D4C41', 'Marrón'], ['#5F6368', 'Gris'], ['#1A1A1A', 'Negro'],
];
/** El símbolo puede ser también blanco. */
export const COLORES_SIMBOLO = [['#FFFFFF', 'Blanco'], ...COLORES];

export const FORMAS = [
  ['circulo', 'Círculo'], ['cuadrado', 'Cuadrado'], ['escudo', 'Escudo'], ['rombo', 'Rombo'], ['hexagono', 'Hexágono'],
];

export const SIMBOLOS = [
  ['ninguno', 'Ninguno'], ['estrella', 'Estrella'], ['sol', 'Sol'], ['rosa', 'Rosa'], ['paloma', 'Paloma'],
  ['gaviota', 'Gaviota'], ['arbol', 'Árbol'], ['llama', 'Llama'], ['espiga', 'Espiga'], ['rayo', 'Rayo'],
  ['corazon', 'Corazón'], ['engranaje', 'Engranaje'], ['balanza', 'Balanza'],
];

const NS = 'http://www.w3.org/2000/svg';
function nodo(tipo, attrs = {}, ...hijos) {
  const n = document.createElementNS(NS, tipo);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
}

const punto = (angulo, radio, cx = 50, cy = 50) => {
  const rad = (angulo * Math.PI) / 180;
  return [(cx + Math.cos(rad) * radio).toFixed(1), (cy + Math.sin(rad) * radio).toFixed(1)];
};

// ---------------------------------------------------------------- formas de fondo (caja 0..100)
const FONDOS = {
  circulo: () => nodo('circle', { cx: 50, cy: 50, r: 48 }),
  cuadrado: () => nodo('rect', { x: 3, y: 3, width: 94, height: 94, rx: 9 }),
  escudo: () => nodo('path', { d: 'M50 2 L95 13 V46 C95 72 76 89 50 98 C24 89 5 72 5 46 V13 Z' }),
  rombo: () => nodo('polygon', { points: '50,1 99,50 50,99 1,50' }),
  hexagono: () => nodo('polygon', { points: [-90, -30, 30, 90, 150, 210].map((a) => punto(a, 49).join(',')).join(' ') }),
};

// Cuánto cabe dentro de cada forma (escala del contenido) y desplazamiento vertical
const HUECO = {
  circulo: { escala: 1, dy: 0 },
  cuadrado: { escala: 1.08, dy: 0 },
  escudo: { escala: 0.96, dy: -3 },
  rombo: { escala: 0.78, dy: 0 },
  hexagono: { escala: 0.98, dy: 0 },
};

// ---------------------------------------------------------------- símbolos (caja 0..100, centro 50,50)
// c = color del símbolo; f = color del fondo (para los detalles "recortados")
const DIBUJOS = {
  estrella: (c) => nodo('polygon', {
    fill: c,
    points: Array.from({ length: 10 }, (_, k) => punto(-90 + k * 36, k % 2 ? 19 : 47).join(',')).join(' '),
  }),
  sol: (c) => nodo('g', { fill: c, stroke: c, 'stroke-width': 6, 'stroke-linecap': 'round' },
    nodo('circle', { cx: 50, cy: 50, r: 20, stroke: 'none' }),
    ...Array.from({ length: 12 }, (_, k) => {
      const [x1, y1] = punto(k * 30, 29);
      const [x2, y2] = punto(k * 30, 45);
      return nodo('line', { x1, y1, x2, y2 });
    }),
  ),
  rosa: (c, f) => nodo('g', {},
    nodo('path', { d: 'M50 60 C49 72 50 84 51 97', fill: 'none', stroke: c, 'stroke-width': 6, 'stroke-linecap': 'round' }),
    nodo('ellipse', { cx: 38, cy: 78, rx: 11, ry: 5.5, fill: c, transform: 'rotate(-32 38 78)' }),
    nodo('ellipse', { cx: 63, cy: 84, rx: 11, ry: 5.5, fill: c, transform: 'rotate(28 63 84)' }),
    nodo('path', { d: 'M50 64 C30 64 21 50 23 34 C24 22 32 12 40 10 C44 16 47 18 50 18 C53 18 56 16 60 10 C68 12 76 22 77 34 C79 50 70 64 50 64 Z', fill: c }),
    nodo('path', { d: 'M50 26 C40 27 37 44 50 46 C59 46 62 37 55 33 M33 32 C34 48 44 56 50 56 C58 56 66 48 67 32', fill: 'none', stroke: f, 'stroke-width': 3.5, 'stroke-linecap': 'round' }),
  ),
  paloma: (c) => nodo('path', {
    fill: c,
    d: 'M6 54 C18 46 30 45 40 49 C44 33 58 17 84 10 C76 23 72 34 71 44 C79 44 87 40 95 33 C92 50 80 62 62 66 L52 82 L47 66 C30 67 16 62 6 54 Z',
  }),
  gaviota: (c) => nodo('path', {
    d: 'M4 40 Q28 26 50 62 Q72 26 96 40',
    fill: 'none', stroke: c, 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  }),
  arbol: (c) => nodo('g', { fill: c },
    nodo('rect', { x: 44, y: 56, width: 12, height: 40, rx: 2 }),
    nodo('circle', { cx: 50, cy: 34, r: 28 }),
    nodo('circle', { cx: 28, cy: 50, r: 19 }),
    nodo('circle', { cx: 72, cy: 50, r: 19 }),
  ),
  llama: (c) => nodo('path', {
    fill: c,
    d: 'M50 3 C58 24 80 34 80 60 C80 81 66 96 50 96 C34 96 20 81 20 62 C20 47 29 38 36 30 C38 43 42 50 49 53 C44 37 43 21 50 3 Z',
  }),
  espiga: (c) => {
    const g = nodo('g', { fill: c },
      nodo('path', { d: 'M50 97 L50 18', stroke: c, 'stroke-width': 5, 'stroke-linecap': 'round' }),
      nodo('ellipse', { cx: 50, cy: 12, rx: 6.5, ry: 11 }));
    for (let i = 0; i < 5; i++) {
      const y = 30 + i * 12;
      g.append(nodo('ellipse', { cx: 40, cy: y, rx: 6.5, ry: 12, transform: `rotate(-38 40 ${y})` }));
      g.append(nodo('ellipse', { cx: 60, cy: y, rx: 6.5, ry: 12, transform: `rotate(38 60 ${y})` }));
    }
    return g;
  },
  rayo: (c) => nodo('polygon', { fill: c, points: '60,2 18,56 45,56 36,98 82,40 55,40 66,2' }),
  corazon: (c) => nodo('path', {
    fill: c,
    d: 'M50 90 C19 68 5 52 5 33 C5 18 16 8 30 8 C40 8 46 14 50 22 C54 14 60 8 70 8 C84 8 95 18 95 33 C95 52 81 68 50 90 Z',
  }),
  engranaje: (c) => {
    const dientes = 10;
    const pasos = [];
    for (let i = 0; i < dientes; i++) {
      const a = (360 / dientes) * i;
      pasos.push(punto(a - 13, 34), punto(a - 8, 46), punto(a + 8, 46), punto(a + 13, 34));
    }
    const exterior = `M${pasos.map((p) => p.join(' ')).join(' L')} Z`;
    const hueco = 'M50 36 A14 14 0 1 0 50 64 A14 14 0 1 0 50 36 Z';
    return nodo('path', { fill: c, 'fill-rule': 'evenodd', d: `${exterior} ${hueco}` });
  },
  balanza: (c) => nodo('g', { fill: c, stroke: c, 'stroke-linecap': 'round' },
    nodo('rect', { x: 47, y: 12, width: 6, height: 74, stroke: 'none' }),
    nodo('rect', { x: 30, y: 86, width: 40, height: 8, rx: 2, stroke: 'none' }),
    nodo('rect', { x: 12, y: 24, width: 76, height: 6, rx: 3, stroke: 'none' }),
    nodo('circle', { cx: 50, cy: 12, r: 6, stroke: 'none' }),
    nodo('path', { d: 'M20 30 L9 60 M20 30 L31 60 M80 30 L69 60 M80 30 L91 60', fill: 'none', 'stroke-width': 2.5 }),
    nodo('path', { d: 'M6 60 H34 A14 12 0 0 1 6 60 Z M66 60 H94 A14 12 0 0 1 66 60 Z', stroke: 'none' }),
  ),
};

/**
 * Dibuja el logo de un partido.
 * @param {{color: string, logo: {forma, simbolo, secundario, siglas}, siglas: string}} partido
 */
export function logoPartido({ color, logo, siglas }, { clase = 'logo-partido', titulo } = {}) {
  const hueco = HUECO[logo.forma] ?? HUECO.circulo;
  const conSimbolo = logo.simbolo && logo.simbolo !== 'ninguno' && DIBUJOS[logo.simbolo];
  const texto = logo.siglas ? (siglas || '').toUpperCase() : '';

  const svg = nodo('svg', { viewBox: '0 0 100 100', class: clase, role: 'img', 'aria-label': titulo ?? `Logo de ${siglas || 'un partido'}` });
  svg.append(nodo('g', { fill: color }, (FONDOS[logo.forma] ?? FONDOS.circulo)()));

  const contenido = nodo('g', { transform: `translate(50 ${50 + hueco.dy}) scale(${hueco.escala}) translate(-50 -50)` });
  if (conSimbolo) {
    // Con siglas, el símbolo sube y se hace más pequeño para dejarles sitio debajo.
    const [escala, cy] = texto ? [0.42, 38] : [0.58, 50];
    contenido.append(nodo('g', { transform: `translate(50 ${cy}) scale(${escala}) translate(-50 -50)` },
      DIBUJOS[logo.simbolo](logo.secundario, color)));
  }
  if (texto) {
    // El tamaño de las siglas se ajusta a su longitud para que quepan.
    const tam = conSimbolo ? Math.min(19, 92 / (texto.length * 0.72)) : Math.min(40, 120 / (texto.length * 0.72));
    contenido.append(nodo('text', {
      x: 50, y: conSimbolo ? 79 : 50, fill: logo.secundario,
      'font-family': 'Helvetica Neue, Helvetica, Arial, sans-serif', 'font-weight': 700,
      'font-size': tam.toFixed(1), 'text-anchor': 'middle', 'dominant-baseline': 'central',
      'letter-spacing': '0.5',
    }, texto));
  }
  svg.append(contenido);
  return svg;
}
