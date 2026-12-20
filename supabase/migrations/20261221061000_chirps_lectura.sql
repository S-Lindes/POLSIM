-- Realtime necesita poder leer la fila entera de chirps para avisar de los
-- posts nuevos: se da lectura de toda la tabla (sigue protegida por RLS).
grant select on public.chirps to authenticated;
