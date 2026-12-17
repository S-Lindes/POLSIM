# POLSIM: documento de diseño

> Estado: **borrador v0.9**.
> ✅ = decidido · 🟡 = propuesta pendiente de confirmar · ❓ = pregunta abierta · ⏳ = se decidirá más adelante

---

## 1. Concepto ✅

POLSIM es un **simulador político multijugador y persistente**. Cada jugador es **una persona**
dentro de un país ficticio: puede ser ciudadano de a pie, afiliado a un partido, alcalde,
diputado, líder de partido, ministro, presidente del Congreso o presidente de la República.

- **No se gana.** Cada jugador se pone sus propios objetivos: llegar a presidente, ser una cara
  visible, mover hilos desde la sombra o pasar desapercibido.
- **La política es real, el país es ficticio.** Hay leyes con efectos, campañas, pactos,
  traiciones y política sucia, pero sin partidos ni personajes reales.
- **Todo lo crean los jugadores**, incluidos los primeros partidos. No hay partidos controlados
  por el sistema.
- **Un único mundo** compartido y permanente. Empieza con un país; a medida que lleguen jugadores
  se crean países nuevos, conectados entre sí (capa geopolítica).

---

## 2. Astoria y su historia ✅

- **Astoria** es una **república presidencialista**: el **presidente de la República y el
  presidente del Gobierno son la misma persona** (jefe de Estado y de Gobierno a la vez).
- El presidente **no se elige en las urnas**: lo elige el Congreso mediante **investidura**.
- **Historia:** Astoria acaba de salir de una **dictadura militar**. El dictador murió y el régimen
  se desmontó **de forma pacífica**.
- **Punto de partida:** las primeras elecciones de la historia democrática del país son a
  **Cortes Constituyentes**, la asamblea que redactará la Constitución.

### 2.1 La transición ✅
- **Hasta las primeras elecciones**, el país lo mantiene en marcha el **antiguo Directorio**
  del régimen, controlado por la IA.
- El Directorio **solo hace funcionar el país** (que los indicadores sigan su curso, pagar
  sueldos, convocar las elecciones). **No toma ninguna decisión política**: no aprueba leyes, no
  cambia impuestos y no interviene en la campaña.
- 🟡 Tras las elecciones constituyentes, las Cortes **invisten al primer presidente** y el
  Directorio se disuelve.

### 2.2 La Constitución ✅
- La **redactan los jugadores** en las Cortes Constituyentes.
- Nosotros (los diseñadores) preparamos una serie de **puntos constitucionales**, cada uno con
  varias opciones (p. ej. sistema electoral, duración de la legislatura, derechos, organización
  territorial…). Las Cortes los **votan uno a uno** y la Constitución se va formando poco a poco.
- ⏳ La lista de puntos y sus opciones se definirá más adelante.
- ✅ La **ley electoral** (Sainte-Laguë, §7.1) **no** es uno de los puntos: no se puede cambiar.
- 🟡 Las decisiones constitucionales cambian de verdad las reglas del juego a partir de ese momento.

---

## 3. El tiempo

| Tiempo real | Tiempo en el juego |
|---|---|
| 1 día | 1 turno |
| 1 semana | 1 año |
| 4 semanas | 1 legislatura (4 años) |

- ✅ El día cambia a las **00:00, hora de Madrid** (`Europe/Madrid`, con horario de verano).
- ✅ Cada día tiene una **tarea o actividad principal**. Durante ese día los jugadores realizan
  las acciones de esa fase cuando quieran.
- ✅ Al terminar el día, el servidor **resuelve el turno**: cuenta votos, aplica efectos y publica
  los resultados.
- 🟡 Hay acciones "de fondo" disponibles todos los días: mensajes, red social, prensa, negociar.

### 3.1 Calendario semanal ⏳
La propuesta inicial (lunes pleno, martes campaña…) **no vale**. Se definirá más adelante.

### 3.2 Entrada al juego ✅
Lo que ve un jugador nuevo, en este orden:

