-- =====================================================================
-- Financiación: aportaciones al fondo del partido (docs/DISENO.md §7.4)
--
--   · Un afiliado puede pasar parte de su patrimonio a la caja de su partido.
--   · La cantidad es un número entero de coronas, de 1 a todo su patrimonio.
--   · Cada aportación queda registrada; los afiliados ven las últimas.
-- =====================================================================

create table public.aportaciones (
  id            bigint generated always as identity primary key,
  partido_id    bigint not null references public.partidos (id) on delete cascade,
  personaje_id  uuid references public.personajes (id) on delete set null,
  nombre        text not null,   -- nombre del donante en el momento de aportar
  cantidad      bigint not null check (cantidad > 0),
  creada_en     timestamptz not null default now()
);
comment on table public.aportaciones is 'Aportaciones de los afiliados al fondo de su partido.';

create index aportaciones_partido on public.aportaciones (partido_id, creada_en desc);

-- Nadie lee ni escribe directamente: todo pasa por las funciones de abajo.
alter table public.aportaciones enable row level security;
revoke all on public.aportaciones from anon, authenticated;

-- ---------------------------------------------------------------------
-- Aportar al partido. Devuelve el fondo del partido después de aportar.
-- ---------------------------------------------------------------------
create function public.aportar_al_partido(p_cantidad bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_personaje  public.personajes;
  v_fondo      bigint;
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  select * into v_personaje from public.personajes where user_id = auth.uid() for update;
  if not found or v_personaje.partido_id is null then
    raise exception 'Tienes que estar en un partido para financiarlo.';
  end if;

  if p_cantidad is null or p_cantidad < 1 then
    raise exception 'La aportación tiene que ser de al menos 1 corona.';
  end if;
  if p_cantidad > v_personaje.patrimonio then
    raise exception 'No tienes tanto dinero: tu patrimonio es de % coronas.', v_personaje.patrimonio;
  end if;

  update public.personajes set patrimonio = patrimonio - p_cantidad where id = v_personaje.id;
  update public.partidos set fondo = fondo + p_cantidad where id = v_personaje.partido_id
  returning fondo into v_fondo;

  insert into public.aportaciones (partido_id, personaje_id, nombre, cantidad)
  values (v_personaje.partido_id, v_personaje.id, v_personaje.nombre || ' ' || v_personaje.apellidos, p_cantidad);

  return v_fondo;
end;
$$;

comment on function public.aportar_al_partido(bigint) is 'El jugador pasa parte de su patrimonio al fondo de su partido.';

-- ---------------------------------------------------------------------
-- Últimas aportaciones al partido del jugador que llama
-- ---------------------------------------------------------------------
create function public.aportaciones_partido()
returns table (nombre text, cantidad bigint, creada_en timestamptz, mia boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.nombre, a.cantidad, a.creada_en, coalesce(a.personaje_id = yo.id, false)
    from public.aportaciones a
    join public.personajes yo on yo.partido_id = a.partido_id
   where yo.user_id = auth.uid()
   order by a.creada_en desc
   limit 30;
$$;

comment on function public.aportaciones_partido() is 'Las 30 últimas aportaciones al partido del jugador.';

revoke execute on function public.aportar_al_partido(bigint) from public, anon;
revoke execute on function public.aportaciones_partido() from public, anon;
grant execute on function public.aportar_al_partido(bigint) to authenticated;
grant execute on function public.aportaciones_partido() to authenticated;
