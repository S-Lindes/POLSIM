-- =====================================================================
-- Personas y partidos IA (para probar la partida)
--
--   · Personas IA: personajes sin cuenta de jugador (es_ia). Tienen
--     nombre, ocupación, ciudad e ideología como cualquier personaje.
--   · Partidos IA: los fundan y dirigen personas IA. Hacen solos la
--     semana electoral (al terminar cada día):
--       - lunes a jueves recogen avales en las circunscripciones donde
--         encajan mejor (y siempre en la más poblada);
--       - en precampaña y campaña se dan a conocer allí;
--       - el jueves hacen sus listas y el viernes se inscriben donde
--         tienen los avales;
--       - en el debate están presentes (sin voz).
--   · Los afiliados IA (de cualquier partido) votan en las primarias si
--     hay candidatos, con preferencia por los de más influencia.
--   · Un administrador crea partidos IA, añade afiliados IA a su partido
--     o lo borra todo (en «Administración»). Reiniciar la partida también
--     borra las personas IA.
-- =====================================================================

alter table public.personajes alter column user_id drop not null;
alter table public.personajes add column es_ia boolean not null default false;
alter table public.personajes add constraint personajes_ia_sin_cuenta check (es_ia = (user_id is null));
comment on column public.personajes.es_ia is 'Persona IA: no tiene jugador detrás.';

alter table public.partidos add column es_ia boolean not null default false;
comment on column public.partidos.es_ia is 'Partido IA: lo dirige la IA y hace solo la semana electoral.';

create table public.avales_ia (
  partido_id          bigint not null references public.partidos (id) on delete cascade,
  dia                 integer not null,
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  avales              integer not null check (avales >= 0),
  primary key (partido_id, dia, circunscripcion_id)
);

comment on table public.avales_ia is 'Avales que recogen los partidos IA cada día.';

alter table public.avales_ia enable row level security;
revoke all on public.avales_ia from anon, authenticated;

