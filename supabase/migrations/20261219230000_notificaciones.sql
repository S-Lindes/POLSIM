-- =====================================================================
-- Notificaciones (docs/DISENO.md §6.3)
--
-- De momento solo hay un tipo: mensajes nuevos en el chat del partido.
-- Cada personaje guarda hasta cuándo ha leído el chat; lo posterior,
-- escrito por otros afiliados, cuenta como notificación sin leer.
-- =====================================================================

alter table public.personajes
  add column chat_leido_en timestamptz not null default now();

comment on column public.personajes.chat_leido_en is 'Hasta cuándo ha leído el jugador el chat de su partido (para las notificaciones).';

-- ---------------------------------------------------------------------
-- Notificaciones sin leer del jugador que llama (las 30 más recientes)
-- y el total sin leer.
-- ---------------------------------------------------------------------
create function public.mis_notificaciones()
returns table (id bigint, tipo text, autor text, texto text, creado_en timestamptz, total bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, 'chat'::text, m.autor, left(m.texto, 160), m.creado_en, count(*) over ()
    from public.personajes yo
    join public.mensajes_partido m on m.partido_id = yo.partido_id
   where yo.user_id = auth.uid()
     and m.personaje_id is distinct from yo.id
     and m.creado_en > greatest(yo.chat_leido_en, coalesce(yo.afiliado_en, yo.chat_leido_en))
   order by m.creado_en desc
   limit 30;
$$;

comment on function public.mis_notificaciones() is 'Mensajes del chat del partido que el jugador aún no ha leído.';

-- ---------------------------------------------------------------------
-- Marcar el chat del partido como leído
-- ---------------------------------------------------------------------
create function public.marcar_chat_leido()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.personajes set chat_leido_en = now() where user_id = auth.uid();
$$;

comment on function public.marcar_chat_leido() is 'Marca como leídos los mensajes del chat del partido del jugador.';

revoke execute on function public.mis_notificaciones() from public, anon;
revoke execute on function public.marcar_chat_leido() from public, anon;
grant execute on function public.mis_notificaciones() to authenticated;
grant execute on function public.marcar_chat_leido() to authenticated;
