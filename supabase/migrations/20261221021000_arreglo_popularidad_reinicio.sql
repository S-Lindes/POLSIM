-- =====================================================================
-- Arreglo tras el primer reinicio de semana
--
-- El reinicio restó la popularidad de los stands de los días 1 a 4,
-- pero esos días aún no existía la subida de 0,5 por stand, así que no
-- se había sumado nada. Se vuelve a la popularidad de partida: 5 % en
-- la circunscripción de la sede y 0 % en el resto. (Los próximos
-- reinicios ya restan solo lo que de verdad se sumó.)
-- =====================================================================

update public.popularidad po
   set popularidad = case when po.circunscripcion_id = ci.circunscripcion_id then 5 else 0 end
  from public.partidos pa
  join public.ciudades ci on ci.id = pa.sede_ciudad_id
 where pa.id = po.partido_id;
