-- =====================================================================
-- Escaños del Congreso (docs/DISENO.md §7.2)
--
-- Una fila por escaño (52 por país). Un escaño está vacío mientras no
-- tenga partido. Si tiene partido pero no personaje, lo ocupa un
-- diputado IA de ese partido. Uno de los diputados puede presidir el
-- Congreso: entonces se sienta en la presidencia.
--
-- Por ahora no hay elecciones: todos los escaños están vacíos. Las
-- rellenará el recuento de las elecciones (más adelante).
-- =====================================================================

create table public.escanos (
  pais_id       smallint not null references public.paises (id) on delete cascade,
  numero        smallint not null check (numero between 1 and 52),
  partido_id    bigint references public.partidos (id) on delete set null,
  personaje_id  uuid references public.personajes (id) on delete set null,
  preside       boolean not null default false,
  primary key (pais_id, numero),
  -- solo un diputado (con partido) puede presidir
  check (not preside or partido_id is not null)
);
comment on table public.escanos is 'Los 52 escaños del Congreso de cada país y quién los ocupa.';
comment on column public.escanos.personaje_id is 'Diputado jugador; si es nulo y hay partido, es un diputado IA.';
comment on column public.escanos.preside is 'Este diputado es el presidente del Congreso y se sienta en la presidencia.';

create unique index escanos_una_presidencia on public.escanos (pais_id) where preside;
create unique index escanos_un_escano_por_personaje on public.escanos (personaje_id) where personaje_id is not null;

-- Nadie escribe directamente; se lee con la función de abajo.
alter table public.escanos enable row level security;
revoke all on public.escanos from anon, authenticated;

-- Los 52 escaños de cada país, vacíos
insert into public.escanos (pais_id, numero)
select p.id, n
  from public.paises p
 cross join generate_series(1, 52) as n;

-- ---------------------------------------------------------------------
-- Composición del Congreso del país del jugador: solo los escaños ocupados
-- ---------------------------------------------------------------------
create function public.composicion_congreso()
returns table (
  numero smallint, partido_id bigint, siglas text, partido text, color text,
  diputado text, preside boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.numero, p.id, p.siglas, p.nombre, p.color,
         case when d.id is null then null else d.nombre || ' ' || d.apellidos end,
         e.preside
    from public.personajes yo
    join public.escanos e on e.pais_id = yo.pais_id
    join public.partidos p on p.id = e.partido_id
    left join public.personajes d on d.id = e.personaje_id
   where yo.user_id = auth.uid()
   order by e.numero;
$$;

comment on function public.composicion_congreso() is 'Escaños ocupados del Congreso del país del jugador, con partido y diputado.';

revoke execute on function public.composicion_congreso() from public, anon;
grant execute on function public.composicion_congreso() to authenticated;
