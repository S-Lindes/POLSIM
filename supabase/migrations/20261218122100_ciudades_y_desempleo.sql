-- =====================================================================
-- Ciudades, desempleado y nombres repetidos
--
-- 1. Ciudades: el jugador no se muda a una circunscripción (que en
--    realidad es una provincia), sino a una ciudad dentro de ella. La
--    descripción y la población de la circunscripción se quedan para uso
--    interno; la ciudad tiene las suyas, que son las que ve el jugador.
--    De momento hay una ciudad por circunscripción, con el mismo nombre.
-- 2. Nueva ocupación «Desempleado»: la que tienes si no eliges trabajo.
-- 3. Se permite que dos personajes tengan el mismo nombre y apellidos.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Ciudades
-- ---------------------------------------------------------------------
create table public.ciudades (
  id                  smallint generated always as identity primary key,
  circunscripcion_id  smallint not null references public.circunscripciones (id),
  codigo              text not null unique,
  nombre              text not null,
  descripcion         text not null,
  poblacion           integer not null check (poblacion > 0)
);
comment on table public.ciudades is 'Ciudades donde pueden vivir los personajes. Cada una pertenece a una circunscripción.';

alter table public.ciudades enable row level security;
create policy "ciudades: lectura pública" on public.ciudades for select using (true);

insert into public.ciudades (circunscripcion_id, codigo, nombre, descripcion, poblacion)
select c.id, v.codigo, c.nombre, v.descripcion, v.poblacion
  from (values
    ('alcacer',  'La capital y la ciudad más grande, cosmopolita y llena de vida.',                       417000),
    ('aldama',   'Ciudad portuaria tradicional e industrial.',                                            112000),
    ('silves',   'Una ciudad de interior preciosa, con mucha historia.',                                   51000),
    ('haria',    'Una ciudad con mucha vida nocturna y una ciudad antigua patrimonio de la humanidad.',     65000),
    ('monsaraz', 'Una tranquila ciudad encalada en un valle fértil.',                                      45000),
    ('monreal',  'Una ciudad tranquila, con un castillo que la corona y tradición agrícola.',               32000)
  ) as v (codigo, descripcion, poblacion)
  join public.circunscripciones c on c.codigo = v.codigo;

-- Los personajes viven en una ciudad; la circunscripción se deduce de ella
alter table public.personajes add column ciudad_id smallint references public.ciudades (id);

update public.personajes p
   set ciudad_id = ci.id
  from public.ciudades ci
 where ci.circunscripcion_id = p.circunscripcion_id;

alter table public.personajes alter column ciudad_id set not null;
comment on column public.personajes.ciudad_id is 'Ciudad donde vive el personaje (podrá mudarse más adelante).';
comment on column public.personajes.circunscripcion_id is 'Circunscripción de su ciudad: ahí vota.';

-- ---------------------------------------------------------------------
-- 2. Desempleado (sale el primero de la lista)
-- ---------------------------------------------------------------------
insert into public.ocupaciones
  (codigo, nombre, nombre_femenino, descripcion, influencia_inicial, patrimonio_inicial, orden)
values
  ('desempleado', 'Desempleado', 'Desempleada', null, 0, 600, 0);

-- ---------------------------------------------------------------------
-- 3. Nombres repetidos permitidos
-- ---------------------------------------------------------------------
drop index public.personajes_nombre_unico;

-- ---------------------------------------------------------------------
-- 4. crear_personaje: ahora se elige ciudad, y sin trabajo = desempleado
-- ---------------------------------------------------------------------
drop function public.crear_personaje(text, text, text, text, integer, text, text);

create function public.crear_personaje(
  p_pais       text,
  p_nombre     text,
  p_apellidos  text,
  p_genero     text,
  p_edad       integer,
  p_ocupacion  text,
  p_ciudad     text
) returns public.personajes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_pais       public.paises;
  v_ocupacion  public.ocupaciones;
  v_ciudad     public.ciudades;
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

  if p_genero is null or p_genero not in ('hombre', 'mujer') then
    raise exception 'Elige el género de tu personaje.';
  end if;

  if p_edad is null or p_edad not between 18 and 80 then
    raise exception 'Tu personaje debe tener entre 18 y 80 años: elige otro año de nacimiento.';
  end if;

  -- Sin trabajo elegido, el personaje queda desempleado
  select * into v_ocupacion from public.ocupaciones
   where codigo = coalesce(nullif(p_ocupacion, ''), 'desempleado');
  if not found then
    raise exception 'Elige una ocupación de la lista.';
  end if;

  select ci.* into v_ciudad
    from public.ciudades ci
    join public.circunscripciones c on c.id = ci.circunscripcion_id
   where ci.codigo = p_ciudad and c.pais_id = v_pais.id;
  if not found then
    raise exception 'Elige la ciudad en la que vives.';
  end if;

  insert into public.personajes
    (user_id, pais_id, nombre, apellidos, genero, edad, ocupacion,
     ciudad_id, circunscripcion_id, influencia, patrimonio)
  values
    (v_uid, v_pais.id, v_nombre, v_apellidos, p_genero, p_edad, v_ocupacion.codigo,
     v_ciudad.id, v_ciudad.circunscripcion_id,
     v_ocupacion.influencia_inicial, v_ocupacion.patrimonio_inicial)
  returning * into v_personaje;

  return v_personaje;
end;
$$;

revoke execute on function public.crear_personaje(text, text, text, text, integer, text, text) from public, anon;
grant  execute on function public.crear_personaje(text, text, text, text, integer, text, text) to authenticated;