1. **Iniciar sesión o crear cuenta.**
2. **Elegir país.** De momento solo existe **Astoria**, pero la pantalla ya está pensada para
   varios países.
3. **Creación de personaje (básica):**
   - Nombre y apellidos.
   - Edad: **de 18 a 80 años**. Es solo ambientación, sin efectos en el juego.
   - Ocupación: elegida de una **lista cerrada** (ver §3.5). Determina la **influencia y el
     patrimonio iniciales**.
4. **Test ideológico:** se abre nada más crear el personaje. Sitúa al jugador en los **3 ejes**.
   La ideología del jugador es **suya y separada de la de su partido**. ⏳ Las preguntas del test
   se crearán más adelante.
5. **Periódico de bienvenida:** una portada que habla de **las primeras elecciones libres** de
   Astoria. Ahí empieza el juego.
6. A partir de aquí el jugador decide: **unirse a un partido, fundar uno o quedarse como
   ciudadano**. Lo que se puede hacer dentro de un partido se definirá más adelante ⏳.

- ✅ **Un solo personaje por jugador.**

**Jugadores que llegan más tarde:** siguen los mismos pasos. El periódico de bienvenida mostrará
la portada del día en lugar de la de las primeras elecciones.

### 3.3 La primera semana: el año de la transición ✅
- Entre la apertura del juego y las **elecciones constituyentes** pasa **una semana real**
  (un año de juego), con Astoria gobernada por el Directorio.
- ✅ Esa semana sigue el esquema de **semana electoral** (§3.4).
- ✅ En un partido recién fundado, **el fundador es el líder** hasta las primeras primarias.
- ✅ **Requisitos para presentarse a unas elecciones:**
  - Al menos **5 afiliados**.
  - **Avales de ciudadanos IA** en cada circunscripción donde se presente (ver §7.3).

### 3.4 La semana electoral ✅
Todas las elecciones generales, empezando por las constituyentes, siguen este esquema:

| Día | Qué pasa |
|---|---|
| Lunes–Viernes | **Precampaña** y **recogida de avales** (5 días de plazo). |
| Jueves | **Primarias**: los afiliados eligen a su líder. |
| Viernes | El líder elabora la lista y el partido se **inscribe en la Junta Electoral** con sus avales. Cierre a las 23:59. |
| Sábado | **Campaña electoral.** |
| Domingo | **Campaña** y **jornada de reflexión**, y **elecciones**. ❓ Ver duda abajo. |

- ✅ **Escrutinio:** empieza el domingo a las **21:00 (hora de Madrid)** y dura **1 hora**. Los
  resultados van apareciendo poco a poco hasta completarse a las 22:00 (noche electoral en
  directo).
- 🟡 Las urnas (votación de los jugadores) cierran a las 21:00, cuando empieza el escrutinio.

❓ **Duda sobre el domingo:** el domingo es a la vez día de campaña, de reflexión y de votación.
Propuesta de horario:
  - 00:00–?? campaña;
  - ??–21:00 jornada de reflexión y votación (sin campaña);
  - 21:00–22:00 escrutinio.
  ¿O la campaña es solo el sábado y el domingo entero es reflexión y votación?

### 3.5 Ocupaciones ✅ (provisional)
Lista cerrada. Cada ocupación da un nivel inicial de **influencia** y **patrimonio**. Los niveles
se convertirán en cifras concretas cuando se diseñe la economía personal.

