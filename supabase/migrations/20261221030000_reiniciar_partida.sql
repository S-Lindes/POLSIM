-- =====================================================================
-- Reiniciar la partida (herramienta de administración, para pruebas)
--
-- Sustituye a «reiniciar la semana». Deja el juego como al principio y
-- solo conserva las cuentas y los personajes:
--   · borra todos los partidos y lo suyo (programas, afiliaciones,
--     solicitudes, aportaciones, chat, stands, avales, popularidad);
--   · vacía el Congreso (escaños) y borra votaciones y votos;
--   · borra los logros conseguidos;
--   · devuelve a cada personaje la influencia y el patrimonio con los que
--     empezó (los de su ocupación), sin partido;
--   · pone el reloj en el día 1 (lunes del año I).
-- Se conservan el nombre, la ocupación, la ciudad, la edad y el test
-- ideológico de cada personaje.
--
-- Nota: Supabase no deja UPDATE/DELETE sin WHERE desde la web, así que
-- cada orden lleva uno aunque afecte a todas las filas.
-- =====================================================================

drop function public.reiniciar_semana();
drop function public.reiniciar_semana_interna(uuid);

create function public.reiniciar_partida()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede reiniciar la partida.';
  end if;

  -- Congreso vacío, sin votaciones
  update public.escanos set partido_id = null, personaje_id = null, preside = false where numero >= 1;
  delete from public.votos where votacion_id is not null;
  delete from public.votaciones where id is not null;

  -- Sin partidos (se borra en cascada todo lo que cuelga de ellos)
  update public.personajes set partido_id = null, afiliado_en = null where partido_id is not null;
  delete from public.partidos where id is not null;

  -- Sin logros
  delete from public.logros_personaje where personaje_id is not null;

  -- Personajes como recién creados
  update public.personajes pe
     set influencia      = o.influencia_inicial,
         patrimonio      = o.patrimonio_inicial,
         chat_leido_en   = now(),
         logros_leido_en = now()
    from public.ocupaciones o
   where o.codigo = pe.ocupacion;

  -- Reloj en el día 1
  delete from public.historial_dias where dia >= 1;
  update public.reloj
     set dia = 1,
         dia_empezado_en = now(),
         fecha_madrid = (now() at time zone 'Europe/Madrid')::date
   where unico;
  insert into public.historial_dias (dia, forzado_por) values (1, auth.uid());
end;
$$;

comment on function public.reiniciar_partida() is 'Solo administradores: deja el juego como al principio, conservando solo cuentas y personajes.';

revoke execute on function public.reiniciar_partida() from public, anon;
grant execute on function public.reiniciar_partida() to authenticated;
