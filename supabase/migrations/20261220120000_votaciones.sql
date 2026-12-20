-- =====================================================================
-- Votaciones del Congreso (docs/DISENO.md §7.2)
--
-- Una votación (una ley, una moción…) está abierta entre abierta_en y
-- cierra_en. Solo votan los diputados: los personajes que ocupan un
-- escaño del país. Cada diputado vota una vez (a favor, en contra o
-- abstención) y no puede cambiar su voto.
--
-- De momento no hay leyes, así que no hay votaciones: las creará el
-- juego más adelante (propuestas de ley, investidura…).
-- =====================================================================

create table public.votaciones (
  id           bigint generated always as identity primary key,
  pais_id      smallint not null references public.paises (id) on delete cascade,
  titulo       text not null check (char_length(titulo) between 1 and 160),
  descripcion  text check (char_length(descripcion) <= 600),
  abierta_en   timestamptz not null default now(),
  cierra_en    timestamptz not null,
  creada_en    timestamptz not null default now(),
  check (cierra_en > abierta_en)
);
comment on table public.votaciones is 'Lo que se vota en el Congreso de cada país.';

create index votaciones_pais_cierre on public.votaciones (pais_id, cierra_en);

create table public.votos (
  votacion_id   bigint not null references public.votaciones (id) on delete cascade,
  personaje_id  uuid not null references public.personajes (id) on delete cascade,
  escano        smallint not null,
  sentido       text not null check (sentido in ('si', 'no', 'abstencion')),
  emitido_en    timestamptz not null default now(),
  primary key (votacion_id, personaje_id),
  unique (votacion_id, escano)
);
comment on table public.votos is 'Voto de cada diputado en cada votación (uno por escaño).';

-- Nadie lee ni escribe directamente: solo con las funciones de abajo.
alter table public.votaciones enable row level security;
alter table public.votos enable row level security;
revoke all on public.votaciones, public.votos from anon, authenticated;

-- ---------------------------------------------------------------------
-- Votaciones abiertas en el país del jugador, con su recuento
-- ---------------------------------------------------------------------
create function public.votaciones_en_curso()
returns table (
  id bigint, titulo text, descripcion text, abierta_en timestamptz, cierra_en timestamptz,
  si integer, no integer, abstencion integer, mi_voto text, puedo_votar boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.titulo, v.descripcion, v.abierta_en, v.cierra_en,
         count(vo.*) filter (where vo.sentido = 'si')::integer,
         count(vo.*) filter (where vo.sentido = 'no')::integer,
         count(vo.*) filter (where vo.sentido = 'abstencion')::integer,
         max(vo.sentido) filter (where vo.personaje_id = yo.id),
         exists (select 1 from public.escanos e where e.pais_id = yo.pais_id and e.personaje_id = yo.id)
    from public.personajes yo
    join public.votaciones v on v.pais_id = yo.pais_id
                            and now() >= v.abierta_en and now() < v.cierra_en
    left join public.votos vo on vo.votacion_id = v.id
   where yo.user_id = auth.uid()
   group by v.id, yo.id, yo.pais_id
   order by v.cierra_en, v.id;
$$;

comment on function public.votaciones_en_curso() is 'Votaciones abiertas del país del jugador, con el recuento, su voto y si puede votar.';

-- ---------------------------------------------------------------------
-- Votar: solo un diputado, con la votación abierta y una sola vez
-- ---------------------------------------------------------------------
create function public.votar(p_votacion bigint, p_sentido text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo     public.personajes;
  v      public.votaciones;
  numero smallint;
begin
  if p_sentido is null or p_sentido not in ('si', 'no', 'abstencion') then
    raise exception 'Elige a favor, en contra o abstención.';
  end if;

  select * into yo from public.personajes where user_id = auth.uid();
  if not found then
    raise exception 'Primero tienes que crear tu personaje.';
  end if;

  select * into v from public.votaciones where id = p_votacion;
  if not found or v.pais_id <> yo.pais_id then
    raise exception 'Esa votación no existe.';
  end if;
  if now() < v.abierta_en or now() >= v.cierra_en then
    raise exception 'Esa votación ya no está abierta.';
  end if;

  select e.numero into numero
    from public.escanos e
   where e.pais_id = yo.pais_id and e.personaje_id = yo.id;
  if not found then
    raise exception 'Solo los diputados pueden votar.';
  end if;

  insert into public.votos (votacion_id, personaje_id, escano, sentido)
  values (v.id, yo.id, numero, p_sentido)
  on conflict do nothing;
  if not found then
    raise exception 'Ya has votado en esta votación.';
  end if;
end;
$$;

comment on function public.votar(bigint, text) is 'Voto de un diputado en una votación abierta (una vez, sin cambiarlo).';

revoke execute on function public.votaciones_en_curso() from public, anon;
revoke execute on function public.votar(bigint, text) from public, anon;
grant execute on function public.votaciones_en_curso() to authenticated;
grant execute on function public.votar(bigint, text) to authenticated;
