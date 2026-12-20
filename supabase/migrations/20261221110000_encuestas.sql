-- =====================================================================
-- Preocupaciones de la ciudadanía, modelo de voto y encuesta diaria
-- (docs/DISENO.md §7.5 y §8.2)
--
-- Preocupaciones
--   · Cada circunscripción tiene el % de ciudadanos que menciona cada
--     problema entre los principales (pueden mencionar varios). La media
--     nacional, ponderada por electores, da los temas que más preocupan.
--     Los 4 primeros serán los bloques del debate.
--
-- Modelo de voto (el mismo para las encuestas y para el domingo)
--   · En cada circunscripción solo vota a un partido quien lo CONOCE
--     (popularidad). De ellos, le votan más cuanto más se parece su
--     programa a la circunscripción (afinidad).
--       potencial = electores × popularidad × (0,2 + 0,8 × afinidad^1,5) × 0,7
--   · Si la suma pasa del 72 % de los electores se reparte a escala (la
--     gente que conoce varios partidos solo vota a uno).
--   · Un 1,5 % de los votantes vota en blanco.
--   · Voto útil: un partido por debajo de lo que hace falta para un
--     escaño (1 / (2 × escaños) de los votos) pierde un 25 % de sus
--     votos, que van al partido más cercano en ideología que sí llega
--     (si está a menos de 100 puntos; si no, se abstienen).
--   · Azar: cada partido ± un % en cada circunscripción.
--   · Escaños: Sainte-Laguë en cada circunscripción.
--
-- Encuesta
--   · Cada noche, al cambiar de día, el Instituto Astoriano de Opinión
--     publica una encuesta: estimación de voto y escaños, participación,
--     cuánto se conoce a cada partido y los principales problemas.
--   · Usa el modelo con más azar (error de muestreo).
--   · Si ya se han proclamado las candidaturas de la semana, solo cuenta
--     cada partido donde se presenta.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Preocupaciones
-- ---------------------------------------------------------------------
create table public.preocupaciones (
  codigo       text primary key,
  nombre       text not null,
  descripcion  text not null
);

comment on table public.preocupaciones is 'Problemas que pueden preocupar a la ciudadanía.';

create table public.preocupaciones_circunscripcion (
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  preocupacion        text not null references public.preocupaciones (codigo) on delete cascade,
  porcentaje          numeric(5, 2) not null check (porcentaje between 0 and 100),
  primary key (circunscripcion_id, preocupacion)
);

comment on table public.preocupaciones_circunscripcion is 'Interna: % de los ciudadanos de cada circunscripción que menciona cada problema entre los principales.';

insert into public.preocupaciones (codigo, nombre, descripcion) values
  ('economia',     'Economía',          'El paro, los precios y los salarios.'),
  ('sociedad',     'Sociedad',          'La convivencia, las libertades y los derechos civiles.'),
  ('reparaciones', 'Reparaciones',      'Justicia y reparación para las víctimas de la dictadura.'),
  ('politica',     'Política',          'Las instituciones, la nueva Constitución y los políticos.'),
  ('vivienda',     'Vivienda',          'El precio y el acceso a la vivienda.'),
  ('seguridad',    'Seguridad',         'La delincuencia y el orden público.'),
  ('sanidad',      'Sanidad',           'Los hospitales, los centros de salud y las listas de espera.'),
  ('educacion',    'Educación',         'Las escuelas, los institutos y la universidad.'),
  ('medioambiente','Medio ambiente',    'La contaminación, el campo y el paisaje.');

