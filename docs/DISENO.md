# POLSIM: documento de diseño

> Estado: **borrador v0.2**.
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

- **Astoria** es una **república presidencialista**.
- **Historia:** Astoria acaba de salir de una **dictadura militar**. El dictador murió y el régimen
  se desmontó **de forma pacífica**.
- **Punto de partida:** las primeras elecciones de la historia democrática del país son a
  **Cortes Constituyentes**, la asamblea que redactará la Constitución.

❓ **Dudas sobre la transición:**
1. ¿La Constitución la **escriben los jugadores** en las Cortes Constituyentes (votando artículos
   como el sistema electoral, el número de escaños, la duración del mandato presidencial o los
   derechos), o ya viene escrita y las Cortes solo la ratifican? Propuesta 🟡: que la escriban los
   jugadores, aunque el carácter de república presidencialista ya esté fijado. Sería la primera
   gran partida colectiva del juego.
2. ¿Quién gobierna mientras se redacta la Constitución? Propuesta 🟡: un **gobierno provisional
   técnico** controlado por el sistema, que solo gestiona el día a día hasta las primeras
   elecciones presidenciales.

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
| Fundador / líder de partido | Fundar un partido o ganar primarias | Fijar programa y posición en los 3 ejes, ordenar listas, negociar pactos |
| Alcalde | Elecciones municipales | Gestionar su ciudad |
| Diputado | Salir elegido en las listas | Votar y proponer leyes, control al gobierno |
| Presidente del Congreso | Votación de los diputados | Fijar el orden del día y moderar el pleno |
| Presidente de la República | **Elección directa** por los votantes (sistema presidencialista) | Nombrar ministros, dirigir el gobierno; 🟡 posible veto a leyes |
| Ministro | Nombramiento del presidente | Gestionar su ministerio |

- ✅ **Inactividad:** de momento **no se pierde el cargo** por no conectarse. ⏳ Se revisará.
- 🟡 Si un diputado no vota, se considera abstención (o la postura del partido, a decidir).

---

## 7. Elecciones ✅

- Votan **los jugadores** y **la población simulada (IA)**, con **el mismo nivel de prioridad**.
- 🟡 **Interpretación propuesta:** el resultado final es **50 % voto de los jugadores + 50 % voto
  de la población simulada**. ❓ Confirmar. (Consecuencia: con pocos jugadores, cada voto de un
  jugador pesa muchísimo; con miles, pesa como un ciudadano más dentro de su mitad.)
- La población simulada vota según su cercanía en los 3 ejes a cada partido o candidato, la
  popularidad, las campañas, los escándalos y la gestión.

❓ **Escaños con pocos jugadores:** como no hay partidos del sistema, puede que un partido gane más
escaños que afiliados tiene. Opciones:
  - a) El Congreso tiene un **tamaño que crece** con el número de jugadores activos.
  - b) Los escaños sobrantes los ocupan **diputados de relleno sin nombre** que votan lo que diga
    el partido (no son partidos, solo "asientos").
  - c) Los escaños sin persona quedan **vacíos**.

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
| **v0.1: Nace la democracia** | Cuentas, creación de personaje (nombre y posición en los 3 ejes), Astoria con indicadores, fundar partidos y afiliarse, primeras elecciones a Cortes Constituyentes (jugadores + población IA), reparto de escaños. |
| **v0.2: La Constitución** | Cortes Constituyentes: redactar y votar la Constitución. Calendario semanal definitivo. |
| **v0.3: El Gobierno** | Elecciones presidenciales, presidente, ministros, leyes del catálogo, cierre del año con indicadores. |
| **v0.4: Calle y cloacas** | Campaña, protestas, política sucia, escándalos, red social. |
| **v0.5: Municipios y eventos en directo** | Ciudades, alcaldes, debates, noche electoral en directo. |
| **v1.0: Geopolítica** | Varios países y relaciones internacionales. |

---

## 14. Preguntas abiertas

1. ❓ ¿Los jugadores **redactan la Constitución** o ya viene escrita? (§2)
2. ❓ ¿Quién gobierna durante la **transición**? (§2)
3. ❓ ¿"Mismo nivel de prioridad" en las elecciones significa **50 % / 50 %**? (§7)
4. ❓ ¿Qué hacemos con los **escaños sin jugador**? (§7)
5. ⏳ **Calendario semanal.**
6. ⏳ **Inactividad.**
