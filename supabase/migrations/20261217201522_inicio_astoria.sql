-- =====================================================================
-- POLSIM · Migración 1: nace Astoria
-- Países, circunscripciones, ocupaciones y personajes de los jugadores.
-- Ver docs/DISENO.md (§2, §3.2, §3.5, §7.6).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Países
-- ---------------------------------------------------------------------
create table public.paises (
  id            smallint generated always as identity primary key,
  codigo        text not null unique,
  nombre        text not null,
  forma_estado  text not null,
  activo        boolean not null default true,
  creado_en     timestamptz not null default now()
);
comment on table public.paises is 'Países del mundo de POLSIM. De momento solo Astoria.';

-- ---------------------------------------------------------------------
-- Circunscripciones
--   Ejes: −100..+100
--   económico: − más intervención del Estado / + menos
--   político:  − más autoritario / + más libertario
--   social:    − más progresista / + más conservador
-- ---------------------------------------------------------------------
create table public.circunscripciones (
  id             smallint generated always as identity primary key,
  pais_id        smallint not null references public.paises (id),
  codigo         text not null,
  nombre         text not null,
  descripcion    text not null,
  poblacion      integer not null check (poblacion > 0),
  -- 85 % de la población es mayor de 18 años
  electores      integer generated always as (round(poblacion * 0.85)::integer) stored,
  -- avales necesarios: 1 % de los electores, redondeado hacia arriba
  avales         integer generated always as (ceil(round(poblacion * 0.85) * 0.01)::integer) stored,
  escanos        smallint not null check (escanos > 0),
  eje_economico  smallint not null check (eje_economico between -100 and 100),
  eje_politico   smallint not null check (eje_politico  between -100 and 100),
  eje_social     smallint not null check (eje_social    between -100 and 100),
  unique (pais_id, codigo)
);
comment on table public.circunscripciones is 'Circunscripciones electorales de cada país.';

-- ---------------------------------------------------------------------
-- Ocupaciones (lista cerrada, valores iniciales provisionales)
-- ---------------------------------------------------------------------
create table public.ocupaciones (
  codigo              text primary key,
  nombre              text not null,
  descripcion         text not null,
  influencia_inicial  integer not null check (influencia_inicial >= 0),
  patrimonio_inicial  bigint  not null check (patrimonio_inicial >= 0),
  orden               smallint not null
);
comment on table public.ocupaciones is 'Ocupaciones elegibles al crear el personaje.';

-- ---------------------------------------------------------------------
-- Personajes: uno por jugador
-- ---------------------------------------------------------------------
create table public.personajes (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null unique references auth.users (id) on delete cascade,
  pais_id            smallint not null references public.paises (id),
  nombre             text not null,
  apellidos          text not null,
  edad               smallint not null check (edad between 18 and 80),
  ocupacion          text not null references public.ocupaciones (codigo),
  influencia         integer not null default 0,
  patrimonio         bigint  not null default 0,
  -- ideología propia (test ideológico, pendiente de diseñar)
  eje_economico      smallint check (eje_economico between -100 and 100),
  eje_politico       smallint check (eje_politico  between -100 and 100),
  eje_social         smallint check (eje_social    between -100 and 100),
  bienvenida_vista   boolean not null default false,
  creado_en          timestamptz not null default now()
);
comment on table public.personajes is 'El personaje de cada jugador (uno por cuenta).';

-- No puede haber dos personajes con el mismo nombre completo en un país
create unique index personajes_nombre_unico
  on public.personajes (pais_id, lower(nombre), lower(apellidos));

-- ---------------------------------------------------------------------
-- Seguridad (RLS)
--   · Catálogos: lectura pública.
--   · Personajes: cada jugador solo lee el suyo. Nadie escribe directamente:
--     todo pasa por funciones del servidor que validan las reglas.
-- ---------------------------------------------------------------------
alter table public.paises            enable row level security;
alter table public.circunscripciones enable row level security;
alter table public.ocupaciones       enable row level security;
alter table public.personajes        enable row level security;

revoke all on public.paises, public.circunscripciones, public.ocupaciones, public.personajes
  from anon, authenticated;

grant select on public.paises, public.circunscripciones, public.ocupaciones
  to anon, authenticated;
grant select on public.personajes to authenticated;

create policy "Catálogo de países visible para todos"
  on public.paises for select to anon, authenticated using (true);
create policy "Circunscripciones visibles para todos"
  on public.circunscripciones for select to anon, authenticated using (true);
create policy "Ocupaciones visibles para todos"
  on public.ocupaciones for select to anon, authenticated using (true);
create policy "Cada jugador ve su propio personaje"
  on public.personajes for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Funciones del juego
-- ---------------------------------------------------------------------

-- Crear el personaje del jugador que llama
create function public.crear_personaje(
  p_pais       text,
  p_nombre     text,
  p_apellidos  text,
  p_edad       integer,
  p_ocupacion  text
) returns public.personajes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_pais       public.paises;
  v_ocupacion  public.ocupaciones;
  v_nombre     text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  v_apellidos  text := btrim(regexp_replace(coalesce(p_apellidos, ''), '\s+', ' ', 'g'));
  v_patron     text := '^[[:alpha:]]+([ ''-][[:alpha:]]+)*$';
  v_personaje  public.personajes;
