-- =====================================================================
-- Stands que se quedan puestos (docs/DISENO.md §7.3)
--
--   · Un stand, una vez montado, se queda puesto hasta el final de la
--     semana electoral. Solo cuesta dinero montar uno nuevo (o más).
--   · Cada día de recogida de avales, los stands puestos en una
--     circunscripción recogen avales (cada stand de más rinde algo menos).
--   · Cada stand puesto sube la popularidad del partido en esa
--     circunscripción 0,5 puntos cada día (hasta el domingo).
--
-- La tabla recogida_avales pasa a ser el registro de stands MONTADOS cada
-- día (y lo que costaron). Lo que recogen los stands puestos cada día va
-- a la nueva tabla avales_stands. (Los avales que ya se contaron con el
-- sistema anterior siguen en recogida_avales.avales.)
-- =====================================================================

create function public.popularidad_por_stand() returns numeric language sql immutable set search_path = '' as $$ select 0.5 $$;
comment on function public.popularidad_por_stand() is 'Puntos de popularidad que suma cada stand puesto, cada día.';

drop function public.personas_por_stand();

comment on table public.recogida_avales is 'Stands de recogida de avales que monta cada partido cada día, y lo que costaron.';

-- Avales que recogen cada día los stands puestos
create table public.avales_stands (
  partido_id          bigint   not null references public.partidos (id) on delete cascade,
  dia                 integer  not null check (dia >= 1),
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  stands              integer  not null check (stands > 0),
  factor              numeric(5, 2) not null,
  avales              integer  not null check (avales >= 0),
  primary key (partido_id, dia, circunscripcion_id)
);

comment on table public.avales_stands is 'Avales que recogen cada día los stands puestos de cada partido en cada circunscripción.';

alter table public.avales_stands enable row level security;
revoke all on public.avales_stands from anon, authenticated;

-- Stands puestos el día p_dia: los montados desde el lunes de esa semana hasta ese día
create function public.stands_puestos(p_dia integer)
returns table (partido_id bigint, circunscripcion_id smallint, stands integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.partido_id, r.circunscripcion_id, sum(r.stands)::integer
    from public.recogida_avales r
   where r.dia between (p_dia - 1) / 7 * 7 + 1 and p_dia
   group by r.partido_id, r.circunscripcion_id;
$$;

revoke execute on function public.stands_puestos(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Contar los avales de un día: stands puestos y páginas web
-- ---------------------------------------------------------------------
create or replace function public.contar_avales(p_dia integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.hay_recogida_avales(p_dia) then
    return;
  end if;

  insert into public.avales_stands (partido_id, dia, circunscripcion_id, stands, factor, avales)
  select s.partido_id, p_dia, s.circunscripcion_id, s.stands, f.factor,
         public.avales_de_stands(s.stands, f.factor, c.electores)
    from public.stands_puestos(p_dia) s
    join public.circunscripciones c on c.id = s.circunscripcion_id
   cross join lateral (select public.factor_popularidad(s.partido_id, s.circunscripcion_id) as factor) f
  on conflict do nothing;

  insert into public.avales_web (partido_id, dia, circunscripcion_id, factor, avales)
  select p.id, p_dia, c.id, f.factor, public.avales_de_web(c.avales, f.factor)
    from public.partidos p
    join public.circunscripciones c on c.pais_id = p.pais_id
   cross join lateral (select public.factor_popularidad(p.id, c.id) as factor) f
   where p.web_avales_desde is not null
     and p.web_avales_desde <= p_dia
  on conflict do nothing;
end;
$$;

revoke execute on function public.contar_avales(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Cada stand puesto suma 0,5 puntos de popularidad al día
-- ---------------------------------------------------------------------
create or replace function public.popularidad_por_stands(p_dia integer)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.popularidad (partido_id, circunscripcion_id, popularidad)
  select s.partido_id, s.circunscripcion_id, least(100, s.stands * public.popularidad_por_stand())
    from public.stands_puestos(p_dia) s
  on conflict (partido_id, circunscripcion_id) do update
     set popularidad = least(100, public.popularidad.popularidad + excluded.popularidad);
$$;

revoke execute on function public.popularidad_por_stands(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Cómo va la recogida (con los stands puestos)
-- ---------------------------------------------------------------------
drop function public.avales_mi_partido();

create function public.avales_mi_partido()
returns table (
  circunscripcion_id smallint, nombre text, escanos smallint, necesarios integer,
  conseguidos integer, stands_puestos integer, previstos_hoy integer, web_hoy integer, popularidad numeric,
  estimaciones integer[],
  abierta boolean, soy_lider boolean, fondo bigint, coste_stand integer, dias_restantes integer,
  tiene_web boolean, coste_web integer, popularidad_por_stand numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with yo as (
    select pe.id, pe.partido_id from public.personajes pe where pe.user_id = auth.uid()
  ), hoy as (
    select dia, (dia - 1) / 7 * 7 + 1 as lunes, public.hay_recogida_avales(dia) as abierta from public.reloj
  ), partido as (
    select pa.* from public.partidos pa join yo on yo.partido_id = pa.id
  ), base as (
    select pa.id as partido_id, pa.lider_id, pa.fondo, pa.web_avales_desde, c.*, hoy.dia, hoy.lunes, hoy.abierta,
           coalesce((select sum(r.stands) from public.recogida_avales r
                      where r.partido_id = pa.id and r.circunscripcion_id = c.id
                        and r.dia between hoy.lunes and hoy.dia), 0)::integer as puestos,
           public.factor_popularidad(pa.id, c.id) as factor
      from partido pa
     cross join hoy
      join public.circunscripciones c on c.pais_id = pa.pais_id
  )
  select b.id, b.nombre, b.escanos, b.avales,
         (coalesce((select sum(r.avales) from public.recogida_avales r
                     where r.partido_id = b.partido_id and r.circunscripcion_id = b.id
                       and r.dia between b.lunes and b.dia and r.avales is not null), 0)
        + coalesce((select sum(s.avales) from public.avales_stands s
                     where s.partido_id = b.partido_id and s.circunscripcion_id = b.id
                       and s.dia between b.lunes and b.dia), 0)
        + coalesce((select sum(w.avales) from public.avales_web w
                     where w.partido_id = b.partido_id and w.circunscripcion_id = b.id
                       and w.dia between b.lunes and b.dia), 0))::integer,
         b.puestos,
         case when b.abierta then public.avales_de_stands(b.puestos, b.factor, b.electores) else 0 end,
         case when b.web_avales_desde is not null and b.abierta
              then public.avales_de_web(b.avales, b.factor) else 0 end,
         public.popularidad_de(b.partido_id, b.id),
         array(select public.avales_de_stands(b.puestos + n, b.factor, b.electores)
                    - public.avales_de_stands(b.puestos, b.factor, b.electores)
                 from generate_series(1, 100) n order by n),
         b.abierta,
         b.lider_id = (select id from yo),
         b.fondo,
         public.coste_stand(),
         (select count(*) from generate_series(b.dia, b.lunes + 6) d where public.hay_recogida_avales(d))::integer,
         b.web_avales_desde is not null,
         public.coste_pagina_web(),
         public.popularidad_por_stand()
    from base b
   order by b.id;
$$;

comment on function public.avales_mi_partido() is 'Avales, stands puestos y popularidad del partido del jugador en la semana actual, por circunscripción.';

revoke execute on function public.avales_mi_partido() from public, anon;
grant execute on function public.avales_mi_partido() to authenticated;