insert into public.preocupaciones_circunscripcion (circunscripcion_id, preocupacion, porcentaje)
select c.id, v.preocupacion, v.porcentaje
  from (values
    ('alcacer',  'economia', 52), ('alcacer',  'sociedad', 38), ('alcacer',  'reparaciones', 35), ('alcacer',  'politica', 28),
    ('alcacer',  'vivienda', 30), ('alcacer',  'seguridad', 18), ('alcacer',  'sanidad', 14), ('alcacer',  'educacion', 10), ('alcacer',  'medioambiente', 9),
    ('aldama',   'economia', 58), ('aldama',   'sociedad', 30), ('aldama',   'reparaciones', 22), ('aldama',   'politica', 24),
    ('aldama',   'vivienda', 8),  ('aldama',   'seguridad', 25), ('aldama',   'sanidad', 18), ('aldama',   'educacion', 8),  ('aldama',   'medioambiente', 6),
    ('silves',   'economia', 45), ('silves',   'sociedad', 36), ('silves',   'reparaciones', 55), ('silves',   'politica', 26),
    ('silves',   'vivienda', 12), ('silves',   'seguridad', 8),  ('silves',   'sanidad', 16), ('silves',   'educacion', 12), ('silves',   'medioambiente', 10),
    ('haria',    'economia', 60), ('haria',    'sociedad', 28), ('haria',    'reparaciones', 22), ('haria',    'politica', 25),
    ('haria',    'vivienda', 26), ('haria',    'seguridad', 18), ('haria',    'sanidad', 12), ('haria',    'educacion', 8),  ('haria',    'medioambiente', 16),
    ('monsaraz', 'economia', 62), ('monsaraz', 'sociedad', 26), ('monsaraz', 'reparaciones', 40), ('monsaraz', 'politica', 22),
    ('monsaraz', 'vivienda', 6),  ('monsaraz', 'seguridad', 8),  ('monsaraz', 'sanidad', 20), ('monsaraz', 'educacion', 8),  ('monsaraz', 'medioambiente', 12),
    ('monreal',  'economia', 50), ('monreal',  'sociedad', 32), ('monreal',  'reparaciones', 15), ('monreal',  'politica', 26),
    ('monreal',  'vivienda', 5),  ('monreal',  'seguridad', 34), ('monreal',  'sanidad', 22), ('monreal',  'educacion', 8),  ('monreal',  'medioambiente', 6)
  ) as v (circ, preocupacion, porcentaje)
  join public.circunscripciones c on c.codigo = v.circ;

alter table public.preocupaciones enable row level security;
alter table public.preocupaciones_circunscripcion enable row level security;
revoke all on public.preocupaciones, public.preocupaciones_circunscripcion from anon, authenticated;

