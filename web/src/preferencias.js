/**
 * Preferencias de pantalla (se recuerdan en este navegador):
 * - animaciones: 'completas' o 'reducidas'
 * - texto: 'pequeno', 'normal' o 'grande'
 * Se aplican como atributos de <html>, y el CSS hace el resto.
 */
const CLAVES = { animaciones: 'polsim.animaciones', texto: 'polsim.texto' };
const VALORES = {
  animaciones: ['completas', 'reducidas'],
  texto: ['normal', 'pequeno', 'grande'], // el primero es el valor por defecto
};

function leer(clave) {
  try {
    const v = localStorage.getItem(CLAVES[clave]);
    return VALORES[clave].includes(v) ? v : VALORES[clave][0];
  } catch { return VALORES[clave][0]; }
}

export const preferencias = {
  animaciones: leer('animaciones'),
  texto: leer('texto'),
};

function aplicar() {
  document.documentElement.dataset.animaciones = preferencias.animaciones;
  document.documentElement.dataset.texto = preferencias.texto;
}

/** Cambia una preferencia de pantalla, la aplica y la recuerda. */
export function cambiarPreferencia(clave, valor) {
  if (!VALORES[clave]?.includes(valor)) return;
  preferencias[clave] = valor;
  try { localStorage.setItem(CLAVES[clave], valor); } catch { /* modo privado */ }
  aplicar();
}

/** ¿El sistema del jugador ya pide menos movimiento? */
export const sistemaReduceMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

aplicar();
