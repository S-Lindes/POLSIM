-- =====================================================================
-- Logros (docs/DISENO.md §6.4)
--
-- Un logro es algo que el personaje consigue hacer. Cada uno se consigue
-- una sola vez y suma influencia. Los concede el propio servidor (con
-- disparadores) cuando pasa lo que piden: el cliente no puede pedirlos.
--
-- Primeros logros:
--   fundar_partido   Funda un partido            +5 de influencia
--   entrar_congreso  Consigue entrar en el Congreso  +10 de influencia
-- =====================================================================

create table public.logros (
  codigo       text primary key,
  nombre       text not null,
  descripcion  text not null,
  influencia   integer not null check (influencia >= 0),
  orden        smallint not null
);
comment on table public.logros is 'Catálogo de logros: lo que se puede conseguir y la influencia que da.';

create table public.logros_personaje (
  personaje_id   uuid not null references public.personajes (id) on delete cascade,
  logro          text not null references public.logros (codigo),
  conseguido_en  timestamptz not null default now(),
  primary key (personaje_id, logro)
);
comment on table public.logros_personaje is 'Logros que ha conseguido cada personaje (una vez cada uno).';

alter table public.logros enable row level security;
alter table public.logros_personaje enable row level security;
revoke all on public.logros, public.logros_personaje from anon, authenticated;

insert into public.logros (codigo, nombre, descripcion, influencia, orden) values
  ('fundar_partido',  'Funda un partido',               'Funda tu propio partido político.',               5,  1),
  ('entrar_congreso', 'Consigue entrar en el Congreso', 'Ocupa un escaño de diputado en el Congreso.',     10, 2);

-- ---------------------------------------------------------------------
-- Conceder un logro: una sola vez, y suma su influencia al personaje.
-- Solo la usan los disparadores (no se puede llamar desde el juego).
-- ---------------------------------------------------------------------
create function public.conceder_logro(p_personaje uuid, p_logro text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  puntos integer;
begin
  if p_personaje is null then
    return false;
  end if;
  select influencia into puntos from public.logros where codigo = p_logro;
  if not found then
    raise exception 'No existe el logro %', p_logro;
  end if;

  insert into public.logros_personaje (personaje_id, logro)
  values (p_personaje, p_logro)
  on conflict do nothing;
  if not found then
    return false; -- ya lo tenía
  end if;

  update public.personajes set influencia = influencia + puntos where id = p_personaje;
  return true;
end;
$$;

revoke execute on function public.conceder_logro(uuid, text) from public, anon, authenticated;

-- Fundar un partido
create function public.logro_al_fundar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.conceder_logro(new.fundador_id, 'fundar_partido');
  return new;
end;
$$;
revoke execute on function public.logro_al_fundar() from public, anon, authenticated;

create trigger partidos_logro_fundar
  after insert on public.partidos
  for each row execute function public.logro_al_fundar();

-- Entrar en el Congreso: un personaje pasa a ocupar un escaño
create function public.logro_al_entrar_congreso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.personaje_id is not null
     and (tg_op = 'INSERT' or new.personaje_id is distinct from old.personaje_id) then
    perform public.conceder_logro(new.personaje_id, 'entrar_congreso');
  end if;
  return new;
end;
$$;
revoke execute on function public.logro_al_entrar_congreso() from public, anon, authenticated;

create trigger escanos_logro_entrar
  after insert or update of personaje_id on public.escanos
  for each row execute function public.logro_al_entrar_congreso();

-- Quien ya fundó un partido antes de que hubiera logros, también lo consigue
select public.conceder_logro(fundador_id, 'fundar_partido')
  from public.partidos
 where fundador_id is not null;

-- ---------------------------------------------------------------------
-- Logros del jugador: todos los del catálogo, con la fecha si ya lo tiene
-- ---------------------------------------------------------------------
create function public.mis_logros()
returns table (codigo text, nombre text, descripcion text, influencia integer, conseguido_en timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select l.codigo, l.nombre, l.descripcion, l.influencia, lp.conseguido_en
    from public.personajes yo
   cross join public.logros l
    left join public.logros_personaje lp on lp.personaje_id = yo.id and lp.logro = l.codigo
   where yo.user_id = auth.uid()
   order by l.orden;
$$;

comment on function public.mis_logros() is 'Catálogo de logros con la fecha en que el jugador consiguió cada uno (o nula).';

revoke execute on function public.mis_logros() from public, anon;
grant execute on function public.mis_logros() to authenticated;