-- Los avales de los partidos IA cuentan como los demás
create or replace function public.avales_conseguidos(p_partido bigint, p_circunscripcion smallint, p_dia integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  with s as (select (p_dia - 1) / 7 * 7 + 1 as lunes)
  select (coalesce((select sum(r.avales) from public.recogida_avales r, s
                     where r.partido_id = p_partido and r.circunscripcion_id = p_circunscripcion
                       and r.dia between s.lunes and p_dia and r.avales is not null), 0)
        + coalesce((select sum(a.avales) from public.avales_stands a, s
                     where a.partido_id = p_partido and a.circunscripcion_id = p_circunscripcion
                       and a.dia between s.lunes and p_dia), 0)
        + coalesce((select sum(w.avales) from public.avales_web w, s
                     where w.partido_id = p_partido and w.circunscripcion_id = p_circunscripcion
                       and w.dia between s.lunes and p_dia), 0)
        + coalesce((select sum(i.avales) from public.avales_ia i, s
                     where i.partido_id = p_partido and i.circunscripcion_id = p_circunscripcion
                       and i.dia between s.lunes and p_dia), 0))::integer;
$$;

-- ¿Hay hoy esta actividad? (las de varios días también)
create function public.actividad_hoy(p_dia integer, p_codigo text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.semanas s
      join public.actividades_semana a on a.tipo_semana = s.tipo_semana
     where s.numero = (p_dia - 1) / 7 + 1
       and a.dia_semana = (p_dia - 1) % 7 + 1
       and a.codigo = p_codigo);
$$;

-- ---------------------------------------------------------------------
-- Crear una persona IA
-- ---------------------------------------------------------------------
create function public.crear_persona_ia(p_pais smallint, p_partido bigint, p_eco smallint, p_pol smallint, p_soc smallint,
                                        p_circunscripcion smallint, p_influencia_extra integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hombres   text[] := array['Antonio', 'Manuel', 'José', 'Francisco', 'David', 'Juan', 'Javier', 'Daniel', 'Carlos',
                              'Jesús', 'Alejandro', 'Miguel', 'Rafael', 'Pablo', 'Pedro', 'Ángel', 'Fernando', 'Luis',
                              'Jorge', 'Alberto', 'Álvaro', 'Diego', 'Adrián', 'Raúl', 'Enrique', 'Ramón', 'Vicente',
                              'Andrés', 'Joaquín', 'Santiago', 'Víctor', 'Rubén', 'Óscar', 'Gonzalo', 'Martín', 'Hugo',
                              'Mario', 'Tomás', 'Emilio', 'Julián', 'Agustín', 'Ignacio', 'Lorenzo', 'Esteban', 'Germán'];
  v_mujeres   text[] := array['María', 'Carmen', 'Ana', 'Isabel', 'Laura', 'Cristina', 'Marta', 'Lucía', 'Elena', 'Pilar',
                              'Paula', 'Sara', 'Raquel', 'Rosa', 'Beatriz', 'Silvia', 'Patricia', 'Teresa', 'Alicia',
                              'Nuria', 'Irene', 'Julia', 'Clara', 'Inés', 'Sofía', 'Rocío', 'Lorena', 'Mercedes',
                              'Victoria', 'Adriana', 'Natalia', 'Eva', 'Alba', 'Noelia', 'Begoña', 'Amparo', 'Gloria',
                              'Olga', 'Susana', 'Concepción'];
  v_lista_ap  text[] := array['García', 'Fernández', 'González', 'Rodríguez', 'López', 'Martínez', 'Sánchez', 'Pérez',
                              'Gómez', 'Martín', 'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez',
                              'Romero', 'Alonso', 'Gutiérrez', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos',
                              'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina', 'Morales', 'Suárez', 'Ortega', 'Delgado',
                              'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Núñez', 'Iglesias', 'Medina', 'Garrido',
                              'Cortés', 'Castillo', 'Santos', 'Lozano', 'Guerrero', 'Cano', 'Prieto', 'Méndez', 'Cruz',
                              'Calvo', 'Gallego', 'Vidal', 'León', 'Márquez', 'Herrera', 'Peña', 'Flores', 'Cabrera',
                              'Campos', 'Vega', 'Fuentes', 'Carrasco', 'Caballero', 'Reyes', 'Nieto', 'Aguilar',
                              'Pascual', 'Santana', 'Herrero', 'Montero', 'Hidalgo', 'Ibáñez', 'Ferrer', 'Durán',
                              'Benítez', 'Mora', 'Vargas', 'Arias', 'Carmona', 'Crespo', 'Román', 'Pastor', 'Soto',
                              'Velasco', 'Moya', 'Soler', 'Parra', 'Esteban', 'Bravo', 'Gallardo', 'Rojas', 'Aranda'];
  v_genero    text := case when random() < 0.5 then 'hombre' else 'mujer' end;
  v_nombre    text;
  v_apellidos text;
  v_circ      smallint;
  v_ciudad    smallint;
  v_ocup      public.ocupaciones;
  v_id        uuid;
  v_n         integer := 0;
begin
  loop
    v_nombre := case when v_genero = 'hombre'
                     then v_hombres[1 + floor(random() * array_length(v_hombres, 1))::integer]
                     else v_mujeres[1 + floor(random() * array_length(v_mujeres, 1))::integer] end;
    v_apellidos := v_lista_ap[1 + floor(random() * array_length(v_lista_ap, 1))::integer] || ' '
                || v_lista_ap[1 + floor(random() * array_length(v_lista_ap, 1))::integer];
    v_n := v_n + 1;
    exit when v_n > 20 or not exists (
      select 1 from public.personajes
       where pais_id = p_pais and lower(nombre) = lower(v_nombre) and lower(apellidos) = lower(v_apellidos));
  end loop;

  -- Dónde vive: al azar, según los electores (o donde se pida)
  v_circ := coalesce(p_circunscripcion,
    (select id from public.circunscripciones where pais_id = p_pais
      order by -ln(1 - random()) / electores limit 1));
  select id into v_ciudad from public.ciudades where circunscripcion_id = v_circ
   order by -ln(1 - random()) / poblacion limit 1;
  select * into v_ocup from public.ocupaciones order by random() limit 1;

  insert into public.personajes
    (user_id, es_ia, pais_id, nombre, apellidos, genero, edad, ocupacion, influencia, patrimonio,
     eje_economico, eje_politico, eje_social, circunscripcion_id, ciudad_id, bienvenida_vista,
     partido_id, afiliado_en)
  values
    (null, true, p_pais, v_nombre, v_apellidos, v_genero, 25 + floor(random() * 46)::smallint, v_ocup.codigo,
     v_ocup.influencia_inicial + coalesce(p_influencia_extra, 0), v_ocup.patrimonio_inicial,
     greatest(-100, least(100, p_eco + floor(random() * 31)::integer - 15)),
     greatest(-100, least(100, p_pol + floor(random() * 31)::integer - 15)),
     greatest(-100, least(100, p_soc + floor(random() * 31)::integer - 15)),
     v_circ, v_ciudad, true,
     p_partido, case when p_partido is null then null else now() end)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Crear partidos IA (cada uno con 6 a 9 afiliados IA)
-- ---------------------------------------------------------------------
create function public.crear_partidos_ia(p_cuantos integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pais     smallint;
  v_p        record;
  v_lider    uuid;
  v_partido  bigint;
  v_sede     smallint;
  v_hechos   integer := 0;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede crear partidos IA.';
  end if;
  if p_cuantos is null or p_cuantos < 1 or p_cuantos > 8 then
    raise exception 'Se pueden crear de 1 a 8 partidos IA a la vez.';
  end if;
  v_pais := coalesce((select pais_id from public.personajes where user_id = auth.uid()),
                     (select min(id) from public.paises));

  for v_p in
    select * from (values
      ('Partido Socialista de Astoria', 'PSA',  '#C8102E', 'circulo',  'rosa',      -55,  10, -35),
      ('Alianza Liberal',               'AL',   '#F2B705', 'hexagono', 'gaviota',    65,  40,  10),
      ('Unión Conservadora',            'UC',   '#1F5AA6', 'escudo',   'balanza',    45, -20,  55),
      ('Izquierda Republicana',         'IR',   '#6A2C91', 'rombo',    'estrella',  -75,  30, -55),
      ('Partido del Orden',             'PO',   '#13294B', 'escudo',   'llama',      20, -65,  70),
      ('Partido Agrario',               'PAG',  '#6D4C41', 'cuadrado', 'espiga',    -10, -10,  35),
      ('Ecologistas de Astoria',        'EDA',  '#0E8C8C', 'circulo',  'arbol',     -35,  45, -45),
      ('Centro Democrático',            'CD',   '#E8710A', 'circulo',  'sol',        10,  20,   0)
    ) t (nombre, siglas, color, forma, simbolo, eco, pol, soc)
    where not exists (select 1 from public.partidos pa
                       where pa.pais_id = v_pais and (upper(pa.siglas) = t.siglas or lower(pa.nombre) = lower(t.nombre)))
    order by random()
    limit p_cuantos
  loop
    -- Sede: una ciudad al azar (según su población)
    select ci.id into v_sede from public.ciudades ci
      join public.circunscripciones c on c.id = ci.circunscripcion_id and c.pais_id = v_pais
     order by -ln(1 - random()) / ci.poblacion limit 1;

    v_lider := public.crear_persona_ia(v_pais, null, v_p.eco::smallint, v_p.pol::smallint, v_p.soc::smallint,
                                       (select circunscripcion_id from public.ciudades where id = v_sede), 25);
    insert into public.partidos (pais_id, nombre, siglas, color, logo, sede_ciudad_id, abierto,
                                 eje_economico, eje_politico, eje_social, fundador_id, lider_id, es_ia)
    values (v_pais, v_p.nombre, v_p.siglas, v_p.color,
            jsonb_build_object('forma', v_p.forma, 'simbolo', v_p.simbolo, 'secundario', '#FFFFFF', 'siglas', true),
            v_sede, true, v_p.eco, v_p.pol, v_p.soc, v_lider, v_lider, true)
    returning id into v_partido;
    update public.personajes set partido_id = v_partido, afiliado_en = now() where id = v_lider;

    for i in 1 .. 5 + floor(random() * 4)::integer loop
      perform public.crear_persona_ia(v_pais, v_partido, v_p.eco::smallint, v_p.pol::smallint, v_p.soc::smallint, null, 0);
    end loop;
    v_hechos := v_hechos + 1;
  end loop;

  if v_hechos = 0 then
    raise exception 'Ya existen todos los partidos IA disponibles.';
  end if;
  return v_hechos;
end;
$$;

-- ---------------------------------------------------------------------
-- Añadir afiliados IA al partido del administrador
-- ---------------------------------------------------------------------
create function public.anadir_afiliados_ia(p_cuantos integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo  public.personajes;
  v_pa  public.partidos;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede añadir afiliados IA.';
  end if;
  if p_cuantos is null or p_cuantos < 1 or p_cuantos > 20 then
    raise exception 'Se pueden añadir de 1 a 20 afiliados IA a la vez.';
  end if;
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found or v_yo.partido_id is null then
    raise exception 'Tu personaje no está en ningún partido: funda uno o afíliate primero.';
  end if;
  select * into v_pa from public.partidos where id = v_yo.partido_id;
  for i in 1 .. p_cuantos loop
    perform public.crear_persona_ia(v_pa.pais_id, v_pa.id, v_pa.eje_economico, v_pa.eje_politico, v_pa.eje_social, null, 0);
  end loop;
  return p_cuantos;
end;
$$;

-- ---------------------------------------------------------------------
-- Borrar todo lo IA (partidos IA y personas IA, también las afiliadas a
-- partidos de jugadores)
-- ---------------------------------------------------------------------
create function public.borrar_ia()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede borrar lo IA.';
  end if;
  delete from public.partidos where es_ia;
  delete from public.personajes where es_ia;
end;
$$;

-- ---------------------------------------------------------------------
-- El día de los partidos IA (al terminar cada día, desde avanzar_dia)
-- ---------------------------------------------------------------------
create function public.circunscripciones_objetivo_ia(p_partido bigint)
returns table (circunscripcion_id smallint)
language sql
stable
security definer
set search_path = ''
as $$
  -- Donde encaja bien (afinidad ≥ 0,45) y, siempre, la más poblada
  select c.id
    from public.partidos pa
    join public.circunscripciones c on c.pais_id = pa.pais_id
   where pa.id = p_partido
     and (public.afinidad(pa.id, c.id) >= 0.45
          or c.id = (select c2.id from public.circunscripciones c2 where c2.pais_id = pa.pais_id order by c2.poblacion desc limit 1));
$$;

create function public.turno_partidos_ia(p_dia integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_semana  integer := (p_dia - 1) / 7 + 1;
  v_p       public.partidos;
begin
  for v_p in select * from public.partidos where es_ia loop
    -- Avales: en 4 días llegan a lo necesario (con algo de azar)
    if public.actividad_hoy(p_dia, 'avales') then
      insert into public.avales_ia (partido_id, dia, circunscripcion_id, avales)
      select v_p.id, p_dia, c.id, ceil(c.avales * (0.27 + random() * 0.13))::integer
        from public.circunscripciones_objetivo_ia(v_p.id) o
        join public.circunscripciones c on c.id = o.circunscripcion_id
      on conflict do nothing;
    end if;

    -- Precampaña y campaña: darse a conocer (más donde se presenta)
    if public.actividad_hoy(p_dia, 'precampana') or public.actividad_hoy(p_dia, 'campana') then
      update public.popularidad po
         set popularidad = least(100, round(po.popularidad
               + case when po.circunscripcion_id in (select circunscripcion_id from public.circunscripciones_objetivo_ia(v_p.id))
                      then 1 + random() * 1.5 else 0.3 end, 2))
       where po.partido_id = v_p.id;
    end if;

    -- Listas: el líder encabeza la de la circunscripción más poblada; los
    -- demás, por influencia, repartidos entre sus circunscripciones
    if public.actividad_hoy(p_dia, 'listas') then
      delete from public.listas_electorales where semana = v_semana and partido_id = v_p.id;
      with circs as (
        select c.id, c.escanos, row_number() over (order by c.poblacion desc) - 1 as k, count(*) over () as n
          from public.circunscripciones_objetivo_ia(v_p.id) o
          join public.circunscripciones c on c.id = o.circunscripcion_id
      ),
      gente as (
        select pe.id, row_number() over (order by (pe.id = v_p.lider_id) desc, pe.influencia desc, pe.afiliado_en) - 1 as k
          from public.personajes pe where pe.partido_id = v_p.id
      ),
      reparto as (
        select g.id as personaje_id, c.id as circ, c.escanos,
               row_number() over (partition by c.id order by g.k) as puesto
          from gente g
          join circs c on c.k = g.k % c.n
      )
      insert into public.listas_electorales (semana, partido_id, circunscripcion_id, puesto, personaje_id)
      select v_semana, v_p.id, circ, puesto, personaje_id from reparto where puesto <= escanos;
    end if;

    -- Inscripción: donde tiene los avales
    if public.actividad_hoy(p_dia, 'inscripcion') then
      insert into public.inscripciones (semana, partido_id, circunscripcion_id)
      select v_semana, v_p.id, c.id
        from public.circunscripciones_objetivo_ia(v_p.id) o
        join public.circunscripciones c on c.id = o.circunscripcion_id
       where public.avales_conseguidos(v_p.id, c.id, p_dia) >= c.avales
      on conflict do nothing;
    end if;
  end loop;

  -- Primarias: los afiliados IA votan (si su partido tiene candidatos),
  -- con preferencia por los de más influencia
  if public.actividad_hoy(p_dia, 'primarias') then
    insert into public.primarias_votos (semana, partido_id, votante_id, candidato_id)
    select v_semana, pe.partido_id, pe.id, x.personaje_id
      from public.personajes pe
      cross join lateral (
        select c.personaje_id
          from public.primarias_candidatos c
          join public.personajes cp on cp.id = c.personaje_id
         where c.semana = v_semana and c.partido_id = pe.partido_id
         order by -ln(1 - random()) / greatest(cp.influencia, 1)
         limit 1) x
     where pe.es_ia and pe.partido_id is not null
    on conflict do nothing;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Debate: los candidatos IA están presentes; la pantalla sabe quién es IA
-- ---------------------------------------------------------------------
create or replace function public.crear_debate(p_pais smallint, p_dia integer, p_inicio timestamptz, p_prueba boolean)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id  bigint;
  v_n   integer;
begin
  insert into public.debates (pais_id, dia, inicio, votacion_desde, bloques, prueba)
  values (p_pais, p_dia, p_inicio, p_inicio + interval '1 hour',
          (select jsonb_agg(jsonb_build_object('codigo', n.codigo, 'nombre', n.nombre) order by n.porcentaje desc, n.codigo)
             from (select * from public.preocupaciones_nacionales() order by porcentaje desc, codigo limit 4) n),
          p_prueba)
  returning id into v_id;

  insert into public.debate_participantes (debate_id, orden, personaje_id, partido_id, nombre, genero)
  select v_id, x.orden, x.personaje_id, x.partido_id, x.nombre, x.genero
    from (select row_number() over (order by ep.voto desc, pa.id)::smallint as orden,
                 pe.id as personaje_id, pa.id as partido_id, pe.nombre || ' ' || pe.apellidos as nombre, pe.genero
            from public.encuestas e
            join public.encuestas_partidos ep on ep.encuesta_id = e.id
            join public.partidos pa on pa.id = ep.partido_id
            join public.personajes pe on pe.id = pa.lider_id
           where e.pais_id = p_pais and e.dia = p_dia and ep.voto > 0) x
   where x.orden <= 4;
  get diagnostics v_n = row_count;

  if v_n < 1 or (v_n < 2 and not p_prueba) then
    delete from public.debates where id = v_id;
    return null;
  end if;

  -- Los candidatos IA siempre se presentan (no tienen voz)
  update public.debate_participantes dp set presente_en = p_inicio
    from public.personajes pe
   where dp.debate_id = v_id and pe.id = dp.personaje_id and pe.es_ia;

  -- En las pruebas se vota en cuanto acaba
  if p_prueba then
    update public.debates set votacion_desde = public.debate_fin(v_id) where id = v_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.debate_hoy()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_yo   public.personajes;
  v_dia  integer;
  v_d    public.debates;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found then
    return null;
  end if;
  select dia into v_dia from public.reloj where unico;

  select * into v_d from public.debates
   where pais_id = v_yo.pais_id and (dia = v_dia or (dia = v_dia - 1 and resuelto))
   order by dia desc limit 1;
  if not found then
    if public.fase_actividad(v_dia, 'debate') = 'hoy' then
      return jsonb_build_object('cancelado', true);
    end if;
    return null;
  end if;

  return jsonb_build_object(
    'id', v_d.id,
    'hoy', v_d.dia = v_dia,
    'prueba', v_d.prueba,
    'resuelto', v_d.resuelto,
    'ahora', now(),
    'inicio', v_d.inicio,
    'fin', public.debate_fin(v_d.id),
    'votacion_desde', v_d.votacion_desde,
    'bloques', v_d.bloques,
    'participantes', (
      select jsonb_agg(jsonb_build_object(
               'orden', dp.orden, 'nombre', dp.nombre, 'genero', dp.genero,
               'soy_yo', dp.personaje_id is not distinct from v_yo.id,
               'es_ia', coalesce((select pe.es_ia from public.personajes pe where pe.id = dp.personaje_id), false),
               'presente', dp.presente_en is not null,
               'votos', dp.votos, 'puesto', dp.puesto, 'efecto', dp.efecto,
               'siglas', pa.siglas, 'partido', pa.nombre, 'color', pa.color, 'logo', pa.logo)
             order by dp.orden)
        from public.debate_participantes dp
        left join public.partidos pa on pa.id = dp.partido_id
       where dp.debate_id = v_d.id),
    'turnos', (select jsonb_agg(to_jsonb(t) order by t.turno) from public.debate_turnos(v_d.id) t),
    'mi_orden', (select orden from public.debate_participantes where debate_id = v_d.id and personaje_id = v_yo.id),
    'mi_voto', (select votado_orden from public.debate_votos where debate_id = v_d.id and votante_id = v_yo.id),
    'votantes', case when v_d.resuelto then (select count(*) from public.debate_votos where debate_id = v_d.id) end
  );
end;
$$;

-- ---------------------------------------------------------------------
-- El cambio de día empieza por el turno de los partidos IA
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
  -- elecciones si eran hoy. Antes de todo, lo que hacen los partidos IA
  perform public.turno_partidos_ia(v_dia);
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

-- Reiniciar la partida también borra las personas IA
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

  -- Sin personas IA
  delete from public.personajes where es_ia;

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
revoke execute on function public.actividad_hoy(integer, text) from public, anon, authenticated;
revoke execute on function public.crear_persona_ia(smallint, bigint, smallint, smallint, smallint, smallint, integer) from public, anon, authenticated;
revoke execute on function public.circunscripciones_objetivo_ia(bigint) from public, anon, authenticated;
revoke execute on function public.turno_partidos_ia(integer) from public, anon, authenticated;

revoke execute on function public.crear_partidos_ia(integer) from public, anon;
revoke execute on function public.anadir_afiliados_ia(integer) from public, anon;
revoke execute on function public.borrar_ia() from public, anon;
grant execute on function public.crear_partidos_ia(integer) to authenticated;
grant execute on function public.anadir_afiliados_ia(integer) to authenticated;
grant execute on function public.borrar_ia() to authenticated;
