-- =====================================================================
-- Domingo electoral (docs/DISENO.md §3.4 y §7)
--
--   · Votación hasta las 20:00 (Madrid). Cada jugador vota una vez, en
--     su circunscripción, a una candidatura proclamada allí o en blanco.
--     El voto es secreto: se guarda quién ha votado por un lado y las
--     papeletas por otro, sin relación entre ambos.
--   · A las 20:00 se cierran las urnas: los ciudadanos IA votan con el
--     modelo de voto (§7.5) y se suman las papeletas de los jugadores
--     (un jugador = un voto, igual que un ciudadano IA). Se reparten los
--     escaños con Sainte-Laguë.
--   · De 21:00 a 22:00, escrutinio en directo: cada circunscripción va a
--     su ritmo y los primeros votos contados se desvían algo del final.
--   · A las 22:00, resultado: los escaños se ocupan con las listas (y
--     diputados IA cuando faltan candidatos), agrupados por ideología en
--     el hemiciclo. Se anuncia en el chat de cada partido.
--   · Un administrador puede cerrar las urnas ya (escrutinio de 10 min).
-- =====================================================================

create table public.elecciones (
  id                bigint generated always as identity primary key,
  pais_id           smallint not null references public.paises (id),
  semana            integer not null,
  dia               integer not null,
  escrutinio_desde  timestamptz not null,
  escrutinio_hasta  timestamptz not null,
  proclamada        boolean not null default false,
  cerrada_en        timestamptz not null default now(),
  unique (pais_id, semana)
);

comment on table public.elecciones is 'Elecciones generales ya cerradas (una por país y semana electoral).';

create table public.elecciones_votantes (
  semana        integer not null,
  personaje_id  uuid not null references public.personajes (id) on delete cascade,
  primary key (semana, personaje_id)
);

comment on table public.elecciones_votantes is 'Quién ha votado (no a quién: eso está en las papeletas, sin el votante).';

create table public.elecciones_papeletas (
  id                  uuid primary key default gen_random_uuid(),
  semana              integer not null,
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  partido_id          bigint references public.partidos (id) on delete cascade   -- nulo = en blanco
);

comment on table public.elecciones_papeletas is 'Votos de los jugadores, sin votante ni hora (voto secreto). Partido nulo = en blanco.';

create table public.elecciones_circunscripciones (
  eleccion_id         bigint not null references public.elecciones (id) on delete cascade,
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  electores           integer not null,
  ritmo               numeric not null,   -- 0,6 a 1: parte del escrutinio que tarda en contarse
  primary key (eleccion_id, circunscripcion_id)
);

create table public.elecciones_resultados (
  eleccion_id         bigint not null references public.elecciones (id) on delete cascade,
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  partido_id          bigint references public.partidos (id) on delete cascade,   -- nulo = en blanco
  votos               integer not null,
  votos_jugadores     integer not null default 0,
  sesgo               numeric not null,   -- desvío de los primeros votos contados
  escanos             integer not null default 0
);

create unique index elecciones_resultados_unico
  on public.elecciones_resultados (eleccion_id, circunscripcion_id, coalesce(partido_id, 0));

create table public.elecciones_electos (
  eleccion_id         bigint not null references public.elecciones (id) on delete cascade,
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  partido_id          bigint references public.partidos (id) on delete cascade,
  puesto              smallint not null,
  personaje_id        uuid references public.personajes (id) on delete set null,   -- nulo = diputado IA
  nombre              text
);

comment on table public.elecciones_electos is 'Diputados electos de cada partido y circunscripción (sin personaje = diputado IA).';

alter table public.elecciones enable row level security;
alter table public.elecciones_votantes enable row level security;
alter table public.elecciones_papeletas enable row level security;
alter table public.elecciones_circunscripciones enable row level security;
alter table public.elecciones_resultados enable row level security;
alter table public.elecciones_electos enable row level security;
revoke all on public.elecciones, public.elecciones_votantes, public.elecciones_papeletas,
              public.elecciones_circunscripciones, public.elecciones_resultados, public.elecciones_electos
  from anon, authenticated;