-- Media nacional (ponderada por electores), de más a menos
create function public.preocupaciones_nacionales()
returns table (codigo text, nombre text, porcentaje numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select p.codigo, p.nombre,
         round(sum(pc.porcentaje * c.electores) / sum(c.electores), 1)
    from public.preocupaciones p
    join public.preocupaciones_circunscripcion pc on pc.preocupacion = p.codigo
    join public.circunscripciones c on c.id = pc.circunscripcion_id
   group by p.codigo, p.nombre
   order by 3 desc, p.codigo;
$$;

-- ---------------------------------------------------------------------
-- Modelo de voto: votos de cada partido en cada circunscripción
--   p_ruido: azar de cada partido (0,05 = ±5 %)
--   p_solo_proclamadas: contar solo dónde se ha proclamado la candidatura
--                       de esa semana
-- Devuelve también una fila por circunscripción con partido_id nulo:
-- los votos en blanco.
-- ---------------------------------------------------------------------
create function public.modelo_voto(p_ruido numeric, p_solo_proclamadas boolean, p_semana integer)
returns table (circunscripcion_id smallint, partido_id bigint, votos integer)
language sql
volatile
security definer
set search_path = ''
as $$
  with cand as materialized (
    select c.id as circ, c.electores, c.escanos, pa.id as partido,
           pa.eje_economico as e1, pa.eje_politico as e2, pa.eje_social as e3,
           c.electores * public.popularidad_de(pa.id, c.id) / 100.0
             * (0.2 + 0.8 * power(public.afinidad(pa.id, c.id), 1.5)) * 0.7
             * (1 + p_ruido * (random()::numeric * 2 - 1)) as v
      from public.circunscripciones c
      join public.partidos pa on pa.pais_id = c.pais_id
     where not p_solo_proclamadas
        or exists (select 1 from public.inscripciones i
                    where i.semana = p_semana and i.partido_id = pa.id
                      and i.circunscripcion_id = c.id and i.proclamada)
  ), escala as materialized (
    select circ, least(1, max(electores) * 0.72 / nullif(sum(v), 0)) as f
      from cand group by circ
  ), escalado as materialized (
    select ca.*, ca.v * e.f as w,
           ca.v * e.f / nullif(sum(ca.v * e.f) over (partition by ca.circ), 0) as cuota,
           1.0 / (2 * ca.escanos) as umbral
      from cand ca join escala e on e.circ = ca.circ
  ), destino as materialized (
    -- Voto útil: a quién va el 25 % de los votos de cada partido que no llega
    select s.circ, s.partido as de, s.w * 0.25 as v,
           (select b.partido from escalado b
             where b.circ = s.circ and b.cuota >= b.umbral
               and sqrt(power(b.e1 - s.e1, 2) + power(b.e2 - s.e2, 2) + power(b.e3 - s.e3, 2)) < 100
             order by sqrt(power(b.e1 - s.e1, 2) + power(b.e2 - s.e2, 2) + power(b.e3 - s.e3, 2)), b.w desc
             limit 1) as a
      from escalado s
     where s.cuota < s.umbral
       and exists (select 1 from escalado b where b.circ = s.circ and b.cuota >= b.umbral)
  ), final as (
    select s.circ, s.partido,
           s.w - coalesce((select sum(d.v) from destino d where d.de = s.partido and d.circ = s.circ), 0)
               + coalesce((select sum(d.v) from destino d where d.a = s.partido and d.circ = s.circ), 0) as v
      from escalado s
  )
  select circ::smallint, partido, round(v)::integer from final
  union all
  select circ::smallint, null::bigint, round(sum(v) * 0.015)::integer from final group by circ;
$$;

comment on function public.modelo_voto(numeric, boolean, integer) is 'Interna: votos de cada partido en cada circunscripción (popularidad × afinidad, voto útil y azar). Partido nulo = votos en blanco.';

-- ---------------------------------------------------------------------
-- Reparto de escaños con Sainte-Laguë. p_votos: [{circ, partido, votos}]
-- ---------------------------------------------------------------------
create function public.sainte_lague(p_votos jsonb)
returns table (circunscripcion_id smallint, partido_id bigint, escanos integer)
language sql
immutable
set search_path = ''
as $$
  with v as (
    select (x->>'circ')::smallint as circ, (x->>'partido')::bigint as partido, (x->>'votos')::numeric as votos
      from jsonb_array_elements(p_votos) x
     where x->>'partido' is not null and (x->>'votos')::numeric > 0
  ), cocientes as (
    select v.circ, v.partido, v.votos / (2 * k - 1) as q, v.votos, c.escanos
      from v
      join public.circunscripciones c on c.id = v.circ
     cross join lateral generate_series(1, c.escanos) k
  ), orden as (
    select circ, partido, escanos,
           row_number() over (partition by circ order by q desc, votos desc, partido) as n
      from cocientes
  )
  select circ, partido, count(*)::integer from orden where n <= escanos group by circ, partido;
$$;

comment on function public.sainte_lague(jsonb) is 'Interna: reparte los escaños de cada circunscripción con el método Sainte-Laguë.';

-- ---------------------------------------------------------------------
-- Encuestas publicadas
-- ---------------------------------------------------------------------
create table public.encuestas (
  id             bigint generated always as identity primary key,
  pais_id        smallint not null references public.paises (id),
  dia            integer not null,          -- día en que se publica
  publicada_en   timestamptz not null default now(),
  entrevistas    integer not null,
  participacion  numeric(5, 2) not null,    -- % de los electores
  unique (pais_id, dia)
);

create table public.encuestas_partidos (
  encuesta_id   bigint not null references public.encuestas (id) on delete cascade,
  partido_id    bigint references public.partidos (id) on delete set null,
  siglas        text not null,
  nombre        text not null,
  color         text not null,
  logo          jsonb not null,
  voto          numeric(5, 2) not null,     -- % de los votos válidos
  escanos       integer not null,
  conocimiento  numeric(5, 2) not null,     -- % de los electores que lo conoce
  primary key (encuesta_id, siglas)
);

create table public.encuestas_preocupaciones (
  encuesta_id  bigint not null references public.encuestas (id) on delete cascade,
  orden        smallint not null,
  codigo       text not null,
  nombre       text not null,
  porcentaje   numeric(5, 2) not null,
  primary key (encuesta_id, orden)
);

comment on table public.encuestas is 'Encuestas del Instituto Astoriano de Opinión, una por día.';

alter table public.encuestas enable row level security;
alter table public.encuestas_partidos enable row level security;
alter table public.encuestas_preocupaciones enable row level security;
revoke all on public.encuestas, public.encuestas_partidos, public.encuestas_preocupaciones from anon, authenticated;
grant select on public.encuestas, public.encuestas_partidos, public.encuestas_preocupaciones to authenticated;
create policy "Todos ven las encuestas" on public.encuestas for select to authenticated using (true);
create policy "Todos ven los partidos de las encuestas" on public.encuestas_partidos for select to authenticated using (true);
create policy "Todos ven las preocupaciones de las encuestas" on public.encuestas_preocupaciones for select to authenticated using (true);

-- ---------------------------------------------------------------------
-- Hacer y publicar la encuesta del día p_dia
-- ---------------------------------------------------------------------
create function public.publicar_encuesta(p_dia integer)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pais      smallint;
  v_semana    integer := (p_dia - 1) / 7 + 1;
  v_proclam   boolean;
  v_votos     jsonb;
  v_validos   numeric;
  v_id        bigint;
begin
  for v_pais in select id from public.paises loop
    -- ¿Ya hay candidaturas proclamadas esta semana?
    v_proclam := exists (select 1 from public.inscripciones i join public.partidos pa on pa.id = i.partido_id
                          where i.semana = v_semana and i.proclamada and pa.pais_id = v_pais);

    select coalesce(jsonb_agg(jsonb_build_object('circ', m.circunscripcion_id, 'partido', m.partido_id, 'votos', m.votos)), '[]')
      into v_votos
      from public.modelo_voto(0.12, v_proclam, v_semana) m
      join public.circunscripciones c on c.id = m.circunscripcion_id and c.pais_id = v_pais;

    select coalesce(sum((x->>'votos')::numeric), 0) into v_validos from jsonb_array_elements(v_votos) x;

    insert into public.encuestas (pais_id, dia, entrevistas, participacion)
    values (v_pais, p_dia, 2400 + floor(random() * 1200)::integer,
            round(100 * v_validos / nullif((select sum(electores) from public.circunscripciones where pais_id = v_pais), 0), 2))
    on conflict (pais_id, dia) do nothing
    returning id into v_id;
    if v_id is null then
      continue;
    end if;

    insert into public.encuestas_partidos (encuesta_id, partido_id, siglas, nombre, color, logo, voto, escanos, conocimiento)
    select v_id, pa.id, pa.siglas, pa.nombre, pa.color, pa.logo,
           coalesce(round(100 * (select sum((x->>'votos')::numeric) from jsonb_array_elements(v_votos) x
                                  where (x->>'partido')::bigint = pa.id) / nullif(v_validos, 0), 2), 0),
           coalesce((select sum(s.escanos) from public.sainte_lague(v_votos) s where s.partido_id = pa.id), 0)::integer,
           round((select sum(public.popularidad_de(pa.id, c.id) * c.electores) / sum(c.electores)
                    from public.circunscripciones c where c.pais_id = v_pais), 2)
      from public.partidos pa
     where pa.pais_id = v_pais;

    insert into public.encuestas_preocupaciones (encuesta_id, orden, codigo, nombre, porcentaje)
    select v_id, row_number() over (order by n.porcentaje desc, n.codigo), n.codigo, n.nombre,
           -- error de muestreo: ±1,5 puntos
           greatest(0, round(n.porcentaje + (random()::numeric * 3 - 1.5), 1))
      from public.preocupaciones_nacionales() n;
  end loop;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- El cambio de día publica la encuesta del día que empieza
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
  -- conocer el partido, las primarias y la inscripción si eran hoy
  perform public.contar_avales(v_dia);
  perform public.popularidad_por_stands(v_dia);
  perform public.popularidad_por_afiliados();
  perform public.tictac_dia(v_dia);
  perform public.resolver_primarias(v_dia);
  perform public.cerrar_inscripcion(v_dia);

  update public.reloj
     set dia = dia + 1, dia_empezado_en = now()
   where unico
   returning dia into v_dia;

  -- La encuesta del día nuevo, con cómo ha quedado todo
  perform public.publicar_encuesta(v_dia);

  insert into public.historial_dias (dia, forzado_por) values (v_dia, p_forzado_por);
  return v_dia;
end;
$$;

-- Reiniciar la partida también borra las encuestas (y publica la del día 1)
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

  -- Sin encuestas
  delete from public.encuestas where id is not null;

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
revoke execute on function public.preocupaciones_nacionales() from public, anon, authenticated;
revoke execute on function public.modelo_voto(numeric, boolean, integer) from public, anon, authenticated;
revoke execute on function public.sainte_lague(jsonb) from public, anon, authenticated;
revoke execute on function public.publicar_encuesta(integer) from public, anon, authenticated;

-- La primera encuesta, para hoy
select public.publicar_encuesta((select dia from public.reloj where unico));
