-- Arreglo: round() necesita numeric (random() es double precision)
create or replace function public.turno_partidos_ia(p_dia integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_semana  integer := (p_dia - 1) / 7 + 1;
  v_p       public.partidos;
begin
  for v_p in select * from public.partidos where es_ia loop
    -- Avales: en 4 días llegan a lo necesario (con algo de azar)
    if public.actividad_hoy(p_dia, 'avales') then
      insert into public.avales_ia (partido_id, dia, circunscripcion_id, avales)
      select v_p.id, p_dia, c.id, ceil(c.avales * (0.27 + random() * 0.13))::integer
        from public.circunscripciones_objetivo_ia(v_p.id) o
        join public.circunscripciones c on c.id = o.circunscripcion_id
      on conflict do nothing;
    end if;

    -- Precampaña y campaña: darse a conocer (más donde se presenta)
    if public.actividad_hoy(p_dia, 'precampana') or public.actividad_hoy(p_dia, 'campana') then
      update public.popularidad po
         set popularidad = least(100, round(po.popularidad
               + case when po.circunscripcion_id in (select circunscripcion_id from public.circunscripciones_objetivo_ia(v_p.id))
                      then 1 + random()::numeric * 1.5 else 0.3 end, 2))
       where po.partido_id = v_p.id;
    end if;

    -- Listas: el líder encabeza la de la circunscripción más poblada; los
    -- demás, por influencia, repartidos entre sus circunscripciones
    if public.actividad_hoy(p_dia, 'listas') then
      delete from public.listas_electorales where semana = v_semana and partido_id = v_p.id;
      with circs as (
        select c.id, c.escanos, row_number() over (order by c.poblacion desc) - 1 as k, count(*) over () as n
          from public.circunscripciones_objetivo_ia(v_p.id) o
          join public.circunscripciones c on c.id = o.circunscripcion_id
      ),
      gente as (
        select pe.id, row_number() over (order by (pe.id = v_p.lider_id) desc, pe.influencia desc, pe.afiliado_en) - 1 as k
          from public.personajes pe where pe.partido_id = v_p.id
      ),
      reparto as (
        select g.id as personaje_id, c.id as circ, c.escanos,
               row_number() over (partition by c.id order by g.k) as puesto
          from gente g
          join circs c on c.k = g.k % c.n
      )
      insert into public.listas_electorales (semana, partido_id, circunscripcion_id, puesto, personaje_id)
      select v_semana, v_p.id, circ, puesto, personaje_id from reparto where puesto <= escanos;
    end if;

    -- Inscripción: donde tiene los avales
    if public.actividad_hoy(p_dia, 'inscripcion') then
      insert into public.inscripciones (semana, partido_id, circunscripcion_id)
      select v_semana, v_p.id, c.id
        from public.circunscripciones_objetivo_ia(v_p.id) o
        join public.circunscripciones c on c.id = o.circunscripcion_id
       where public.avales_conseguidos(v_p.id, c.id, p_dia) >= c.avales
      on conflict do nothing;
    end if;
  end loop;

  -- Primarias: los afiliados IA votan (si su partido tiene candidatos),
  -- con preferencia por los de más influencia
  if public.actividad_hoy(p_dia, 'primarias') then
    insert into public.primarias_votos (semana, partido_id, votante_id, candidato_id)
    select v_semana, pe.partido_id, pe.id, x.personaje_id
      from public.personajes pe
      cross join lateral (
        select c.personaje_id
          from public.primarias_candidatos c
          join public.personajes cp on cp.id = c.personaje_id
         where c.semana = v_semana and c.partido_id = pe.partido_id
         order by -ln(1 - random()) / greatest(cp.influencia, 1)
         limit 1) x
     where pe.es_ia and pe.partido_id is not null
    on conflict do nothing;
  end if;
end;
$$;
