-- =====================================================================
-- Chat del partido (docs/DISENO.md §6.2)
--
--   · Solo los afiliados de un partido leen sus mensajes (RLS). Al dejar el
--     partido se deja de verlos.
--   · Se escribe solo con enviar_mensaje(): comprueba que eres afiliado,
--     limpia el texto (1 a 500 caracteres) y evita ráfagas de mensajes.
--   · Los mensajes llegan en directo con Supabase Realtime.
-- =====================================================================

create table public.mensajes_partido (
  id            bigint generated always as identity primary key,
  partido_id    bigint not null references public.partidos (id) on delete cascade,
  personaje_id  uuid references public.personajes (id) on delete set null,
  autor         text not null,   -- nombre del autor en el momento de escribir
  texto         text not null check (char_length(texto) between 1 and 500),
  creado_en     timestamptz not null default now()
);
comment on table public.mensajes_partido is 'Mensajes del chat interno de cada partido.';

create index mensajes_partido_fecha on public.mensajes_partido (partido_id, creado_en desc);

alter table public.mensajes_partido enable row level security;
revoke all on public.mensajes_partido from anon, authenticated;
grant select on public.mensajes_partido to authenticated;

create policy "Los afiliados leen el chat de su partido"
  on public.mensajes_partido for select to authenticated
  using (partido_id in (select p.partido_id from public.personajes p where p.user_id = (select auth.uid())));

-- ---------------------------------------------------------------------
-- Enviar un mensaje al chat del partido propio
-- ---------------------------------------------------------------------
create function public.enviar_mensaje(p_texto text)
returns public.mensajes_partido
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_personaje  public.personajes;
  v_texto      text := btrim(coalesce(p_texto, ''));
  v_mensaje    public.mensajes_partido;
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  select * into v_personaje from public.personajes where user_id = auth.uid();
  if not found or v_personaje.partido_id is null then
    raise exception 'Tienes que estar en un partido para escribir en su chat.';
  end if;

  if v_texto = '' then
    raise exception 'Escribe algo antes de enviar.';
  end if;
  if char_length(v_texto) > 500 then
    raise exception 'El mensaje es demasiado largo (máximo 500 caracteres).';
  end if;

  if exists (select 1 from public.mensajes_partido
              where personaje_id = v_personaje.id and creado_en > now() - interval '1 second') then
    raise exception 'Espera un momento antes de enviar otro mensaje.';
  end if;

  insert into public.mensajes_partido (partido_id, personaje_id, autor, texto)
  values (v_personaje.partido_id, v_personaje.id, v_personaje.nombre || ' ' || v_personaje.apellidos, v_texto)
  returning * into v_mensaje;

  return v_mensaje;
end;
$$;

comment on function public.enviar_mensaje(text) is 'Escribe un mensaje en el chat del partido del jugador.';

revoke execute on function public.enviar_mensaje(text) from public, anon;
grant execute on function public.enviar_mensaje(text) to authenticated;

-- ---------------------------------------------------------------------
-- Tiempo real: los mensajes nuevos se envían a los afiliados conectados
-- (Realtime respeta la política de lectura de arriba).
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end;
$$;

alter publication supabase_realtime add table public.mensajes_partido;
