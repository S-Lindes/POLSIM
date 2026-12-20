-- =====================================================================
-- Afinidad para los avales, más estricta (docs/DISENO.md §7.3)
--
-- Con 150 puntos de margen, un partido de centro salía muy popular en
-- todas partes. Ahora la afinidad llega a 0 a 100 puntos de distancia:
-- un partido de centro sigue rindiendo bien en casi todas, y uno
-- extremo rinde mucho donde encaja y la mitad donde no.
-- =====================================================================

create or replace function public.factor_popularidad(p_partido bigint, p_circunscripcion smallint)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select round((0.5 + 1.5 * greatest(0, 1 - sqrt(
           power(p.eje_economico - c.eje_economico, 2) +
           power(p.eje_politico  - c.eje_politico, 2) +
           power(p.eje_social    - c.eje_social, 2)) / 100.0))::numeric, 2)
    from public.partidos p, public.circunscripciones c
   where p.id = p_partido and c.id = p_circunscripcion;
$$;

revoke execute on function public.factor_popularidad(bigint, smallint) from public, anon, authenticated;
