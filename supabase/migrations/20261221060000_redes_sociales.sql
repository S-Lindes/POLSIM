-- =====================================================================
-- Redes sociales de los partidos (docs/DISENO.md §7.4)
--
-- TicTac: forma MUY pasiva de ganar popularidad en todas las
-- circunscripciones.
--   · Hay que contratar un community manager (CM). Hay tres, con distinta
--     experiencia y sueldo. El sueldo es anual (un año = una semana) y se
--     paga cada noche: sueldo / 7, redondeado hacia arriba.
--   · Cada noche, si el partido puede pagarle, el CM consigue seguidores:
--     una cifra base según su experiencia, de la mitad a una vez y media
--     al azar. El jugador no ve cuántos consigue cada uno.
--   · Si la caja no llega para pagarle, el CM se va.
--   · Sin CM, la cuenta pierde el 2 % de sus seguidores cada noche.
--   · Cada 10.000 seguidores son 1 punto de popularidad en TODAS las
--     circunscripciones (si se pierden seguidores, se pierde también).
--
-- Chirper: cada partido tiene una cuenta. Escribe el encargado que elige
-- el líder (o el propio líder). Posts de hasta 10.000 caracteres, que
-- leen todos los jugadores. No tiene ningún efecto en el juego.
-- =====================================================================

-- ---------------------------------------------------------------------
-- TicTac: community managers
-- ---------------------------------------------------------------------
create table public.community_managers (
  codigo          text primary key,
  nombre          text not null,
  experiencia     text not null check (experiencia in ('baja', 'media', 'profesional')),
  sueldo_anual    integer not null check (sueldo_anual > 0),
  seguidores_base integer not null check (seguidores_base > 0),   -- secreto: no se enseña al jugador
  orden           smallint not null
);

comment on table public.community_managers is 'Community managers que se pueden contratar para la cuenta de TicTac del partido.';

alter table public.community_managers enable row level security;
revoke all on public.community_managers from anon, authenticated;

insert into public.community_managers (codigo, nombre, experiencia, sueldo_anual, seguidores_base, orden) values
  ('rojas',      'Daniel Rojas Pérez',              'baja',        1200, 100, 1),
  ('rodriguez',  'Carlos Rodríguez Quintero',       'media',       1600, 350, 2),
  ('ballesteros','Juan Pablo Ballesteros de León',  'profesional', 2200, 750, 3);

