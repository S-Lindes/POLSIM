-- =====================================================================
-- POLSIM · Migración 2: perfiles de jugador
--   · Cada cuenta tiene un NÚMERO de jugador correlativo y sin huecos:
--     el primer registro es el 0, el registro 10 000 es el 9999.
--   · Cada cuenta tiene un NOMBRE DE USUARIO que puede repetirse; lo que
--     identifica a un jugador es "usuario#número" (p. ej. Sergio#0).
--   · Se puede entrar con email o con nombre de usuario (+ contraseña).
-- =====================================================================

-- Formato de nombre de usuario: 3–20 letras, números, "_" o "."
create function public.usuario_valido(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is not null and p ~ '^[[:alnum:]_.]{3,20}$';
$$;

-- ---------------------------------------------------------------------
-- Contador de jugadores (una sola fila). Se usa en vez de una secuencia
-- porque las secuencias pueden dejar huecos; este contador no.
-- ---------------------------------------------------------------------
create table public.contador_jugadores (
  unico      boolean primary key default true check (unico),
  siguiente  integer not null check (siguiente >= 0)
);
alter table public.contador_jugadores enable row level security;
revoke all on public.contador_jugadores from anon, authenticated;

-- ---------------------------------------------------------------------
-- Perfiles
-- ---------------------------------------------------------------------
create table public.perfiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  numero     integer not null unique check (numero >= 0),
  usuario    text check (usuario is null or public.usuario_valido(usuario)),
  creado_en  timestamptz not null default now()
);
comment on table public.perfiles is 'Perfil de cada cuenta: número de jugador y nombre de usuario.';
create index perfiles_usuario_idx on public.perfiles (lower(usuario));

alter table public.perfiles enable row level security;
revoke all on public.perfiles from anon, authenticated;
grant select on public.perfiles to authenticated;
create policy "Cada jugador ve su propio perfil"
  on public.perfiles for select to authenticated
  using (user_id = (select auth.uid()));

-- Asignar número a las cuentas que ya existían (por orden de registro)
insert into public.perfiles (user_id, numero, creado_en)
select id, (row_number() over (order by created_at, id) - 1)::integer, created_at
from auth.users;

insert into public.contador_jugadores (siguiente)
select count(*)::integer from public.perfiles;

-- ---------------------------------------------------------------------
-- Al registrarse una cuenta nueva, crear su perfil automáticamente.
-- El nombre de usuario llega en los metadatos del registro; si falta
-- (p. ej. al entrar con Google) se pedirá después en el juego.
-- ---------------------------------------------------------------------
create function public.crear_perfil_nuevo_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_numero   integer;
  v_usuario  text := btrim(new.raw_user_meta_data ->> 'usuario');
begin
  update public.contador_jugadores
     set siguiente = siguiente + 1
   returning siguiente - 1 into v_numero;

  if not public.usuario_valido(v_usuario) then
    v_usuario := null;
  end if;

  insert into public.perfiles (user_id, numero, usuario)
  values (new.id, v_numero, v_usuario);
  return new;
end;
$$;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil_nuevo_usuario();

-- ---------------------------------------------------------------------
-- Elegir nombre de usuario (solo si aún no tiene uno)
-- ---------------------------------------------------------------------
create function public.elegir_usuario(p_usuario text)
returns public.perfiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario  text := btrim(p_usuario);
  v_perfil   public.perfiles;
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;
  if not public.usuario_valido(v_usuario) then
    raise exception 'El nombre de usuario debe tener entre 3 y 20 caracteres: letras, números, "_" o ".".';
  end if;

  update public.perfiles
     set usuario = v_usuario
   where user_id = auth.uid() and usuario is null
  returning * into v_perfil;

  if not found then
    raise exception 'Ya tienes un nombre de usuario.';
  end if;
  return v_perfil;
end;
$$;

-- ---------------------------------------------------------------------
-- Entrar con nombre de usuario.
--   El cliente envía "usuario#número" (o solo "usuario" si nadie más lo
--   usa) y la contraseña. Si la contraseña es correcta, se devuelve el
--   email de la cuenta para completar el inicio de sesión normal.
--   El email NUNCA se revela sin la contraseña correcta.
--   Protección contra fuerza bruta: 5 fallos seguidos bloquean la cuenta
--   15 minutos para este método de acceso.
-- ---------------------------------------------------------------------
create table public.intentos_login (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  fallos           integer not null default 0,
  bloqueado_hasta  timestamptz
);
alter table public.intentos_login enable row level security;
revoke all on public.intentos_login from anon, authenticated;

create function public.email_para_login(p_identificador text, p_clave text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ident    text := btrim(coalesce(p_identificador, ''));
  v_partes   text[];
  v_user_id  uuid;
  v_total    integer;
  v_email    text;
  v_hash     text;
  v_intento  public.intentos_login;
  c_generico constant jsonb := jsonb_build_object('ok', false, 'error', 'Usuario o contraseña incorrectos.');
begin
  v_partes := regexp_match(v_ident, '^(.+)#([0-9]{1,9})$');

  if v_partes is not null then
    select user_id into v_user_id
      from public.perfiles
     where lower(usuario) = lower(v_partes[1]) and numero = v_partes[2]::integer;
  else
    select count(*), (array_agg(user_id))[1] into v_total, v_user_id
      from public.perfiles
     where lower(usuario) = lower(v_ident);
    if v_total > 1 then
      return jsonb_build_object('ok', false, 'error',
        'Hay varios jugadores con ese nombre. Escribe también tu número, por ejemplo: ' || v_ident || '#123');
    end if;
  end if;

  if v_user_id is null then
    return c_generico;
  end if;

  select * into v_intento from public.intentos_login where user_id = v_user_id;
  if v_intento.bloqueado_hasta is not null and v_intento.bloqueado_hasta > now() then
    return jsonb_build_object('ok', false, 'error',
      'Demasiados intentos fallidos. Espera unos minutos o entra con tu email.');
  end if;

  select email, encrypted_password into v_email, v_hash from auth.users where id = v_user_id;

  if v_hash is null or v_hash = '' then
    return jsonb_build_object('ok', false, 'error', 'Esta cuenta entra con Google. Usa el botón de Google.');
  end if;

  if extensions.crypt(coalesce(p_clave, ''), v_hash) = v_hash then
    delete from public.intentos_login where user_id = v_user_id;
    return jsonb_build_object('ok', true, 'email', v_email);
  end if;

  insert into public.intentos_login as i (user_id, fallos)
  values (v_user_id, 1)
  on conflict (user_id) do update
    set fallos = case when i.bloqueado_hasta is not null and i.bloqueado_hasta <= now() then 1 else i.fallos + 1 end,
        bloqueado_hasta = case
          when (case when i.bloqueado_hasta is not null and i.bloqueado_hasta <= now() then 1 else i.fallos + 1 end) >= 5
          then now() + interval '15 minutes'
          else null
        end;
  return c_generico;
end;
$$;

-- ---------------------------------------------------------------------
-- Permisos de las funciones
-- ---------------------------------------------------------------------
revoke execute on function public.crear_perfil_nuevo_usuario() from public, anon, authenticated;
revoke execute on function public.elegir_usuario(text) from public, anon;
revoke execute on function public.email_para_login(text, text) from public;
grant  execute on function public.elegir_usuario(text) to authenticated;
grant  execute on function public.email_para_login(text, text) to anon, authenticated;