-- ---------------------------------------------------------------------
-- Hora (de hoy, en Madrid) a la que empieza o acaba una actividad
-- ---------------------------------------------------------------------
create function public.hora_actividad(p_dia integer, p_codigo text, p_hasta boolean)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select ((now() at time zone 'Europe/Madrid')::date
          + case when p_hasta then a.hasta else a.desde end) at time zone 'Europe/Madrid'
    from public.semanas s
    join public.actividades_semana a on a.tipo_semana = s.tipo_semana
   where s.numero = (p_dia - 1) / 7 + 1
     and a.dia_semana = (p_dia - 1) % 7 + 1
     and a.codigo = p_codigo;
$$;

-- ---------------------------------------------------------------------
-- Votar (una vez; en blanco con p_partido nulo)
-- ---------------------------------------------------------------------
create function public.votar_elecciones(p_partido bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo      public.personajes;
  v_dia     integer;
  v_semana  integer;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found then
    raise exception 'Necesitas un personaje para votar.';
  end if;
  select dia into v_dia from public.reloj where unico;
  v_semana := (v_dia - 1) / 7 + 1;

  if public.fase_actividad(v_dia, 'votacion') is distinct from 'hoy' then
    raise exception 'Hoy no hay elecciones.';
  end if;
  if now() >= public.hora_actividad(v_dia, 'votacion', true)
     or exists (select 1 from public.elecciones where pais_id = v_yo.pais_id and semana = v_semana) then
    raise exception 'Las urnas ya están cerradas.';
  end if;
  if p_partido is not null and not exists (
       select 1 from public.inscripciones
        where semana = v_semana and partido_id = p_partido
          and circunscripcion_id = v_yo.circunscripcion_id and proclamada) then
    raise exception 'Ese partido no se presenta en tu circunscripción.';
  end if;

  insert into public.elecciones_votantes (semana, personaje_id)
  values (v_semana, v_yo.id)
  on conflict do nothing;
  if not found then
    raise exception 'Ya has votado.';
  end if;
  insert into public.elecciones_papeletas (semana, circunscripcion_id, partido_id)
  values (v_semana, v_yo.circunscripcion_id, p_partido);
end;
$$;

-- ---------------------------------------------------------------------
-- Cierre de las urnas: votos de los ciudadanos IA + de los jugadores
-- ---------------------------------------------------------------------
create function public.escrutar(p_dia integer, p_desde timestamptz, p_hasta timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_semana  integer := (p_dia - 1) / 7 + 1;
  v_pais    smallint;
  v_id      bigint;
  v_votos   jsonb;
begin
  for v_pais in select id from public.paises loop
    v_id := null;
    insert into public.elecciones (pais_id, semana, dia, escrutinio_desde, escrutinio_hasta)
    values (v_pais, v_semana, p_dia, p_desde, greatest(p_desde, p_hasta))
    on conflict (pais_id, semana) do nothing
    returning id into v_id;
    if v_id is null then
      continue;
    end if;

    insert into public.elecciones_circunscripciones (eleccion_id, circunscripcion_id, electores, ritmo)
    select v_id, c.id, c.electores, round(0.6 + random()::numeric * 0.4, 3)
      from public.circunscripciones c where c.pais_id = v_pais;

    insert into public.elecciones_resultados (eleccion_id, circunscripcion_id, partido_id, votos, votos_jugadores, sesgo)
    select v_id, x.circ, x.partido, sum(x.votos)::integer, sum(x.jugadores)::integer,
           round(random()::numeric * 0.3 - 0.15, 3)
      from (select m.circunscripcion_id as circ, m.partido_id as partido, m.votos, 0 as jugadores
              from public.modelo_voto(0.03, true, v_semana) m
              join public.circunscripciones c on c.id = m.circunscripcion_id and c.pais_id = v_pais
            union all
            select pp.circunscripcion_id, pp.partido_id, 1, 1
              from public.elecciones_papeletas pp
              join public.circunscripciones c on c.id = pp.circunscripcion_id and c.pais_id = v_pais
             where pp.semana = v_semana) x
     group by x.circ, x.partido
    having sum(x.votos) > 0;

    select coalesce(jsonb_agg(jsonb_build_object('circ', circunscripcion_id, 'partido', partido_id, 'votos', votos)), '[]')
      into v_votos
      from public.elecciones_resultados where eleccion_id = v_id;

    update public.elecciones_resultados r
       set escanos = s.escanos
      from public.sainte_lague(v_votos) s
     where r.eleccion_id = v_id
       and r.circunscripcion_id = s.circunscripcion_id
       and r.partido_id = s.partido_id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Resultado: diputados electos y escaños del Congreso
-- ---------------------------------------------------------------------
create function public.proclamar_elecciones(p_eleccion bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e      public.elecciones;
  v_total  numeric;
begin
  select * into v_e from public.elecciones where id = p_eleccion for update;
  if not found or v_e.proclamada then
    return;
  end if;

  -- Electos: por orden de lista (solo quien sigue en el partido); si faltan, diputados IA
  insert into public.elecciones_electos (eleccion_id, circunscripcion_id, partido_id, puesto, personaje_id, nombre)
  select v_e.id, r.circunscripcion_id, r.partido_id, k, l.personaje_id,
         case when l.personaje_id is null then null else l.nombre end
    from public.elecciones_resultados r
   cross join lateral generate_series(1, r.escanos) k
    left join lateral (
      select l2.personaje_id, pe.nombre || ' ' || pe.apellidos as nombre
        from public.listas_electorales l2
        join public.personajes pe on pe.id = l2.personaje_id and pe.partido_id = l2.partido_id
       where l2.semana = v_e.semana and l2.partido_id = r.partido_id and l2.circunscripcion_id = r.circunscripcion_id
       order by l2.puesto
      offset k - 1 limit 1) l on true
   where r.eleccion_id = v_e.id and r.partido_id is not null and r.escanos > 0;

  -- El Congreso, de nuevo: cada partido ocupa un sector del hemiciclo, de
  -- izquierda a derecha según su ideología económica; dentro de su sector,
  -- los diputados jugadores se sientan delante
  update public.escanos set partido_id = null, personaje_id = null, preside = false
   where pais_id = v_e.pais_id;

  with filas (fila, n, base) as (values (1, 9, 0), (2, 12, 9), (3, 14, 21), (4, 17, 35)),
  asientos as (
    select (f.base + i + 1)::smallint as numero, f.fila, (i + 0.5) / f.n as angulo
      from filas f cross join generate_series(0, f.n - 1) i
  ),
  por_angulo as (
    select numero, fila, row_number() over (order by angulo, fila) as pos from asientos
  ),
  partidos_orden as (
    select r.partido_id, sum(r.escanos) as esc, pa.eje_economico
      from public.elecciones_resultados r
      join public.partidos pa on pa.id = r.partido_id
     where r.eleccion_id = v_e.id
     group by r.partido_id, pa.eje_economico
    having sum(r.escanos) > 0
  ),
  rangos as (
    select partido_id, esc, sum(esc) over (order by eje_economico, partido_id) - esc as desde
      from partidos_orden
  ),
  sitio as (
    select a.numero, r.partido_id,
           row_number() over (partition by r.partido_id order by a.fila, a.numero) as k
      from por_angulo a
      join rangos r on a.pos > r.desde and a.pos <= r.desde + r.esc
  ),
  diputados as (
    select partido_id, personaje_id,
           row_number() over (partition by partido_id order by (personaje_id is null), circunscripcion_id, puesto) as k
      from public.elecciones_electos where eleccion_id = v_e.id
  )
  update public.escanos e
     set partido_id = s.partido_id, personaje_id = d.personaje_id
    from sitio s
    left join diputados d on d.partido_id = s.partido_id and d.k = s.k
   where e.pais_id = v_e.pais_id and e.numero = s.numero;

  -- Aviso en el chat de cada partido que se presentaba
  select sum(votos) into v_total from public.elecciones_resultados where eleccion_id = v_e.id;

  insert into public.mensajes_partido (partido_id, personaje_id, autor, texto)
  select x.partido_id, null, 'Junta Electoral',
         left('Resultado de las elecciones: ' || x.escanos || case when x.escanos = 1 then ' escaño' else ' escaños' end
              || ', con ' || replace(to_char(x.votos, 'FM999,999,999'), ',', '.') || ' votos ('
              || replace(to_char(round(100 * x.votos / nullif(v_total, 0), 1), 'FM990.0'), '.', ',') || ' %).'
              || case when x.electos is not null then ' Diputados electos: ' || x.electos || '.' else '' end
              || case when x.ia > 0 then ' Además, ' || x.ia || case when x.ia = 1 then ' diputado IA' else ' diputados IA' end
                   || ' por falta de candidatos en las listas.' else '' end,
              500)
    from (
      select r.partido_id, sum(r.votos) as votos, sum(r.escanos) as escanos,
             (select string_agg(el.nombre, ', ' order by el.circunscripcion_id, el.puesto)
                from public.elecciones_electos el
               where el.eleccion_id = v_e.id and el.partido_id = r.partido_id and el.personaje_id is not null) as electos,
             (select count(*) from public.elecciones_electos el
               where el.eleccion_id = v_e.id and el.partido_id = r.partido_id and el.personaje_id is null) as ia
        from public.elecciones_resultados r
       where r.eleccion_id = v_e.id and r.partido_id is not null
       group by r.partido_id
    ) x;

  update public.elecciones set proclamada = true where id = v_e.id;
end;
$$;

-- ---------------------------------------------------------------------
-- Cada minuto (pg_cron): cerrar las urnas a su hora y proclamar al
-- terminar el escrutinio
-- ---------------------------------------------------------------------
create function public.noche_electoral_automatica()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia  integer;
  v_id   bigint;
begin
  select dia into v_dia from public.reloj where unico;
  if public.fase_actividad(v_dia, 'votacion') = 'hoy'
     and now() >= public.hora_actividad(v_dia, 'votacion', true) then
    perform public.escrutar(v_dia,
      public.hora_actividad(v_dia, 'escrutinio', false),
      public.hora_actividad(v_dia, 'escrutinio', true));
  end if;

  for v_id in select id from public.elecciones where not proclamada and now() >= escrutinio_hasta loop
    perform public.proclamar_elecciones(v_id);
  end loop;
end;
$$;

select cron.schedule('noche-electoral', '* * * * *', 'select public.noche_electoral_automatica()');

-- Al pasar de día (a medianoche o a mano) no puede quedar nada pendiente
create function public.cerrar_elecciones(p_dia integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id  bigint;
begin
  if public.fase_actividad(p_dia, 'votacion') = 'hoy' then
    perform public.escrutar(p_dia, now(), now());
  end if;
  for v_id in select id from public.elecciones where dia = p_dia and not proclamada loop
    perform public.proclamar_elecciones(v_id);
  end loop;
end;
$$;

-- Administración: cerrar las urnas ya; el escrutinio dura 10 minutos
create function public.cerrar_urnas_ahora()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia  integer;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede cerrar las urnas.';
  end if;
  select dia into v_dia from public.reloj where unico;
  if public.fase_actividad(v_dia, 'votacion') is distinct from 'hoy' then
    raise exception 'Hoy no hay elecciones: pasa al domingo de la semana electoral.';
  end if;
  if exists (select 1 from public.elecciones where semana = (v_dia - 1) / 7 + 1) then
    raise exception 'Las urnas ya están cerradas.';
  end if;
  perform public.escrutar(v_dia, now() + interval '30 seconds', now() + interval '10 minutes 30 seconds');
end;
$$;

-- ---------------------------------------------------------------------
-- Lo que se ve del escrutinio ahora mismo
-- ---------------------------------------------------------------------
create function public.escrutinio_visible(p_eleccion bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_e     public.elecciones;
  v_dur   numeric;
  v_res   jsonb;
begin
  select * into v_e from public.elecciones where id = p_eleccion;
  v_dur := greatest(extract(epoch from v_e.escrutinio_hasta - v_e.escrutinio_desde), 1);

  with circ as (
    select ec.circunscripcion_id as id, c.nombre, c.escanos, c.poblacion, ec.electores,
           case when v_e.proclamada or now() >= v_e.escrutinio_hasta then 1::numeric
                else least(1, greatest(0, extract(epoch from now() - v_e.escrutinio_desde) / (v_dur * ec.ritmo))) end as p
      from public.elecciones_circunscripciones ec
      join public.circunscripciones c on c.id = ec.circunscripcion_id
     where ec.eleccion_id = p_eleccion
  ),
  vis as (
    select r.circunscripcion_id as circ, r.partido_id, r.escanos, c.p,
           round(r.votos * c.p * (1 + r.sesgo * (1 - c.p)))::integer as votos
      from public.elecciones_resultados r
      join circ c on c.id = r.circunscripcion_id
     where r.eleccion_id = p_eleccion
  ),
  proy as (
    select * from public.sainte_lague(
      (select coalesce(jsonb_agg(jsonb_build_object('circ', circ, 'partido', partido_id, 'votos', votos)), '[]') from vis))
  )
  select jsonb_build_object(
    'escrutado', (select round(100 * sum(p * electores) / nullif(sum(electores), 0), 1) from circ),
    'circunscripciones', (
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'nombre', c.nombre, 'escanos', c.escanos, 'electores', c.electores,
               'escrutado', round(100 * c.p, 1),
               'blanco', coalesce((select v.votos from vis v where v.circ = c.id and v.partido_id is null), 0),
               'partidos', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'id', v.partido_id, 'votos', v.votos,
                          'escanos', case when c.p >= 1 then v.escanos else coalesce(pr.escanos, 0) end)
                        order by v.votos desc)
                   from vis v
                   left join proy pr on pr.circunscripcion_id = v.circ and pr.partido_id = v.partido_id
                  where v.circ = c.id and v.partido_id is not null), '[]'))
             order by c.poblacion desc)
        from circ c),
    'partidos', coalesce((
      select jsonb_agg(jsonb_build_object('id', pa.id, 'siglas', pa.siglas, 'nombre', pa.nombre,
                                          'color', pa.color, 'logo', pa.logo, 'eje', pa.eje_economico))
        from public.partidos pa
       where pa.id in (select partido_id from public.elecciones_resultados where eleccion_id = p_eleccion)), '[]'),
    'electos', case when v_e.proclamada then (
      select jsonb_agg(jsonb_build_object('circ', circunscripcion_id, 'partido', partido_id, 'puesto', puesto, 'nombre', nombre)
                       order by circunscripcion_id, partido_id, puesto)
        from public.elecciones_electos where eleccion_id = p_eleccion) end
  ) into v_res;
  return v_res;
