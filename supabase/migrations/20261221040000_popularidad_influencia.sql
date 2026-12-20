-- =====================================================================
-- La influencia de los afiliados sube la popularidad (docs/DISENO.md §7.4)
--
-- Cada noche, al cambiar de día, se suma la influencia de todos los
-- afiliados de cada partido. Cada punto de influencia suma 0,02 puntos
-- de popularidad al partido en TODAS las circunscripciones de su país.
-- Pasa todos los días, no solo en semana electoral.
-- =====================================================================

create function public.popularidad_por_influencia() returns numeric language sql immutable set search_path = '' as $$ select 0.02 $$;
comment on function public.popularidad_por_influencia() is 'Puntos de popularidad que suma cada punto de influencia de los afiliados, cada día, en cada circunscripción.';

-- Influencia total de los afiliados de cada partido
create function public.influencia_partido(p_partido bigint)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(pe.influencia), 0)::integer from public.personajes pe where pe.partido_id = p_partido;
$$;

revoke execute on function public.influencia_partido(bigint) from public, anon, authenticated;

-- Subida diaria en todas las circunscripciones
create function public.popularidad_por_afiliados()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.popularidad (partido_id, circunscripcion_id, popularidad)
  select pa.id, c.id, least(100, i.total * public.popularidad_por_influencia())
    from public.partidos pa
   cross join lateral (select public.influencia_partido(pa.id) as total) i
    join public.circunscripciones c on c.pais_id = pa.pais_id
   where i.total > 0
  on conflict (partido_id, circunscripcion_id) do update
     set popularidad = least(100, public.popularidad.popularidad + excluded.popularidad);
$$;

revoke execute on function public.popularidad_por_afiliados() from public, anon, authenticated;

create or replace function public.avanzar_dia(p_forzado_por uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia integer;
begin
  select dia into v_dia from public.reloj where unico for update;

  -- Resolver el turno que termina: primero los avales (con la popularidad
  -- que había), luego lo que los stands y los afiliados han dado a conocer
  -- el partido
  perform public.contar_avales(v_dia);
  perform public.popularidad_por_stands(v_dia);
  perform public.popularidad_por_afiliados();

  update public.reloj
     set dia = dia + 1, dia_empezado_en = now()
   where unico
   returning dia into v_dia;

  insert into public.historial_dias (dia, forzado_por) values (v_dia, p_forzado_por);
  return v_dia;
end;
$$;

revoke execute on function public.avanzar_dia(uuid) from public, anon, authenticated;

-- Para la tarjeta del partido
create function public.influencia_mi_partido()
returns table (influencia integer, popularidad_al_dia numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select public.influencia_partido(pe.partido_id),
         public.influencia_partido(pe.partido_id) * public.popularidad_por_influencia()
    from public.personajes pe
   where pe.user_id = auth.uid() and pe.partido_id is not null;
$$;

comment on function public.influencia_mi_partido() is 'Influencia total de los afiliados del partido del jugador y cuánta popularidad suma al día en cada circunscripción.';

revoke execute on function public.influencia_mi_partido() from public, anon;
grant execute on function public.influencia_mi_partido() to authenticated;
