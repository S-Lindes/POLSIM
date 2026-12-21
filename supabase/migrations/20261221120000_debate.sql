-- =====================================================================
-- Debate electoral en directo (docs/DISENO.md §3.4)
--
--   · El sábado de la semana electoral, de 20:00 a 21:00 (Madrid).
--   · Participan los líderes de los 4 partidos con más voto en la
--     encuesta del sábado (al menos 2; si no, no hay debate).
--   · 4 bloques: los 4 temas que más preocupan a la ciudadanía. En cada
--     bloque cada líder habla 3 minutos (el orden rota de un bloque a
--     otro). Al final, el «minuto de oro»: 1 minuto cada uno.
--   · Hablan con su micrófono: el audio va en directo a los espectadores
--     por un canal privado de Realtime (solo los participantes pueden
--     emitir) y cada turno se guarda en Storage para escucharlo después.
--   · De 21:00 a 23:59 los jugadores votan quién ha ganado. Al cambiar de
--     día: el ganador gana 3 puntos de popularidad en todas las
--     circunscripciones, el segundo 1, todos los que se presentan 0,5 más,
--     y quien debía ir y no fue pierde 1.
--   · Un administrador puede empezar un debate (de prueba si no es el día)
--     en ese mismo momento.
-- =====================================================================

create function public.debate_segundos_turno() returns integer language sql immutable set search_path = '' as $$ select 180 $$;
create function public.debate_segundos_oro() returns integer language sql immutable set search_path = '' as $$ select 60 $$;

create table public.debates (
  id              bigint generated always as identity primary key,
  pais_id         smallint not null references public.paises (id),
  dia             integer not null,
  inicio          timestamptz not null,
  votacion_desde  timestamptz not null,
  bloques         jsonb not null,            -- [{codigo, nombre}]
  prueba          boolean not null default false,
  resuelto        boolean not null default false,
  creado_en       timestamptz not null default now(),
  unique (pais_id, dia)
);

comment on table public.debates is 'Debates electorales (uno por país y sábado electoral; o de prueba).';

create table public.debate_participantes (
  debate_id     bigint not null references public.debates (id) on delete cascade,
  orden         smallint not null,        -- 1 = el de más voto en la encuesta
  personaje_id  uuid references public.personajes (id) on delete set null,
  partido_id    bigint references public.partidos (id) on delete cascade,
  nombre        text not null,
  genero        text not null,
  presente_en   timestamptz,              -- cuándo encendió el micrófono
  votos         integer,
  puesto        smallint,
  efecto        numeric(4, 1),            -- puntos de popularidad ganados o perdidos
  primary key (debate_id, orden)
);

comment on table public.debate_participantes is 'Quién debate, si se presentó y cómo le fue.';

create table public.debate_votos (
  debate_id     bigint not null references public.debates (id) on delete cascade,
  votante_id    uuid not null references public.personajes (id) on delete cascade,
  votado_orden  smallint not null,
  votado_en     timestamptz not null default now(),
  primary key (debate_id, votante_id)
);

comment on table public.debate_votos is 'Quién creen los jugadores que ha ganado el debate (secreto hasta el recuento).';

alter table public.debates enable row level security;
alter table public.debate_participantes enable row level security;
alter table public.debate_votos enable row level security;
revoke all on public.debates, public.debate_participantes, public.debate_votos from anon, authenticated;