create function public.coste_cm_dia(p_cm text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select ceil(sueldo_anual / 7.0)::integer from public.community_managers where codigo = p_cm;
$$;

revoke execute on function public.coste_cm_dia(text) from public, anon, authenticated;

create function public.seguidores_por_popularidad() returns integer language sql immutable set search_path = '' as $$ select 10000 $$;
comment on function public.seguidores_por_popularidad() is 'Seguidores de TicTac que equivalen a 1 punto de popularidad en cada circunscripción.';

alter table public.partidos
  add column tictac_cm         text references public.community_managers (codigo),
  add column tictac_seguidores integer not null default 0 check (tictac_seguidores >= 0),
  add column chirper_encargado_id uuid references public.personajes (id) on delete set null;

comment on column public.partidos.tictac_cm is 'Community manager contratado para TicTac (null = ninguno).';
comment on column public.partidos.tictac_seguidores is 'Seguidores de la cuenta del partido en TicTac.';
comment on column public.partidos.chirper_encargado_id is 'Afiliado que escribe en la cuenta de Chirper del partido (null = el líder).';

-- Registro de cada noche (interno)
create table public.tictac_diario (
  partido_id  bigint  not null references public.partidos (id) on delete cascade,
  dia         integer not null,
  cm          text references public.community_managers (codigo),
  coste       integer not null default 0,
  cambio      integer not null,          -- seguidores ganados (+) o perdidos (−)
  motivo      text not null check (motivo in ('trabajo', 'sin_cm', 'sin_dinero')),
  primary key (partido_id, dia)
);

alter table public.tictac_diario enable row level security;
revoke all on public.tictac_diario from anon, authenticated;

-- La popularidad de un partido en una circunscripción ahora suma la de TicTac
create or replace function public.popularidad_de(p_partido bigint, p_circunscripcion smallint)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select least(100,
           coalesce((select popularidad from public.popularidad
                      where partido_id = p_partido and circunscripcion_id = p_circunscripcion), 0)
         + coalesce((select tictac_seguidores from public.partidos where id = p_partido), 0)
           / public.seguidores_por_popularidad()::numeric);
$$;

revoke execute on function public.popularidad_de(bigint, smallint) from public, anon, authenticated;

-- Cada noche: pagar al CM y contar seguidores
create function public.tictac_dia(p_dia integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pa      record;
  v_coste integer;
  v_gana  integer;
  v_pierde integer;
begin
  for pa in
    select p.id, p.fondo, p.tictac_cm, p.tictac_seguidores, cm.seguidores_base
      from public.partidos p
      left join public.community_managers cm on cm.codigo = p.tictac_cm
     where p.tictac_cm is not null or p.tictac_seguidores > 0
     for update of p
  loop
    if pa.tictac_cm is not null then
      v_coste := public.coste_cm_dia(pa.tictac_cm);
      if pa.fondo >= v_coste then
        v_gana := round(pa.seguidores_base * (0.5 + random()))::integer;
        update public.partidos
           set fondo = fondo - v_coste, tictac_seguidores = tictac_seguidores + v_gana
         where id = pa.id;
        insert into public.tictac_diario (partido_id, dia, cm, coste, cambio, motivo)
        values (pa.id, p_dia, pa.tictac_cm, v_coste, v_gana, 'trabajo')
        on conflict do nothing;
        continue;
      end if;
    end if;

    -- Sin CM (o se va porque no se le puede pagar): se pierden seguidores
    v_pierde := round(pa.tictac_seguidores * 0.02)::integer;
    update public.partidos
       set tictac_cm = null, tictac_seguidores = tictac_seguidores - v_pierde
     where id = pa.id;
    insert into public.tictac_diario (partido_id, dia, cm, coste, cambio, motivo)
    values (pa.id, p_dia, pa.tictac_cm, 0, -v_pierde,
            case when pa.tictac_cm is not null then 'sin_dinero' else 'sin_cm' end)
    on conflict do nothing;
  end loop;
end;
$$;

revoke execute on function public.tictac_dia(integer) from public, anon, authenticated;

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
  -- conocer el partido
  perform public.contar_avales(v_dia);
  perform public.popularidad_por_stands(v_dia);
  perform public.popularidad_por_afiliados();
  perform public.tictac_dia(v_dia);

  update public.reloj
     set dia = dia + 1, dia_empezado_en = now()
   where unico
   returning dia into v_dia;

  insert into public.historial_dias (dia, forzado_por) values (v_dia, p_forzado_por);
  return v_dia;
end;
$$;

revoke execute on function public.avanzar_dia(uuid) from public, anon, authenticated;

-- Contratar (o despedir, con null) al CM. Solo el líder.
create function public.contratar_cm(p_cm text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo      public.personajes;
  v_partido public.partidos;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found or v_yo.partido_id is null then
    raise exception 'Tienes que estar en un partido.';
  end if;
  select * into v_partido from public.partidos where id = v_yo.partido_id for update;
  if v_partido.lider_id is distinct from v_yo.id then
    raise exception 'Solo el líder puede contratar o despedir al community manager.';
  end if;

  if p_cm is null then
    if v_partido.tictac_cm is null then
      raise exception 'El partido no tiene community manager.';
    end if;
    update public.partidos set tictac_cm = null where id = v_partido.id;
    return;
  end if;

  if not exists (select 1 from public.community_managers where codigo = p_cm) then
    raise exception 'Ese community manager no existe.';
  end if;
  if v_partido.tictac_cm = p_cm then
    raise exception 'Ya trabaja para el partido.';
  end if;
  if v_partido.fondo < public.coste_cm_dia(p_cm) then
    raise exception 'No hay dinero en la caja para pagarle ni un día.';
  end if;
  update public.partidos set tictac_cm = p_cm where id = v_partido.id;
end;
$$;

comment on function public.contratar_cm(text) is 'Solo el líder: contrata un community manager para TicTac (o lo despide, con null).';
revoke execute on function public.contratar_cm(text) from public, anon;
grant execute on function public.contratar_cm(text) to authenticated;

-- Cómo va TicTac (para la pantalla de campaña)
create function public.tictac_mi_partido()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'seguidores', pa.tictac_seguidores,
           'popularidad', round(pa.tictac_seguidores / public.seguidores_por_popularidad()::numeric, 2),
           'cm', pa.tictac_cm,
           'soy_lider', pa.lider_id = pe.id,
           'fondo', pa.fondo,
           'se_fue_sin_dinero', exists (
             select 1 from public.tictac_diario d
              where d.partido_id = pa.id and d.motivo = 'sin_dinero'
                and d.dia = (select dia from public.reloj) - 1),
           'ayer', (select d.cambio from public.tictac_diario d
                     where d.partido_id = pa.id and d.dia = (select dia from public.reloj) - 1),
           'cms', (select jsonb_agg(jsonb_build_object(
                            'codigo', cm.codigo, 'nombre', cm.nombre, 'experiencia', cm.experiencia,
                            'coste_dia', public.coste_cm_dia(cm.codigo)) order by cm.orden)
                     from public.community_managers cm))
    from public.personajes pe
    join public.partidos pa on pa.id = pe.partido_id
   where pe.user_id = auth.uid();
$$;

comment on function public.tictac_mi_partido() is 'Cuenta de TicTac del partido del jugador: seguidores, CM contratado y CM disponibles (sin su rendimiento).';
revoke execute on function public.tictac_mi_partido() from public, anon;
grant execute on function public.tictac_mi_partido() to authenticated;

-- ---------------------------------------------------------------------
-- Chirper
-- ---------------------------------------------------------------------
create table public.chirps (
  id           bigint generated always as identity primary key,
  partido_id   bigint not null references public.partidos (id) on delete cascade,
  personaje_id uuid references public.personajes (id) on delete set null,   -- quién lo escribió (no se enseña)
  texto        text not null check (char_length(texto) between 1 and 10000),
  creado_en    timestamptz not null default now()
);

comment on table public.chirps is 'Posts de las cuentas de los partidos en Chirper. Los leen todos los jugadores.';

create index chirps_fecha on public.chirps (creado_en desc);
create index chirps_partido on public.chirps (partido_id, creado_en desc);

alter table public.chirps enable row level security;
revoke all on public.chirps from anon, authenticated;
grant select (id, partido_id, texto, creado_en) on public.chirps to authenticated;

create policy "Todos leen Chirper"
  on public.chirps for select to authenticated
  using (true);

alter publication supabase_realtime add table public.chirps;

-- Quién escribe en la cuenta de un partido: el encargado si sigue en el partido; si no, el líder
create function public.escritor_chirper(p_partido bigint)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
           (select pe.id from public.personajes pe
             where pe.id = pa.chirper_encargado_id and pe.partido_id = pa.id),
           pa.lider_id)
    from public.partidos pa
   where pa.id = p_partido;
$$;

revoke execute on function public.escritor_chirper(bigint) from public, anon, authenticated;

create function public.publicar_chirp(p_texto text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo    public.personajes;
  v_texto text := btrim(coalesce(p_texto, ''));
  v_id    bigint;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found or v_yo.partido_id is null then
    raise exception 'Tienes que estar en un partido.';
  end if;
  if public.escritor_chirper(v_yo.partido_id) is distinct from v_yo.id then
    raise exception 'Solo el encargado de Chirper del partido puede publicar.';
  end if;
  if v_texto = '' then
    raise exception 'Escribe algo antes de publicar.';
  end if;
  if char_length(v_texto) > 10000 then
    raise exception 'El post es demasiado largo (máximo 10.000 caracteres).';
  end if;
  if exists (select 1 from public.chirps
              where partido_id = v_yo.partido_id and creado_en > now() - interval '10 seconds') then
    raise exception 'Espera unos segundos antes de publicar otra vez.';
  end if;

  insert into public.chirps (partido_id, personaje_id, texto)
  values (v_yo.partido_id, v_yo.id, v_texto)
  returning id into v_id;
  return v_id;
end;
$$;

comment on function public.publicar_chirp(text) is 'Publica un post en la cuenta de Chirper del partido (solo su encargado).';
revoke execute on function public.publicar_chirp(text) from public, anon;
grant execute on function public.publicar_chirp(text) to authenticated;

-- Borrar un post de la cuenta del partido: el encargado o el líder
create function public.borrar_chirp(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo    public.personajes;
  v_chirp public.chirps;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  select * into v_chirp from public.chirps where id = p_id;
  if not found then
    raise exception 'Ese post ya no existe.';
  end if;
  if v_yo.partido_id is distinct from v_chirp.partido_id
     or (v_yo.id is distinct from public.escritor_chirper(v_chirp.partido_id)
         and v_yo.id is distinct from (select lider_id from public.partidos where id = v_chirp.partido_id)) then
    raise exception 'Solo el encargado de Chirper o el líder pueden borrar los posts del partido.';
  end if;
  delete from public.chirps where id = p_id;
end;
$$;

revoke execute on function public.borrar_chirp(bigint) from public, anon;
grant execute on function public.borrar_chirp(bigint) to authenticated;

-- El líder elige al encargado (null = él mismo)
create function public.designar_encargado_chirper(p_personaje uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo public.personajes;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found or v_yo.partido_id is null
     or (select lider_id from public.partidos where id = v_yo.partido_id) is distinct from v_yo.id then
    raise exception 'Solo el líder puede elegir al encargado de Chirper.';
  end if;
  if p_personaje is not null and p_personaje <> v_yo.id
     and not exists (select 1 from public.personajes where id = p_personaje and partido_id = v_yo.partido_id) then
    raise exception 'El encargado tiene que ser afiliado del partido.';
  end if;
  update public.partidos
     set chirper_encargado_id = case when p_personaje = v_yo.id then null else p_personaje end
   where id = v_yo.partido_id;
end;
$$;

revoke execute on function public.designar_encargado_chirper(uuid) from public, anon;
grant execute on function public.designar_encargado_chirper(uuid) to authenticated;

-- Chirper del partido del jugador: quién escribe y si soy yo
create function public.chirper_mi_partido()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'partido_id', pa.id,
           'soy_lider', pa.lider_id = pe.id,
           'soy_escritor', public.escritor_chirper(pa.id) = pe.id,
           'escritor_id', public.escritor_chirper(pa.id),
           'escritor', (select e.nombre || ' ' || e.apellidos from public.personajes e
                         where e.id = public.escritor_chirper(pa.id)),
           'escritor_es_lider', public.escritor_chirper(pa.id) = pa.lider_id,
           'posts', (select count(*) from public.chirps c where c.partido_id = pa.id))
    from public.personajes pe
    join public.partidos pa on pa.id = pe.partido_id
   where pe.user_id = auth.uid();
$$;

revoke execute on function public.chirper_mi_partido() from public, anon;
grant execute on function public.chirper_mi_partido() to authenticated;
