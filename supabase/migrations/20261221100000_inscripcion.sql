-- =====================================================================
-- Semana electoral: inscripción en la Junta Electoral Central (viernes)
-- (docs/DISENO.md §3.3, §3.4 y §7.3)
--
--   · El día de inscripción, el líder elige en qué circunscripciones se
--     presenta su partido. Solo puede elegir aquellas donde ha reunido
--     los avales necesarios, y el partido necesita al menos 5 afiliados.
--     Puede cambiar la elección hasta que acaba el día (23:59).
--   · Al cambiar de día, la Junta Electoral vuelve a comprobarlo todo y
--     PROCLAMA las candidaturas válidas. Se anuncia en el chat de cada
--     partido. Desde ese momento todos los jugadores las ven.
--   · No hace falta tener lista en una circunscripción: los escaños sin
--     candidato los ocupan diputados IA.
-- =====================================================================

create function public.minimo_afiliados()
returns integer
language sql
immutable
set search_path = ''
as $$ select 5 $$;

comment on function public.minimo_afiliados() is 'Afiliados que necesita un partido para presentarse a unas elecciones.';

-- ---------------------------------------------------------------------
-- Avales reunidos por un partido en una circunscripción durante la
-- semana del día dado (stands, recogida antigua y página web)
-- ---------------------------------------------------------------------
create function public.avales_conseguidos(p_partido bigint, p_circunscripcion smallint, p_dia integer)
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
                       and w.dia between s.lunes and p_dia), 0))::integer;
$$;

