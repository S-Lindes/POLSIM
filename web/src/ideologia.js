import { el, segunGenero } from './util.js';

/**
 * Los tres ejes ideológicos (docs/DISENO.md §4).
 * Internamente cada eje va de −100 a +100; aquí se decide cómo se muestra cada lado.
 */
export const EJES = [
  { clave: 'economico', nombre: 'Económico', negativo: ['Intervencionista', 'Intervencionista'], positivo: ['Liberal', 'Liberal'] },
  { clave: 'politico', nombre: 'Político', negativo: ['Autoritario', 'Autoritaria'], positivo: ['Libertario', 'Libertaria'] },
  { clave: 'social', nombre: 'Social', negativo: ['Progresista', 'Progresista'], positivo: ['Conservador', 'Conservadora'] },
];

/** −45 en el eje político → "Autoritario · 45"; 0 → "Centro". */
export function etiquetaEje(eje, valor, genero) {
  if (!valor) return 'Centro';
  const [m, f] = valor < 0 ? eje.negativo : eje.positivo;
  return `${segunGenero(genero, m, f)} · ${Math.abs(valor)}`;
}

/** Tres barras con la posición del personaje en cada eje. */
export function barrasIdeologia(personaje) {
  return el('div', { class: 'ideologia' },
    EJES.map((eje) => {
      const valor = personaje[`eje_${eje.clave}`] ?? 0;
      const [m, f] = [eje.negativo, eje.positivo].map((l) => segunGenero(personaje.genero, ...l));
      return el('div', { class: 'eje' },
        el('div', { class: 'eje-cabecera' },
          el('span', { class: 'eje-nombre' }, eje.nombre),
          el('strong', {}, etiquetaEje(eje, valor, personaje.genero)),
        ),
        el('div', {
          class: 'eje-barra',
          role: 'img',
          'aria-label': `Eje ${eje.nombre.toLowerCase()}: ${etiquetaEje(eje, valor, personaje.genero)}`,
        },
          el('span', { class: 'eje-centro' }),
          el('span', { class: 'eje-marca', style: `left: ${(valor + 100) / 2}%` }),
        ),
        el('div', { class: 'eje-extremos' }, el('span', {}, m), el('span', {}, f)),
      );
    }),
  );
}
