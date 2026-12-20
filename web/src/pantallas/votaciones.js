import { supabase } from '../supabase.js';
import { el, num, mostrarError } from '../util.js';
import { sonido } from '../sonido.js';

// Los tres sentidos del voto, en el orden en que se muestran
const SENTIDOS = [
  { clave: 'si', boton: 'A favor', barra: 'Sí' },
  { clave: 'no', boton: 'En contra', barra: 'No' },
  { clave: 'abstencion', boton: 'Abstención', barra: 'Abstención' },
];
const TEXTO_VOTO = { si: 'A favor', no: 'En contra', abstencion: 'Abstención' };

/** «Cierra en 3 h 20 min», «Cierra en 2 días»… */
function cierre(fecha) {
  const min = Math.max(0, Math.round((new Date(fecha) - Date.now()) / 60000));
  if (min < 1) return 'Cierra en menos de un minuto';
  if (min < 60) return `Cierra en ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Cierra en ${h} h${min % 60 ? ` ${min % 60} min` : ''}`;
  const d = Math.round(h / 24);
  return `Cierra en ${d} ${d === 1 ? 'día' : 'días'}`;
}

/**
 * Tarjeta «Lo que se vota» (docs/DISENO.md §7.2): las votaciones abiertas del Congreso con su
 * recuento. Los diputados ven además los botones para votar; el servidor comprueba que lo son.
 */
export async function tarjetaVotaciones() {
  const tarjeta = el('section', { class: 'tarjeta votaciones' });

  async function cargar() {
    const { data, error } = await supabase.rpc('votaciones_en_curso');
    if (error) throw error;
    pintar(data ?? []);
  }

  function pintar(lista) {
    const diputado = lista.some((v) => v.puedo_votar);
    tarjeta.replaceChildren(...[
      el('h3', { class: 'subtitulo' }, 'Lo que se vota'),
      lista.length
        ? el('ol', { class: 'votaciones-lista' }, lista.map(votacion))
        : el('p', { class: 'nota' }, 'Ahora mismo no se vota nada en el Congreso.'),
      lista.length > 0 && !diputado && el('p', { class: 'nota votaciones-pie' }, 'Solo los diputados pueden votar. Tú puedes seguir cómo va cada votación.'),
    ].filter(Boolean));
  }

  function votacion(v) {
    const emitidos = v.si + v.no + v.abstencion;
    const aviso = el('p', { class: 'error', role: 'alert', hidden: true });

    const barras = el('ul', { class: 'votacion-recuento', 'aria-label': 'Cómo va la votación' },
      SENTIDOS.map(({ clave, barra }) => {
        const n = v[clave];
        const pct = emitidos ? Math.round((n / emitidos) * 100) : 0;
        return el('li', { class: `voto-${clave}` },
          el('span', { class: 'votacion-sentido' }, barra),
          el('span', { class: 'votacion-barra', 'aria-hidden': 'true' }, el('span', { style: `width:${pct}%` })),
          el('span', { class: 'votacion-cifra' }, `${pct} %`, el('small', {}, ` · ${num(n)}`)));
      }));

    // Botones (solo diputados que aún no han votado). Votar no se puede deshacer: hay que
    // pulsar dos veces el mismo botón.
    let zonaVoto = null;
    if (v.mi_voto) {
      zonaVoto = el('p', { class: `votacion-mi-voto voto-${v.mi_voto}` }, 'Tu voto: ', el('strong', {}, TEXTO_VOTO[v.mi_voto]));
    } else if (v.puedo_votar) {
      let armado = null;
      let temporizador = null;
      const botones = SENTIDOS.map(({ clave, boton }) => el('button', {
        type: 'button', class: `boton-voto voto-${clave}`,
        onclick: async (e) => {
          const b = e.currentTarget;
          mostrarError(aviso, '');
          if (armado !== clave) {
            desarmar();
            armado = clave;
            b.classList.add('confirmando');
            b.textContent = 'Pulsa otra vez';
            temporizador = setTimeout(desarmar, 4000);
            return;
          }
          desarmar();
          for (const x of botones) x.disabled = true;
          const { error } = await supabase.rpc('votar', { p_votacion: v.id, p_sentido: clave });
          if (error) {
            for (const x of botones) x.disabled = false;
            return mostrarError(aviso, error.message);
          }
          sonido.exito();
          await cargar();
        },
      }, boton));
      function desarmar() {
        clearTimeout(temporizador);
        armado = null;
        botones.forEach((b, i) => { b.classList.remove('confirmando'); b.textContent = SENTIDOS[i].boton; });
      }
      zonaVoto = el('div', { class: 'votacion-votar' },
        el('div', { class: 'votacion-botones', role: 'group', 'aria-label': 'Tu voto' }, botones),
        el('p', { class: 'nota' }, 'Tu voto no se puede cambiar después.'));
    }

    return el('li', { class: 'votacion' },
      el('h4', { class: 'votacion-titulo' }, v.titulo),
      v.descripcion && el('p', { class: 'votacion-descripcion' }, v.descripcion),
      el('p', { class: 'votacion-meta' },
        el('span', {}, cierre(v.cierra_en)),
        el('span', {}, `${num(emitidos)} ${emitidos === 1 ? 'voto' : 'votos'}`)),
      barras,
      zonaVoto,
      aviso);
  }

  await cargar();
  return tarjeta;
}
