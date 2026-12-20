-- Chirper: para seguir cuentas hace falta tener una cuenta personal
-- (se quiere que la gente tenga cuenta y escriba).
create or replace function public.seguir_cuenta(p_cuenta bigint, p_seguir boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo public.personajes;
begin
  select * into v_yo from public.personajes where user_id = auth.uid();
  if not found then
    raise exception 'Necesitas un personaje.';
  end if;
  if p_seguir then
    if not exists (select 1 from public.cuentas_chirper where personaje_id = v_yo.id) then
      raise exception 'Para seguir cuentas necesitas tu propia cuenta de Chirper.';
    end if;
    if not exists (select 1 from public.cuentas_chirper where id = p_cuenta) then
      raise exception 'Esa cuenta no existe.';
    end if;
    if exists (select 1 from public.cuentas_chirper where id = p_cuenta and personaje_id = v_yo.id) then
      raise exception 'No puedes seguirte a ti mismo.';
    end if;
    insert into public.seguimientos_chirper (personaje_id, cuenta_id) values (v_yo.id, p_cuenta)
    on conflict do nothing;
  else
    delete from public.seguimientos_chirper where personaje_id = v_yo.id and cuenta_id = p_cuenta;
  end if;
end;
$$;

-- Quien siguiera sin cuenta deja de seguir
delete from public.seguimientos_chirper s
 where not exists (select 1 from public.cuentas_chirper c where c.personaje_id = s.personaje_id);
