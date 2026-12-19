-- =====================================================================
-- Fundación de partidos (docs/DISENO.md §6.1)
--
--   · Catálogo del programa: 12 temas (4 por eje) con 3-4 propuestas cada
--     uno. Cada propuesta tiene un valor en el eje de su tema (−100..+100).
--   · Partidos: nombre, siglas, color, logo (forma + símbolo + color del
--     símbolo + siglas sí/no), sede (ciudad) y tipo (abierto o privado).
--   · La posición del partido en cada eje es la media de las propuestas que
--     ha elegido en los temas de ese eje. La calcula siempre el servidor.
--   · Fundar es gratis. El fundador pasa a ser el líder y su primer afiliado.
--   · El líder puede cambiar el programa cuando quiera.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Catálogo del programa
-- ---------------------------------------------------------------------
create table public.temas_programa (
  id      smallint primary key,
  orden   smallint not null,
  eje     text not null check (eje in ('economico', 'politico', 'social')),
  titulo  text not null
);
comment on table public.temas_programa is 'Temas del programa de un partido (uno por pregunta).';

create table public.propuestas_programa (
  id       smallint primary key,
  tema_id  smallint not null references public.temas_programa (id) on delete cascade,
  orden    smallint not null,
  texto    text not null,
  valor    smallint not null check (valor between -100 and 100)
);
comment on table public.propuestas_programa is 'Propuestas posibles de cada tema y su valor en el eje del tema.';

insert into public.temas_programa (id, orden, eje, titulo) values
  ( 1,  1, 'economico', 'Impuestos'),
  ( 2,  2, 'economico', 'Sanidad'),
  ( 3,  3, 'economico', 'Empresas del Estado'),
  ( 4,  4, 'economico', 'Trabajo'),
  ( 5,  5, 'politico',  'Orden público'),
  ( 6,  6, 'politico',  'Prensa y libertad de expresión'),
  ( 7,  7, 'politico',  'Ejército'),
  ( 8,  8, 'politico',  'Poder territorial'),
  ( 9,  9, 'social',    'Memoria de la dictadura'),
  (10, 10, 'social',    'Religión y Estado'),
  (11, 11, 'social',    'Familia y matrimonio'),
  (12, 12, 'social',    'Inmigración');

