-- =====================================================================
-- Chirper: cuentas, seguir, menciones y etiquetas (docs/DISENO.md §7.4)
--
--   · Las cuentas ya no vienen con el partido: se crean a mano.
--       - Cuenta del partido: la crea el líder (una por partido). Escribe
--         en ella el encargado que elige el líder (o el propio líder).
--       - Cuenta personal: cualquier personaje (una por personaje). Su
--         foto es la del DNI.
--     Al crearla se eligen el @usuario (3 a 15 letras, números o _; no se
--     puede repetir), el nombre y la biografía. Se pueden editar.
--   · Cada post sale de una cuenta.
--   · Los personajes siguen cuentas (página «Siguiendo»).
--   · Las etiquetas (#algo) de cada post se guardan para poder buscarlas
--     y ver las más usadas. Las menciones (@usuario) se enlazan al leer.
-- =====================================================================

create table public.cuentas_chirper (
  id            bigint generated always as identity primary key,
  tipo          text not null check (tipo in ('partido', 'personal')),
  partido_id    bigint unique references public.partidos (id) on delete cascade,
  personaje_id  uuid unique references public.personajes (id) on delete cascade,
  usuario       text not null check (usuario ~ '^[A-Za-z0-9_]{3,15}$'),
  nombre        text not null check (char_length(nombre) between 1 and 50),
  biografia     text not null default '' check (char_length(biografia) <= 160),
  creada_en     timestamptz not null default now(),
  check ((tipo = 'partido' and partido_id is not null and personaje_id is null)
      or (tipo = 'personal' and personaje_id is not null and partido_id is null))
);

comment on table public.cuentas_chirper is 'Cuentas de Chirper: de partido (la crea el líder) o personales (una por personaje).';

create unique index cuentas_chirper_usuario on public.cuentas_chirper (lower(usuario));

alter table public.cuentas_chirper enable row level security;
revoke all on public.cuentas_chirper from anon, authenticated;
grant select on public.cuentas_chirper to authenticated;
create policy "Todos ven las cuentas de Chirper" on public.cuentas_chirper for select to authenticated using (true);

-- Seguir cuentas
create table public.seguimientos_chirper (
  personaje_id  uuid not null references public.personajes (id) on delete cascade,
  cuenta_id     bigint not null references public.cuentas_chirper (id) on delete cascade,
  desde         timestamptz not null default now(),
  primary key (personaje_id, cuenta_id)
);

create index seguimientos_chirper_cuenta on public.seguimientos_chirper (cuenta_id);

alter table public.seguimientos_chirper enable row level security;
revoke all on public.seguimientos_chirper from anon, authenticated;

-- ---------------------------------------------------------------------
-- Los posts pasan a ser de una cuenta
-- ---------------------------------------------------------------------
alter table public.chirps add column cuenta_id bigint references public.cuentas_chirper (id) on delete cascade;

-- Los partidos que ya habían publicado reciben una cuenta con sus siglas
insert into public.cuentas_chirper (tipo, partido_id, usuario, nombre)
select 'partido', pa.id,
       left(regexp_replace(pa.siglas, '[^A-Za-z0-9_]', '', 'g') || '___', greatest(3, least(15, char_length(regexp_replace(pa.siglas, '[^A-Za-z0-9_]', '', 'g'))))),
       left(pa.nombre, 50)
  from public.partidos pa
 where exists (select 1 from public.chirps c where c.partido_id = pa.id);

update public.chirps c set cuenta_id = cu.id
  from public.cuentas_chirper cu
 where cu.partido_id = c.partido_id and c.cuenta_id is null;

delete from public.chirps where cuenta_id is null;
alter table public.chirps alter column cuenta_id set not null;
drop index if exists public.chirps_partido;
alter table public.chirps drop column partido_id;
create index chirps_cuenta on public.chirps (cuenta_id, creado_en desc);

-- Etiquetas de cada post
create table public.etiquetas_chirp (
  chirp_id  bigint not null references public.chirps (id) on delete cascade,
  etiqueta  text not null,
  primary key (chirp_id, etiqueta)
);

create index etiquetas_chirp_etiqueta on public.etiquetas_chirp (etiqueta);

alter table public.etiquetas_chirp enable row level security;
revoke all on public.etiquetas_chirp from anon, authenticated;
grant select on public.etiquetas_chirp to authenticated;
create policy "Todos ven las etiquetas de Chirper" on public.etiquetas_chirp for select to authenticated using (true);

create function public.guardar_etiquetas(p_chirp bigint, p_texto text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.etiquetas_chirp (chirp_id, etiqueta)
  select distinct p_chirp, lower(m[1])
    from regexp_matches(p_texto, '#([[:alnum:]_]{1,50})', 'g') as m
  on conflict do nothing;
$$;

revoke execute on function public.guardar_etiquetas(bigint, text) from public, anon, authenticated;

select public.guardar_etiquetas(id, texto) from public.chirps;

-- ---------------------------------------------------------------------
-- Quién puede escribir en una cuenta
-- ---------------------------------------------------------------------
create function public.puedo_escribir_en(p_cuenta bigint, p_personaje uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case when cu.tipo = 'personal' then cu.personaje_id = p_personaje
                else public.escritor_chirper(cu.partido_id) = p_personaje end
      from public.cuentas_chirper cu where cu.id = p_cuenta), false);
$$;

revoke execute on function public.puedo_escribir_en(bigint, uuid) from public, anon, authenticated;

create function public.comprobar_datos_cuenta(p_usuario text, p_nombre text, p_biografia text, p_cuenta bigint)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(p_usuario, '') !~ '^[A-Za-z0-9_]{3,15}$' then
    raise exception 'El @usuario tiene que tener de 3 a 15 letras sin tildes, números o _.';
  end if;
  if exists (select 1 from public.cuentas_chirper
              where lower(usuario) = lower(p_usuario) and id is distinct from p_cuenta) then
    raise exception 'El @% ya lo usa otra cuenta.', p_usuario;
  end if;
  if char_length(btrim(coalesce(p_nombre, ''))) not between 1 and 50 then
    raise exception 'El nombre tiene que tener de 1 a 50 caracteres.';
  end if;
  if char_length(coalesce(p_biografia, '')) > 160 then
    raise exception 'La biografía puede tener como mucho 160 caracteres.';
  end if;
end;
$$;

revoke execute on function public.comprobar_datos_cuenta(text, text, text, bigint) from public, anon, authenticated;

-- Crear una cuenta: 'personal' (la tuya) o 'partido' (si eres el líder)
create function public.crear_cuenta_chirper(p_tipo text, p_usuario text, p_nombre text, p_biografia text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo public.personajes;
  v_id bigint;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found then
    raise exception 'Necesitas un personaje.';
  end if;
  perform public.comprobar_datos_cuenta(p_usuario, p_nombre, p_biografia, null);

  if p_tipo = 'personal' then
    if exists (select 1 from public.cuentas_chirper where personaje_id = v_yo.id) then
      raise exception 'Ya tienes una cuenta personal.';
    end if;
    insert into public.cuentas_chirper (tipo, personaje_id, usuario, nombre, biografia)
    values ('personal', v_yo.id, p_usuario, btrim(p_nombre), coalesce(p_biografia, ''))
    returning id into v_id;
  elsif p_tipo = 'partido' then
    if v_yo.partido_id is null
       or (select lider_id from public.partidos where id = v_yo.partido_id) is distinct from v_yo.id then
      raise exception 'Solo el líder puede crear la cuenta del partido.';
    end if;
    if exists (select 1 from public.cuentas_chirper where partido_id = v_yo.partido_id) then
      raise exception 'El partido ya tiene cuenta.';
    end if;
    insert into public.cuentas_chirper (tipo, partido_id, usuario, nombre, biografia)
    values ('partido', v_yo.partido_id, p_usuario, btrim(p_nombre), coalesce(p_biografia, ''))
    returning id into v_id;
  else
    raise exception 'Tipo de cuenta desconocido.';
  end if;
  return v_id;
end;
$$;

revoke execute on function public.crear_cuenta_chirper(text, text, text, text) from public, anon;
grant execute on function public.crear_cuenta_chirper(text, text, text, text) to authenticated;

-- Editar: la personal su dueño, la del partido el líder
create function public.editar_cuenta_chirper(p_cuenta bigint, p_usuario text, p_nombre text, p_biografia text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo public.personajes;
  v_cu public.cuentas_chirper;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  select * into v_cu from public.cuentas_chirper where id = p_cuenta;
  if not found then
    raise exception 'Esa cuenta no existe.';
  end if;
  if not ((v_cu.tipo = 'personal' and v_cu.personaje_id = v_yo.id)
       or (v_cu.tipo = 'partido' and (select lider_id from public.partidos where id = v_cu.partido_id) = v_yo.id)) then
    raise exception 'No puedes editar esta cuenta.';
  end if;
  perform public.comprobar_datos_cuenta(p_usuario, p_nombre, p_biografia, p_cuenta);
  update public.cuentas_chirper
     set usuario = p_usuario, nombre = btrim(p_nombre), biografia = coalesce(p_biografia, '')
   where id = p_cuenta;
end;
$$;

revoke execute on function public.editar_cuenta_chirper(bigint, text, text, text) from public, anon;
grant execute on function public.editar_cuenta_chirper(bigint, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Publicar y borrar (desde una cuenta)
-- ---------------------------------------------------------------------
drop function public.publicar_chirp(text);

create function public.publicar_chirp(p_cuenta bigint, p_texto text)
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
  if not found or not public.puedo_escribir_en(p_cuenta, v_yo.id) then
    raise exception 'No puedes publicar en esa cuenta.';
  end if;
  if v_texto = '' then
    raise exception 'Escribe algo antes de publicar.';
  end if;
  if char_length(v_texto) > 10000 then
    raise exception 'El post es demasiado largo (máximo 10.000 caracteres).';
  end if;
  if exists (select 1 from public.chirps
              where cuenta_id = p_cuenta and creado_en > now() - interval '10 seconds') then
    raise exception 'Espera unos segundos antes de publicar otra vez.';
  end if;

  insert into public.chirps (cuenta_id, personaje_id, texto)
  values (p_cuenta, v_yo.id, v_texto)
  returning id into v_id;
  perform public.guardar_etiquetas(v_id, v_texto);
  return v_id;
end;
$$;

comment on function public.publicar_chirp(bigint, text) is 'Publica un post en una cuenta de Chirper (la personal propia o la del partido si eres su encargado).';
revoke execute on function public.publicar_chirp(bigint, text) from public, anon;
grant execute on function public.publicar_chirp(bigint, text) to authenticated;

create or replace function public.borrar_chirp(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo    public.personajes;
  v_cu    public.cuentas_chirper;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  select cu.* into v_cu from public.chirps c join public.cuentas_chirper cu on cu.id = c.cuenta_id where c.id = p_id;
  if not found then
    raise exception 'Ese post ya no existe.';
  end if;
  if not (public.puedo_escribir_en(v_cu.id, v_yo.id)
          or (v_cu.tipo = 'partido' and (select lider_id from public.partidos where id = v_cu.partido_id) = v_yo.id)) then
    raise exception 'No puedes borrar este post.';
  end if;
  delete from public.chirps where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Seguir
-- ---------------------------------------------------------------------
create function public.seguir_cuenta(p_cuenta bigint, p_seguir boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo public.personajes;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found then
    raise exception 'Necesitas un personaje.';
  end if;
  if p_seguir then
    if not exists (select 1 from public.cuentas_chirper where id = p_cuenta) then
      raise exception 'Esa cuenta no existe.';
    end if;
    insert into public.seguimientos_chirper (personaje_id, cuenta_id) values (v_yo.id, p_cuenta)
    on conflict do nothing;
  else
    delete from public.seguimientos_chirper where personaje_id = v_yo.id and cuenta_id = p_cuenta;
  end if;
end;
$$;

revoke execute on function public.seguir_cuenta(bigint, boolean) from public, anon;
grant execute on function public.seguir_cuenta(bigint, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Todas las cuentas, con lo que necesita la pantalla
-- ---------------------------------------------------------------------
create function public.cuentas_chirper_lista()
returns table (
  id bigint, tipo text, usuario text, nombre text, biografia text,
  partido_id bigint, siglas text, color text, logo jsonb, genero text,
  seguidores integer, siguiendo integer, posts integer,
  sigo boolean, puedo_escribir boolean, puedo_editar boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with yo as (select pe.id from public.personajes pe where pe.user_id = auth.uid())
  select cu.id, cu.tipo, cu.usuario, cu.nombre, cu.biografia,
         pa.id, pa.siglas, pa.color, pa.logo, pe.genero,
         (select count(*) from public.seguimientos_chirper s where s.cuenta_id = cu.id)::integer,
         case when cu.tipo = 'personal'
              then (select count(*) from public.seguimientos_chirper s where s.personaje_id = cu.personaje_id)::integer end,
         (select count(*) from public.chirps c where c.cuenta_id = cu.id)::integer,
         exists (select 1 from public.seguimientos_chirper s, yo where s.cuenta_id = cu.id and s.personaje_id = yo.id),
         coalesce(public.puedo_escribir_en(cu.id, (select id from yo)), false),
         coalesce((cu.tipo = 'personal' and cu.personaje_id = (select id from yo))
               or (cu.tipo = 'partido' and pa.lider_id = (select id from yo)), false)
    from public.cuentas_chirper cu
    left join public.partidos pa on pa.id = cu.partido_id
    left join public.personajes pe on pe.id = cu.personaje_id
   order by cu.creada_en;
$$;

revoke execute on function public.cuentas_chirper_lista() from public, anon;
grant execute on function public.cuentas_chirper_lista() to authenticated;

-- Lo que puede hacer el jugador en Chirper
create function public.chirper_yo()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'genero', pe.genero,
           'tiene_personal', exists (select 1 from public.cuentas_chirper where personaje_id = pe.id),
           'puede_crear_partido', pa.id is not null and pa.lider_id = pe.id
                                  and not exists (select 1 from public.cuentas_chirper where partido_id = pa.id),
           'partido', case when pa.id is null then null
                           else jsonb_build_object('id', pa.id, 'nombre', pa.nombre, 'siglas', pa.siglas,
                                                   'color', pa.color, 'logo', pa.logo) end,
           'nombre', pe.nombre || ' ' || pe.apellidos,
           'sigo', coalesce((select jsonb_agg(s.cuenta_id) from public.seguimientos_chirper s where s.personaje_id = pe.id), '[]'::jsonb))
    from public.personajes pe
    left join public.partidos pa on pa.id = pe.partido_id
   where pe.user_id = auth.uid();
$$;

revoke execute on function public.chirper_yo() from public, anon;
grant execute on function public.chirper_yo() to authenticated;

-- Etiquetas más usadas en los últimos 7 días
create function public.tendencias_chirper()
returns table (etiqueta text, posts integer)
language sql
stable
security definer
set search_path = ''
as $$
  select e.etiqueta, count(*)::integer
    from public.etiquetas_chirp e
    join public.chirps c on c.id = e.chirp_id
   where c.creado_en > now() - interval '7 days'
   group by e.etiqueta
   order by count(*) desc, max(c.creado_en) desc
   limit 8;
$$;

revoke execute on function public.tendencias_chirper() from public, anon;
grant execute on function public.tendencias_chirper() to authenticated;

-- La tarjeta de «Actos de campaña» necesita saber si el partido tiene cuenta
create or replace function public.chirper_mi_partido()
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
           'cuenta_id', cu.id,
           'usuario', cu.usuario,
           'posts', (select count(*) from public.chirps c where c.cuenta_id = cu.id),
           'seguidores', (select count(*) from public.seguimientos_chirper s where s.cuenta_id = cu.id),
           'afiliados', case when pa.lider_id = pe.id then
              (select jsonb_agg(jsonb_build_object('id', a.id, 'nombre', a.nombre || ' ' || a.apellidos,
                                                   'es_lider', a.id = pa.lider_id) order by a.afiliado_en)
                 from public.personajes a where a.partido_id = pa.id)
            end)
    from public.personajes pe
    join public.partidos pa on pa.id = pe.partido_id
    left join public.cuentas_chirper cu on cu.partido_id = pa.id
   where pe.user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- Reiniciar la partida también borra Chirper (cuentas, posts, seguidores)
-- ---------------------------------------------------------------------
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
end;
$$;
