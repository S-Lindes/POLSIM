-- =====================================================================
-- Popularidad y afinidad (docs/DISENO.md §7.3 y §7.4)
--
--   · POPULARIDAD: cuánta gente conoce al partido en cada circunscripción,
--     en % de los electores. Todo partido empieza con un 0 % en todas,
--     menos en la de su sede, donde empieza con un 5 %. La ven los
--     afiliados.
--   · AFINIDAD: cuánto se parece el programa del partido al perfil
--     ideológico de la circunscripción. Es interna: no se muestra.
--   · Los avales dependen de las dos:
--       factor = (0,5 + afinidad) × (0,5 + popularidad / 10)
--     afinidad de 0 a 1 (0 a 150 puntos de distancia o más en los 3 ejes);
--     la popularidad cuenta hasta el 25 %. Con un 5 % de popularidad y
--     afinidad media, un stand recoge unos 200 avales.
--   · Los stands dan a conocer el partido: cada stand llega a unas 2.000
--     personas más (menos cuanta más gente lo conozca ya). La popularidad
--     sube al cambiar de día. Más adelante también la subirán los actos de
--     campaña, y bajará con el tiempo y los escándalos.
-- =====================================================================

create function public.personas_por_stand() returns integer language sql immutable set search_path = '' as $$ select 2000 $$;
comment on function public.personas_por_stand() is 'Personas a las que da a conocer el partido cada stand de recogida de avales.';

create table public.popularidad (
  partido_id          bigint   not null references public.partidos (id) on delete cascade,
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  popularidad         numeric(5, 2) not null default 0 check (popularidad between 0 and 100),
  primary key (partido_id, circunscripcion_id)
);

comment on table public.popularidad is 'Porcentaje de los electores de cada circunscripción que conoce cada partido.';

alter table public.popularidad enable row level security;
revoke all on public.popularidad from anon, authenticated;

-- Al fundar un partido: 0 % en todas, 5 % en la circunscripción de su sede
create function public.popularidad_inicial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.popularidad (partido_id, circunscripcion_id, popularidad)
  select new.id, c.id,
         case when c.id = (select ci.circunscripcion_id from public.ciudades ci where ci.id = new.sede_ciudad_id) then 5 else 0 end
    from public.circunscripciones c
   where c.pais_id = new.pais_id
  on conflict do nothing;
  return new;
end;
$$;

revoke execute on function public.popularidad_inicial() from public, anon, authenticated;

create trigger partidos_popularidad_inicial
  after insert on public.partidos
  for each row execute function public.popularidad_inicial();

-- Los partidos que ya existen
insert into public.popularidad (partido_id, circunscripcion_id, popularidad)
select p.id, c.id, case when c.id = ci.circunscripcion_id then 5 else 0 end
  from public.partidos p
  join public.ciudades ci on ci.id = p.sede_ciudad_id
  join public.circunscripciones c on c.pais_id = p.pais_id
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Afinidad (interna, de 0 a 1) y factor de los avales
-- ---------------------------------------------------------------------
create function public.afinidad(p_partido bigint, p_circunscripcion smallint)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, 1 - sqrt(
           power(p.eje_economico - c.eje_economico, 2) +
           power(p.eje_politico  - c.eje_politico, 2) +
           power(p.eje_social    - c.eje_social, 2)) / 150.0)::numeric
    from public.partidos p, public.circunscripciones c
   where p.id = p_partido and c.id = p_circunscripcion;
$$;

comment on function public.afinidad(bigint, smallint) is 'Interna: cuánto encaja el programa del partido con la circunscripción (0 a 1). No se muestra a los jugadores.';

create function public.popularidad_de(p_partido bigint, p_circunscripcion smallint)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select popularidad from public.popularidad
                    where partido_id = p_partido and circunscripcion_id = p_circunscripcion), 0);
$$;

-- Cuánto rinde la recogida de avales (sustituye a la «popularidad» provisional)
create or replace function public.factor_popularidad(p_partido bigint, p_circunscripcion smallint)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select round(((0.5 + public.afinidad(p_partido, p_circunscripcion))
              * (0.5 + least(public.popularidad_de(p_partido, p_circunscripcion), 25) / 10.0))::numeric, 2);
$$;

comment on function public.factor_popularidad(bigint, smallint) is 'Interna: factor de la recogida de avales, por afinidad y popularidad (de 0,25 a 4,5).';

revoke execute on function public.afinidad(bigint, smallint) from public, anon, authenticated;
revoke execute on function public.popularidad_de(bigint, smallint) from public, anon, authenticated;
revoke execute on function public.factor_popularidad(bigint, smallint) from public, anon, authenticated;