| Ocupación | Influencia | Patrimonio | Idea |
|---|---|---|---|
| Abogado/a | Media | Media-alta | Conoce las leyes y a los jueces |
| Médico/a | Media | Media | Respetado/a por todos |
| Profesor/a | Media | Baja | Buena llegada a la gente |
| Catedrático/a universitario/a | Alta | Media | Prestigio intelectual |
| Periodista | Alta | Baja | Contactos en la prensa |
| Sindicalista | Alta | Baja | Moviliza trabajadores |
| Obrero/a industrial | Baja | Muy baja | La voz de la fábrica |
| Agricultor/a | Baja | Baja | El mundo rural |
| Comerciante | Baja | Media | El pequeño negocio |
| Empresario/a | Media | Alta | Dinero y contactos económicos |
| Terrateniente | Media | Muy alta | Herencia del antiguo régimen |
| Funcionario/a | Media | Media | Conoce la administración por dentro |
| Militar retirado/a | Media | Media | Contactos en el antiguo Directorio |
| Religioso/a | Alta | Muy baja | Influencia moral en la comunidad |
| Estudiante | Baja | Muy baja | Energía y redes juveniles |
| Exiliado/a retornado/a | Alta | Baja | Vuelve tras la dictadura con fama de opositor |
| Artista / escritor/a | Media | Baja | Figura cultural |
| Desempleado/a | Muy baja | Muy baja | Empieza desde cero |

---

## 4. Ideología: tres ejes ✅

No se usa el espectro clásico de dos ejes. Hay **tres ejes independientes**, cada uno una escala
horizontal:

| Eje | Un extremo | Otro extremo |
|---|---|---|
| **Económico** | Más intervención del Estado | Menos intervención del Estado |
| **Político** | Más autoritario | Más libertario |
| **Social** | Más progresista | Más conservador |

- Cada **partido** se posiciona en los tres ejes **según su programa**.
- 🟡 Escala de **−100 a +100** en cada eje (con un 0 de centro). Signo negativo = columna
  "Un extremo" de la tabla; positivo = columna "Otro extremo".
- 🟡 Cada **medida legislativa** del catálogo tendrá también una posición en los tres ejes. Así se
  puede calcular cuánto se aleja un partido de su programa con lo que vota de verdad (coherencia).
- ✅ Cada **jugador** tiene su propia posición en los tres ejes (test ideológico, §3.2),
  separada de la de su partido.
- 🟡 Cada **grupo de la población simulada** también tiene una posición en los tres ejes, que
  sirve para calcular a quién vota.

---

## 5. Recursos personales ✅

Cada jugador tiene dos recursos (de momento):

| Recurso | Qué representa | Propuesta de uso 🟡 |
|---|---|---|
| **Influencia** | Capital político: contactos, reconocimiento, poder de convocatoria | Se gana con cargos, apariciones públicas y apoyos. Se gasta en acciones políticas: proponer leyes, presionar, negociar, campañas. |
| **Patrimonio** | Dinero personal | Se gana con el sueldo de los cargos y la actividad privada. Se gasta en donaciones al partido, financiar campañas o comprar voluntades (política sucia). |

---

## 6. Roles y cómo se consiguen

Todo jugador empieza como **ciudadano**. Los cargos se ganan jugando.

| Rol | Cómo se consigue | Qué puede hacer |
|---|---|---|
| Ciudadano | Por defecto | Votar en elecciones, protestar, opinar, afiliarse |
| Afiliado | Unirse a un partido | Votar en primarias, entrar en listas, hacer campaña |
| Fundador / líder de partido | Fundar un partido; el líder se elige en **primarias** antes de cada elección general | Fijar programa y posición en los 3 ejes, **elaborar la lista electoral**, negociar pactos |
| Alcalde | Elecciones municipales | Gestionar su ciudad |
| Diputado | Salir elegido en las listas | Votar y proponer leyes, control al gobierno |
| Presidente del Congreso | Votación de los diputados | Fijar el orden del día y moderar el pleno |
| Presidente de la República (y del Gobierno) | **Investidura** en el Congreso | Jefe de Estado y de Gobierno: nombrar ministros, dirigir el gobierno |
| Ministro | Nombramiento del presidente | Gestionar su ministerio |

- ✅ **Listas electorales:** las elabora el **líder del partido**. Una vez cerradas, no se pueden
  cambiar hasta la siguiente legislatura.
- ✅ **Quien llega con la legislatura empezada** puede afiliarse o fundar un partido, pero **no
  puede entrar en el Congreso** hasta las siguientes elecciones.