end;
$$;

-- ---------------------------------------------------------------------
-- Para el jugador: votación de hoy o noche electoral (también el lunes)
-- ---------------------------------------------------------------------
create function public.elecciones_hoy()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_yo      public.personajes;
  v_dia     integer;
  v_semana  integer;
  v_fase    text;
  v_e       public.elecciones;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found then
    return null;
  end if;
  select dia into v_dia from public.reloj where unico;
  v_semana := (v_dia - 1) / 7 + 1;
  v_fase := public.fase_actividad(v_dia, 'votacion');

  select * into v_e from public.elecciones
   where pais_id = v_yo.pais_id and dia >= v_dia - 1
   order by dia desc limit 1;
  if v_e.id is null and v_fase is distinct from 'hoy' then
    return null;
  end if;

  return jsonb_build_object(
    'ahora', now(),
    'nombre', (select nombre from public.semanas where numero = coalesce(v_e.semana, v_semana)),
    'hoy', coalesce(v_e.dia, v_dia) = v_dia,
    'cierre', case when v_fase = 'hoy' then public.hora_actividad(v_dia, 'votacion', true) end,
    'escrutinio_desde', coalesce(v_e.escrutinio_desde, public.hora_actividad(v_dia, 'escrutinio', false)),
    'escrutinio_hasta', coalesce(v_e.escrutinio_hasta, public.hora_actividad(v_dia, 'escrutinio', true)),
    'cerrada', v_e.id is not null,
    'proclamada', coalesce(v_e.proclamada, false),
    'he_votado', exists (select 1 from public.elecciones_votantes
                          where semana = coalesce(v_e.semana, v_semana) and personaje_id = v_yo.id),
    'mi_circunscripcion', (select jsonb_build_object('id', c.id, 'nombre', c.nombre, 'escanos', c.escanos)
                             from public.circunscripciones c where c.id = v_yo.circunscripcion_id),
    'papeletas', case when v_e.id is null then coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', pa.id, 'siglas', pa.siglas, 'nombre', pa.nombre, 'color', pa.color, 'logo', pa.logo,
               'candidatos', (select coalesce(jsonb_agg(pe.nombre || ' ' || pe.apellidos order by l.puesto), '[]')
                                from public.listas_electorales l
                                join public.personajes pe on pe.id = l.personaje_id and pe.partido_id = l.partido_id
                               where l.semana = v_semana and l.partido_id = pa.id
                                 and l.circunscripcion_id = v_yo.circunscripcion_id))
             order by pa.siglas)
        from public.inscripciones i
        join public.partidos pa on pa.id = i.partido_id
       where i.semana = v_semana and i.circunscripcion_id = v_yo.circunscripcion_id and i.proclamada), '[]') end,
    'escrutinio', case when v_e.id is not null and now() >= v_e.escrutinio_desde
                       then public.escrutinio_visible(v_e.id) end
  );
