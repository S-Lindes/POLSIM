-- La influencia de los afiliados sube la popularidad más despacio:
-- cada punto suma 0,01 (antes 0,02) al día en cada circunscripción.
create or replace function public.popularidad_por_influencia() returns numeric language sql immutable set search_path = '' as $$ select 0.01 $$;