-- Económico: − intervencionista, + liberal
-- Político:  − autoritario,      + libertario
-- Social:    − progresista,      + conservador
insert into public.propuestas_programa (id, tema_id, orden, texto, valor) values
  ( 11,  1, 1, 'Impuestos altos a las grandes fortunas y a las empresas para pagar más servicios públicos.', -100),
  ( 12,  1, 2, 'Impuestos progresivos y moderados: paga más quien más tiene.', -35),
  ( 13,  1, 3, 'Bajar los impuestos a las familias, los autónomos y las pequeñas empresas.', 40),
  ( 14,  1, 4, 'Un impuesto único y bajo, igual para todos.', 100),

  ( 21,  2, 1, 'Sanidad 100 % pública y gratuita, sin conciertos con la privada.', -100),
  ( 22,  2, 2, 'Sanidad pública para todos, apoyada en la privada cuando haga falta.', -35),
  ( 23,  2, 3, 'Copago y un cheque sanitario para elegir entre la pública y la privada.', 40),
  ( 24,  2, 4, 'Seguros médicos privados, con ayudas solo para quien no pueda pagarlos.', 100),

  ( 31,  3, 1, 'Nacionalizar la energía, la banca y los transportes.', -100),
  ( 32,  3, 2, 'Mantener públicas las empresas que heredamos del régimen.', -40),
  ( 33,  3, 3, 'Vender parte de las empresas del Estado, conservando su control.', 30),
  ( 34,  3, 4, 'Privatizar todas las empresas del Estado.', 100),

  ( 41,  4, 1, 'Salario mínimo alto, semana de 35 horas y despido caro.', -100),
  ( 42,  4, 2, 'Subir el salario mínimo poco a poco, de acuerdo con sindicatos y empresas.', -35),
  ( 43,  4, 3, 'Contratos más flexibles para que las empresas contraten más.', 40),
  ( 44,  4, 4, 'Sin salario mínimo: el sueldo lo pactan la empresa y el trabajador.', 100),

  ( 51,  5, 1, 'Mano dura: más policía, penas más largas y cadena perpetua.', -100),
  ( 52,  5, 2, 'Más policía de barrio, manteniendo las penas actuales.', -35),
  ( 53,  5, 3, 'Prevención, reinserción y alternativas a la cárcel.', 40),
  ( 54,  5, 4, 'Despenalizar los delitos menores y reducir la policía.', 100),

  ( 61,  6, 1, 'Un consejo del Estado que vigile a la prensa y retire las noticias falsas.', -100),
  ( 62,  6, 2, 'Leyes contra la difamación y los discursos de odio.', -35),
  ( 63,  6, 3, 'Prensa libre, con los únicos límites que pongan los jueces.', 40),
  ( 64,  6, 4, 'Libertad de expresión absoluta: ningún delito de opinión.', 100),

  ( 71,  7, 1, 'Servicio militar obligatorio y un ejército fuerte.', -100),
  ( 72,  7, 2, 'Un ejército profesional y bien financiado.', -35),
  ( 73,  7, 3, 'Un ejército pequeño, solo para defender el país.', 40),
  ( 74,  7, 4, 'Abolir el ejército.', 100),

  ( 81,  8, 1, 'Un gobierno central fuerte que decida por todo el país.', -100),
  ( 82,  8, 2, 'Estado central, con algunas competencias para las ciudades.', -35),
  ( 83,  8, 3, 'Amplia autonomía para cada circunscripción.', 40),
  ( 84,  8, 4, 'Federalismo: cada territorio decide casi todo.', 100),

  ( 91,  9, 1, 'Juzgar a los responsables del régimen y retirar todos sus símbolos.', -100),
  ( 92,  9, 2, 'Una comisión de la verdad y reparación para las víctimas.', -40),
  ( 93,  9, 3, 'Pasar página: amnistía para todos y mirar al futuro.', 40),
  ( 94,  9, 4, 'Reconocer el orden y los logros del régimen.', 100),

  (101, 10, 1, 'Estado laico: ningún símbolo ni privilegio religioso en lo público.', -100),
  (102, 10, 2, 'Estado aconfesional, con acuerdos con todas las confesiones.', -30),
  (103, 10, 3, 'Religión en las escuelas públicas para quien la pida.', 40),
  (104, 10, 4, 'Una religión oficial, protegida por el Estado.', 100),

  (111, 11, 1, 'Matrimonio y adopción para todas las parejas, sin distinción.', -100),
  (112, 11, 2, 'Uniones civiles para las parejas del mismo sexo.', -20),
  (113, 11, 3, 'Ayudas a la familia tradicional y a la natalidad.', 50),
  (114, 11, 4, 'Matrimonio solo entre un hombre y una mujer.', 100),

  (121, 12, 1, 'Fronteras abiertas y papeles para todos.', -100),
  (122, 12, 2, 'Inmigración ordenada, con planes de integración.', -35),
  (123, 12, 3, 'Cupos de inmigrantes según el trabajo que haga falta.', 40),
  (124, 12, 4, 'Cerrar las fronteras.', 100);

