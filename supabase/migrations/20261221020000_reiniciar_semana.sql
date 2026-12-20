-- =====================================================================
-- Reiniciar la semana (herramienta de administración, para pruebas)
--
-- Vuelve el reloj al lunes de la semana actual y deshace lo que ha
-- pasado en ella con los avales:
--   · devuelve a la caja de cada partido lo gastado esta semana en stands
--     y en la página web (y quita la web si se montó esta semana);
--   · borra los stands montados y los avales recogidos esta semana;
--   · resta la popularidad que dieron los stands esta semana.
-- No toca partidos, afiliados, logros ni nada más. El cambio automático
-- de medianoche sigue funcionando igual.
-- =====================================================================

create function public.reiniciar_semana_interna(p_por uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia    integer;
  v_lunes  integer;
  d        integer;
begin
  select dia into v_dia from public.reloj where unico for update;
  v_lunes := (v_dia - 1) / 7 * 7 + 1;

  -- Popularidad que dieron los stands en cada cambio de día de esta semana
  for d in v_lunes .. v_dia - 1 loop
    update public.popularidad p
       set popularidad = greatest(0, p.popularidad - s.stands * public.popularidad_por_stand())
      from public.stands_puestos(d) s
     where p.partido_id = s.partido_id and p.circunscripcion_id = s.circunscripcion_id;
  end loop;

  -- Devolver el dinero de los stands
  update public.partidos pa
     set fondo = pa.fondo + g.gastado
    from (select partido_id, sum(coste) as gastado
            from public.recogida_avales where dia >= v_lunes
           group by partido_id) g
   where pa.id = g.partido_id;

  -- Devolver la página web montada esta semana
  update public.partidos
     set fondo = fondo + public.coste_pagina_web(),
         web_avales_desde = null
   where web_avales_desde >= v_lunes;

  delete from public.avales_stands where dia >= v_lunes;
  delete from public.avales_web where dia >= v_lunes;
  delete from public.recogida_avales where dia >= v_lunes;

  -- Reloj al lunes
  update public.reloj set dia = v_lunes, dia_empezado_en = now() where unico;
  delete from public.historial_dias where dia > v_lunes;
  update public.historial_dias set empezado_en = now(), forzado_por = coalesce(p_por, forzado_por) where dia = v_lunes;

  return v_lunes;
end;
$$;

revoke execute on function public.reiniciar_semana_interna(uuid) from public, anon, authenticated;

-- Botón de administración
create function public.reiniciar_semana()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede reiniciar la semana.';
  end if;
  return public.reiniciar_semana_interna(auth.uid());
end;
$$;

comment on function public.reiniciar_semana() is 'Solo administradores: vuelve al lunes de la semana actual y deshace los avales de la semana.';

revoke execute on function public.reiniciar_semana() from public, anon;
grant execute on function public.reiniciar_semana() to authenticated;

-- Reiniciar ahora la semana 1 (para probar los avales desde el lunes)
select public.reiniciar_semana_interna(null);
