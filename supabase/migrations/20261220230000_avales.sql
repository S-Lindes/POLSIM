-- =====================================================================
-- Recogida de avales (docs/DISENO.md §7.3)
--
--   · Los avales no se compran: el líder gasta dinero del fondo del
--     partido en MONTAR STANDS en las circunscripciones, y los stands
--     recogen firmas.
--   · Solo los días con recogida de avales en el calendario (lunes a
--     jueves de la semana electoral).
--   · Cuántos avales recoge un stand depende de la POPULARIDAD del
--     partido en esa circunscripción. Mientras no exista la popularidad,
--     se usa la afinidad entre el programa del partido y el perfil
--     ideológico de la circunscripción.
--   · Los avales del día se cuentan al cambiar de día (a medianoche o
--     cuando un administrador pasa el día).
-- =====================================================================

-- Valores del juego (se pueden retocar con otra migración)
create function public.coste_stand() returns integer language sql immutable set search_path = '' as $$ select 500 $$;
create function public.avales_por_stand() returns integer language sql immutable set search_path = '' as $$ select 100 $$;
comment on function public.coste_stand() is 'Coronas que cuesta montar un stand de recogida de avales.';
comment on function public.avales_por_stand() is 'Avales que recoge un stand con popularidad media (factor 1).';

-- ---------------------------------------------------------------------
-- Stands montados cada día. «avales» es nulo hasta que se cuenta el día.
-- ---------------------------------------------------------------------
create table public.recogida_avales (
  partido_id          bigint   not null references public.partidos (id) on delete cascade,
  dia                 integer  not null check (dia >= 1),
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  stands              integer  not null check (stands > 0),
  coste               bigint   not null check (coste >= 0),
  factor              numeric(4, 2),   -- popularidad usada al contar el día
  avales              integer check (avales >= 0),
  primary key (partido_id, dia, circunscripcion_id)
);

comment on table public.recogida_avales is 'Stands de recogida de avales que monta cada partido cada día, y los avales que consiguen.';

alter table public.recogida_avales enable row level security;
revoke all on public.recogida_avales from anon, authenticated;

-- ---------------------------------------------------------------------
-- Popularidad del partido en una circunscripción, como factor de 0,5
-- (nada de afinidad) a 2 (el programa encaja del todo). De momento sale
-- de la distancia en los 3 ejes: a 150 puntos o más, afinidad 0.
-- ---------------------------------------------------------------------
create function public.factor_popularidad(p_partido bigint, p_circunscripcion smallint)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select round(0.5 + 1.5 * greatest(0, 1 - sqrt(
           power(p.eje_economico - c.eje_economico, 2) +
           power(p.eje_politico  - c.eje_politico, 2) +
           power(p.eje_social    - c.eje_social, 2)) / 150.0)::numeric, 2)
    from public.partidos p, public.circunscripciones c
   where p.id = p_partido and c.id = p_circunscripcion;
$$;