end;
$$;

-- ---------------------------------------------------------------------
-- El cambio de día cierra las elecciones si eran hoy
-- ---------------------------------------------------------------------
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
  -- que había), luego lo que los stands, los afiliados y TicTac han dado a
  -- conocer el partido, las primarias, la inscripción, el debate y las
  -- elecciones si eran hoy
  perform public.contar_avales(v_dia);
  perform public.popularidad_por_stands(v_dia);
  perform public.popularidad_por_afiliados();
  perform public.tictac_dia(v_dia);
  perform public.resolver_primarias(v_dia);
  perform public.cerrar_inscripcion(v_dia);
  perform public.resolver_debate(v_dia);
  perform public.cerrar_elecciones(v_dia);

  update public.reloj
     set dia = dia + 1, dia_empezado_en = now()
   where unico
   returning dia into v_dia;

  -- La encuesta del día nuevo, con cómo ha quedado todo; y, si toca, el debate
  perform public.publicar_encuesta(v_dia);
  perform public.preparar_debate(v_dia);

  insert into public.historial_dias (dia, forzado_por) values (v_dia, p_forzado_por);
  return v_dia;
end;
$$;

-- Reiniciar la partida también borra las elecciones
create or replace function public.reiniciar_partida()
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

  -- Sin encuestas, debates ni elecciones
  delete from public.encuestas where id is not null;
  delete from public.debates where id is not null;
  delete from public.elecciones where id is not null;
  delete from public.elecciones_votantes where semana is not null;
  delete from public.elecciones_papeletas where id is not null;

  -- Chirper vacío (también las cuentas personales)
  delete from public.cuentas_chirper where id is not null;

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

  -- La encuesta del primer día
  perform public.publicar_encuesta(1);
end;
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
revoke execute on function public.hora_actividad(integer, text, boolean) from public, anon, authenticated;
revoke execute on function public.escrutar(integer, timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.proclamar_elecciones(bigint) from public, anon, authenticated;
revoke execute on function public.noche_electoral_automatica() from public, anon, authenticated;
revoke execute on function public.cerrar_elecciones(integer) from public, anon, authenticated;
revoke execute on function public.escrutinio_visible(bigint) from public, anon, authenticated;

revoke execute on function public.votar_elecciones(bigint) from public, anon;
revoke execute on function public.elecciones_hoy() from public, anon;
revoke execute on function public.cerrar_urnas_ahora() from public, anon;
grant execute on function public.votar_elecciones(bigint) to authenticated;
grant execute on function public.elecciones_hoy() to authenticated;
grant execute on function public.cerrar_urnas_ahora() to authenticated;
