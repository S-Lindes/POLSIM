-- =====================================================================
-- Reloj del juego y administradores (docs/DISENO.md §3)
--
--   · Un turno = un día. El reloj guarda en qué día del juego estamos.
--     El día 1 es el lunes de la primera semana (año I); cada 7 días
--     empieza un año nuevo.
--   · Los administradores pueden pasar al día siguiente cuando quieran,
--     aunque el día no haya terminado. El primer administrador es la
--     cuenta número 0.
--   · De momento el día solo cambia a mano. El cambio automático a las
--     00:00 (hora de Madrid) llegará con el calendario.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Administradores
-- ---------------------------------------------------------------------
alter table public.perfiles
  add column admin boolean not null default false;

comment on column public.perfiles.admin is 'Puede usar las herramientas de administración (p. ej. pasar de día).';

update public.perfiles set admin = true where numero = 0;

-- ¿Es administrador quien llama? Solo para uso interno de otras funciones.
create function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select admin from public.perfiles where user_id = auth.uid()), false);
$$;

revoke execute on function public.es_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Reloj (una sola fila: el tiempo es el mismo para todo el mundo)
-- ---------------------------------------------------------------------
create table public.reloj (
  unico            boolean primary key default true check (unico),
  dia              integer not null default 1 check (dia >= 1),
  dia_empezado_en  timestamptz not null default now()
);

comment on table public.reloj is 'Día actual del juego. Día 1 = lunes del año I.';

insert into public.reloj default values;

alter table public.reloj enable row level security;
revoke all on public.reloj from anon, authenticated;
grant select on public.reloj to authenticated;
create policy "Todos ven el día del juego"
  on public.reloj for select to authenticated
  using (true);

-- Para que todos vean el cambio de día en directo
alter publication supabase_realtime add table public.reloj;

-- Historial: cuándo empezó cada día y quién lo forzó (nulo = cambio normal)
create table public.historial_dias (
  dia          integer primary key check (dia >= 1),
  empezado_en  timestamptz not null default now(),
  forzado_por  uuid references auth.users (id) on delete set null
);

comment on table public.historial_dias is 'Cuándo empezó cada día del juego y, si se pasó a mano, qué administrador lo hizo.';

insert into public.historial_dias (dia, empezado_en) select dia, dia_empezado_en from public.reloj;

alter table public.historial_dias enable row level security;
revoke all on public.historial_dias from anon, authenticated;

-- ---------------------------------------------------------------------
-- Pasar al día siguiente. Uso interno: aquí se resolverá el turno
-- (contar votos, aplicar efectos…) cuando haya cosas que resolver.
-- ---------------------------------------------------------------------
create function public.avanzar_dia(p_forzado_por uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia integer;
begin
  update public.reloj
     set dia = dia + 1, dia_empezado_en = now()
   returning dia into v_dia;

  insert into public.historial_dias (dia, forzado_por) values (v_dia, p_forzado_por);
  return v_dia;
end;
$$;

revoke execute on function public.avanzar_dia(uuid) from public, anon, authenticated;

-- Botón de administración: pasa de día aunque el actual no haya terminado
create function public.pasar_dia()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede pasar de día.';
  end if;
  return public.avanzar_dia(auth.uid());
end;
$$;

comment on function public.pasar_dia() is 'Solo administradores: pasa al día siguiente del juego.';

-- Historial reciente para la pantalla de administración
create function public.historial_reloj()
returns table (dia integer, empezado_en timestamptz, forzado_por text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede ver el historial del reloj.';
  end if;
  return query
    select h.dia, h.empezado_en,
           case when h.forzado_por is null then null
                else coalesce(p.usuario || '#' || p.numero, 'Cuenta borrada') end
      from public.historial_dias h
      left join public.perfiles p on p.user_id = h.forzado_por
     order by h.dia desc
     limit 14;
end;
$$;

revoke execute on function public.pasar_dia() from public, anon;
revoke execute on function public.historial_reloj() from public, anon;
grant execute on function public.pasar_dia() to authenticated;
grant execute on function public.historial_reloj() to authenticated;
