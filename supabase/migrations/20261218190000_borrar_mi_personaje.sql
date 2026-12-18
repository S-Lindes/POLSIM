-- =====================================================================
-- Borrar mi personaje (desde Opciones)
--
-- El jugador puede borrar su propio personaje para empezar de nuevo.
-- La cuenta (usuario#número) se conserva. Solo borra el personaje de
-- quien llama: nunca el de otro jugador.
-- =====================================================================
create or replace function public.borrar_mi_personaje()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  delete from public.personajes where user_id = auth.uid();
  if not found then
    raise exception 'No tienes ningún personaje que borrar.';
  end if;
end;
$$;

comment on function public.borrar_mi_personaje() is 'Borra el personaje del jugador que llama (la cuenta se conserva).';

revoke execute on function public.borrar_mi_personaje() from public, anon;
grant execute on function public.borrar_mi_personaje() to authenticated;