-- ---------------------------------------------------------------------
-- 2. Partidos
-- ---------------------------------------------------------------------
create table public.partidos (
  id              bigint generated always as identity primary key,
  pais_id         smallint not null references public.paises (id),
  nombre          text not null,
  siglas          text not null,
  color           text not null,   -- color principal (#RRGGBB)
  logo            jsonb not null,  -- { forma, simbolo, secundario, siglas }
  sede_ciudad_id  smallint not null references public.ciudades (id),
  abierto         boolean not null, -- true: cualquiera se afilia; false: el líder aprueba
  eje_economico   smallint not null check (eje_economico between -100 and 100),
  eje_politico    smallint not null check (eje_politico  between -100 and 100),
  eje_social      smallint not null check (eje_social    between -100 and 100),
  fundador_id     uuid references public.personajes (id) on delete set null,
  lider_id        uuid references public.personajes (id) on delete set null,
  fondo           bigint not null default 0,
  creado_en       timestamptz not null default now()
);
comment on table public.partidos is 'Partidos políticos fundados por los jugadores.';

create unique index partidos_nombre_unico on public.partidos (pais_id, lower(nombre));
create unique index partidos_siglas_unicas on public.partidos (pais_id, upper(siglas));

create table public.programa_partido (
  partido_id    bigint   not null references public.partidos (id) on delete cascade,
  tema_id       smallint not null references public.temas_programa (id),
  propuesta_id  smallint not null references public.propuestas_programa (id),
  primary key (partido_id, tema_id)
);
comment on table public.programa_partido is 'La propuesta que defiende cada partido en cada tema.';

alter table public.personajes
  add column partido_id  bigint references public.partidos (id) on delete set null,
  add column afiliado_en timestamptz;

-- ---------------------------------------------------------------------
-- 3. Seguridad: todo esto es información pública del juego.
--    Nadie escribe directamente: solo las funciones de abajo.
-- ---------------------------------------------------------------------
alter table public.temas_programa      enable row level security;
alter table public.propuestas_programa enable row level security;
alter table public.partidos            enable row level security;
alter table public.programa_partido    enable row level security;

revoke all on public.temas_programa, public.propuestas_programa, public.partidos, public.programa_partido
  from anon, authenticated;
grant select on public.temas_programa, public.propuestas_programa, public.partidos, public.programa_partido
  to anon, authenticated;

create policy "Temas del programa visibles para todos"
  on public.temas_programa for select to anon, authenticated using (true);
create policy "Propuestas del programa visibles para todos"
  on public.propuestas_programa for select to anon, authenticated using (true);
create policy "Partidos visibles para todos"
  on public.partidos for select to anon, authenticated using (true);
create policy "Programas de los partidos visibles para todos"
  on public.programa_partido for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------
-- 4. Comprobar un programa y calcular sus ejes (uso interno)
--    p_propuestas: una propuesta por tema, todos los temas.
-- ---------------------------------------------------------------------
create function public.calcular_programa(p_propuestas smallint[])
returns table (eje_economico smallint, eje_politico smallint, eje_social smallint)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_temas     integer;
  v_validas   integer;
  v_distintos integer;
begin
  select count(*) into v_temas from public.temas_programa;

  select count(*), count(distinct p.tema_id)
    into v_validas, v_distintos
    from public.propuestas_programa p
   where p.id = any (coalesce(p_propuestas, '{}'));

  if coalesce(cardinality(p_propuestas), 0) <> v_temas
     or v_validas <> v_temas or v_distintos <> v_temas then
    raise exception 'El programa tiene que tener una propuesta en cada uno de los % temas.', v_temas;
  end if;

  return query
  select round(avg(p.valor) filter (where t.eje = 'economico'))::smallint,
         round(avg(p.valor) filter (where t.eje = 'politico'))::smallint,
         round(avg(p.valor) filter (where t.eje = 'social'))::smallint
    from public.propuestas_programa p
    join public.temas_programa t on t.id = p.tema_id
   where p.id = any (p_propuestas);
end;
$$;

revoke execute on function public.calcular_programa(smallint[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Fundar un partido
-- ---------------------------------------------------------------------
create function public.fundar_partido(
  p_nombre      text,
  p_siglas      text,
  p_color       text,
  p_logo        jsonb,
  p_sede        text,
  p_abierto     boolean,
  p_propuestas  smallint[]
) returns public.partidos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_colores    text[] := array['#C8102E', '#7A1F2B', '#E8710A', '#F2B705', '#2E8540', '#1B4D3E', '#0E8C8C',
                               '#3BA3D8', '#1F5AA6', '#13294B', '#6A2C91', '#C2185B', '#6D4C41', '#5F6368', '#1A1A1A'];
  v_formas     text[] := array['circulo', 'cuadrado', 'escudo', 'rombo', 'hexagono'];
  v_simbolos   text[] := array['ninguno', 'estrella', 'sol', 'rosa', 'paloma', 'gaviota', 'arbol', 'llama',
                               'espiga', 'rayo', 'corazon', 'engranaje', 'balanza'];
  v_personaje  public.personajes;
  v_ciudad     public.ciudades;
  v_nombre     text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  v_siglas     text := upper(btrim(coalesce(p_siglas, '')));
  v_color      text := upper(coalesce(p_color, ''));
  v_secundario text := upper(coalesce(p_logo ->> 'secundario', ''));
  v_forma      text := p_logo ->> 'forma';
  v_simbolo    text := p_logo ->> 'simbolo';
  v_con_siglas boolean;
  v_ejes       record;
  v_partido    public.partidos;
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  select * into v_personaje from public.personajes where user_id = auth.uid() for update;
  if not found then
    raise exception 'Primero tienes que crear tu personaje.';
  end if;
  if v_personaje.partido_id is not null then
    raise exception 'Ya perteneces a un partido. Tendrías que dejarlo antes de fundar otro.';
  end if;

  if char_length(v_nombre) not between 4 and 60
     or v_nombre !~ '^[[:alnum:]]+([ ''.-]+[[:alnum:]]+)*\.?$' then
    raise exception 'El nombre del partido debe tener entre 4 y 60 caracteres (letras, números, espacios, guiones y apóstrofos).';
  end if;

  if v_siglas !~ '^[[:alnum:]]{2,8}$' then
    raise exception 'Las siglas deben tener entre 2 y 8 letras o números, sin espacios.';
  end if;

  if not (v_color = any (v_colores)) then
    raise exception 'Elige el color del partido de la paleta.';
  end if;

  if p_logo is null or jsonb_typeof(p_logo) <> 'object'
     or not (v_forma = any (v_formas))
     or not (v_simbolo = any (v_simbolos))
     or not (v_secundario = any (v_colores || '#FFFFFF'))
     or jsonb_typeof(p_logo -> 'siglas') <> 'boolean' then
    raise exception 'El logo no es válido. Elige forma, símbolo y colores de las listas.';
  end if;
  v_con_siglas := (p_logo ->> 'siglas')::boolean;

  if v_secundario = v_color then
    raise exception 'El símbolo del logo tiene que ser de un color distinto al del fondo.';
  end if;
  if v_simbolo = 'ninguno' and not v_con_siglas then
    raise exception 'El logo necesita un símbolo, las siglas o las dos cosas.';
  end if;

  select ci.* into v_ciudad
    from public.ciudades ci
    join public.circunscripciones cc on cc.id = ci.circunscripcion_id
   where ci.codigo = p_sede and cc.pais_id = v_personaje.pais_id;
  if not found then
    raise exception 'Elige la ciudad donde estará la sede del partido.';
  end if;

  if p_abierto is null then
    raise exception 'Elige si el partido es abierto o una organización privada.';
  end if;

  select * into v_ejes from public.calcular_programa(p_propuestas);

  begin
    insert into public.partidos
      (pais_id, nombre, siglas, color, logo, sede_ciudad_id, abierto,
       eje_economico, eje_politico, eje_social, fundador_id, lider_id)
    values
      (v_personaje.pais_id, v_nombre, v_siglas, v_color,
       jsonb_build_object('forma', v_forma, 'simbolo', v_simbolo, 'secundario', v_secundario, 'siglas', v_con_siglas),
       v_ciudad.id, p_abierto,
       v_ejes.eje_economico, v_ejes.eje_politico, v_ejes.eje_social, v_personaje.id, v_personaje.id)
    returning * into v_partido;
  exception when unique_violation then
    if exists (select 1 from public.partidos
                where pais_id = v_personaje.pais_id and upper(siglas) = v_siglas) then
      raise exception 'Ya hay un partido con las siglas %. Elige otras.', v_siglas;
    end if;
    raise exception 'Ya hay un partido que se llama «%». Elige otro nombre.', v_nombre;
  end;

  insert into public.programa_partido (partido_id, tema_id, propuesta_id)
  select v_partido.id, p.tema_id, p.id
    from public.propuestas_programa p
   where p.id = any (p_propuestas);

  update public.personajes
     set partido_id = v_partido.id, afiliado_en = now()
   where id = v_personaje.id;

  return v_partido;
end;
$$;

comment on function public.fundar_partido(text, text, text, jsonb, text, boolean, smallint[])
  is 'El jugador que llama funda un partido y queda como líder y primer afiliado.';

-- ---------------------------------------------------------------------
-- 6. Cambiar el programa (solo el líder, cuando quiera)
-- ---------------------------------------------------------------------
create function public.cambiar_programa(p_propuestas smallint[])
returns public.partidos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_partido  public.partidos;
  v_ejes     record;
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  select pa.* into v_partido
    from public.partidos pa
    join public.personajes pe on pe.id = pa.lider_id
   where pe.user_id = auth.uid()
     for update of pa;
  if not found then
    raise exception 'Solo el líder del partido puede cambiar el programa.';
  end if;

  select * into v_ejes from public.calcular_programa(p_propuestas);

  delete from public.programa_partido where partido_id = v_partido.id;
  insert into public.programa_partido (partido_id, tema_id, propuesta_id)
  select v_partido.id, p.tema_id, p.id
    from public.propuestas_programa p
   where p.id = any (p_propuestas);

  update public.partidos
     set eje_economico = v_ejes.eje_economico,
         eje_politico  = v_ejes.eje_politico,
         eje_social    = v_ejes.eje_social
   where id = v_partido.id
  returning * into v_partido;

  return v_partido;
end;
$$;

comment on function public.cambiar_programa(smallint[]) is 'El líder cambia el programa de su partido; los ejes se recalculan.';

-- ---------------------------------------------------------------------
-- 7. Afiliados de un partido (nombres públicos)
-- ---------------------------------------------------------------------
create function public.afiliados_partido(p_partido bigint)
returns table (nombre text, apellidos text, es_lider boolean, afiliado_en timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select pe.nombre, pe.apellidos, pe.id = pa.lider_id, pe.afiliado_en
    from public.personajes pe
    join public.partidos pa on pa.id = pe.partido_id
   where pe.partido_id = p_partido
   order by (pe.id = pa.lider_id) desc, pe.afiliado_en;
$$;

comment on function public.afiliados_partido(bigint) is 'Lista pública de los afiliados de un partido.';

revoke execute on function public.fundar_partido(text, text, text, jsonb, text, boolean, smallint[]) from public, anon;
revoke execute on function public.cambiar_programa(smallint[]) from public, anon;
revoke execute on function public.afiliados_partido(bigint) from public, anon;
grant execute on function public.fundar_partido(text, text, text, jsonb, text, boolean, smallint[]) to authenticated;
grant execute on function public.cambiar_programa(smallint[]) to authenticated;
grant execute on function public.afiliados_partido(bigint) to authenticated;
