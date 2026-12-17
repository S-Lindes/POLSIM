-- =====================================================================
-- POLSIM · Migración 3: creación de personaje completa
--   · Nuevas ocupaciones (con nombre en femenino) y patrimonio en coronas.
--   · Género y circunscripción de residencia del personaje.
--   · Test ideológico: 30 preguntas, 10 por eje, calculado en el servidor.
-- Ver docs/DISENO.md (§3.2, §3.5, §4.1, §5).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Borrar los personajes de prueba
--    Se crearon con el sistema antiguo (sin género, sin residencia y con
--    otras ocupaciones). Las cuentas y los nombres de usuario NO se tocan:
--    cada jugador solo tendrá que volver a crear su personaje.
-- ---------------------------------------------------------------------
delete from public.personajes;

-- ---------------------------------------------------------------------
-- 1. Ocupaciones nuevas
-- ---------------------------------------------------------------------
alter table public.ocupaciones add column nombre_femenino text;
alter table public.ocupaciones alter column descripcion drop not null;

delete from public.ocupaciones;

-- Influencia inicial · patrimonio inicial en coronas
insert into public.ocupaciones
  (codigo, nombre, nombre_femenino, influencia_inicial, patrimonio_inicial, orden) values
  ('abogado',              'Abogado',                  'Abogada',                  10,   6600,  1),
  ('juez',                 'Juez',                     'Jueza',                    25,  14800,  2),
  ('funcionario',          'Funcionario',              'Funcionaria',               5,   3100,  3),
  ('militar_retirado',     'Militar retirado',         'Militar retirada',         25,   8300,  4),
  ('profesor_universidad', 'Profesor de universidad',  'Profesora de universidad', 35,   4200,  5),
  ('empresario',           'Empresario',               'Empresaria',               10,  25000,  6),
  ('banquero',             'Banquero',                 'Banquera',                  5,  52600,  7),
  ('consultor',            'Consultor',                'Consultora',                0,  18500,  8),
  ('director_ong',         'Director de ONG',          'Directora de ONG',         30,   2000,  9),
  ('ceo_multinacional',    'CEO de una multinacional', 'CEO de una multinacional', 20,  60000, 10),
  ('periodista',           'Periodista',               'Periodista',               30,   2500, 11),
  ('influencer',           'Influencer',               'Influencer',               45,   6000, 12),
  ('actor',                'Actor',                    'Actriz',                   50,  14000, 13),
  ('lider_sindical',       'Líder sindical',           'Líder sindical',           35,   1800, 14),
  ('activista',            'Activista',                'Activista',                30,   1400, 15),
  ('teologo',              'Teólogo',                  'Teóloga',                  10,   1500, 16),
  ('medico',               'Médico',                   'Médica',                    5,   6200, 17),
  ('economista',           'Economista',               'Economista',               15,   5400, 18),
  ('ingeniero',            'Ingeniero',                'Ingeniera',                 0,   3800, 19),
  ('investigador',         'Investigador',             'Investigadora',            15,   2600, 20),
  ('maestro',              'Maestro de escuela',       'Maestra de escuela',       20,   2000, 21),
  ('agricultor',           'Agricultor',               'Agricultora',               0,   1700, 22),
  ('comerciante',          'Pequeño comerciante',      'Pequeña comerciante',       5,   1800, 23),
  ('albanil',              'Albañil',                  'Albañil',                   0,   1350, 24),
  ('minero',               'Minero',                   'Minera',                    5,   1500, 25),
  ('policia',              'Policía',                  'Policía',                  15,   3100, 26),
  ('bombero',              'Bombero',                  'Bombera',                  20,   4000, 27),
  ('heredero',             'Heredero de una fortuna',  'Heredera de una fortuna',   5, 100000, 28);

alter table public.ocupaciones alter column nombre_femenino set not null;

comment on column public.ocupaciones.patrimonio_inicial is 'En coronas, la moneda de Astoria.';

-- ---------------------------------------------------------------------
-- 2. Personajes: género, residencia y test
-- ---------------------------------------------------------------------
alter table public.personajes
  add column genero text not null check (genero in ('hombre', 'mujer')),
  add column circunscripcion_id smallint not null references public.circunscripciones (id),
  -- Últimas respuestas del test: posición i = pregunta con orden i, valores −2..+2
  add column test_respuestas smallint[],
  add column test_hecho_en timestamptz;

comment on column public.personajes.circunscripcion_id is 'Dónde vive el personaje (podrá mudarse más adelante).';
comment on column public.personajes.patrimonio is 'En coronas.';