- ✅ Si un diputado jugador **deja el escaño** por cualquier motivo, el escaño pasa al
  **siguiente de la lista**. 🟡 Si en la lista no queda nadie, lo ocupa un diputado IA.
- ✅ **Inactividad:** de momento **no se pierde el cargo** por no conectarse. ⏳ Se revisará.
- 🟡 Si un diputado no vota, se considera abstención (o la postura del partido, a decidir).

---

## 7. Elecciones ✅

- Votan **los jugadores** y **los ciudadanos IA** (población simulada).
- **El voto de un jugador vale exactamente lo mismo que el de un ciudadano IA.** Todos los votos
  se suman en una sola urna.
- Los ciudadanos IA votan según su cercanía en los 3 ejes a cada partido, la popularidad, las
  campañas, los escándalos y la gestión. Por eso **la forma principal de ganar elecciones es
  convencer a la población IA**, no solo a los demás jugadores.
- ✅ **Población de Astoria: 1 219 478 habitantes.**
- ✅ **Censo electoral:** votan los mayores de 18 años, que son el **85 %** de la población
  (≈ **1 036 556 electores**).
- 🟡 Los electores IA se simulan **por grupos sociales** (cuántas personas hay en cada grupo y cómo
  votan), no persona a persona.
- ✅ Hay **varias circunscripciones**. Cada partido decide **en cuáles se presenta**.
- ⏳ El número de circunscripciones, su población y sus escaños se definirán más adelante.

### 7.1 Ley electoral ✅
- **Fija para siempre:** la Constitución **no puede cambiarla**.
- Reparto de escaños con el **método Sainte-Laguë**, el más proporcional, para que el menor número
  posible de jugadores y partidos se quede fuera del Congreso (en pos de la diversión).
- 🟡 **Sin umbral mínimo** de votos.
- Nota: cuantos menos escaños reparta una circunscripción, más porcentaje de voto hace falta en
  ella para entrar. Habrá que tenerlo en cuenta al diseñar el reparto territorial.

### 7.2 Congreso ✅
- **52 escaños**, siempre. Mayoría absoluta: **27**.
- Si un partido obtiene más escaños que candidatos tiene en su lista, los escaños sobrantes los
  ocupan **diputados IA**, que **votan automáticamente lo que diga el líder del partido**.

### 7.3 Avales ✅
- Para presentarse en una circunscripción, un partido necesita avales de **al menos el 1 % de los
  electores de esa circunscripción**.
- Si quiere presentarse en **todas**, tiene que recoger avales en **todas**. En total, el 1 % del
  censo nacional son unos **10 366 avales**.
- Los avales **no se piden directamente**: salen de dos cosas:
  1. **La popularidad** del partido en esa circunscripción.
  2. **La capacidad logística**: el dinero que el partido gasta en desplegar gente que recoja
     firmas.
- Por eso habrá partidos que solo puedan recoger firmas en una circunscripción, y otros que lo
  intenten en todas pero solo consigan presentarse en la mitad.
- ✅ **Plazo:** de lunes a viernes de la semana electoral (5 días); el viernes se presentan en la
  Junta Electoral (§3.4).

### 7.4 Dinero y campaña de los partidos ✅
Cada partido tiene un **fondo del partido**, separado del patrimonio de sus miembros.

**De dónde sale el dinero:**
- **Aportaciones de los jugadores** desde su propio patrimonio.
- **Financiación que busca el líder:** particulares, empresas, lobbies, subvenciones, créditos…
- ✅ Cada fuente tiene su **precio**:
  - Los **créditos** se devuelven con intereses.
  - Las **empresas y lobbies** esperan favores a cambio (enlace con la política sucia, §9).
  - Las **subvenciones públicas** se reparten **según los escaños**. Los partidos
    **extraparlamentarios no reciben nada**. Por tanto, antes de las elecciones constituyentes
    no hay subvenciones para nadie.

