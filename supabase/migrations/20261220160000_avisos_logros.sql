-- =====================================================================
-- Notificaciones de logros (docs/DISENO.md §6.3 y §6.4)
--
-- Además de los mensajes del chat del partido, la campana avisa cuando
-- el jugador consigue un logro. Como con el chat, cada personaje guarda
-- hasta cuándo ha visto sus logros; lo conseguido después está sin leer.
-- =====================================================================

alter table public.personajes
  add column logros_leido_en timestamptz not null default now();

comment on column public.personajes.logros_leido_en is 'Hasta cuándo ha visto el jugador sus logros (para las notificaciones).';

-- Los logros que ya se han dado (el de fundar partido) llegan como aviso nuevo
update public.personajes set logros_leido_en = now() - interval '1 day';

-- El jugador puede leer sus propios logros: hace falta para recibirlos en directo
create policy "Cada jugador lee sus logros"
  on public.logros_personaje for select to authenticated
  using (personaje_id in (select id from public.personajes where user_id = (select auth.uid())));
grant select on public.logros_personaje to authenticated;

alter publication supabase_realtime add table public.logros_personaje;

-- ---------------------------------------------------------------------
-- Notificaciones sin leer: mensajes del chat (si p_chat) y logros nuevos.
-- Las 30 más recientes y el total sin leer.
-- ---------------------------------------------------------------------
drop function public.mis_notificaciones();

create function public.mis_notificaciones(p_chat boolean default true)
returns table (
  id bigint, tipo text, codigo text, autor text, texto text, influencia integer,
  creado_en timestamptz, total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with yo as (
    select * from public.personajes where user_id = auth.uid()
  ), avisos as (
    select m.id, 'chat'::text as tipo, null::text as codigo, m.autor, left(m.texto, 160) as texto,
           null::integer as influencia, m.creado_en
      from yo
      join public.mensajes_partido m on m.partido_id = yo.partido_id
     where p_chat
       and m.personaje_id is distinct from yo.id
       and m.creado_en > greatest(yo.chat_leido_en, coalesce(yo.afiliado_en, yo.chat_leido_en))
    union all
    select null, 'logro', l.codigo, l.nombre, l.descripcion, l.influencia, lp.conseguido_en
      from yo
      join public.logros_personaje lp on lp.personaje_id = yo.id
      join public.logros l on l.codigo = lp.logro
     where lp.conseguido_en > yo.logros_leido_en
  )
  select a.*, count(*) over () from avisos a
   order by a.creado_en desc
   limit 30;
$$;

comment on function public.mis_notificaciones(boolean) is 'Avisos sin leer del jugador: mensajes del chat del partido (si p_chat) y logros conseguidos.';

-- Marcar como vistos los logros (al abrir el perfil)
create function public.marcar_logros_leidos()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.personajes set logros_leido_en = now() where user_id = auth.uid();
$$;

-- Marcar todo como leído (botón de la campana)
create function public.marcar_notificaciones_leidas()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.personajes set chat_leido_en = now(), logros_leido_en = now() where user_id = auth.uid();
$$;

revoke execute on function public.mis_notificaciones(boolean) from public, anon;
revoke execute on function public.marcar_logros_leidos() from public, anon;
revoke execute on function public.marcar_notificaciones_leidas() from public, anon;
grant execute on function public.mis_notificaciones(boolean) to authenticated;
grant execute on function public.marcar_logros_leidos() to authenticated;
grant execute on function public.marcar_notificaciones_leidas() to authenticated;
