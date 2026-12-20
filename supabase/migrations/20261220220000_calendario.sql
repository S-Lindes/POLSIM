-- =====================================================================
-- Calendario (docs/DISENO.md §3.1 y §3.4)
--
--   · Cada semana del juego (= un año) es de un TIPO, y cada tipo tiene
--     sus actividades día a día, algunas con hora (hora de Madrid).
--     De momento solo está definida la semana electoral, y la semana 1
--     son las elecciones constituyentes.
--   · El día cambia solo a las 00:00, hora de Madrid (pg_cron). Los
--     administradores pueden además pasarlo a mano (pasar_dia).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipos de semana y sus actividades
-- ---------------------------------------------------------------------
create table public.tipos_semana (
  codigo  text primary key,
  nombre  text not null
);

comment on table public.tipos_semana is 'Tipos de semana del calendario (p. ej. la semana electoral).';

create table public.actividades_semana (
  tipo_semana  text not null references public.tipos_semana (codigo) on delete cascade,
  dia_semana   smallint not null check (dia_semana between 1 and 7),  -- 1 = lunes
  orden        smallint not null,
  codigo       text not null,
  nombre       text not null,
  descripcion  text not null,
  desde        time,   -- nulo = desde que empieza el día
  hasta        time,   -- nulo = hasta que acaba el día
  primary key (tipo_semana, dia_semana, orden),
  unique (tipo_semana, dia_semana, codigo)
);

comment on table public.actividades_semana is 'Qué se hace cada día de cada tipo de semana. Las horas son de Madrid.';

create table public.semanas (
  numero       integer primary key check (numero >= 1),  -- semana 1 = año I
  tipo_semana  text not null references public.tipos_semana (codigo),
  nombre       text not null
);

comment on table public.semanas is 'Semanas del juego ya planificadas (cada semana es un año).';

insert into public.tipos_semana (codigo, nombre) values ('electoral', 'Semana electoral');

insert into public.actividades_semana (tipo_semana, dia_semana, orden, codigo, nombre, descripcion, desde, hasta) values
  ('electoral', 1, 1, 'avales',      'Recogida de avales', 'Los partidos recogen avales en las circunscripciones donde quieren presentarse.', null, null),
  ('electoral', 1, 2, 'precampana',  'Precampaña', 'Los partidos se dan a conocer antes de la campaña oficial.', null, null),
  ('electoral', 2, 1, 'avales',      'Recogida de avales', 'Los partidos recogen avales en las circunscripciones donde quieren presentarse.', null, null),
  ('electoral', 2, 2, 'precampana',  'Precampaña', 'Los partidos se dan a conocer antes de la campaña oficial.', null, null),
  ('electoral', 3, 1, 'primarias',   'Primarias', 'Los afiliados de cada partido eligen a su líder.', null, null),
  ('electoral', 3, 2, 'precampana',  'Precampaña', 'Los partidos se dan a conocer antes de la campaña oficial.', null, null),
  ('electoral', 3, 3, 'avales',      'Recogida de avales', 'Los partidos recogen avales en las circunscripciones donde quieren presentarse.', null, null),
  ('electoral', 4, 1, 'listas',      'Elaboración de listas', 'El líder de cada partido ordena a sus candidatos en cada circunscripción.', null, null),
  ('electoral', 4, 2, 'precampana',  'Precampaña', 'Último día de precampaña.', null, null),
  ('electoral', 4, 3, 'avales',      'Recogida de avales', 'Último día para recoger avales.', null, null),
  ('electoral', 5, 1, 'inscripcion', 'Inscripción en la Junta Electoral Central', 'Cada partido elige en qué circunscripciones se presenta, si tiene los avales necesarios. Un partido que no se inscribe no concurre a las elecciones.', null, '23:59'),
  ('electoral', 5, 2, 'campana',     'Campaña electoral', 'Empieza la campaña oficial.', null, null),
  ('electoral', 6, 1, 'campana',     'Campaña electoral', 'Último día de campaña.', null, null),
  ('electoral', 6, 2, 'debate',      'Debate electoral', 'Debate entre los líderes de las 4 fuerzas con más apoyo en las encuestas.', '20:00', '21:00'),
  ('electoral', 7, 1, 'votacion',    'Votación', 'Votan los jugadores y los ciudadanos.', null, '20:00'),
  ('electoral', 7, 2, 'escrutinio',  'Escrutinio', 'Los resultados van apareciendo poco a poco, en directo.', '21:00', '22:00'),
  ('electoral', 7, 3, 'resultado',   'Resultado', 'Resultado definitivo y reparto de los escaños.', '22:00', null);

insert into public.semanas (numero, tipo_semana, nombre) values (1, 'electoral', 'Elecciones constituyentes');

-- El calendario lo puede ver cualquier jugador; solo se cambia con migraciones
alter table public.tipos_semana enable row level security;
alter table public.actividades_semana enable row level security;
alter table public.semanas enable row level security;
revoke all on public.tipos_semana, public.actividades_semana, public.semanas from anon, authenticated;
grant select on public.tipos_semana, public.actividades_semana, public.semanas to authenticated;
create policy "Todos ven los tipos de semana" on public.tipos_semana for select to authenticated using (true);
create policy "Todos ven las actividades" on public.actividades_semana for select to authenticated using (true);
create policy "Todos ven las semanas" on public.semanas for select to authenticated using (true);

-- ---------------------------------------------------------------------
-- Cambio de día automático a las 00:00, hora de Madrid
--
-- El reloj recuerda la fecha de Madrid del último cambio automático.
-- Cada minuto se mira si en Madrid ya es otro día; si lo es, se pasa
-- un día. Los cambios a mano de un administrador no tocan esa fecha:
-- se suman a los automáticos.
-- ---------------------------------------------------------------------
alter table public.reloj
  add column fecha_madrid date not null default (now() at time zone 'Europe/Madrid')::date;

comment on column public.reloj.fecha_madrid is 'Fecha de Madrid del último cambio de día automático.';

create function public.cambio_de_dia_automatico()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fecha date;
begin
  select fecha_madrid into v_fecha from public.reloj for update;
  if v_fecha < (now() at time zone 'Europe/Madrid')::date then
    -- Un día cada vez: si el servidor estuvo parado, se pone al día minuto a minuto
    update public.reloj set fecha_madrid = v_fecha + 1;
    perform public.avanzar_dia(null);
  end if;
end;
$$;

comment on function public.cambio_de_dia_automatico() is 'Pasa de día si en Madrid ya son más de las 00:00 del día siguiente. Lo llama pg_cron cada minuto.';

revoke execute on function public.cambio_de_dia_automatico() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule('cambio-de-dia', '* * * * *', 'select public.cambio_de_dia_automatico()');

-- El historial distingue el inicio del juego, los cambios a medianoche y los forzados
drop function public.historial_reloj();

create function public.historial_reloj()
returns table (dia integer, empezado_en timestamptz, como text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede ver el historial del reloj.';
  end if;
  return query
    select h.dia, h.empezado_en,
           case when h.dia = 1 then 'Inicio del juego'
                when h.forzado_por is null then 'A medianoche'
                else 'Pasado por ' || coalesce(p.usuario || '#' || p.numero, 'una cuenta borrada') end
      from public.historial_dias h
      left join public.perfiles p on p.user_id = h.forzado_por
     order by h.dia desc
     limit 14;
end;
$$;

revoke execute on function public.historial_reloj() from public, anon;
grant execute on function public.historial_reloj() to authenticated;
