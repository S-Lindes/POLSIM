-- =====================================================================
-- Arreglo: al comprobar el color del símbolo, «v_colores || '#FFFFFF'»
-- se leía '#FFFFFF' como una lista y fallaba con «malformed array
-- literal». Ahora se añade el blanco con array_append.
-- =====================================================================
create or replace function public.fundar_partido(
  p_nombre      text,
  p_siglas      text,
  p_color       text,
  p_logo        jsonb,
  p_sede        text,
  p_abierto     boolean,
  p_propuestas  smallint[]
) returns public.partidos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_colores    text[] := array['#C8102E', '#7A1F2B', '#E8710A', '#F2B705', '#2E8540', '#1B4D3E', '#0E8C8C',
                               '#3BA3D8', '#1F5AA6', '#13294B', '#6A2C91', '#C2185B', '#6D4C41', '#5F6368', '#1A1A1A'];
  v_formas     text[] := array['circulo', 'cuadrado', 'escudo', 'rombo', 'hexagono'];
  v_simbolos   text[] := array['ninguno', 'estrella', 'sol', 'rosa', 'paloma', 'gaviota', 'arbol', 'llama',
                               'espiga', 'rayo', 'corazon', 'engranaje', 'balanza'];
  v_personaje  public.personajes;
  v_ciudad     public.ciudades;
  v_nombre     text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  v_siglas     text := upper(btrim(coalesce(p_siglas, '')));
  v_color      text := upper(coalesce(p_color, ''));
  v_secundario text := upper(coalesce(p_logo ->> 'secundario', ''));
  v_forma      text := p_logo ->> 'forma';
  v_simbolo    text := p_logo ->> 'simbolo';
  v_con_siglas boolean;
  v_ejes       record;
  v_partido    public.partidos;
begin
  if auth.uid() is null then
    raise exception 'Tienes que iniciar sesión.';
  end if;

  select * into v_personaje from public.personajes where user_id = auth.uid() for update;
  if not found then
    raise exception 'Primero tienes que crear tu personaje.';
  end if;
  if v_personaje.partido_id is not null then
    raise exception 'Ya perteneces a un partido. Tendrías que dejarlo antes de fundar otro.';
  end if;

  if char_length(v_nombre) not between 4 and 60
     or v_nombre !~ '^[[:alnum:]]+([ ''.-]+[[:alnum:]]+)*\.?$' then
    raise exception 'El nombre del partido debe tener entre 4 y 60 caracteres (letras, números, espacios, guiones y apóstrofos).';
  end if;

  if v_siglas !~ '^[[:alnum:]]{2,8}$' then
    raise exception 'Las siglas deben tener entre 2 y 8 letras o números, sin espacios.';
  end if;

  if not (v_color = any (v_colores)) then
    raise exception 'Elige el color del partido de la paleta.';
  end if;

  if p_logo is null or jsonb_typeof(p_logo) <> 'object'
     or not (v_forma = any (v_formas))
     or not (v_simbolo = any (v_simbolos))
     or not (v_secundario = any (array_append(v_colores, '#FFFFFF')))
     or jsonb_typeof(p_logo -> 'siglas') <> 'boolean' then
    raise exception 'El logo no es válido. Elige forma, símbolo y colores de las listas.';
  end if;
  v_con_siglas := (p_logo ->> 'siglas')::boolean;

  if v_secundario = v_color then
    raise exception 'El símbolo del logo tiene que ser de un color distinto al del fondo.';
  end if;
  if v_simbolo = 'ninguno' and not v_con_siglas then
    raise exception 'El logo necesita un símbolo, las siglas o las dos cosas.';
  end if;

  select ci.* into v_ciudad
    from public.ciudades ci
    join public.circunscripciones cc on cc.id = ci.circunscripcion_id
   where ci.codigo = p_sede and cc.pais_id = v_personaje.pais_id;
  if not found then
    raise exception 'Elige la ciudad donde estará la sede del partido.';
  end if;

  if p_abierto is null then
    raise exception 'Elige si el partido es abierto o una organización privada.';
  end if;

  select * into v_ejes from public.calcular_programa(p_propuestas);

  begin
    insert into public.partidos
      (pais_id, nombre, siglas, color, logo, sede_ciudad_id, abierto,
       eje_economico, eje_politico, eje_social, fundador_id, lider_id)
    values
      (v_personaje.pais_id, v_nombre, v_siglas, v_color,
       jsonb_build_object('forma', v_forma, 'simbolo', v_simbolo, 'secundario', v_secundario, 'siglas', v_con_siglas),
       v_ciudad.id, p_abierto,
       v_ejes.eje_economico, v_ejes.eje_politico, v_ejes.eje_social, v_personaje.id, v_personaje.id)
    returning * into v_partido;
  exception when unique_violation then
    if exists (select 1 from public.partidos
                where pais_id = v_personaje.pais_id and upper(siglas) = v_siglas) then
      raise exception 'Ya hay un partido con las siglas %. Elige otras.', v_siglas;
    end if;
    raise exception 'Ya hay un partido que se llama «%». Elige otro nombre.', v_nombre;
  end;

  insert into public.programa_partido (partido_id, tema_id, propuesta_id)
  select v_partido.id, p.tema_id, p.id
    from public.propuestas_programa p
   where p.id = any (p_propuestas);

  update public.personajes
     set partido_id = v_partido.id, afiliado_en = now()
   where id = v_personaje.id;

  return v_partido;
end;
$$;
