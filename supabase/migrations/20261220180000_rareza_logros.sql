-- =====================================================================
-- Rareza de los logros (docs/DISENO.md §6.4)
--
-- Cada logro muestra qué porcentaje de los personajes lo tiene y, según
-- ese porcentaje, su rareza:
--   Común        50 % o más
--   Poco común   del 20 % al 50 %
--   Raro         del 5 % al 20 %
--   Épico        del 1 % al 5 %
--   Legendario   menos del 1 %
--
-- Se calcula en el momento, no se guarda. Al borrar una cuenta se borra
-- su personaje y con él sus logros (on delete cascade), así que deja de
-- contar tanto arriba como abajo del porcentaje.
-- =====================================================================

drop function public.mis_logros();

create function public.mis_logros()
returns table (
  codigo text, nombre text, descripcion text, influencia integer, conseguido_en timestamptz,
  porcentaje numeric, rareza text
)
language sql
stable
security definer
set search_path = ''
as $$
  with total as (
    select count(*)::numeric as personajes from public.personajes
  ), cuenta as (
    select lp.logro, count(*)::numeric as tienen
      from public.logros_personaje lp
     group by lp.logro
  ), logros as (
    select l.*,
           case when t.personajes = 0 then 0
                else round(100 * coalesce(c.tienen, 0) / t.personajes, 1) end as porcentaje
      from public.logros l
     cross join total t
      left join cuenta c on c.logro = l.codigo
  )
  select l.codigo, l.nombre, l.descripcion, l.influencia, lp.conseguido_en, l.porcentaje,
         case when l.porcentaje >= 50 then 'comun'
              when l.porcentaje >= 20 then 'poco_comun'
              when l.porcentaje >= 5  then 'raro'
              when l.porcentaje >= 1  then 'epico'
              else 'legendario' end
    from public.personajes yo
   cross join logros l
    left join public.logros_personaje lp on lp.personaje_id = yo.id and lp.logro = l.codigo
   where yo.user_id = auth.uid()
   order by l.orden;
$$;

comment on function public.mis_logros() is 'Catálogo de logros con la fecha en que el jugador consiguió cada uno (o nula), el porcentaje de personajes que lo tienen y su rareza.';

revoke execute on function public.mis_logros() from public, anon;
grant execute on function public.mis_logros() to authenticated;