begin
  if v_uid is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  if exists (select 1 from public.personajes where user_id = v_uid) then
    raise exception 'Ya tienes un personaje. Solo se permite uno por jugador.';
  end if;

  select * into v_pais from public.paises where codigo = p_pais and activo;
  if not found then
    raise exception 'Ese país no existe o no está disponible.';
  end if;

  if char_length(v_nombre) not between 2 and 30 or v_nombre !~ v_patron then
    raise exception 'El nombre debe tener entre 2 y 30 letras (se permiten espacios, guiones y apóstrofos).';
  end if;

  if char_length(v_apellidos) not between 2 and 50 or v_apellidos !~ v_patron then
    raise exception 'Los apellidos deben tener entre 2 y 50 letras (se permiten espacios, guiones y apóstrofos).';
  end if;

  if p_edad is null or p_edad not between 18 and 80 then
    raise exception 'La edad debe estar entre 18 y 80 años.';
  end if;

  select * into v_ocupacion from public.ocupaciones where codigo = p_ocupacion;
  if not found then
    raise exception 'Esa ocupación no existe.';
  end if;

  begin
    insert into public.personajes
      (user_id, pais_id, nombre, apellidos, edad, ocupacion, influencia, patrimonio)
    values
      (v_uid, v_pais.id, v_nombre, v_apellidos, p_edad, v_ocupacion.codigo,
       v_ocupacion.influencia_inicial, v_ocupacion.patrimonio_inicial)
    returning * into v_personaje;
  exception when unique_violation then
    raise exception 'Ya existe un personaje con ese nombre y apellidos en %. Elige otro.', v_pais.nombre;
  end;

  return v_personaje;
end;
$$;

-- Marcar que el jugador ya ha leído el periódico de bienvenida
create function public.marcar_bienvenida_vista()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.personajes set bienvenida_vista = true where user_id = auth.uid();
$$;

revoke execute on function public.crear_personaje(text, text, text, integer, text) from public, anon;
revoke execute on function public.marcar_bienvenida_vista() from public, anon;
grant  execute on function public.crear_personaje(text, text, text, integer, text) to authenticated;
grant  execute on function public.marcar_bienvenida_vista() to authenticated;

-- ---------------------------------------------------------------------
-- Datos iniciales: Astoria
-- ---------------------------------------------------------------------
insert into public.paises (codigo, nombre, forma_estado)
values ('astoria', 'Astoria', 'República presidencialista');

insert into public.circunscripciones
  (pais_id, codigo, nombre, descripcion, poblacion, escanos, eje_economico, eje_politico, eje_social)
select p.id, c.codigo, c.nombre, c.descripcion, c.poblacion, c.escanos, c.eco, c.pol, c.soc
from public.paises p,
(values
  ('alcacer',  'Alcácer',  'Capital, cosmopolita, industrial, administración y clases medias urbanas', 627299, 25, -10,  20, -20),
  ('aldama',   'Aldama',   'Agricultura, ganadería y pequeña industria',                               215892,  9,   0, -10,  25),
  ('silves',   'Silves',   'Turística, agricultura y ganadería, históricamente de izquierdas',          138825,  6, -40,  10, -15),
  ('haria',    'Haría',    'Turística, agricultura y servicios',                                        119623,  5,  20,  15,   0),
  ('monsaraz', 'Monsaraz', 'Montañosa, turística, sector minero histórico',                              99407,  4, -30,   0,   5),
  ('monreal',  'Monreal',  'Montes agrícolas, ganadería, interior silencioso',                           82281,  3,  -5, -25,  40)
) as c (codigo, nombre, descripcion, poblacion, escanos, eco, pol, soc)
where p.codigo = 'astoria';

-- Valores provisionales. Influencia: muy baja 5 · baja 10 · media 20 · alta 35.
-- Patrimonio: muy bajo 2 000 · bajo 8 000 · medio 25 000 · medio-alto 50 000 · alto 120 000 · muy alto 400 000.
insert into public.ocupaciones (codigo, nombre, descripcion, influencia_inicial, patrimonio_inicial, orden) values
  ('abogado',        'Abogado/a',                     'Conoce las leyes y a los jueces',                    20,  50000,  1),
  ('medico',         'Médico/a',                      'Respetado/a por todos',                              20,  25000,  2),
  ('profesor',       'Profesor/a',                    'Buena llegada a la gente',                           20,   8000,  3),
  ('catedratico',    'Catedrático/a universitario/a', 'Prestigio intelectual',                              35,  25000,  4),
  ('periodista',     'Periodista',                    'Contactos en la prensa',                             35,   8000,  5),
  ('sindicalista',   'Sindicalista',                  'Moviliza a los trabajadores',                        35,   8000,  6),
  ('obrero',         'Obrero/a industrial',           'La voz de la fábrica',                               10,   2000,  7),
  ('agricultor',     'Agricultor/a',                  'El mundo rural',                                     10,   8000,  8),
  ('comerciante',    'Comerciante',                   'El pequeño negocio',                                 10,  25000,  9),
  ('empresario',     'Empresario/a',                  'Dinero y contactos económicos',                      20, 120000, 10),
  ('terrateniente',  'Terrateniente',                 'Herencia del antiguo régimen',                       20, 400000, 11),
  ('funcionario',    'Funcionario/a',                 'Conoce la administración por dentro',                20,  25000, 12),
  ('militar',        'Militar retirado/a',            'Contactos en el antiguo Directorio',                 20,  25000, 13),
  ('religioso',      'Religioso/a',                   'Influencia moral en la comunidad',                   35,   2000, 14),
  ('estudiante',     'Estudiante',                    'Energía y redes juveniles',                          10,   2000, 15),
  ('exiliado',       'Exiliado/a retornado/a',        'Vuelve tras la dictadura con fama de opositor',      35,   8000, 16),
  ('artista',        'Artista / escritor/a',          'Figura cultural',                                    20,   8000, 17),
  ('desempleado',    'Desempleado/a',                 'Empieza desde cero',                                  5,   2000, 18);