-- Avales que recogen N stands el mismo día en una circunscripción. Cada
-- stand de más rinde un poco menos (la gente ya ha firmado); en las
-- circunscripciones grandes se nota menos.
create function public.avales_de_stands(p_stands integer, p_factor numeric, p_electores integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select round(public.avales_por_stand() * p_factor * s * (1 - exp(-p_stands / s)))::integer
    from (select greatest(p_electores / 2500.0, 1) as s) x;
$$;

revoke execute on function public.factor_popularidad(bigint, smallint) from public, anon, authenticated;
revoke execute on function public.avales_de_stands(integer, numeric, integer) from public, anon, authenticated;

-- ¿Hay recogida de avales el día p_dia según el calendario?
create function public.hay_recogida_avales(p_dia integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.semanas s
      join public.actividades_semana a on a.tipo_semana = s.tipo_semana
     where s.numero = (p_dia - 1) / 7 + 1
       and a.dia_semana = (p_dia - 1) % 7 + 1
       and a.codigo = 'avales');
$$;

revoke execute on function public.hay_recogida_avales(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Montar stands (solo el líder, con dinero del fondo). No se deshace.
-- Devuelve lo que queda en el fondo.
-- ---------------------------------------------------------------------
create function public.montar_stands(p_circunscripcion smallint, p_stands integer)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_personaje  public.personajes;
  v_partido    public.partidos;
  v_dia        integer;
  v_coste      bigint;
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  select * into v_personaje from public.personajes where user_id = auth.uid();
  if not found or v_personaje.partido_id is null then
    raise exception 'Tienes que estar en un partido.';
  end if;

  select * into v_partido from public.partidos where id = v_personaje.partido_id for update;
  if v_partido.lider_id is distinct from v_personaje.id then
    raise exception 'Solo el líder del partido puede montar stands.';
  end if;

  select dia into v_dia from public.reloj;
  if not public.hay_recogida_avales(v_dia) then
    raise exception 'Hoy no hay recogida de avales. Mira el calendario.';
  end if;

  if not exists (select 1 from public.circunscripciones where id = p_circunscripcion and pais_id = v_partido.pais_id) then
    raise exception 'Esa circunscripción no existe.';
  end if;

  if p_stands is null or p_stands < 1 or p_stands > 100 then
    raise exception 'Puedes montar de 1 a 100 stands cada vez.';
  end if;

  v_coste := p_stands::bigint * public.coste_stand();
  if v_coste > v_partido.fondo then
    raise exception 'No hay bastante dinero en la caja del partido: hacen falta % coronas y hay %.', v_coste, v_partido.fondo;
  end if;

  update public.partidos set fondo = fondo - v_coste where id = v_partido.id;

  insert into public.recogida_avales (partido_id, dia, circunscripcion_id, stands, coste)
  values (v_partido.id, v_dia, p_circunscripcion, p_stands, v_coste)
  on conflict (partido_id, dia, circunscripcion_id)
  do update set stands = public.recogida_avales.stands + excluded.stands,
                coste  = public.recogida_avales.coste + excluded.coste;

  return v_partido.fondo - v_coste;
end;
$$;

comment on function public.montar_stands(smallint, integer) is 'El líder monta stands de recogida de avales en una circunscripción, pagando con el fondo del partido.';

-- ---------------------------------------------------------------------
-- Contar los avales de un día (al terminar ese día)
-- ---------------------------------------------------------------------
create function public.contar_avales(p_dia integer)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.recogida_avales r
     set factor = public.factor_popularidad(r.partido_id, r.circunscripcion_id),
         avales = public.avales_de_stands(r.stands, public.factor_popularidad(r.partido_id, r.circunscripcion_id), c.electores)
    from public.circunscripciones c
   where r.dia = p_dia
     and r.avales is null
     and c.id = r.circunscripcion_id;
$$;

revoke execute on function public.contar_avales(integer) from public, anon, authenticated;

-- Al pasar de día, primero se resuelve el día que termina
create or replace function public.avanzar_dia(p_forzado_por uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia integer;
begin
  select dia into v_dia from public.reloj for update;

  -- Resolver el turno que termina
  perform public.contar_avales(v_dia);

  update public.reloj
     set dia = dia + 1, dia_empezado_en = now()
   returning dia into v_dia;

  insert into public.historial_dias (dia, forzado_por) values (v_dia, p_forzado_por);
  return v_dia;
end;
$$;

revoke execute on function public.avanzar_dia(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Cómo va la recogida de avales de mi partido en esta semana (año)
-- ---------------------------------------------------------------------
create function public.avales_mi_partido()
returns table (
  circunscripcion_id smallint, nombre text, escanos smallint, necesarios integer,
  conseguidos integer, stands_hoy integer, previstos_hoy integer, factor numeric,
  abierta boolean, soy_lider boolean, fondo bigint, coste_stand integer, dias_restantes integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with yo as (
    select pe.id, pe.partido_id from public.personajes pe where pe.user_id = auth.uid()
  ), hoy as (
    select dia, (dia - 1) / 7 * 7 + 1 as lunes from public.reloj
  ), partido as (
    select pa.* from public.partidos pa join yo on yo.partido_id = pa.id
  )
  select c.id, c.nombre, c.escanos, c.avales,
         coalesce((select sum(r.avales) from public.recogida_avales r, hoy
                    where r.partido_id = pa.id and r.circunscripcion_id = c.id
                      and r.dia between hoy.lunes and hoy.dia and r.avales is not null), 0)::integer,
         coalesce(r_hoy.stands, 0),
         coalesce(public.avales_de_stands(r_hoy.stands, public.factor_popularidad(pa.id, c.id), c.electores), 0),
         public.factor_popularidad(pa.id, c.id),
         public.hay_recogida_avales(hoy.dia),
         pa.lider_id = (select id from yo),
         pa.fondo,
         public.coste_stand(),
         (select count(*) from generate_series(hoy.dia, hoy.lunes + 6) d where public.hay_recogida_avales(d))::integer
    from partido pa
    cross join hoy
    join public.circunscripciones c on c.pais_id = pa.pais_id
    left join public.recogida_avales r_hoy
           on r_hoy.partido_id = pa.id and r_hoy.dia = hoy.dia and r_hoy.circunscripcion_id = c.id
   order by c.id;
$$;

comment on function public.avales_mi_partido() is 'Avales del partido del jugador en la semana actual, por circunscripción.';

revoke execute on function public.montar_stands(smallint, integer) from public, anon;
revoke execute on function public.avales_mi_partido() from public, anon;
grant execute on function public.montar_stands(smallint, integer) to authenticated;
grant execute on function public.avales_mi_partido() to authenticated;
