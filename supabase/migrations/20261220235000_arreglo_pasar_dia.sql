-- =====================================================================
-- Arreglo: pasar de día desde el botón de administración
--
-- Supabase no deja hacer un UPDATE sin WHERE en las peticiones que
-- llegan desde la web («UPDATE requires a WHERE clause»). El reloj solo
-- tiene una fila, así que no hacía falta, pero hay que decirlo: «where
-- unico». (El cambio automático de medianoche no pasaba por la web y sí
-- funcionaba; se arregla igual por si acaso.)
-- =====================================================================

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

  -- Resolver el turno que termina
  perform public.contar_avales(v_dia);

  update public.reloj
     set dia = dia + 1, dia_empezado_en = now()
   where unico
   returning dia into v_dia;

  insert into public.historial_dias (dia, forzado_por) values (v_dia, p_forzado_por);
  return v_dia;
end;
$$;

revoke execute on function public.avanzar_dia(uuid) from public, anon, authenticated;

create or replace function public.cambio_de_dia_automatico()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fecha date;
begin
  select fecha_madrid into v_fecha from public.reloj where unico for update;
  if v_fecha < (now() at time zone 'Europe/Madrid')::date then
    -- Un día cada vez: si el servidor estuvo parado, se pone al día minuto a minuto
    update public.reloj set fecha_madrid = v_fecha + 1 where unico;
    perform public.avanzar_dia(null);
  end if;
end;
$$;

revoke execute on function public.cambio_de_dia_automatico() from public, anon, authenticated;