-- ---------------------------------------------------------------------
-- Turnos: en cada bloque, el orden rota; después el minuto de oro, del
-- de menos voto al de más.  bloque 5 = minuto de oro
-- ---------------------------------------------------------------------
create function public.debate_turnos(p_debate bigint)
returns table (turno integer, bloque integer, orden smallint, empieza timestamptz, termina timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with d as (
    select de.inicio, jsonb_array_length(de.bloques) as bloques,
           (select count(*) from public.debate_participantes p where p.debate_id = de.id)::integer as n,
           public.debate_segundos_turno() as t, public.debate_segundos_oro() as o
      from public.debates de where de.id = p_debate
  )
  select x.turno, x.bloque, x.orden, x.empieza, x.termina from (
    select b * d.n + k as turno, b + 1 as bloque, ((k + b) % d.n + 1)::smallint as orden,
           d.inicio + make_interval(secs => (b * d.n + k) * d.t) as empieza,
           d.inicio + make_interval(secs => (b * d.n + k + 1) * d.t) as termina
      from d, generate_series(0, d.bloques - 1) b, generate_series(0, d.n - 1) k
    union all
    select d.bloques * d.n + k, d.bloques + 1, (d.n - k)::smallint,
           d.inicio + make_interval(secs => d.bloques * d.n * d.t + k * d.o),
           d.inicio + make_interval(secs => d.bloques * d.n * d.t + (k + 1) * d.o)
      from d, generate_series(0, d.n - 1) k
  ) x
  order by x.turno;
$$;

create function public.debate_fin(p_debate bigint)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(termina) from public.debate_turnos(p_debate);
$$;

-- ---------------------------------------------------------------------
-- Crear un debate: bloques = 4 temas que más preocupan; participantes =
-- líderes de los 4 partidos con más voto en la encuesta de ese día
-- ---------------------------------------------------------------------
create function public.crear_debate(p_pais smallint, p_dia integer, p_inicio timestamptz, p_prueba boolean)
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

  -- En las pruebas se vota en cuanto acaba
  if p_prueba then
    update public.debates set votacion_desde = public.debate_fin(v_id) where id = v_id;
  end if;
  return v_id;
end;
$$;

-- Al empezar el sábado electoral (desde avanzar_dia)
create function public.preparar_debate(p_dia integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pais    smallint;
  v_desde   time;
begin
  if public.fase_actividad(p_dia, 'debate') is distinct from 'hoy' then
    return;
  end if;
  select coalesce(a.desde, time '20:00') into v_desde
    from public.semanas s join public.actividades_semana a on a.tipo_semana = s.tipo_semana
   where s.numero = (p_dia - 1) / 7 + 1 and a.codigo = 'debate';

  for v_pais in select id from public.paises loop
    if not exists (select 1 from public.debates where pais_id = v_pais and dia = p_dia) then
      perform public.crear_debate(v_pais, p_dia,
        ((now() at time zone 'Europe/Madrid')::date + v_desde) at time zone 'Europe/Madrid', false);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- El debate de hoy (o el de ayer, ya resuelto, para ver el resultado)
-- ---------------------------------------------------------------------
create function public.debate_hoy()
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
-- Un participante enciende el micrófono: cuenta como presente
-- ---------------------------------------------------------------------
create function public.debate_estoy(p_debate bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d  public.debates;
begin
  select * into v_d from public.debates where id = p_debate;
  if not found or v_d.dia <> (select dia from public.reloj where unico) then
    raise exception 'No hay ningún debate hoy.';
  end if;
  if now() < v_d.inicio - interval '30 minutes' then
    raise exception 'Todavía es pronto: puedes entrar al plató media hora antes del debate.';
  end if;
  if now() > public.debate_fin(p_debate) then
    raise exception 'El debate ya ha terminado.';
  end if;

  update public.debate_participantes dp
     set presente_en = coalesce(dp.presente_en, now())
    from public.personajes pe
   where dp.debate_id = p_debate and pe.id = dp.personaje_id and pe.user_id = auth.uid();
  if not found then
    raise exception 'No participas en este debate.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Votar quién ha ganado (una vez, sin cambiar; no a uno mismo)
-- ---------------------------------------------------------------------
create function public.votar_debate(p_debate bigint, p_orden smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo  public.personajes;
  v_d   public.debates;
  v_p   public.debate_participantes;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found then
    raise exception 'Necesitas un personaje para votar.';
  end if;
  select * into v_d from public.debates where id = p_debate and pais_id = v_yo.pais_id;
  if not found or v_d.dia <> (select dia from public.reloj where unico) or v_d.resuelto then
    raise exception 'La votación de este debate está cerrada.';
  end if;
  if now() < v_d.votacion_desde then
    raise exception 'La votación todavía no ha empezado.';
  end if;
  select * into v_p from public.debate_participantes where debate_id = p_debate and orden = p_orden;
  if not found then
    raise exception 'Ese participante no existe.';
  end if;
  if v_p.personaje_id = v_yo.id then
    raise exception 'No puedes votarte a ti mismo.';
  end if;
  if v_p.presente_en is null then
    raise exception 'No se puede votar a quien no se presentó al debate.';
  end if;

  insert into public.debate_votos (debate_id, votante_id, votado_orden)
  values (p_debate, v_yo.id, p_orden)
  on conflict do nothing;
  if not found then
    raise exception 'Ya has votado.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Recuento y efectos (al cambiar de día, desde avanzar_dia)
-- ---------------------------------------------------------------------
create function public.resolver_debate(p_dia integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d      public.debates;
  v_total  integer;
begin
  for v_d in select * from public.debates where dia = p_dia and not resuelto for update loop
    update public.debate_participantes dp
       set votos = (select count(*) from public.debate_votos v where v.debate_id = dp.debate_id and v.votado_orden = dp.orden)
     where dp.debate_id = v_d.id;
    select count(*) into v_total from public.debate_votos where debate_id = v_d.id;

    with r as (
      select orden, row_number() over (order by votos desc, orden) as puesto
        from public.debate_participantes
       where debate_id = v_d.id and presente_en is not null and votos > 0
    )
    update public.debate_participantes dp set puesto = r.puesto
      from r where dp.debate_id = v_d.id and dp.orden = r.orden;

    update public.debate_participantes
       set efecto = case when presente_en is null then -1
                         else 0.5 + case puesto when 1 then 3 when 2 then 1 else 0 end end
     where debate_id = v_d.id;

    if not v_d.prueba then
      update public.popularidad po
         set popularidad = least(100, greatest(0, po.popularidad + dp.efecto))
        from public.debate_participantes dp, public.circunscripciones c
       where dp.debate_id = v_d.id and po.partido_id = dp.partido_id
         and c.id = po.circunscripcion_id and c.pais_id = v_d.pais_id;

      insert into public.mensajes_partido (partido_id, personaje_id, autor, texto)
      select dp.partido_id, null, 'Debate electoral',
             case
               when dp.presente_en is null then
                 dp.nombre || ' no se presentó al debate. El partido pierde 1 punto de popularidad en todas las circunscripciones.'
               else
                 case dp.puesto
                   when 1 then dp.nombre || ' ha ganado el debate, con ' || dp.votos || ' de ' || v_total || ' votos. '
                   when 2 then dp.nombre || ' ha quedado en segundo lugar, con ' || dp.votos || ' de ' || v_total || ' votos. '
                   else dp.nombre || ' ha participado en el debate (' || dp.votos || ' de ' || v_total || ' votos). '
                 end
                 || 'El partido gana ' || replace(replace(to_char(dp.efecto, 'FM990.0'), '.0', ''), '.', ',')
                 || case when dp.efecto = 1 then ' punto' else ' puntos' end
                 || ' de popularidad en todas las circunscripciones.'
             end
        from public.debate_participantes dp
       where dp.debate_id = v_d.id and dp.partido_id is not null;
    end if;

    update public.debates set resuelto = true where id = v_d.id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Administración: empezar el debate de hoy ahora mismo (en 30 segundos).
-- Si hoy no toca debate, es de prueba: no cambia la popularidad.
-- ---------------------------------------------------------------------
create function public.empezar_debate_ahora()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pais  smallint;
  v_dia   integer;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede empezar un debate.';
  end if;
  v_pais := coalesce((select pais_id from public.personajes where user_id = auth.uid()),
                     (select min(id) from public.paises));
  select dia into v_dia from public.reloj where unico;

  delete from public.debates where pais_id = v_pais and dia = v_dia;
  if public.crear_debate(v_pais, v_dia, now() + interval '30 seconds',
                         public.fase_actividad(v_dia, 'debate') is distinct from 'hoy') is null then
    raise exception 'No hay partidos con líder y apoyo en la encuesta de hoy.';
  end if;
end;
$$;

-- =====================================================================
-- Audio en directo: canal privado de Realtime «debate-<id>»
--   · Lo escucha cualquier jugador.
--   · Solo emiten los participantes del debate de hoy (cada cliente,
--     además, solo reproduce al que tiene el turno).
-- =====================================================================
create function public.puede_emitir_debate(p_canal text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_canal !~ '^debate-[0-9]{1,15}$' then
    return false;
  end if;
  return exists (
    select 1
      from public.debates d
      join public.debate_participantes dp on dp.debate_id = d.id
      join public.personajes pe on pe.id = dp.personaje_id
     where d.id = substr(p_canal, 8)::bigint
       and d.dia = (select dia from public.reloj where unico)
       and pe.user_id = auth.uid());
end;
$$;

create policy "Escuchar los debates" on realtime.messages
  for select to authenticated
  using (realtime.topic() like 'debate-%' and realtime.messages.extension in ('broadcast', 'presence'));

create policy "Hablar en los debates" on realtime.messages
  for insert to authenticated
  with check (
    realtime.topic() like 'debate-%' and (
      realtime.messages.extension = 'presence'
      or (realtime.messages.extension = 'broadcast' and public.puede_emitir_debate(realtime.topic()))));

-- =====================================================================
-- Grabaciones: bucket privado «debates», un archivo por turno
--   <debate>/<turno>.webm (o .mp4 / .ogg). Solo lo sube quien tenía ese
--   turno, durante el turno o hasta 5 minutos después.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('debates', 'debates', false, 10485760, array['audio/webm', 'audio/mp4', 'audio/ogg'])
on conflict (id) do nothing;

create function public.puede_subir_grabacion(p_nombre text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_debate  bigint;
  v_turno   integer;
begin
  if p_nombre !~ '^[0-9]{1,15}/[0-9]{1,3}\.(webm|mp4|ogg)$' then
    return false;
  end if;
  v_debate := split_part(p_nombre, '/', 1)::bigint;
  v_turno := split_part(split_part(p_nombre, '/', 2), '.', 1)::integer;
  return exists (
    select 1
      from public.debate_turnos(v_debate) t
      join public.debate_participantes dp on dp.debate_id = v_debate and dp.orden = t.orden
      join public.personajes pe on pe.id = dp.personaje_id
     where t.turno = v_turno
       and pe.user_id = auth.uid()
       and now() between t.empieza and t.termina + interval '5 minutes');
end;
$$;

create policy "Escuchar las grabaciones de los debates" on storage.objects
  for select to authenticated
  using (bucket_id = 'debates');

create policy "Subir la grabación de tu turno" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'debates' and public.puede_subir_grabacion(name));

-- ---------------------------------------------------------------------
-- El cambio de día resuelve el debate de hoy y prepara el de mañana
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
  -- conocer el partido, las primarias, la inscripción y el debate si eran hoy
  perform public.contar_avales(v_dia);
  perform public.popularidad_por_stands(v_dia);
  perform public.popularidad_por_afiliados();
  perform public.tictac_dia(v_dia);
  perform public.resolver_primarias(v_dia);
  perform public.cerrar_inscripcion(v_dia);
  perform public.resolver_debate(v_dia);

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

-- Reiniciar la partida también borra los debates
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

  -- Sin encuestas ni debates
  delete from public.encuestas where id is not null;
  delete from public.debates where id is not null;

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
revoke execute on function public.debate_segundos_turno() from public, anon, authenticated;
revoke execute on function public.debate_segundos_oro() from public, anon, authenticated;
revoke execute on function public.debate_turnos(bigint) from public, anon, authenticated;
revoke execute on function public.debate_fin(bigint) from public, anon, authenticated;
revoke execute on function public.crear_debate(smallint, integer, timestamptz, boolean) from public, anon, authenticated;
revoke execute on function public.preparar_debate(integer) from public, anon, authenticated;
revoke execute on function public.resolver_debate(integer) from public, anon, authenticated;

revoke execute on function public.debate_hoy() from public, anon;
revoke execute on function public.debate_estoy(bigint) from public, anon;
revoke execute on function public.votar_debate(bigint, smallint) from public, anon;
revoke execute on function public.empezar_debate_ahora() from public, anon;
grant execute on function public.debate_hoy() to authenticated;
grant execute on function public.debate_estoy(bigint) to authenticated;
grant execute on function public.votar_debate(bigint, smallint) to authenticated;
grant execute on function public.empezar_debate_ahora() to authenticated;

-- Las usan las políticas de Realtime y Storage (con el rol del jugador)
revoke execute on function public.puede_emitir_debate(text) from public, anon;
revoke execute on function public.puede_subir_grabacion(text) from public, anon;
grant execute on function public.puede_emitir_debate(text) to authenticated;
grant execute on function public.puede_subir_grabacion(text) to authenticated;