-- factor_popularidad puede llegar a 4,5: la columna del registro necesita sitio
alter table public.recogida_avales alter column factor type numeric(5, 2);
alter table public.avales_web alter column factor type numeric(5, 2);

-- ---------------------------------------------------------------------
-- Los stands del día dan a conocer el partido (al cambiar de día)
-- ---------------------------------------------------------------------
create function public.popularidad_por_stands(p_dia integer)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.popularidad (partido_id, circunscripcion_id, popularidad)
  select r.partido_id, r.circunscripcion_id,
         least(100, round((100 * (1 - exp(-r.stands::numeric * public.personas_por_stand() / c.electores)))::numeric, 2))
    from public.recogida_avales r
    join public.circunscripciones c on c.id = r.circunscripcion_id
   where r.dia = p_dia
  on conflict (partido_id, circunscripcion_id) do update
     -- Solo llega a quien aún no lo conocía
     set popularidad = least(100, round((public.popularidad.popularidad
                         + (100 - public.popularidad.popularidad) * excluded.popularidad / 100)::numeric, 2));
$$;

revoke execute on function public.popularidad_por_stands(integer) from public, anon, authenticated;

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

  -- Resolver el turno que termina: primero los avales (con la popularidad
  -- que había), luego lo que los stands han dado a conocer el partido
  perform public.contar_avales(v_dia);
  perform public.popularidad_por_stands(v_dia);

  update public.reloj
     set dia = dia + 1, dia_empezado_en = now()
   where unico
   returning dia into v_dia;

  insert into public.historial_dias (dia, forzado_por) values (v_dia, p_forzado_por);
  return v_dia;
end;
$$;

revoke execute on function public.avanzar_dia(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Cómo va la recogida: con la popularidad en %, sin la afinidad.
-- En vez del factor, se mandan los avales que darían 1, 2… 100 stands
-- más hoy (para la estimación del líder).
-- ---------------------------------------------------------------------
drop function public.avales_mi_partido();

create function public.avales_mi_partido()
returns table (
  circunscripcion_id smallint, nombre text, escanos smallint, necesarios integer,
  conseguidos integer, stands_hoy integer, previstos_hoy integer, web_hoy integer, popularidad numeric,
  estimaciones integer[],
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
  ), base as (
    select pa.id as partido_id, pa.lider_id, pa.fondo, pa.web_avales_desde, c.*, hoy.dia, hoy.lunes, hoy.abierta,
           coalesce(r_hoy.stands, 0) as stands_hoy,
           public.factor_popularidad(pa.id, c.id) as factor
      from partido pa
     cross join hoy
      join public.circunscripciones c on c.pais_id = pa.pais_id
      left join public.recogida_avales r_hoy
             on r_hoy.partido_id = pa.id and r_hoy.dia = hoy.dia and r_hoy.circunscripcion_id = c.id
  )
  select b.id, b.nombre, b.escanos, b.avales,
         (coalesce((select sum(r.avales) from public.recogida_avales r
                     where r.partido_id = b.partido_id and r.circunscripcion_id = b.id
                       and r.dia between b.lunes and b.dia and r.avales is not null), 0)
        + coalesce((select sum(w.avales) from public.avales_web w
                     where w.partido_id = b.partido_id and w.circunscripcion_id = b.id
                       and w.dia between b.lunes and b.dia), 0))::integer,
         b.stands_hoy,
         public.avales_de_stands(b.stands_hoy, b.factor, b.electores),
         case when b.web_avales_desde is not null and b.abierta
              then public.avales_de_web(b.avales, b.factor) else 0 end,
         public.popularidad_de(b.partido_id, b.id),
         array(select public.avales_de_stands(b.stands_hoy + n, b.factor, b.electores)
                    - public.avales_de_stands(b.stands_hoy, b.factor, b.electores)
                 from generate_series(1, 100) n order by n),
         b.abierta,
         b.lider_id = (select id from yo),
         b.fondo,
         public.coste_stand(),
         (select count(*) from generate_series(b.dia, b.lunes + 6) d where public.hay_recogida_avales(d))::integer,
         b.web_avales_desde is not null,
         public.coste_pagina_web()
    from base b
   order by b.id;
$$;

comment on function public.avales_mi_partido() is 'Avales y popularidad del partido del jugador en la semana actual, por circunscripción.';

revoke execute on function public.avales_mi_partido() from public, anon;
grant execute on function public.avales_mi_partido() to authenticated;
