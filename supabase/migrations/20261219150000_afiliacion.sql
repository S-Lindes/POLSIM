-- =====================================================================
-- Afiliarse a un partido (docs/DISENO.md §6.2)
--
--   · Partido abierto: el jugador entra directamente.
--   · Organización privada: el jugador envía una solicitud y el líder la
--     acepta o la rechaza. Solo se puede tener una solicitud pendiente.
--   · Al entrar en un partido (o fundar uno) se borra cualquier solicitud
--     pendiente del jugador.
-- =====================================================================

create table public.solicitudes_afiliacion (
  id            bigint generated always as identity primary key,
  partido_id    bigint not null references public.partidos (id) on delete cascade,
  personaje_id  uuid   not null unique references public.personajes (id) on delete cascade,
  creada_en     timestamptz not null default now()
);
comment on table public.solicitudes_afiliacion is 'Solicitudes pendientes para entrar en organizaciones privadas (una por jugador).';

-- Nadie lee ni escribe directamente: todo pasa por las funciones de abajo.
alter table public.solicitudes_afiliacion enable row level security;
revoke all on public.solicitudes_afiliacion from anon, authenticated;

-- Al entrar en un partido se borran las solicitudes pendientes del jugador
create function public.borrar_solicitudes_al_afiliarse()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.partido_id is not null and new.partido_id is distinct from old.partido_id then
    delete from public.solicitudes_afiliacion where personaje_id = new.id;
  end if;
  return new;
end;
$$;

create trigger personajes_borrar_solicitudes
  after update of partido_id on public.personajes
  for each row execute function public.borrar_solicitudes_al_afiliarse();

revoke execute on function public.borrar_solicitudes_al_afiliarse() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Lista de partidos del país del jugador, con sus afiliados y su líder
-- ---------------------------------------------------------------------
create function public.lista_partidos()
returns table (
  id bigint, nombre text, siglas text, color text, logo jsonb, sede text, abierto boolean,
  eje_economico smallint, eje_politico smallint, eje_social smallint,
  afiliados bigint, lider text, creado_en timestamptz, mi_solicitud boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select pa.id, pa.nombre, pa.siglas, pa.color, pa.logo, ci.nombre as sede, pa.abierto,
         pa.eje_economico, pa.eje_politico, pa.eje_social,
         (select count(*) from public.personajes m where m.partido_id = pa.id) as afiliados,
         (select l.nombre || ' ' || l.apellidos from public.personajes l where l.id = pa.lider_id) as lider,
         pa.creado_en,
         exists (select 1
                   from public.solicitudes_afiliacion s
                   join public.personajes yo on yo.id = s.personaje_id
                  where s.partido_id = pa.id and yo.user_id = auth.uid()) as mi_solicitud
    from public.partidos pa
    join public.ciudades ci on ci.id = pa.sede_ciudad_id
   where pa.pais_id = (select p.pais_id from public.personajes p where p.user_id = auth.uid())
   order by afiliados desc, pa.creado_en;
$$;

comment on function public.lista_partidos() is 'Partidos del país del jugador con su número de afiliados y su líder.';

-- ---------------------------------------------------------------------
-- Afiliarse: entra directamente (abierto) o envía una solicitud (privado)
-- Devuelve 'afiliado' o 'solicitud'.
-- ---------------------------------------------------------------------
create function public.afiliarse(p_partido bigint)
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
  if not found then
    raise exception 'Primero tienes que crear tu personaje.';
  end if;
  if v_personaje.partido_id is not null then
    raise exception 'Ya perteneces a un partido.';
  end if;

  select * into v_partido from public.partidos
   where id = p_partido and pais_id = v_personaje.pais_id;
  if not found then
    raise exception 'Ese partido no existe.';
  end if;

  if v_partido.abierto then
    update public.personajes set partido_id = v_partido.id, afiliado_en = now() where id = v_personaje.id;
    return 'afiliado';
  end if;

  if exists (select 1 from public.solicitudes_afiliacion where personaje_id = v_personaje.id) then
    raise exception 'Ya tienes una solicitud pendiente. Cancélala antes de pedir entrar en otro partido.';
  end if;
  insert into public.solicitudes_afiliacion (partido_id, personaje_id) values (v_partido.id, v_personaje.id);
  return 'solicitud';
end;
$$;

comment on function public.afiliarse(bigint) is 'Entra en un partido abierto o pide entrar en una organización privada.';

-- ---------------------------------------------------------------------
-- Cancelar la solicitud pendiente del jugador
-- ---------------------------------------------------------------------
create function public.cancelar_solicitud()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;
  delete from public.solicitudes_afiliacion s
   using public.personajes p
   where p.id = s.personaje_id and p.user_id = auth.uid();
  if not found then
    raise exception 'No tienes ninguna solicitud pendiente.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Solicitudes pendientes del partido del líder que llama
-- ---------------------------------------------------------------------
create function public.solicitudes_partido()
returns table (id bigint, nombre text, apellidos text, ciudad text, creada_en timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, c.nombre, c.apellidos, ci.nombre as ciudad, s.creada_en
    from public.solicitudes_afiliacion s
    join public.partidos pa on pa.id = s.partido_id
    join public.personajes lider on lider.id = pa.lider_id
    join public.personajes c on c.id = s.personaje_id
    join public.ciudades ci on ci.id = c.ciudad_id
   where lider.user_id = auth.uid()
   order by s.creada_en;
$$;

-- ---------------------------------------------------------------------
-- El líder acepta o rechaza una solicitud.
-- Devuelve 'aceptada', 'rechazada' u 'ocupado' (ya estaba en otro partido).
-- ---------------------------------------------------------------------
create function public.responder_solicitud(p_solicitud bigint, p_aceptar boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_solicitud  public.solicitudes_afiliacion;
  v_candidato  public.personajes;
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  select s.* into v_solicitud
    from public.solicitudes_afiliacion s
    join public.partidos pa on pa.id = s.partido_id
    join public.personajes lider on lider.id = pa.lider_id
   where s.id = p_solicitud and lider.user_id = auth.uid()
     for update of s;
  if not found then
    raise exception 'Esa solicitud ya no existe o no es de tu partido.';
  end if;

  if not coalesce(p_aceptar, false) then
    delete from public.solicitudes_afiliacion where id = v_solicitud.id;
    return 'rechazada';
  end if;

  select * into v_candidato from public.personajes where id = v_solicitud.personaje_id for update;
  if v_candidato.partido_id is not null then
    delete from public.solicitudes_afiliacion where id = v_solicitud.id;
    return 'ocupado';
  end if;

  update public.personajes set partido_id = v_solicitud.partido_id, afiliado_en = now() where id = v_candidato.id;
  return 'aceptada';
end;
$$;

comment on function public.responder_solicitud(bigint, boolean) is 'El líder acepta (afilia) o rechaza una solicitud de su partido.';

revoke execute on function public.lista_partidos() from public, anon;
revoke execute on function public.afiliarse(bigint) from public, anon;
revoke execute on function public.cancelar_solicitud() from public, anon;
revoke execute on function public.solicitudes_partido() from public, anon;
revoke execute on function public.responder_solicitud(bigint, boolean) from public, anon;
grant execute on function public.lista_partidos() to authenticated;
grant execute on function public.afiliarse(bigint) to authenticated;
grant execute on function public.cancelar_solicitud() to authenticated;
grant execute on function public.solicitudes_partido() to authenticated;
grant execute on function public.responder_solicitud(bigint, boolean) to authenticated;
