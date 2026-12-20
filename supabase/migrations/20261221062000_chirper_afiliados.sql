-- Chirper: el líder necesita la lista de afiliados para elegir encargado
create or replace function public.chirper_mi_partido()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'partido_id', pa.id,
           'soy_lider', pa.lider_id = pe.id,
           'soy_escritor', public.escritor_chirper(pa.id) = pe.id,
           'escritor_id', public.escritor_chirper(pa.id),
           'escritor', (select e.nombre || ' ' || e.apellidos from public.personajes e
                         where e.id = public.escritor_chirper(pa.id)),
           'escritor_es_lider', public.escritor_chirper(pa.id) = pa.lider_id,
           'posts', (select count(*) from public.chirps c where c.partido_id = pa.id),
           'afiliados', case when pa.lider_id = pe.id then
              (select jsonb_agg(jsonb_build_object('id', a.id, 'nombre', a.nombre || ' ' || a.apellidos,
                                                   'es_lider', a.id = pa.lider_id) order by a.afiliado_en)
                 from public.personajes a where a.partido_id = pa.id)
            end)
    from public.personajes pe
    join public.partidos pa on pa.id = pe.partido_id
   where pe.user_id = auth.uid();
$$;
