-- =====================================================================
-- Página web de avales, más lenta (docs/DISENO.md §7.3)
--
-- Con el 2 % diario, la web recogía en total tanto como un stand al día.
-- Ahora recoge el 1 % de los avales necesarios de cada circunscripción
-- al día (por la popularidad): en Alcácer, unos 50 al día; en Monreal,
-- menos de 10.
-- =====================================================================

create or replace function public.avales_de_web(p_necesarios integer, p_factor numeric)
returns integer
language sql
immutable
set search_path = ''
as $$
  select round(p_necesarios * 0.01 * p_factor)::integer;
$$;

revoke execute on function public.avales_de_web(integer, numeric) from public, anon, authenticated;