revoke execute on function public.avales_conseguidos(bigint, smallint, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Inscripciones (y candidaturas proclamadas)
-- ---------------------------------------------------------------------
create table public.inscripciones (
  semana              integer not null,
  partido_id          bigint not null references public.partidos (id) on delete cascade,
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  inscrita_en         timestamptz not null default now(),
  proclamada          boolean not null default false,
  primary key (semana, partido_id, circunscripcion_id)
);

comment on table public.inscripciones is 'Dónde se presenta cada partido cada semana electoral. proclamada = la Junta Electoral la ha validado al cerrar la inscripción.';

alter table public.inscripciones enable row level security;
revoke all on public.inscripciones from anon, authenticated;

-- ---------------------------------------------------------------------
-- Inscribir el partido (solo el líder, el día de inscripción).
-- p_circunscripciones: dónde se presenta (vacío = no se presenta)
-- ---------------------------------------------------------------------
create function public.inscribir_candidatura(p_circunscripciones smallint[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo       public.personajes;
  v_partido  public.partidos;
  v_dia      integer;
  v_semana   integer;
  v_lista    smallint[] := coalesce(p_circunscripciones, '{}');
  v_falta    text;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found or v_yo.partido_id is null then
    raise exception 'Tienes que estar afiliado a un partido.';
  end if;
  select * into v_partido from public.partidos where id = v_yo.partido_id for update;
  if v_partido.lider_id is distinct from v_yo.id then
    raise exception 'Solo el líder inscribe al partido.';
  end if;
  select dia into v_dia from public.reloj where unico;
  if public.fase_actividad(v_dia, 'inscripcion') is distinct from 'hoy' then
    raise exception 'Hoy no está abierta la inscripción en la Junta Electoral.';
  end if;
  v_semana := (v_dia - 1) / 7 + 1;

  if cardinality(v_lista) > 0 then
    if (select count(*) from public.personajes where partido_id = v_partido.id) < public.minimo_afiliados() then
      raise exception 'Para presentarse a las elecciones el partido necesita al menos % afiliados.', public.minimo_afiliados();
    end if;
    if exists (select 1 from unnest(v_lista) x
                where not exists (select 1 from public.circunscripciones c where c.id = x and c.pais_id = v_partido.pais_id)) then
      raise exception 'Esa circunscripción no existe.';
    end if;
    select string_agg(c.nombre, ', ' order by c.id) into v_falta
      from public.circunscripciones c
     where c.id = any (v_lista)
       and public.avales_conseguidos(v_partido.id, c.id, v_dia) < c.avales;
    if v_falta is not null then
      raise exception 'No tienes los avales necesarios en: %.', v_falta;
    end if;
  end if;

  delete from public.inscripciones where semana = v_semana and partido_id = v_partido.id;
  insert into public.inscripciones (semana, partido_id, circunscripcion_id)
  select distinct v_semana, v_partido.id, x from unnest(v_lista) x;
end;
$$;

-- ---------------------------------------------------------------------
-- Estado de la inscripción del partido del jugador
-- ---------------------------------------------------------------------
create function public.inscripcion_mi_partido()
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
    'fase', public.fase_actividad(v_dia, 'inscripcion'),
    'soy_lider', v_partido.lider_id = v_yo.id,
    'afiliados', (select count(*) from public.personajes where partido_id = v_partido.id),
    'minimo_afiliados', public.minimo_afiliados(),
    'circunscripciones', (
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'nombre', c.nombre, 'escanos', c.escanos,
               'necesarios', c.avales,
               'conseguidos', public.avales_conseguidos(v_partido.id, c.id, v_dia),
               'candidatos', (select count(*) from public.listas_electorales l
                                join public.personajes pe on pe.id = l.personaje_id and pe.partido_id = l.partido_id
                               where l.semana = v_semana and l.partido_id = v_partido.id and l.circunscripcion_id = c.id),
               'inscrita', i.partido_id is not null,
               'proclamada', coalesce(i.proclamada, false))
             order by c.id)
        from public.circunscripciones c
        left join public.inscripciones i
          on i.semana = v_semana and i.partido_id = v_partido.id and i.circunscripcion_id = c.id
       where c.pais_id = v_partido.pais_id)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Candidaturas proclamadas esta semana (las ve todo el mundo, una vez
-- cerrada la inscripción)
-- ---------------------------------------------------------------------
create function public.candidaturas_proclamadas()
returns table (
  circunscripcion_id smallint, circunscripcion text, escanos smallint,
  partido_id bigint, siglas text, nombre text, color text, logo jsonb,
  cabeza_de_lista text, candidatos integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with hoy as (select dia, (dia - 1) / 7 + 1 as semana from public.reloj where unico)
  select c.id, c.nombre, c.escanos, pa.id, pa.siglas, pa.nombre, pa.color, pa.logo,
         (select pe.nombre || ' ' || pe.apellidos
            from public.listas_electorales l
            join public.personajes pe on pe.id = l.personaje_id and pe.partido_id = l.partido_id
           where l.semana = i.semana and l.partido_id = i.partido_id and l.circunscripcion_id = c.id
           order by l.puesto limit 1),
         (select count(*) from public.listas_electorales l
            join public.personajes pe on pe.id = l.personaje_id and pe.partido_id = l.partido_id
           where l.semana = i.semana and l.partido_id = i.partido_id and l.circunscripcion_id = c.id)::integer
    from hoy
    join public.inscripciones i on i.semana = hoy.semana and i.proclamada
    join public.partidos pa on pa.id = i.partido_id
    join public.circunscripciones c on c.id = i.circunscripcion_id
   where (select pais_id from public.personajes where user_id = auth.uid()) = pa.pais_id
   order by c.poblacion desc, pa.siglas;
$$;

-- ---------------------------------------------------------------------
-- Cierre de la inscripción (al terminar el día, desde avanzar_dia):
-- la Junta comprueba de nuevo y proclama lo válido
-- ---------------------------------------------------------------------
create function public.cerrar_inscripcion(p_dia integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_semana   integer := (p_dia - 1) / 7 + 1;
  v_partido  public.partidos;
  v_donde    text;
  v_texto    text;
begin
  if public.fase_actividad(p_dia, 'inscripcion') is distinct from 'hoy' then
    return;
  end if;

  for v_partido in
    select pa.* from public.partidos pa
     where exists (select 1 from public.inscripciones i where i.semana = v_semana and i.partido_id = pa.id)
       for update
  loop
    if (select count(*) from public.personajes where partido_id = v_partido.id) < public.minimo_afiliados() then
      delete from public.inscripciones where semana = v_semana and partido_id = v_partido.id;
      v_texto := 'Junta Electoral: la candidatura no se proclama porque el partido no llega a '
                 || public.minimo_afiliados() || ' afiliados. No concurre a las elecciones.';
    else
      delete from public.inscripciones i
       using public.circunscripciones c
       where c.id = i.circunscripcion_id
         and i.semana = v_semana and i.partido_id = v_partido.id
         and public.avales_conseguidos(v_partido.id, c.id, p_dia) < c.avales;
      update public.inscripciones set proclamada = true
       where semana = v_semana and partido_id = v_partido.id;
      select string_agg(c.nombre, ', ' order by c.poblacion desc) into v_donde
        from public.inscripciones i join public.circunscripciones c on c.id = i.circunscripcion_id
       where i.semana = v_semana and i.partido_id = v_partido.id;
      v_texto := case when v_donde is null
        then 'Junta Electoral: no se proclama ninguna candidatura del partido. No concurre a las elecciones.'
        else 'Junta Electoral: candidatura proclamada en ' || v_donde || '. ¡Empieza la campaña!' end;
    end if;

    insert into public.mensajes_partido (partido_id, personaje_id, autor, texto)
    values (v_partido.id, null, 'Junta Electoral', v_texto);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- El cambio de día cierra la inscripción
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

  insert into public.historial_dias (dia, forzado_por) values (v_dia, p_forzado_por);
  return v_dia;
end;
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
revoke execute on function public.minimo_afiliados() from public, anon, authenticated;
revoke execute on function public.cerrar_inscripcion(integer) from public, anon, authenticated;
revoke execute on function public.inscribir_candidatura(smallint[]) from public, anon;
revoke execute on function public.inscripcion_mi_partido() from public, anon;
revoke execute on function public.candidaturas_proclamadas() from public, anon;
grant execute on function public.inscribir_candidatura(smallint[]) to authenticated;
grant execute on function public.inscripcion_mi_partido() to authenticated;
grant execute on function public.candidaturas_proclamadas() to authenticated;
