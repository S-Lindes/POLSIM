-- =====================================================================
-- Afiliados IA: aportan a la hucha y se ven en la lista de afiliados
--
--   · Al afiliarse, cada persona IA aporta al fondo de su partido entre
--     la mitad y el 80 % de su patrimonio (queda en «Últimas aportaciones»).
--     Los que ya estaban afiliados aportan ahora.
--   · La lista de afiliados muestra la influencia de cada uno y si es IA.
-- =====================================================================

create function public.aportacion_ia(p_personaje uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pe        public.personajes;
  v_cantidad  bigint;
begin
  select * into v_pe from public.personajes where id = p_personaje and es_ia and partido_id is not null for update;
  if not found or v_pe.patrimonio < 1 then
    return;
  end if;
  v_cantidad := ceil(v_pe.patrimonio * (0.5 + random()::numeric * 0.3));
  update public.personajes set patrimonio = patrimonio - v_cantidad where id = v_pe.id;
  update public.partidos set fondo = fondo + v_cantidad where id = v_pe.partido_id;
  insert into public.aportaciones (partido_id, personaje_id, nombre, cantidad)
  values (v_pe.partido_id, v_pe.id, v_pe.nombre || ' ' || v_pe.apellidos, v_cantidad);
end;
$$;

create or replace function public.crear_persona_ia(p_pais smallint, p_partido bigint, p_eco smallint, p_pol smallint, p_soc smallint,
                                        p_circunscripcion smallint, p_influencia_extra integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hombres   text[] := array['Antonio', 'Manuel', 'José', 'Francisco', 'David', 'Juan', 'Javier', 'Daniel', 'Carlos',
                              'Jesús', 'Alejandro', 'Miguel', 'Rafael', 'Pablo', 'Pedro', 'Ángel', 'Fernando', 'Luis',
                              'Jorge', 'Alberto', 'Álvaro', 'Diego', 'Adrián', 'Raúl', 'Enrique', 'Ramón', 'Vicente',
                              'Andrés', 'Joaquín', 'Santiago', 'Víctor', 'Rubén', 'Óscar', 'Gonzalo', 'Martín', 'Hugo',
                              'Mario', 'Tomás', 'Emilio', 'Julián', 'Agustín', 'Ignacio', 'Lorenzo', 'Esteban', 'Germán'];
  v_mujeres   text[] := array['María', 'Carmen', 'Ana', 'Isabel', 'Laura', 'Cristina', 'Marta', 'Lucía', 'Elena', 'Pilar',
                              'Paula', 'Sara', 'Raquel', 'Rosa', 'Beatriz', 'Silvia', 'Patricia', 'Teresa', 'Alicia',
                              'Nuria', 'Irene', 'Julia', 'Clara', 'Inés', 'Sofía', 'Rocío', 'Lorena', 'Mercedes',
                              'Victoria', 'Adriana', 'Natalia', 'Eva', 'Alba', 'Noelia', 'Begoña', 'Amparo', 'Gloria',
                              'Olga', 'Susana', 'Concepción'];
  v_lista_ap  text[] := array['García', 'Fernández', 'González', 'Rodríguez', 'López', 'Martínez', 'Sánchez', 'Pérez',
                              'Gómez', 'Martín', 'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez',
                              'Romero', 'Alonso', 'Gutiérrez', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos',
                              'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina', 'Morales', 'Suárez', 'Ortega', 'Delgado',
                              'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Núñez', 'Iglesias', 'Medina', 'Garrido',
                              'Cortés', 'Castillo', 'Santos', 'Lozano', 'Guerrero', 'Cano', 'Prieto', 'Méndez', 'Cruz',
                              'Calvo', 'Gallego', 'Vidal', 'León', 'Márquez', 'Herrera', 'Peña', 'Flores', 'Cabrera',
                              'Campos', 'Vega', 'Fuentes', 'Carrasco', 'Caballero', 'Reyes', 'Nieto', 'Aguilar',
                              'Pascual', 'Santana', 'Herrero', 'Montero', 'Hidalgo', 'Ibáñez', 'Ferrer', 'Durán',
                              'Benítez', 'Mora', 'Vargas', 'Arias', 'Carmona', 'Crespo', 'Román', 'Pastor', 'Soto',
                              'Velasco', 'Moya', 'Soler', 'Parra', 'Esteban', 'Bravo', 'Gallardo', 'Rojas', 'Aranda'];
  v_genero    text := case when random() < 0.5 then 'hombre' else 'mujer' end;
  v_nombre    text;
  v_apellidos text;
  v_circ      smallint;
  v_ciudad    smallint;
  v_ocup      public.ocupaciones;
  v_id        uuid;
  v_n         integer := 0;
begin
  loop
    v_nombre := case when v_genero = 'hombre'
                     then v_hombres[1 + floor(random() * array_length(v_hombres, 1))::integer]
                     else v_mujeres[1 + floor(random() * array_length(v_mujeres, 1))::integer] end;
    v_apellidos := v_lista_ap[1 + floor(random() * array_length(v_lista_ap, 1))::integer] || ' '
                || v_lista_ap[1 + floor(random() * array_length(v_lista_ap, 1))::integer];
    v_n := v_n + 1;
    exit when v_n > 20 or not exists (
      select 1 from public.personajes
       where pais_id = p_pais and lower(nombre) = lower(v_nombre) and lower(apellidos) = lower(v_apellidos));
  end loop;

  -- Dónde vive: al azar, según los electores (o donde se pida)
  v_circ := coalesce(p_circunscripcion,
    (select id from public.circunscripciones where pais_id = p_pais
      order by -ln(1 - random()) / electores limit 1));
  select id into v_ciudad from public.ciudades where circunscripcion_id = v_circ
   order by -ln(1 - random()) / poblacion limit 1;
  select * into v_ocup from public.ocupaciones order by random() limit 1;

  insert into public.personajes
    (user_id, es_ia, pais_id, nombre, apellidos, genero, edad, ocupacion, influencia, patrimonio,
     eje_economico, eje_politico, eje_social, circunscripcion_id, ciudad_id, bienvenida_vista,
     partido_id, afiliado_en)
  values
    (null, true, p_pais, v_nombre, v_apellidos, v_genero, 25 + floor(random() * 46)::smallint, v_ocup.codigo,
     v_ocup.influencia_inicial + coalesce(p_influencia_extra, 0), v_ocup.patrimonio_inicial,
     greatest(-100, least(100, p_eco + floor(random() * 31)::integer - 15)),
     greatest(-100, least(100, p_pol + floor(random() * 31)::integer - 15)),
     greatest(-100, least(100, p_soc + floor(random() * 31)::integer - 15)),
     v_circ, v_ciudad, true,
     p_partido, case when p_partido is null then null else now() end)
  returning id into v_id;

  -- Al afiliarse, aporta a la hucha del partido
  if p_partido is not null then
    perform public.aportacion_ia(v_id);
  end if;
  return v_id;
end;
$$;

-- Los afiliados IA que ya están en un partido y aún no han aportado
select public.aportacion_ia(pe.id)
  from public.personajes pe
 where pe.es_ia and pe.partido_id is not null
   and not exists (select 1 from public.aportaciones a where a.personaje_id = pe.id);

-- ---------------------------------------------------------------------
-- Lista de afiliados: con su influencia y si son IA
-- ---------------------------------------------------------------------
drop function public.afiliados_partido(bigint);

create function public.afiliados_partido(p_partido bigint)
returns table (nombre text, apellidos text, es_lider boolean, afiliado_en timestamptz, influencia integer, es_ia boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select pe.nombre, pe.apellidos, pe.id = pa.lider_id, pe.afiliado_en, pe.influencia, pe.es_ia
    from public.personajes pe
    join public.partidos pa on pa.id = pe.partido_id
   where pe.partido_id = p_partido
   order by (pe.id = pa.lider_id) desc, pe.afiliado_en;
$$;

comment on function public.afiliados_partido(bigint) is 'Lista pública de los afiliados de un partido, con su influencia.';

revoke execute on function public.aportacion_ia(uuid) from public, anon, authenticated;
revoke execute on function public.afiliados_partido(bigint) from public, anon;
grant execute on function public.afiliados_partido(bigint) to authenticated;