-- ---------------------------------------------------------------------
-- 3. Preguntas del test ideológico
--   direccion: hacia qué lado del eje empuja estar DE ACUERDO
--     económico: −1 = más intervención del Estado · +1 = menos
--     político:  −1 = más autoritario             · +1 = más libertario
--     social:    −1 = más progresista             · +1 = más conservador
--   Puntos: muy de acuerdo / muy en desacuerdo = 10; de acuerdo / en desacuerdo = 5;
--   neutral = 0. Con 10 preguntas por eje, cada eje va de −100 a +100.
-- ---------------------------------------------------------------------
create table public.preguntas_test (
  orden      smallint primary key,
  codigo     text not null unique,
  eje        text not null check (eje in ('economico', 'politico', 'social')),
  texto      text not null,
  direccion  smallint not null check (direccion in (-1, 1))
);
comment on table public.preguntas_test is 'Preguntas del test ideológico, en el orden (mezclado) en que se muestran.';

alter table public.preguntas_test enable row level security;
revoke all on public.preguntas_test from anon, authenticated;
grant select on public.preguntas_test to anon, authenticated;
create policy "Preguntas del test visibles para todos"
  on public.preguntas_test for select to anon, authenticated using (true);

insert into public.preguntas_test (orden, codigo, eje, direccion, texto) values
  ( 1, 'eco01', 'economico', -1, 'El Estado debería crear impuestos específicos y progresivos sobre los grandes patrimonios para reducir la desigualdad.'),
  ( 2, 'soc02', 'social',    -1, 'Las parejas del mismo sexo deberían poder casarse.'),
  ( 3, 'pol02', 'politico',   1, 'La libertad de prensa es fundamental, incluso si esta va en contra del Gobierno actual.'),
  ( 4, 'eco03', 'economico', -1, 'Servicios esenciales como la energía o el transporte deberían estar gestionados directamente por el Estado.'),
  ( 5, 'soc01', 'social',     1, 'La familia tradicional es la base de una sociedad y el Estado debe protegerla.'),
  ( 6, 'pol01', 'politico',  -1, 'El Estado debería poder vigilar las comunicaciones de los ciudadanos cuando lo considere necesario para prevenir delitos.'),
  ( 7, 'eco05', 'economico', -1, 'El Estado debería intervenir el mercado de la vivienda aplicando topes estrictos sobre el precio del alquiler.'),
  ( 8, 'pol04', 'politico',   1, 'Los adultos deben tener plena libertad para decidir sobre su cuerpo, el consumo de sustancias o su estilo de vida, siempre que no afecte directamente a terceras personas.'),
  ( 9, 'soc03', 'social',    -1, 'El aborto es un derecho y la sanidad pública debería cubrirlo.'),
  (10, 'eco02', 'economico', -1, 'El Gobierno debería fijar por ley un salario mínimo, aunque algunas empresas cierren.'),
  (11, 'soc05', 'social',     1, 'La cultura y la tradición de Astoria deberían preservarse frente a la cultura extranjera.'),
  (12, 'pol03', 'politico',  -1, 'En situaciones de crisis, el Gobierno debe poder limitar derechos temporalmente para garantizar la seguridad.'),
  (13, 'eco04', 'economico', -1, 'Las leyes laborales deben dificultar y encarecer el despido para dar estabilidad a los trabajadores, aunque esto reduzca la rotación o la inversión.'),
  (14, 'pol06', 'politico',  -1, 'Ante manifestaciones o protestas que alteren el orden público, la policía debe actuar con contundencia y rapidez para garantizar el restablecimiento de la normalidad.'),
  (15, 'soc06', 'social',    -1, 'Las personas con enfermedades graves e incurables o sufrimiento insoportable deberían tener el derecho legal a solicitar la eutanasia.'),
  (16, 'eco07', 'economico', -1, 'Ante una crisis económica, el Estado debe aumentar el gasto y endeudarse si es necesario para garantizar la continuidad de los servicios públicos.'),
  (17, 'soc04', 'social',     1, 'La religión es la principal base de la moral y debería conservarse en las escuelas públicas.'),
  (18, 'pol05', 'politico',  -1, 'El Ejército debería tener un papel fundamental en garantizar la seguridad y la estabilidad de la nación.'),
  (19, 'eco06', 'economico', -1, 'Es necesario aplicar aranceles para proteger la agricultura y la industria nacional frente a la competencia extranjera.'),
  (20, 'soc08', 'social',    -1, 'Los centros educativos deberían impartir educación afectivo-sexual.'),
  (21, 'pol07', 'politico',  -1, 'El Gobierno debería aplicar mano dura contra aquellos que delincan o causen desorden.'),
  (22, 'eco08', 'economico', -1, 'Las pensiones deben sostenerse mediante un sistema público de reparto y no depender de fondos o planes privados.'),
  (23, 'soc07', 'social',     1, 'Muchos cambios culturales recientes van demasiado rápido y se imponen mediante la presión social.'),
  (24, 'pol09', 'politico',  -1, 'En zonas con altos índices de criminalidad o violencia, es legítimo desplegar fuerzas militares para recuperar el control de la situación.'),
  (25, 'eco09', 'economico', -1, 'Los sindicatos deberían tener más poder de actuación y participar en las decisiones del Estado.'),
  (26, 'soc09', 'social',    -1, 'Las cuotas, las leyes contra la brecha salarial y las políticas de igualdad de género son necesarias para corregir desigualdades históricas.'),
  (27, 'pol08', 'politico',  -1, 'La mayor parte del poder político debería estar centralizado para garantizar coherencia y unidad.'),
  (28, 'eco10', 'economico', -1, 'El Estado debería crear una red de empresas públicas que garantice el pleno empleo de la sociedad, aunque esto signifique perder inversión extranjera.'),
  (29, 'soc10', 'social',     1, 'El Estado debe priorizar el control estricto de la inmigración, y esta debe adaptarse a las costumbres locales.'),
  (30, 'pol10', 'politico',  -1, 'La policía debería tener más poder del que tiene actualmente para poder garantizar el orden.');

