-- =====================================================================
-- Dejar el partido (docs/DISENO.md §6.2)
--
--   · Un afiliado puede irse cuando quiera.
--   · Si se va el líder, el liderazgo pasa al afiliado más antiguo.
--   · Si no queda nadie, el partido se disuelve (se borra con su programa
--     y sus solicitudes).
--   · Lo mismo pasa si el líder borra su personaje o su cuenta.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Uso interno: da el liderazgo al afiliado más antiguo o disuelve el partido.
-- Devuelve el nombre del nuevo líder, o null si el partido se ha disuelto.
-- ---------------------------------------------------------------------
create function public.relevar_lider(p_partido bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nuevo  public.personajes;
begin
  select * into v_nuevo
    from public.personajes
   where partido_id = p_partido
   order by afiliado_en nulls last, creado_en
   limit 1;

  if found then
    update public.partidos set lider_id = v_nuevo.id where id = p_partido;
    return v_nuevo.nombre || ' ' || v_nuevo.apellidos;
  end if;

  delete from public.partidos where id = p_partido;
  return null;
end;
$$;

revoke execute on function public.relevar_lider(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Dejar el partido. Devuelve 'salido', 'relevo' o 'disuelto'.
-- ---------------------------------------------------------------------
create function public.dejar_partido()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_personaje  public.personajes;
  v_partido    public.partidos;
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  select * into v_personaje from public.personajes where user_id = auth.uid() for update;
  if not found or v_personaje.partido_id is null then
    raise exception 'No perteneces a ningún partido.';
  end if;

  select * into v_partido from public.partidos where id = v_personaje.partido_id for update;

  update public.personajes set partido_id = null, afiliado_en = null where id = v_personaje.id;

  if v_partido.lider_id is distinct from v_personaje.id then
    return 'salido';
  end if;

  update public.partidos set lider_id = null where id = v_partido.id;
  if public.relevar_lider(v_partido.id) is null then
    return 'disuelto';
  end if;
  return 'relevo';
end;
$$;

comment on function public.dejar_partido() is 'El jugador deja su partido; si era el líder, hay relevo o el partido se disuelve.';

revoke execute on function public.dejar_partido() from public, anon;
grant execute on function public.dejar_partido() to authenticated;

-- ---------------------------------------------------------------------
-- Si el líder borra su personaje (o su cuenta), lider_id queda a null por
-- la clave externa: después del borrado se busca un nuevo líder.
-- ---------------------------------------------------------------------
create function public.relevo_al_borrar_personaje()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.partido_id is not null
     and exists (select 1 from public.partidos where id = old.partido_id and lider_id is null) then
    perform public.relevar_lider(old.partido_id);
  end if;
  return null;
end;
$$;

revoke execute on function public.relevo_al_borrar_personaje() from public, anon, authenticated;

create trigger personajes_relevo_lider
  after delete on public.personajes
  for each row execute function public.relevo_al_borrar_personaje();
