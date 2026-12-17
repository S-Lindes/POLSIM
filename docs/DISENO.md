# POLSIM: documento de diseño

> Estado: **borrador v0.5**.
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
   - Edad.
   - Ocupación.
4. **Periódico de bienvenida:** una portada que habla de **las primeras elecciones libres** de
   Astoria. Ahí empieza el juego.
5. A partir de aquí el jugador decide: **unirse a un partido, fundar uno o quedarse como
   ciudadano**. Lo que se puede hacer dentro de un partido se definirá más adelante ⏳.

❓ **Dudas sobre el personaje:**
- ¿El jugador tiene **ideología propia** en los 3 ejes (p. ej. respondiendo unas preguntas al
  crear el personaje), o solo la tienen los partidos?
- **Edad:** 🟡 entre 18 y 80 años (para poder votar). ¿Tiene efectos en el juego?
- **Ocupación:** ¿texto libre o una lista cerrada (abogado, profesor, empresario, obrero,
  militar retirado…)? 🟡 Propuesta: lista cerrada, y que la ocupación decida el **patrimonio e
  influencia iniciales** (un empresario empieza con más patrimonio; un sindicalista, con más
  influencia).
- ¿Un mismo jugador puede tener **un solo personaje** por país? 🟡 Propuesta: sí, uno.

**Jugadores que llegan más tarde:** siguen los mismos pasos. El periódico de bienvenida mostrará
la portada del día en lugar de la de las primeras elecciones.

### 3.3 La primera semana: el año de la transición ✅
- Entre la apertura del juego y las **elecciones constituyentes** pasa **una semana real**
  (un año de juego), con Astoria gobernada por el Directorio.
- 🟡 Propuesta de calendario de esa semana (pendiente del calendario general):

| Día | Qué pasa |
|---|---|
| Lunes–Miércoles | Registro de jugadores, creación de personajes, fundación de partidos y afiliaciones. Campaña libre. |
| Jueves | **Primarias** en los partidos con más de un afiliado (los afiliados votan a su líder). |
| Viernes | El líder elabora la lista. **Cierre de listas a las 23:59.** |
| Sábado | Último día de campaña. |
| Domingo | **Jornada electoral**: votan jugadores y ciudadanos IA. Resultados a las 00:00 del lunes. |

- ❓ En un partido recién fundado, ¿el **fundador es líder provisional** hasta las primarias?
- ❓ ¿Hace falta un **mínimo de afiliados** para presentarse a las elecciones?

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
- 🟡 Escala de **−100 a +100** en cada eje (con un 0 de centro).
- 🟡 Cada **medida legislativa** del catálogo tendrá también una posición en los tres ejes. Así se
  puede calcular cuánto se aleja un partido de su programa con lo que vota de verdad (coherencia).
- 🟡 Cada **jugador** y cada **grupo de la población simulada** también tienen una posición en los
  tres ejes, que sirve para calcular a quién votan.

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
- ❓ Si un diputado jugador **deja el escaño** (dimite, es expulsado…), ¿quién lo sustituye? 🟡
  Propuesta: el siguiente jugador de la lista que no salió elegido; si no queda nadie, un
  diputado IA.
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
- 🟡 **Censo electoral:** solo votan los mayores de edad; propuesta de en torno al **78 %** de la
  población (≈ 950 000 electores IA). Se simulan **por grupos sociales** (cuántas personas hay en
  cada grupo y cómo votan), no persona a persona.
- ⏳ **Circunscripciones:** el reparto territorial se definirá más adelante. Hasta entonces,
  circunscripción única nacional.

### 7.1 Ley electoral ✅
- **Fija para siempre:** la Constitución **no puede cambiarla**.
- Reparto de escaños con el **método Sainte-Laguë**, el más proporcional, para que el menor número
  posible de jugadores y partidos se quede fuera del Congreso (en pos de la diversión).
- 🟡 **Sin umbral mínimo** de votos. Con 52 escaños en circunscripción única, basta con alrededor
  del **1 % del voto** para conseguir un escaño.
- Nota: cuando haya varias circunscripciones, cada una tendrá menos escaños y hará falta más
  porcentaje de voto en ella para entrar. Habrá que tenerlo en cuenta al diseñar el reparto
  territorial.

### 7.2 Congreso ✅
- **52 escaños**, siempre. Mayoría absoluta: **27**.
- Si un partido obtiene más escaños que candidatos tiene en su lista, los escaños sobrantes los
  ocupan **diputados IA**, que **votan automáticamente lo que diga el líder del partido**.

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

1. 🟡 **Censo electoral** ≈ 78 % de la población; **sin umbral** mínimo. (§7, §7.1)
2. ❓ **Personaje:** ¿ideología propia?, ¿la edad tiene efectos?, ¿ocupación libre o de lista?, ¿un personaje por jugador? (§3.2)
3. ❓ **Primera semana:** calendario propuesto, líder provisional, mínimo de afiliados. (§3.3)
4. ❓ **Sustitución** de diputados que dejan el escaño. (§6)
5. ⏳ **Circunscripciones** y reparto territorial. (§7)
6. ⏳ **Puntos constitucionales** y sus opciones. (§2.2)
7. ⏳ **Calendario semanal.**
8. ⏳ **Inactividad.**
9. ⏳ **Qué se hace dentro de un partido.**