**En qué se gasta:**
- **Recoger avales:** desplegar gente que recoja firmas.
- **Actos de campaña**, que suben la **popularidad** del partido: repartir panfletos, crear y pegar
  carteles, montar un stand, mítines y otros actos.
- ⏳ Catálogo completo de actos de campaña, con su coste y su efecto.

**Popularidad ✅:**
- Se mide **por circunscripción** (hacer campaña en un sitio no te hace popular en otro).
- Sube con los actos de campaña.
- **Baja** con el paso del tiempo (si no se trabaja), con los **escándalos** y con las **malas
  gestiones**.

### 7.5 Cómo vota un ciudadano IA ✅
El voto de los ciudadanos IA depende de:
1. **Cercanía ideológica** en los 3 ejes.
2. **Popularidad** del partido en su circunscripción.
3. **Voto útil:** si hay dos partidos parecidos, el ciudadano IA suele inclinarse por el que tiene
   **más posibilidades** de conseguir escaño.

### 7.6 Circunscripciones 🟡 (propuesta)
Astoria se divide en **7 circunscripciones**. Los 52 escaños se reparten según la población
(método del resto mayor). Los electores son el 85 % de la población y los avales, el 1 % de
los electores.

| Circunscripción | Población | Electores | Escaños | Avales necesarios | % aprox. para 1 escaño |
|---|---:|---:|---:|---:|---:|
| **Aurelia** (capital) | 318 642 | 270 846 | 14 | 2 709 | ~3,6 % |
| **Ferrania** | 221 305 | 188 109 | 9 | 1 882 | ~5,6 % |
| **Puerto Salvia** | 176 918 | 150 380 | 7 | 1 504 | ~7,1 % |
| **Campos de Oria** | 162 447 | 138 080 | 7 | 1 381 | ~7,1 % |
| **Lirena** | 131 276 | 111 585 | 6 | 1 116 | ~8,3 % |
| **Montealto** | 118 530 | 100 751 | 5 | 1 008 | ~10 % |
| **Las Marcas** | 90 360 | 76 806 | 4 | 769 | ~12,5 % |
| **Total** | **1 219 478** | **1 036 557** | **52** | **10 369** | |

**Perfil de cada circunscripción** (media de su población en los 3 ejes; dentro de cada una
habrá grupos sociales muy distintos):

| Circunscripción | Carácter | Económico | Político | Social |
|---|---|---:|---:|---:|
| **Aurelia** | Capital: administración, servicios, clases medias urbanas | −5 | +25 | −25 |
| **Ferrania** | Norte minero e industrial, siderurgia, sindicatos fuertes | −45 | +5 | −10 |
| **Puerto Salvia** | Gran puerto comercial, comerciantes, navieras, apertura al exterior | +40 | +30 | −5 |
| **Campos de Oria** | Llanura agrícola, pueblos, tradición religiosa, vive de ayudas | −20 | −10 | +35 |
| **Lirena** | Ciudad universitaria y costa turística, población joven | −10 | +45 | −45 |
| **Montealto** | Montaña, cuarteles, antiguo bastión del régimen militar | +10 | −40 | +45 |
| **Las Marcas** | Frontera, identidad regional propia, lengua minoritaria | −5 | +10 | +10 |

- Convención de signos: Económico −100 = más intervención del Estado / +100 = menos;
  Político −100 = más autoritario / +100 = más libertario; Social −100 = más progresista /
  +100 = más conservador.
- **Las Marcas** da pie a un futuro debate territorial en la Constitución (autonomía,
  lengua…).
- ⚠️ **Efecto sobre la proporcionalidad:** en las circunscripciones pequeñas hace falta mucho más
  voto para conseguir escaño (hasta ~12,5 % en Las Marcas). Va un poco en contra del objetivo de
  que nadie se quede fuera. Alternativas:
  - a) **Menos circunscripciones** y más grandes (p. ej. 4 o 5).
  - b) Un sistema **mixto**: parte de los escaños por circunscripción y unos cuantos **escaños
    nacionales de compensación** repartidos con todo el voto del país.
  - c) Dejarlo así: obliga a los partidos pequeños a concentrarse donde son fuertes.

