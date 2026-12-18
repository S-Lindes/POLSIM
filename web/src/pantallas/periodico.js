import { supabase } from '../supabase.js';
import { el, num } from '../util.js';

/** Periódico de bienvenida: la portada de las primeras elecciones libres. */
export async function pantallaPeriodico(alTerminar) {
  const { data: circ, error } = await supabase
    .from('circunscripciones')
    .select('nombre, poblacion, electores, escanos, avales')
    .order('poblacion', { ascending: false });
  if (error) throw error;

  const totalEsc = circ.reduce((a, c) => a + c.escanos, 0);
  const totalElec = circ.reduce((a, c) => a + c.electores, 0);

  const tabla = el('table', { class: 'tabla' },
    el('thead', {}, el('tr', {},
      el('th', {}, 'Circunscripción'), el('th', {}, 'Electores'), el('th', {}, 'Escaños'))),
    el('tbody', {}, circ.map((c) => el('tr', {},
      el('td', {}, c.nombre), el('td', {}, num(c.electores)), el('td', {}, c.escanos)))),
    el('tfoot', {}, el('tr', {},
      el('td', {}, 'Total'), el('td', {}, num(totalElec)), el('td', {}, totalEsc))),
  );

  return el('article', { class: 'periodico periodico-giro', 'data-entrada': 'propia' },
    el('header', { class: 'periodico-cabecera' },
      el('p', { class: 'periodico-fecha' }, 'Alcácer · Año I de la Transición · Edición especial'),
      el('p', { class: 'periodico-nombre' }, 'La Gaceta de Astoria'),
    ),
    el('h1', { class: 'periodico-titular' }, 'Astoria votará en libertad por primera vez'),
    el('p', { class: 'periodico-entradilla' },
      'El Directorio convoca elecciones a Cortes Constituyentes para el próximo domingo. ',
      `Se elegirán ${totalEsc} diputados en seis circunscripciones, que tendrán el encargo de redactar la primera Constitución democrática del país.`),
    el('div', { class: 'periodico-columnas' },
      el('div', {},
        el('h3', {}, 'El fin de una era'),
        el('p', {}, 'La muerte del general puso fin a décadas de régimen militar. Contra todos los pronósticos, el Directorio que gobernaba en su nombre ha aceptado desmontar el sistema sin un solo disparo y se limitará a mantener el país en marcha hasta que las urnas hablen.'),
        el('p', {}, '«No tomaremos ninguna decisión política», aseguró ayer su portavoz desde Alcácer. «Nuestra única tarea es entregar Astoria a quien sus ciudadanos elijan».'),
        el('h3', {}, 'Cinco días para reunir avales'),
        el('p', {}, 'Los partidos que quieran concurrir deberán contar con al menos cinco afiliados e inscribirse ante la Junta Electoral antes del viernes a medianoche, presentando avales de al menos el 1 % de los electores de cada circunscripción en la que se presenten.'),
        el('p', {}, 'Los nuevos partidos tendrán que financiarse por su cuenta: no habrá subvenciones públicas hasta que existan diputados electos.'),
      ),
      el('div', {},
        el('h3', {}, 'Así se reparten los escaños'),
        tabla,
        el('p', { class: 'nota' }, 'Reparto proporcional por el método Sainte-Laguë en cada circunscripción.'),
        el('h3', {}, 'Calendario electoral'),
        el('ul', {},
          el('li', {}, el('strong', {}, 'Lunes a viernes: '), 'precampaña y recogida de avales.'),
          el('li', {}, el('strong', {}, 'Jueves: '), 'primarias en los partidos.'),
          el('li', {}, el('strong', {}, 'Viernes: '), 'inscripción en la Junta Electoral.'),
          el('li', {}, el('strong', {}, 'Fin de semana: '), 'campaña electoral.'),
          el('li', {}, el('strong', {}, 'Domingo: '), 'votación de 8:00 a 19:00; escrutinio a las 21:00.'),
        ),
      ),
    ),
    el('footer', { class: 'periodico-pie' },
      el('p', {}, 'Las calles de Astoria ya hierven de reuniones, tertulias y nuevos partidos. ¿Cuál será tu papel?'),
      el('button', { class: 'boton', onclick: alTerminar }, 'Entrar en Astoria'),
    ),
  );
}
