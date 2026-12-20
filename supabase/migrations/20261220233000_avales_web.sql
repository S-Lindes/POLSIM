-- =====================================================================
-- Avales: stands más productivos y página web (docs/DISENO.md §7.3)
--
--   · Un stand recoge ahora unos 200 avales con popularidad media.
--   · El líder puede montar una PÁGINA WEB de recogida de avales por
--     250 coronas, una sola vez. Mientras el partido la tenga, cada día
--     de recogida de avales consigue firmas en TODAS las circunscripciones,
--     sin hacer nada: el 2 % de los avales que hacen falta en cada una,
--     por la popularidad del partido allí. Mucho más lento que los stands.
-- =====================================================================

create or replace function public.avales_por_stand() returns integer language sql immutable set search_path = '' as $$ select 200 $$;

create function public.coste_pagina_web() returns integer language sql immutable set search_path = '' as $$ select 250 $$;
comment on function public.coste_pagina_web() is 'Coronas que cuesta montar la página web de recogida de avales.';

-- Avales que recoge la página web en un día en una circunscripción
create function public.avales_de_web(p_necesarios integer, p_factor numeric)
returns integer
language sql
immutable
set search_path = ''
as $$
  select round(p_necesarios * 0.02 * p_factor)::integer;
$$;

revoke execute on function public.avales_de_web(integer, numeric) from public, anon, authenticated;

alter table public.partidos
  add column web_avales_desde integer check (web_avales_desde >= 1);

comment on column public.partidos.web_avales_desde is 'Día del juego en que el partido montó su página web de recogida de avales (nulo = no tiene).';

-- Avales que ha recogido la página web cada día
create table public.avales_web (
  partido_id          bigint   not null references public.partidos (id) on delete cascade,
  dia                 integer  not null check (dia >= 1),
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  factor              numeric(4, 2) not null,
  avales              integer  not null check (avales >= 0),
  primary key (partido_id, dia, circunscripcion_id)
);

comment on table public.avales_web is 'Avales que la página web de cada partido recoge cada día de recogida.';

alter table public.avales_web enable row level security;
revoke all on public.avales_web from anon, authenticated;

-- ---------------------------------------------------------------------
-- Montar la página web (solo el líder, una vez, con dinero del fondo)
-- ---------------------------------------------------------------------
create function public.montar_pagina_web()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_personaje  public.personajes;
  v_partido    public.partidos;
  v_coste      integer := public.coste_pagina_web();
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
    raise exception 'Solo el líder del partido puede montar la página web.';
  end if;
  if v_partido.web_avales_desde is not null then
    raise exception 'El partido ya tiene su página web.';
  end if;
  if v_coste > v_partido.fondo then
    raise exception 'No hay bastante dinero en la caja del partido: hacen falta % coronas y hay %.', v_coste, v_partido.fondo;
  end if;

  update public.partidos
     set fondo = fondo - v_coste,
         web_avales_desde = (select dia from public.reloj)
   where id = v_partido.id;

  return v_partido.fondo - v_coste;
end;
$$;

comment on function public.montar_pagina_web() is 'El líder monta la página web de recogida de avales del partido, pagando con el fondo.';

-- ---------------------------------------------------------------------
-- Contar los avales de un día: stands y páginas web
-- ---------------------------------------------------------------------
create or replace function public.contar_avales(p_dia integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.recogida_avales r
     set factor = public.factor_popularidad(r.partido_id, r.circunscripcion_id),
         avales = public.avales_de_stands(r.stands, public.factor_popularidad(r.partido_id, r.circunscripcion_id), c.electores)
    from public.circunscripciones c
   where r.dia = p_dia
     and r.avales is null
     and c.id = r.circunscripcion_id;

  if public.hay_recogida_avales(p_dia) then
    insert into public.avales_web (partido_id, dia, circunscripcion_id, factor, avales)
    select p.id, p_dia, c.id, f.factor, public.avales_de_web(c.avales, f.factor)
      from public.partidos p
      join public.circunscripciones c on c.pais_id = p.pais_id
     cross join lateral (select public.factor_popularidad(p.id, c.id) as factor) f
     where p.web_avales_desde is not null
       and p.web_avales_desde <= p_dia
    on conflict do nothing;
  end if;
end;
$$;

revoke execute on function public.contar_avales(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Cómo va la recogida (ahora con la página web)
-- ---------------------------------------------------------------------
drop function public.avales_mi_partido();

create function public.avales_mi_partido()
returns table (
  circunscripcion_id smallint, nombre text, escanos smallint, necesarios integer,
  conseguidos integer, stands_hoy integer, previstos_hoy integer, web_hoy integer, factor numeric,
  abierta boolean, soy_lider boolean, fondo bigint, coste_stand integer, dias_restantes integer,
  tiene_web boolean, coste_web integer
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
  )
  select c.id, c.nombre, c.escanos, c.avales,
         (coalesce((select sum(r.avales) from public.recogida_avales r
                     where r.partido_id = pa.id and r.circunscripcion_id = c.id
                       and r.dia between hoy.lunes and hoy.dia and r.avales is not null), 0)
        + coalesce((select sum(w.avales) from public.avales_web w
                     where w.partido_id = pa.id and w.circunscripcion_id = c.id
                       and w.dia between hoy.lunes and hoy.dia), 0))::integer,
         coalesce(r_hoy.stands, 0),
         coalesce(public.avales_de_stands(r_hoy.stands, public.factor_popularidad(pa.id, c.id), c.electores), 0),
         case when pa.web_avales_desde is not null and hoy.abierta
              then public.avales_de_web(c.avales, public.factor_popularidad(pa.id, c.id)) else 0 end,
         public.factor_popularidad(pa.id, c.id),
         hoy.abierta,
         pa.lider_id = (select id from yo),
         pa.fondo,
         public.coste_stand(),
         (select count(*) from generate_series(hoy.dia, hoy.lunes + 6) d where public.hay_recogida_avales(d))::integer,
         pa.web_avales_desde is not null,
         public.coste_pagina_web()
    from partido pa
    cross join hoy
    join public.circunscripciones c on c.pais_id = pa.pais_id
    left join public.recogida_avales r_hoy
           on r_hoy.partido_id = pa.id and r_hoy.dia = hoy.dia and r_hoy.circunscripcion_id = c.id
   order by c.id;
$$;

comment on function public.avales_mi_partido() is 'Avales del partido del jugador en la semana actual, por circunscripción (stands y página web).';

revoke execute on function public.montar_pagina_web() from public, anon;
revoke execute on function public.avales_mi_partido() from public, anon;
grant execute on function public.montar_pagina_web() to authenticated;
grant execute on function public.avales_mi_partido() to authenticated;