---

## 8. El país simulado

### 8.1 Indicadores 🟡
- **Economía:** crecimiento (PIB), paro, inflación, deuda, déficit.
- **Social:** sanidad, educación, vivienda, desigualdad.
- **Seguridad** y **medio ambiente**.
- **Instituciones:** calidad democrática, corrupción percibida.
- **Aprobación del gobierno.**

### 8.2 La población simulada 🟡
Grupos sociales (jóvenes, jubilados, trabajadores, autónomos, empresarios, funcionarios, mundo
rural…), cada uno con posición en los 3 ejes, preocupaciones y nivel de satisfacción. Las leyes les
afectan de forma distinta y eso cambia su voto.

### 8.3 Leyes 🟡
- Una ley = **título + exposición de motivos (texto libre) + un paquete de medidas** de un catálogo.
- Cada medida tiene efectos concretos sobre indicadores y grupos sociales (a veces con retraso) y
  una posición en los 3 ejes.
- El catálogo crece con el tiempo.

---

## 9. Política sucia 🟡

Acciones con **riesgo de ser descubierto**: investigar rivales, filtrar a la prensa, sobornar,
financiación ilegal, bulos.

Regla clave: **solo se pueden destapar trapos sucios que existan.** Los secretos nacen de las
acciones sucias que ha hecho el propio jugador.

---

## 10. Comunicación 🟡

Red social pública del juego, prensa (artículos), mensajes privados y chat de partido.
**Moderación** desde el principio (reportes y panel de administración).

---

## 11. Eventos 🟡

- **Programados en directo:** noche electoral, debates, votaciones clave.
- **Aleatorios del sistema:** crisis económica, catástrofes…
- **Del administrador:** el director de juego puede lanzar eventos a mano.

---

## 12. Geopolítica (fase posterior) ✅ / 🟡

- ✅ Se crean países nuevos a medida que se unen jugadores, conectados entre sí.
- 🟡 Tratados, aranceles, alianzas, sanciones, crisis diplomáticas.
- ✅ La base de datos se diseña **para varios países desde el primer día**.

---

## 13. Plan por fases 🟡

| Versión | Contenido |
|---|---|
| **v0.1: Nace la democracia** | Cuentas, creación de personaje (nombre y posición en los 3 ejes), Astoria con indicadores mantenida por el Directorio, fundar partidos y afiliarse, listas electorales, primeras elecciones a Cortes Constituyentes (jugadores + ciudadanos IA), reparto de los 52 escaños con diputados IA de relleno. |
| **v0.2: La Constitución** | Investidura del primer presidente. Cortes Constituyentes: votar los puntos constitucionales. Calendario semanal definitivo. |
| **v0.3: El Gobierno** | Presidente y ministros, leyes del catálogo, cierre del año con indicadores, primeras elecciones generales. |
| **v0.4: Calle y cloacas** | Campaña, protestas, política sucia, escándalos, red social. |
| **v0.5: Municipios y eventos en directo** | Ciudades, alcaldes, debates, noche electoral en directo. |
| **v1.0: Geopolítica** | Varios países y relaciones internacionales. |

---

## 14. Preguntas abiertas

1. 🟡 **Sin umbral** mínimo de votos. (§7.1)
2. ❓ **Domingo** electoral: horario de campaña, reflexión y votación. (§3.4)
3. ⏳ **Test ideológico** del personaje. (§3.2)
4. 🟡 **Circunscripciones:** revisar la propuesta de 7 y su efecto en la proporcionalidad. (§7.6)
5. ⏳ **Puntos constitucionales** y sus opciones. (§2.2)
6. ⏳ **Calendario semanal.**
7. ⏳ **Inactividad.**
8. ⏳ **Qué se hace dentro de un partido.**
9. ⏳ **Catálogo de actos de campaña** con coste y efecto. (§7.4)
