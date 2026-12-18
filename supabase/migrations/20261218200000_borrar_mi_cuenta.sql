-- =====================================================================
-- Borrar mi cuenta (desde Opciones)
--
-- El jugador puede borrar su cuenta entera: el usuario de acceso y, en
-- cascada, su perfil (usuario#número), su personaje y sus intentos de
-- inicio de sesión. Solo borra la cuenta de quien llama.
-- =====================================================================
create or replace function public.borrar_mi_cuenta()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  delete from auth.users where id = auth.uid();
  if not found then
    raise exception 'No se ha encontrado tu cuenta.';
  end if;
end;
$$;

comment on function public.borrar_mi_cuenta() is 'Borra la cuenta del jugador que llama, con su perfil y su personaje.';

revoke execute on function public.borrar_mi_cuenta() from public, anon;
grant execute on function public.borrar_mi_cuenta() to authenticated;
