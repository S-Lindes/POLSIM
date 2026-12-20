/**
 * Preferencias de pantalla (se recuerdan en este navegador):
 * - animaciones: 'completas' o 'reducidas'
 * - texto: 'pequeno', 'normal' o 'grande'
 * - sombras: 'si' o 'no' (en los modelos 3D, como el Congreso)
 * - avisosChat: 'si' o 'no' (notificaciones del chat del partido)
 * Animaciones y texto se aplican como atributos de <html>, y el CSS hace el resto.
 * Al cambiar cualquiera se lanza el evento «polsim:preferencia» en window.
 */
const CLAVES = {
  animaciones: 'polsim.animaciones', texto: 'polsim.texto',
  sombras: 'polsim.sombras', avisosChat: 'polsim.avisos-chat',
};
const VALORES = { // el primero de cada lista es el valor por defecto
  animaciones: ['completas', 'reducidas'],
  texto: ['normal', 'pequeno', 'grande'],
  sombras: ['si', 'no'],
  avisosChat: ['si', 'no'],
};

function leer(clave) {
  try {
    const v = localStorage.getItem(CLAVES[clave]);
    return VALORES[clave].includes(v) ? v : VALORES[clave][0];
  } catch { return VALORES[clave][0]; }
}

export const preferencias = Object.fromEntries(Object.keys(CLAVES).map((clave) => [clave, leer(clave)]));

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
  window.dispatchEvent(new CustomEvent('polsim:preferencia', { detail: { clave, valor } }));
}

/** ¿El sistema del jugador ya pide menos movimiento? */
export const sistemaReduceMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

aplicar();