-- ---------------------------------------------------------------------
-- 4. crear_personaje: ahora con género y residencia
-- ---------------------------------------------------------------------
drop function public.crear_personaje(text, text, text, integer, text);

create function public.crear_personaje(
  p_pais             text,
  p_nombre           text,
  p_apellidos        text,
  p_genero           text,
  p_edad             integer,
  p_ocupacion        text,
  p_circunscripcion  text
) returns public.personajes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_pais       public.paises;
  v_ocupacion  public.ocupaciones;
  v_circ       public.circunscripciones;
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
    raise exception 'La edad debe estar entre 18 y 80 años.';
  end if;

  select * into v_ocupacion from public.ocupaciones where codigo = p_ocupacion;
  if not found then
    raise exception 'Elige una ocupación de la lista.';
  end if;

  select * into v_circ from public.circunscripciones
   where codigo = p_circunscripcion and pais_id = v_pais.id;
  if not found then
    raise exception 'Elige la circunscripción en la que vives.';
  end if;

  begin
    insert into public.personajes
      (user_id, pais_id, nombre, apellidos, genero, edad, ocupacion, circunscripcion_id,
       influencia, patrimonio)
    values
      (v_uid, v_pais.id, v_nombre, v_apellidos, p_genero, p_edad, v_ocupacion.codigo, v_circ.id,
       v_ocupacion.influencia_inicial, v_ocupacion.patrimonio_inicial)
    returning * into v_personaje;
  exception when unique_violation then
    raise exception 'Ya existe un personaje con ese nombre y apellidos en %. Elige otro.', v_pais.nombre;
  end;

  return v_personaje;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. guardar_test_ideologico: recibe las 30 respuestas (−2..+2, en el orden
--    de las preguntas) y calcula los tres ejes en el servidor.
--    Se puede repetir tantas veces como se quiera: cada vez sustituye al anterior.
-- ---------------------------------------------------------------------
create function public.guardar_test_ideologico(p_respuestas integer[])
returns public.personajes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_total      integer;
  v_eco        integer;
  v_pol        integer;
  v_soc        integer;
  v_personaje  public.personajes;
begin
  if v_uid is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  if not exists (select 1 from public.personajes where user_id = v_uid) then
    raise exception 'Primero tienes que crear tu personaje.';
  end if;

  select count(*) into v_total from public.preguntas_test;
  if p_respuestas is null
     or cardinality(p_respuestas) <> v_total
     or array_position(p_respuestas, null) is not null
     or exists (select 1 from unnest(p_respuestas) r where r not between -2 and 2) then
    raise exception 'Responde a las % preguntas del test.', v_total;
  end if;

  -- respuesta × 5 da exactamente los puntos: ±2 → ±10, ±1 → ±5, 0 → 0
  select
    coalesce(sum(u.r * 5 * p.direccion) filter (where p.eje = 'economico'), 0),
    coalesce(sum(u.r * 5 * p.direccion) filter (where p.eje = 'politico'),  0),
    coalesce(sum(u.r * 5 * p.direccion) filter (where p.eje = 'social'),    0)
  into v_eco, v_pol, v_soc
  from unnest(p_respuestas) with ordinality as u (r, i)
  join public.preguntas_test p on p.orden = u.i;

  update public.personajes
     set eje_economico   = greatest(-100, least(100, v_eco)),
         eje_politico    = greatest(-100, least(100, v_pol)),
         eje_social      = greatest(-100, least(100, v_soc)),
         test_respuestas = p_respuestas::smallint[],
         test_hecho_en   = now()
   where user_id = v_uid
  returning * into v_personaje;

  return v_personaje;
end;
$$;

revoke execute on function public.crear_personaje(text, text, text, text, integer, text, text) from public, anon;
revoke execute on function public.guardar_test_ideologico(integer[]) from public, anon;
grant  execute on function public.crear_personaje(text, text, text, text, integer, text, text) to authenticated;
grant  execute on function public.guardar_test_ideologico(integer[]) to authenticated;
