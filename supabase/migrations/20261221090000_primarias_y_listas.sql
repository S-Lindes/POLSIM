-- =====================================================================
-- Semana electoral: primarias (miércoles) y listas (jueves)
-- (docs/DISENO.md §3.4)
--
-- Primarias
--   · Antes del día de primarias (lunes y martes), cualquier afiliado se
--     presenta como candidato (y puede retirarse).
--   · El día de primarias cada afiliado vota a un candidato de su
--     partido. Un voto por persona; no se puede cambiar. El recuento es
--     secreto hasta el final.
--   · Al cambiar de día se cuentan: gana el más votado; si hay empate,
--     quien tenga más influencia (y, si sigue, quien lleve más tiempo
--     afiliado). Con un solo candidato gana sin más. Sin candidatos
--     sigue el líder que había. El resultado se anuncia en el chat.
--
-- Listas
--   · El día de listas, el líder coloca a sus afiliados, en orden, en la
--     lista de cada circunscripción (como mucho tantos como escaños).
--     Cada afiliado va en una sola lista.
--   · Los escaños que un partido gane y no tengan candidato los ocuparán
--     diputados IA.
-- =====================================================================

-- ---------------------------------------------------------------------
-- En qué punto de la semana está una actividad
--   'antes' / 'hoy' / 'despues', o null si esa semana no la tiene
-- ---------------------------------------------------------------------
create function public.fase_actividad(p_dia integer, p_codigo text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
           when (p_dia - 1) % 7 + 1 < min(a.dia_semana) then 'antes'
           when (p_dia - 1) % 7 + 1 = min(a.dia_semana) then 'hoy'
           else 'despues'
         end
    from public.semanas s
    join public.actividades_semana a on a.tipo_semana = s.tipo_semana
   where s.numero = (p_dia - 1) / 7 + 1
     and a.codigo = p_codigo
  having count(*) > 0;
$$;

comment on function public.fase_actividad(integer, text) is 'Si la actividad de esa semana es antes, hoy o después del día dado (null si la semana no la tiene).';

revoke execute on function public.fase_actividad(integer, text) from public, anon, authenticated;

-- =====================================================================
-- Primarias
-- =====================================================================
create table public.primarias_candidatos (
  semana         integer not null,
  partido_id     bigint not null references public.partidos (id) on delete cascade,
  personaje_id   uuid not null references public.personajes (id) on delete cascade,
  presentado_en  timestamptz not null default now(),
  primary key (semana, partido_id, personaje_id)
);

comment on table public.primarias_candidatos is 'Quién se presenta a las primarias de su partido cada semana electoral.';

create table public.primarias_votos (
  semana        integer not null,
  partido_id    bigint not null references public.partidos (id) on delete cascade,
  votante_id    uuid not null references public.personajes (id) on delete cascade,
  candidato_id  uuid not null references public.personajes (id) on delete cascade,
  votado_en     timestamptz not null default now(),
  primary key (semana, partido_id, votante_id)
);

comment on table public.primarias_votos is 'Votos de las primarias (secretos hasta el recuento).';

create table public.primarias_resultados (
  semana       integer not null,
  partido_id   bigint not null references public.partidos (id) on delete cascade,
  ganador_id   uuid references public.personajes (id) on delete set null,
  ganador      text not null,          -- nombre en el momento de ganar
  como         text not null check (como in ('votos', 'unico', 'sin_candidatos')),
  votos        integer not null default 0,
  total        integer not null default 0,
  recuento     jsonb not null default '[]',   -- [{nombre, votos}]
  decidido_en  timestamptz not null default now(),
  primary key (semana, partido_id)
);

comment on table public.primarias_resultados is 'Resultado de las primarias de cada partido y semana.';

alter table public.primarias_candidatos enable row level security;
alter table public.primarias_votos enable row level security;
alter table public.primarias_resultados enable row level security;
revoke all on public.primarias_candidatos, public.primarias_votos, public.primarias_resultados from anon, authenticated;

-- ---------------------------------------------------------------------
-- Presentarse (o retirarse) como candidato
-- ---------------------------------------------------------------------
create function public.presentarse_primarias(p_presentarse boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo   public.personajes;
  v_dia  integer;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found or v_yo.partido_id is null then
    raise exception 'Tienes que estar afiliado a un partido.';
  end if;
  select dia into v_dia from public.reloj where unico;
  if public.fase_actividad(v_dia, 'primarias') is distinct from 'antes' then
    raise exception 'Las candidaturas a las primarias ya están cerradas.';
  end if;

  if p_presentarse then
    insert into public.primarias_candidatos (semana, partido_id, personaje_id)
    values ((v_dia - 1) / 7 + 1, v_yo.partido_id, v_yo.id)
    on conflict do nothing;
  else
    delete from public.primarias_candidatos
     where semana = (v_dia - 1) / 7 + 1 and partido_id = v_yo.partido_id and personaje_id = v_yo.id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Votar en las primarias (una vez, sin cambiar)
-- ---------------------------------------------------------------------
create function public.votar_primarias(p_candidato uuid)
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
  if not found or v_yo.partido_id is null then
    raise exception 'Tienes que estar afiliado a un partido.';
  end if;
  select dia into v_dia from public.reloj where unico;
  if public.fase_actividad(v_dia, 'primarias') is distinct from 'hoy' then
    raise exception 'Hoy no se vota en las primarias.';
  end if;
  v_semana := (v_dia - 1) / 7 + 1;

  if not exists (
    select 1 from public.primarias_candidatos c
      join public.personajes pe on pe.id = c.personaje_id and pe.partido_id = c.partido_id
     where c.semana = v_semana and c.partido_id = v_yo.partido_id and c.personaje_id = p_candidato
  ) then
    raise exception 'Esa persona no es candidata en las primarias de tu partido.';
  end if;

  if exists (select 1 from public.primarias_votos
              where semana = v_semana and partido_id = v_yo.partido_id and votante_id = v_yo.id) then
    raise exception 'Ya has votado en estas primarias.';
  end if;

  insert into public.primarias_votos (semana, partido_id, votante_id, candidato_id)
  values (v_semana, v_yo.partido_id, v_yo.id, p_candidato);
end;
$$;

-- ---------------------------------------------------------------------
-- Estado de las primarias para el partido del jugador
-- ---------------------------------------------------------------------
create function public.primarias_mi_partido()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_yo       public.personajes;
  v_partido  public.partidos;
  v_dia      integer;
  v_semana   integer;
  v_fase     text;
  v_res      public.primarias_resultados;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found or v_yo.partido_id is null then
    return null;
  end if;
  select * into v_partido from public.partidos where id = v_yo.partido_id;
  select dia into v_dia from public.reloj where unico;
  v_semana := (v_dia - 1) / 7 + 1;
  v_fase := public.fase_actividad(v_dia, 'primarias');
  select * into v_res from public.primarias_resultados where semana = v_semana and partido_id = v_partido.id;

  return jsonb_build_object(
    'fase', v_fase,
    'dia_semana', (select min(a.dia_semana) from public.semanas s
                     join public.actividades_semana a on a.tipo_semana = s.tipo_semana
                    where s.numero = v_semana and a.codigo = 'primarias'),
    'soy_lider', v_partido.lider_id = v_yo.id,
    'lider', (select pe.nombre || ' ' || pe.apellidos from public.personajes pe where pe.id = v_partido.lider_id),
    'afiliados', (select count(*) from public.personajes where partido_id = v_partido.id),
    'votos_emitidos', (select count(*) from public.primarias_votos v
                         join public.personajes pe on pe.id = v.votante_id and pe.partido_id = v.partido_id
                        where v.semana = v_semana and v.partido_id = v_partido.id),
    'mi_voto', (select candidato_id from public.primarias_votos
                 where semana = v_semana and partido_id = v_partido.id and votante_id = v_yo.id),
    'candidatos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', pe.id,
               'nombre', pe.nombre || ' ' || pe.apellidos,
               'genero', pe.genero,
               'influencia', pe.influencia,
               'es_lider', pe.id = v_partido.lider_id,
               'soy_yo', pe.id = v_yo.id) order by c.presentado_en)
        from public.primarias_candidatos c
        join public.personajes pe on pe.id = c.personaje_id and pe.partido_id = c.partido_id
       where c.semana = v_semana and c.partido_id = v_partido.id), '[]'),
    'resultado', case when v_res.partido_id is null then null else jsonb_build_object(
      'ganador', v_res.ganador, 'como', v_res.como, 'votos', v_res.votos,
      'total', v_res.total, 'recuento', v_res.recuento) end
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Recuento de las primarias de un partido: candidatos que siguen
-- afiliados y votos de quien sigue afiliado, ya ordenados (el primero gana)
-- ---------------------------------------------------------------------
create function public.recuento_primarias(p_semana integer, p_partido bigint)
returns table (id uuid, nombre text, votos integer, influencia integer, afiliado_en timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select pe.id, pe.nombre || ' ' || pe.apellidos,
         (select count(*) from public.primarias_votos v
            join public.personajes vo on vo.id = v.votante_id and vo.partido_id = v.partido_id
           where v.semana = p_semana and v.partido_id = p_partido and v.candidato_id = pe.id)::integer as votos,
         pe.influencia, pe.afiliado_en
    from public.primarias_candidatos c
    join public.personajes pe on pe.id = c.personaje_id and pe.partido_id = c.partido_id
   where c.semana = p_semana and c.partido_id = p_partido
   order by 3 desc, pe.influencia desc, pe.afiliado_en;
$$;

-- ---------------------------------------------------------------------
-- Recuento (al terminar el día de primarias, desde avanzar_dia)
-- ---------------------------------------------------------------------
create function public.resolver_primarias(p_dia integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_semana    integer := (p_dia - 1) / 7 + 1;
  v_partido   public.partidos;
  v_n         integer;
  v_total     integer;
  v_recuento  jsonb;
  v_id        uuid;
  v_nombre    text;
  v_votos     integer;
  v_texto     text;
begin
  if public.fase_actividad(p_dia, 'primarias') is distinct from 'hoy' then
    return;
  end if;

  for v_partido in select * from public.partidos for update loop
    select count(*), coalesce(sum(r.votos), 0),
           coalesce(jsonb_agg(jsonb_build_object('nombre', r.nombre, 'votos', r.votos) order by r.votos desc, r.influencia desc, r.afiliado_en), '[]')
      into v_n, v_total, v_recuento
      from public.recuento_primarias(v_semana, v_partido.id) r;

    if v_n = 0 then
      -- Sin candidatos: sigue el líder que había
      select pe.id, pe.nombre || ' ' || pe.apellidos into v_id, v_nombre
        from public.personajes pe where pe.id = v_partido.lider_id;
      if not found then
        continue;
      end if;
      insert into public.primarias_resultados (semana, partido_id, ganador_id, ganador, como)
      values (v_semana, v_partido.id, v_id, v_nombre, 'sin_candidatos')
      on conflict do nothing;
      v_texto := 'Primarias: nadie se ha presentado, así que ' || v_nombre || ' sigue al frente del partido.';
    else
      select r.id, r.nombre, r.votos into v_id, v_nombre, v_votos
        from public.recuento_primarias(v_semana, v_partido.id) r limit 1;
      insert into public.primarias_resultados (semana, partido_id, ganador_id, ganador, como, votos, total, recuento)
      values (v_semana, v_partido.id, v_id, v_nombre,
              case when v_n = 1 then 'unico' else 'votos' end, v_votos, v_total, v_recuento)
      on conflict do nothing;
      update public.partidos set lider_id = v_id where id = v_partido.id;
      v_texto := case
        when v_n = 1 then 'Primarias: ' || v_nombre || ' era la única candidatura y queda al frente del partido.'
        else 'Primarias: ' || v_nombre || ' gana con ' || v_votos || ' de ' || v_total
             || case when v_total = 1 then ' voto' else ' votos' end || ' y queda al frente del partido.'
      end;
    end if;

    insert into public.mensajes_partido (partido_id, personaje_id, autor, texto)
    values (v_partido.id, null, 'Primarias', v_texto);
  end loop;
end;
$$;

-- =====================================================================
-- Listas electorales
-- =====================================================================
create table public.listas_electorales (
  semana              integer not null,
  partido_id          bigint not null references public.partidos (id) on delete cascade,
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  puesto              smallint not null check (puesto >= 1),
  personaje_id        uuid not null references public.personajes (id) on delete cascade,
  primary key (semana, partido_id, circunscripcion_id, puesto),
  unique (semana, partido_id, personaje_id)
);

comment on table public.listas_electorales is 'Candidatos de cada partido, en orden, en cada circunscripción.';

alter table public.listas_electorales enable row level security;
revoke all on public.listas_electorales from anon, authenticated;

-- ---------------------------------------------------------------------
-- Guardar la lista de una circunscripción (solo el líder, el día de listas)
-- p_personajes: los candidatos en orden (vacío = sin lista)
-- ---------------------------------------------------------------------
create function public.guardar_lista(p_circunscripcion smallint, p_personajes uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo        public.personajes;
  v_partido   public.partidos;
  v_circ      public.circunscripciones;
  v_dia       integer;
  v_semana    integer;
  v_lista     uuid[] := coalesce(p_personajes, '{}');
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found or v_yo.partido_id is null then
    raise exception 'Tienes que estar afiliado a un partido.';
  end if;
  select * into v_partido from public.partidos where id = v_yo.partido_id for update;
  if v_partido.lider_id is distinct from v_yo.id then
    raise exception 'Solo el líder elabora las listas.';
  end if;
  select dia into v_dia from public.reloj where unico;
  if public.fase_actividad(v_dia, 'listas') is distinct from 'hoy' then
    raise exception 'Hoy no se pueden elaborar las listas.';
  end if;
  v_semana := (v_dia - 1) / 7 + 1;

  select * into v_circ from public.circunscripciones where id = p_circunscripcion and pais_id = v_partido.pais_id;
  if not found then
    raise exception 'Esa circunscripción no existe.';
  end if;
  if cardinality(v_lista) > v_circ.escanos then
    raise exception 'En % caben como mucho % candidatos (los escaños que reparte).', v_circ.nombre, v_circ.escanos;
  end if;
  if (select count(distinct x) from unnest(v_lista) x) <> cardinality(v_lista) then
    raise exception 'Una persona no puede ir dos veces en la lista.';
  end if;
  if exists (select 1 from unnest(v_lista) x
              where not exists (select 1 from public.personajes pe where pe.id = x and pe.partido_id = v_partido.id)) then
    raise exception 'Solo pueden ir en la lista afiliados del partido.';
  end if;
  if exists (select 1 from public.listas_electorales l
              where l.semana = v_semana and l.partido_id = v_partido.id
                and l.circunscripcion_id <> v_circ.id and l.personaje_id = any (v_lista)) then
    raise exception 'Cada afiliado solo puede ir en la lista de una circunscripción.';
  end if;

  delete from public.listas_electorales
   where semana = v_semana and partido_id = v_partido.id and circunscripcion_id = v_circ.id;
  insert into public.listas_electorales (semana, partido_id, circunscripcion_id, puesto, personaje_id)
  select v_semana, v_partido.id, v_circ.id, o, x
    from unnest(v_lista) with ordinality as t(x, o);
end;
$$;

-- ---------------------------------------------------------------------
-- Listas del partido del jugador (las ven todos los afiliados)
-- ---------------------------------------------------------------------
create function public.listas_mi_partido()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_yo       public.personajes;
  v_partido  public.partidos;
  v_dia      integer;
  v_semana   integer;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found or v_yo.partido_id is null then
    return null;
  end if;
  select * into v_partido from public.partidos where id = v_yo.partido_id;
  select dia into v_dia from public.reloj where unico;
  v_semana := (v_dia - 1) / 7 + 1;

  return jsonb_build_object(
    'fase', public.fase_actividad(v_dia, 'listas'),
    'soy_lider', v_partido.lider_id = v_yo.id,
    'yo', v_yo.id,
    'circunscripciones', (
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'nombre', c.nombre, 'escanos', c.escanos,
               'lista', coalesce((
                 select jsonb_agg(l.personaje_id order by l.puesto)
                   from public.listas_electorales l
                   join public.personajes pe on pe.id = l.personaje_id and pe.partido_id = l.partido_id
                  where l.semana = v_semana and l.partido_id = v_partido.id and l.circunscripcion_id = c.id), '[]'))
             order by c.id)
        from public.circunscripciones c where c.pais_id = v_partido.pais_id),
    'afiliados', (
      select jsonb_agg(jsonb_build_object(
               'id', pe.id, 'nombre', pe.nombre || ' ' || pe.apellidos, 'genero', pe.genero,
               'influencia', pe.influencia, 'es_lider', pe.id = v_partido.lider_id,
               'vive_en', ci.circunscripcion_id, 'ciudad', ci.nombre)
             order by (pe.id = v_partido.lider_id) desc, pe.afiliado_en)
        from public.personajes pe
        join public.ciudades ci on ci.id = pe.ciudad_id
       where pe.partido_id = v_partido.id)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- El cambio de día cuenta las primarias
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
  -- conocer el partido, y las primarias si eran hoy
  perform public.contar_avales(v_dia);
  perform public.popularidad_por_stands(v_dia);
  perform public.popularidad_por_afiliados();
  perform public.tictac_dia(v_dia);
  perform public.resolver_primarias(v_dia);

  update public.reloj
     set dia = dia + 1, dia_empezado_en = now()
   where unico
   returning dia into v_dia;

  insert into public.historial_dias (dia, forzado_por) values (v_dia, p_forzado_por);
  return v_dia;
end;
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
revoke execute on function public.resolver_primarias(integer) from public, anon, authenticated;
revoke execute on function public.recuento_primarias(integer, bigint) from public, anon, authenticated;
revoke execute on function public.presentarse_primarias(boolean) from public, anon;
revoke execute on function public.votar_primarias(uuid) from public, anon;
revoke execute on function public.primarias_mi_partido() from public, anon;
revoke execute on function public.guardar_lista(smallint, uuid[]) from public, anon;
revoke execute on function public.listas_mi_partido() from public, anon;
grant execute on function public.presentarse_primarias(boolean) to authenticated;
grant execute on function public.votar_primarias(uuid) to authenticated;
grant execute on function public.primarias_mi_partido() to authenticated;
grant execute on function public.guardar_lista(smallint, uuid[]) to authenticated;
grant execute on function public.listas_mi_partido() to authenticated;
