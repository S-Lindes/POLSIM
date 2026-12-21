# POLSIM: documento de diseño

> Estado: **borrador v0.12**.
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
- **Banderas:** hasta que las Cortes Constituyentes decidan la nueva bandera siguen las del
  régimen (`web/public/banderas/`): la **tricolor del régimen** (negro, blanco y rojo con el
  escudo) y la **del águila**, del Directorio Militar y partido único. El laurel con la estrella es
  solo el logo del juego, no un símbolo de Astoria.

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

- ✅ **Reloj del juego:** el servidor guarda en qué día estamos. El **día 1 es el lunes del
  año I**; cada 7 días empieza un año nuevo. La fecha («Lunes · Año I») se ve en la cabecera y
  cambia en directo para todos.
- ✅ **Administradores:** pueden **pasar al día siguiente cuando quieran**, aunque el día no haya
  terminado (sección «Administración», solo visible para ellos; el servidor lo comprueba). El
  primer administrador es la cuenta **#0**. Queda un historial de cada cambio de día y de quién
  lo forzó.
- ✅ **Reiniciar la partida** (administradores, para pruebas): deja el juego como al principio y
  solo conserva cuentas y personajes. Borra todos los partidos (y sus afiliados, programas, chat,
  aportaciones, stands, avales y popularidad), vacía el Congreso, borra votaciones y logros,
  devuelve a cada personaje la influencia y el patrimonio de su ocupación y pone el reloj en el
  día 1.

### 3.1 Calendario ✅ / ⏳
- ✅ El día cambia **solo, cada noche a las 00:00** (hora de Madrid). Los administradores pueden
  además pasarlo a mano para hacer pruebas.
- ✅ Cada semana (= un año) es de un **tipo**, y cada tipo tiene sus actividades día a día,
  algunas con hora o con eventos a hora fija.
- ✅ Sección **«Calendario»** en la barra lateral: qué toca hoy, cuánto falta para el cambio de
  día y la semana entera (se puede ir a semanas anteriores y siguientes).
- ✅ **Semana 1 (año I): elecciones constituyentes**, con el esquema de la semana electoral (§3.4).
- ⏳ **Semana 2 (año II):** se redacta la nueva Constitución a lo largo de la semana y se vuelve a
  votar el domingo. Se detallará más adelante.
- ⏳ El resto de semanas, más adelante.

### 3.2 Entrada al juego ✅
Lo que ve un jugador nuevo, en este orden:

0. **Menú de inicio:** *Entrar a POLSIM*, *Opciones* y *Sobre POLSIM* (⏳, qué es el juego).
   - ✅ **Opciones**, en cinco apartados:
     1. **Sonido:** música y efectos (activar/desactivar y volumen).
     2. **Gráficos:** animaciones (reducidas o completas) y tamaño del texto (pequeño, normal, grande).
     3. **Rendimiento:** sombras en los modelos 3D (sí/no) y borrar caché (borra lo que POLSIM
        guarda en el navegador y recarga el juego; no cierra la sesión).
     4. **Notificaciones:** avisos del chat del partido (sí/no).
     5. **Cuenta:** borrar personaje (pide confirmación; la cuenta se conserva), cerrar sesión y
        borrar cuenta (hay que escribir el nombre de usuario; borra también el perfil y el personaje).
     Los ajustes de sonido, gráficos, rendimiento y notificaciones se guardan en el navegador.
   Se ve siempre al abrir el juego y al cerrar sesión.
1. **Iniciar sesión o crear cuenta** (al pulsar *Entrar a POLSIM*, si no hay sesión).
2. **Editor de personaje:** un paso por pantalla, con **flechas ← →** para avanzar o volver
   (← en el primer paso vuelve al menú).
   1. **DNI:** se rellena escribiendo dentro del propio documento: apellidos, nombre,
      **género** (interruptor; la foto cambia entre una mujer y un hombre con traje) y **año de
      nacimiento** (la edad es el año actual menos ese año, de 18 a 80; la edad no sale en el DNI).
      Si con el año escrito tendría menos de 18 o más de 80 años, se avisa al momento y se pide
      otro año. Puede haber varios personajes con el mismo nombre y apellidos.
      **Flechas ↑ ↓** para cambiar de país (cambian el DNI); de momento solo existe **Astoria**.
   2. **Postales:** se elige la **ciudad** donde vive el personaje (ver §7.7). Cada ciudad está en
      una circunscripción, y ahí vota. ⏳ Podrá **mudarse** más adelante. Cada postal tiene su
      imagen (`web/public/postales/`) y muestra la descripción y la población **de la ciudad**.
   3. **Anuncios de trabajo:** una página de anuncios de *El Diario de Astoria*; en el anuncio principal
      «Se busca [desplegable]» se elige la **ocupación** (§3.5), que fija la influencia y el
      patrimonio iniciales. El desplegable se abre **en dos columnas**. **Si no se elige ningún
      puesto, el personaje queda desempleado.** La flecha → **firma** y crea el personaje.
3. **«Ya sabemos quién eres»:** el DNI terminado entra girando; a los **2 segundos** aparece
   «Ahora falta saber qué piensas» y el botón para continuar al test.
4. **Test ideológico:** se abre después del DNI. Sitúa al jugador en los **3 ejes**
   (ver §4.1). La ideología del jugador es **suya y separada de la de su partido**. Tiene aspecto
   de **examen de oposición**: cada pregunta es una hoja del cuadernillo, con casillas A–E que se
   marcan con una X; al responder, **la hoja se pasa**. Debajo, una hoja de respuestas con las 30
   casillas para saltar a cualquier pregunta; al final, una hoja de entrega y el acta de resultados.
5. **Periódico de bienvenida** (al terminar el test): una portada que habla de **las primeras
   elecciones libres** de Astoria. Ahí empieza el juego.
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
Todas las elecciones generales, empezando por las constituyentes, siguen este esquema (horas de
Madrid). Fundar un partido se puede **cualquier día**, pero un partido que no se inscribe el
viernes no concurre a las elecciones.

| Día | Qué pasa |
|---|---|
| Lunes | **Recogida de avales** y **precampaña**. |
| Martes | **Recogida de avales** y **precampaña**. |
| Miércoles | **Primarias** (los afiliados eligen a su líder), precampaña y recogida de avales. |
| Jueves | **Elaboración de listas**, precampaña y recogida de avales (último día de ambas). |
| Viernes | **Inscripción en la Junta Electoral Central** hasta las 23:59: cada partido elige en qué circunscripciones se presenta, si tiene los avales necesarios. Empieza la **campaña**. |
| Sábado | **Campaña** y, de **20:00 a 21:00**, **debate** entre los líderes de las **4 fuerzas con más apoyo en las encuestas**. |
| Domingo | **Votación** hasta las **20:00**, **escrutinio** en directo de **21:00 a 22:00** y **resultado** a las 22:00. |

- 🟡 La votación del domingo empieza a las 00:00 (el día entero hasta las 20:00).

**Primarias ✅** (tarjeta en «Mi partido»):
- **Lunes y martes**: cualquier afiliado se **presenta** como candidato (y puede retirarse).
- **Miércoles**: cada afiliado **vota** a un candidato de su partido. Secreto, una sola vez y sin
  cambiarlo. Se ve cuántos afiliados han votado, pero no cómo va.
- Al cambiar de día se cuentan: gana el **más votado**; si hay empate, quien tenga **más
  influencia** (y si sigue, quien lleve más tiempo afiliado). Con **un solo candidato**, gana sin
  más. **Sin candidatos**, sigue el líder que había. El resultado se anuncia en el **chat del
  partido** y la tarjeta muestra el recuento.
- Solo cuentan los candidatos y los votos de quien sigue en el partido.

**Listas ✅** (tarjeta en «Mi partido» y pantalla «Listas electorales»):
- **Jueves**: el **líder** coloca a los afiliados, **en orden**, en la lista de cada
  circunscripción. Caben como mucho **tantos como escaños** reparte. Cada afiliado va en **una sola
  lista**. Se guarda al momento; al acabar el jueves quedan cerradas.
- Todos los afiliados ven las listas y en qué puesto van.
- Si el partido gana más escaños que candidatos tiene en una lista, los ocupan **diputados IA**.

**Inscripción en la Junta Electoral Central ✅** (tarjeta en «Mi partido»):
- **Viernes, hasta las 23:59**: el **líder** marca en qué circunscripciones se presenta el
  partido y pulsa «Presentar la candidatura». Solo puede marcar las que tienen los **avales
  necesarios**, y el partido necesita al menos **5 afiliados**. Puede cambiarlo hasta las 23:59.
- No hace falta lista en una circunscripción: los escaños sin candidato son de diputados IA.
- **A medianoche** la Junta vuelve a comprobarlo (afiliados y avales) y **proclama** las
  candidaturas válidas. Se anuncia en el chat del partido («candidatura proclamada en…» o «no
  concurre»).
- Desde entonces **todos los jugadores** ven en «Inicio» la tarjeta **Candidaturas proclamadas**:
  por circunscripción, qué partidos se presentan y quién encabeza cada lista.

**Debate electoral en directo ✅** (tarjeta en «Inicio» y pantalla «Debate»):
- Se prepara al empezar el **sábado**: participan los **líderes** de los **4 partidos con más voto
  en la encuesta del sábado** (al menos 2; si no, ese sábado no hay debate).
- **4 bloques**: los 4 temas que más **preocupan a la ciudadanía** (§7.5). En cada bloque cada
  líder habla **3 minutos** (con 4 líderes, 12 minutos por bloque); el orden rota de un bloque a
  otro. Al final, el **minuto de oro**: 1 minuto cada uno, del que menos voto tiene al que más.
  Con 4 líderes, de 20:00 a 20:52.
- **Hablan con su micrófono** (la web pide permiso al navegador). El participante entra al plató
  desde media hora antes y enciende el micrófono; solo se emite en sus turnos. Los espectadores
  pulsan «Escuchar en directo» y oyen al que tiene el turno con 1–2 segundos de retraso. Se ve el
  reloj del turno, quién habla, quién está conectado y cuántos escuchan.
- Cada turno se **graba** y queda en la **escaleta** para escucharlo después.
- **Votación de 21:00 a 23:59**: cada jugador vota una vez quién ha ganado (no a sí mismo ni a
  quien no se presentó). **A medianoche**, en todas las circunscripciones:
  - el **ganador**, **+3** puntos de popularidad; el **segundo**, **+1**;
  - todos los que se **presentaron**, **+0,5** más;
  - quien debía ir y **no se presentó**, **−1**.
  Se anuncia en el chat de cada partido y el resultado se ve en «Inicio» el domingo.
- Un administrador puede **empezar un debate ahora mismo** (en «Administración»). Si no es el
  sábado electoral es **de prueba**: basta un participante y no cambia la popularidad.
- 🟡 Técnica: el audio va en trozos de 2 segundos por Supabase Realtime (canal privado: solo
  emiten los participantes). Cada cliente solo reproduce al que tiene el turno.

**Domingo: votación, escrutinio y resultado ✅** (tarjeta en «Inicio» y pantalla «Elecciones»):
- **Votación hasta las 20:00**: cada jugador vota **una vez** en **su circunscripción**, eligiendo
  una **papeleta** (siglas, nombre y la lista de candidatos) o **en blanco**. No se puede cambiar.
- **Voto secreto**: el servidor guarda por un lado quién ha votado y por otro las papeletas, sin
  votante ni hora, así que nadie puede saber a quién votó cada uno.
- **20:00, cierre de urnas**: los ciudadanos IA votan con el modelo de voto (§7.5, con poco azar)
  y se suman las papeletas de los jugadores (un voto cada una). Escaños por circunscripción con
  **Sainte-Laguë**.
- **21:00 a 22:00, escrutinio en directo** (se actualiza cada 10 s): cada circunscripción se
  cuenta a su ritmo y los primeros votos se desvían un poco del resultado final. Se ven el % escrutado,
  la participación, los votos y los **escaños provisionales** en un hemiciclo de 52, y el detalle
  de cada circunscripción.
- **22:00, resultado**: los escaños se ocupan por orden de lista (solo quien sigue en el partido);
  si faltan candidatos, **diputados IA**. En el Congreso cada partido ocupa un **sector**, de
  izquierda a derecha según su eje económico, con sus diputados jugadores en las filas de delante.
  Se anuncia en el chat de cada partido (escaños, votos, %, diputados electos). El resultado se ve
  el domingo y el lunes en «Inicio».
- Un administrador puede **cerrar las urnas ahora** (solo el domingo electoral): el escrutinio
  empieza en 30 segundos y dura 10 minutos. Al pasar de día, lo pendiente se cierra solo.

**Personas y partidos IA (para probar) ✅** (en «Administración»):
- **Personas IA**: personajes sin jugador detrás, con nombre, ocupación, ciudad e ideología al
  azar (cerca de la de su partido).
- **Partidos IA** (8 posibles: PSA, AL, UC, IR, PO, PAG, EDA y CD): un líder IA y de 6 a 9
  afiliados IA. Hacen solos la semana electoral, al terminar cada día:
  - de lunes a jueves recogen **avales** donde encajan mejor (afinidad ≥ 0,45) y siempre en
    Alcácer; en 4 días llegan a lo necesario;
  - en precampaña y campaña ganan **popularidad** (1 a 2,5 puntos al día donde se presentan,
    0,3 en el resto);
  - el jueves hacen sus **listas** (el líder encabeza la de Alcácer) y el viernes se
    **inscriben** donde tienen los avales;
  - en el **debate** sus líderes cuentan como presentes, pero no hablan.
- Los **afiliados IA** de cualquier partido (también del tuyo) **votan en las primarias** si hay
  candidatos, con preferencia por los de más influencia. Cuentan para el mínimo de 5 afiliados y
  pueden ir en las listas.
- Al afiliarse, cada persona IA **aporta a la hucha** del partido entre la **mitad y el 80 %** de
  su patrimonio (sale en «Últimas aportaciones»). Su **influencia** cuenta como la de cualquier
  afiliado para la popularidad diaria.
- En la lista de **afiliados** de «Mi partido» se ve la influencia de cada uno, la total (y cuánta
  popularidad suma cada noche) y una etiqueta **IA** en las personas IA.
- Botones: «Crear 3 partidos IA», «Añadir 5 afiliados IA a mi partido» y «Borrar todo lo IA».
  «Reiniciar la partida» también borra las personas IA.

### 3.5 Ocupaciones ✅ (de momento)
Lista cerrada. Cada ocupación da una **influencia** y un **patrimonio** iniciales (en coronas, §5).
El nombre se adapta al género del personaje.

| Ocupación | Influencia inicial | Coronas iniciales |
|---|---:|---:|
| Desempleado / Desempleada (si no eliges trabajo) | +0 | 600 |
| Abogado / Abogada | +10 | 6.600 |
| Juez / Jueza | +25 | 14.800 |
| Funcionario / Funcionaria | +5 | 3.100 |
| Militar retirado / retirada | +25 | 8.300 |
| Profesor / Profesora de universidad | +35 | 4.200 |
| Empresario / Empresaria | +10 | 25.000 |
| Banquero / Banquera | +5 | 52.600 |
| Consultor / Consultora | +0 | 18.500 |
| Director / Directora de ONG | +30 | 2.000 |
| CEO de una multinacional | +20 | 60.000 |
| Periodista | +30 | 2.500 |
| Influencer | +45 | 6.000 |
| Actor / Actriz | +50 | 14.000 |
| Líder sindical | +35 | 1.800 |
| Activista | +30 | 1.400 |
| Teólogo / Teóloga | +10 | 1.500 |
| Médico / Médica | +5 | 6.200 |
| Economista | +15 | 5.400 |
| Ingeniero / Ingeniera | +0 | 3.800 |
| Investigador / Investigadora | +15 | 2.600 |
| Maestro / Maestra de escuela | +20 | 2.000 |
| Agricultor / Agricultora | +0 | 1.700 |
| Pequeño / Pequeña comerciante | +5 | 1.800 |
| Albañil | +0 | 1.350 |
| Minero / Minera | +5 | 1.500 |
| Policía | +15 | 3.100 |
| Bombero / Bombera | +20 | 4.000 |
| Heredero / Heredera de una fortuna | +5 | 100.000 |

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
- ✅ Cada **jugador** tiene su propia posición en los tres ejes (test ideológico, §4.1),
  separada de la de su partido.
- 🟡 Cada **grupo de la población simulada** también tiene una posición en los tres ejes, que
  sirve para calcular a quién vota.

### 4.1 Test ideológico del jugador ✅
- **30 afirmaciones**, **10 por eje**, mostradas **mezcladas** (una por pantalla).
- Respuestas: *Muy de acuerdo · De acuerdo · Neutral · En desacuerdo · Muy en desacuerdo*.
- Puntos: una respuesta con **"muy"** suma **10** hacia el lado al que se inclina; sin "muy",
  **5**; **neutral**, 0. Con 10 preguntas por eje, cada eje queda entre **−100 y +100**.
- Se muestra con el nombre del lado y la intensidad, por ejemplo **"Autoritario · 45"**
  (0 = **Centro**). Nombres de los lados:
  - Económico: **Intervencionista** (−) ↔ **Liberal** (+).
  - Político: **Autoritario/a** (−) ↔ **Libertario/a** (+).
  - Social: **Progresista** (−) ↔ **Conservador/a** (+).
- El jugador **ve su resultado**; **los demás no**.
- El test se puede **repetir siempre que se quiera** (desde el panel). Cada vez sustituye al
  anterior.
- El cálculo lo hace el servidor; el navegador solo envía las respuestas.

Afirmaciones (entre paréntesis, hacia dónde empuja estar **de acuerdo**):

**Económico**
1. El Estado debería crear impuestos específicos y progresivos sobre los grandes patrimonios para reducir la desigualdad. *(intervención)*
2. El Gobierno debería fijar por ley un salario mínimo, aunque algunas empresas cierren. *(intervención)*
3. Servicios esenciales como la energía o el transporte deberían estar gestionados directamente por el Estado. *(intervención)*
4. Las leyes laborales deben dificultar y encarecer el despido para dar estabilidad a los trabajadores, aunque esto reduzca la rotación o la inversión. *(intervención)*
5. El Estado debería intervenir el mercado de la vivienda aplicando topes estrictos sobre el precio del alquiler. *(intervención)*
6. Es necesario aplicar aranceles para proteger la agricultura y la industria nacional frente a la competencia extranjera. *(intervención)*
7. Ante una crisis económica, el Estado debe aumentar el gasto y endeudarse si es necesario para garantizar la continuidad de los servicios públicos. *(intervención)*
8. Las pensiones deben sostenerse mediante un sistema público de reparto y no depender de fondos o planes privados. *(intervención)*
9. Los sindicatos deberían tener más poder de actuación y participar en las decisiones del Estado. *(intervención)*
10. El Estado debería crear una red de empresas públicas que garantice el pleno empleo de la sociedad, aunque esto signifique perder inversión extranjera. *(intervención)*

**Social**
1. La familia tradicional es la base de una sociedad y el Estado debe protegerla. *(conservador)*
2. Las parejas del mismo sexo deberían poder casarse. *(progresista)*
3. El aborto es un derecho y la sanidad pública debería cubrirlo. *(progresista)*
4. La religión es la principal base de la moral y debería conservarse en las escuelas públicas. *(conservador)*
5. La cultura y la tradición de Astoria deberían preservarse frente a la cultura extranjera. *(conservador)*
6. Las personas con enfermedades graves e incurables o sufrimiento insoportable deberían tener el derecho legal a solicitar la eutanasia. *(progresista)*
7. Muchos cambios culturales recientes van demasiado rápido y se imponen mediante la presión social. *(conservador)*
8. Los centros educativos deberían impartir educación afectivo-sexual. *(progresista)*
9. Las cuotas, las leyes contra la brecha salarial y las políticas de igualdad de género son necesarias para corregir desigualdades históricas. *(progresista)*
10. El Estado debe priorizar el control estricto de la inmigración, y esta debe adaptarse a las costumbres locales. *(conservador)*

**Político**
1. El Estado debería poder vigilar las comunicaciones de los ciudadanos cuando lo considere necesario para prevenir delitos. *(autoritario)*
2. La libertad de prensa es fundamental, incluso si esta va en contra del Gobierno actual. *(libertario)*
3. En situaciones de crisis, el Gobierno debe poder limitar derechos temporalmente para garantizar la seguridad. *(autoritario)*
4. Los adultos deben tener plena libertad para decidir sobre su cuerpo, el consumo de sustancias o su estilo de vida, siempre que no afecte directamente a terceras personas. *(libertario)*
5. El Ejército debería tener un papel fundamental en garantizar la seguridad y la estabilidad de la nación. *(autoritario)*
6. Ante manifestaciones o protestas que alteren el orden público, la policía debe actuar con contundencia y rapidez para garantizar el restablecimiento de la normalidad. *(autoritario)*
7. El Gobierno debería aplicar mano dura contra aquellos que delincan o causen desorden. *(autoritario)*
8. La mayor parte del poder político debería estar centralizado para garantizar coherencia y unidad. *(autoritario)*
9. En zonas con altos índices de criminalidad o violencia, es legítimo desplegar fuerzas militares para recuperar el control de la situación. *(autoritario)*
10. La policía debería tener más poder del que tiene actualmente para poder garantizar el orden. *(autoritario)*

---

## 5. Recursos personales ✅

La moneda de Astoria es la **corona**. Cada jugador tiene dos recursos (de momento):

| Recurso | Qué representa | Propuesta de uso 🟡 |
|---|---|---|
| **Influencia** | Capital político: contactos, reconocimiento, poder de convocatoria | Se gana con cargos, apariciones públicas y apoyos. Se gasta en acciones políticas: proponer leyes, presionar, negociar, campañas. |
| **Patrimonio** | Dinero personal, en **coronas** | Se gana con el sueldo de los cargos y la actividad privada. Se gasta en donaciones al partido, financiar campañas o comprar voluntades (política sucia). |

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

### 6.1 Fundar un partido ✅
Desde el panel, **«Fundar un partido»** abre tres pasos con flechas ← → (como el editor de personaje):

1. **Inscripción:** una hoja del *Registro de Partidos Políticos* (Junta Electoral de Astoria) donde se
   escribe el **nombre** (4–60 caracteres), las **siglas** (2–8 letras o números), se marca la
   **ciudad de la sede** y el **régimen de afiliación**:
   - **Partido abierto:** cualquier ciudadano se afilia libremente.
   - **Organización privada:** el líder aprueba o rechaza cada solicitud.
2. **Logo:** pequeño editor con **forma** (círculo, cuadrado, escudo, rombo, hexágono), **símbolo**
   (estrella, sol, rosa, paloma, gaviota, árbol, llama, espiga, rayo, corazón, engranaje, balanza o
   ninguno), **color del partido** (paleta de 15; sale en gráficos y resultados), **color del símbolo**
   y si se ven **las siglas**.
3. **Programa:** **12 temas**, 4 por eje, y en cada uno se elige **una de 4 propuestas**. Cada
   propuesta tiene un valor en el eje de su tema; **la posición del partido en cada eje es la media**
   de sus propuestas de ese eje (la calcula el servidor). El botón *Partir de mi ideología* rellena el
   programa con lo más cercano al test del fundador.

| Eje | Temas |
|---|---|
| Económico | Impuestos · Sanidad · Empresas del Estado · Trabajo |
| Político | Orden público · Prensa y libertad de expresión · Ejército · Poder territorial |
| Social | Memoria de la dictadura · Religión y Estado · Familia y matrimonio · Inmigración |

- ✅ Fundar es **gratis**. El fundador pasa a ser **líder** y primer afiliado.
- ✅ No puede haber dos partidos con el mismo nombre ni con las mismas siglas en un país.
- ✅ Solo se puede estar en **un partido**: para fundar otro hay que dejar el actual.
- ✅ El **líder puede cambiar el programa cuando quiera**. 🟡 Más adelante, cambiarlo mucho podría
  costar popularidad.
- ✅ **Dejar el partido:** cualquier afiliado puede irse cuando quiera (pide confirmación).
  - Si se va **el líder**, el liderazgo pasa a quien **lleva más tiempo** en el partido.
  - Si no queda nadie, el partido **se disuelve** (desaparece con su programa).
  - Lo mismo pasa si el líder borra su personaje o su cuenta.

### 6.2 Barra lateral y «Mi partido» ✅
Dentro del juego hay una **barra lateral** (arriba, en el móvil) con dos secciones de momento:

1. **Inicio:** tu personaje, tu ideología, tu camino (o un resumen de tu partido) y los datos del país.
2. **Mi partido:**
   - **Sin partido:** la lista de partidos de Astoria (logo, sede, líder, afiliados y posición en los
     3 ejes) y el botón *Fundar un partido*.
     - **Partido abierto:** *Afiliarse* y entras al momento.
     - **Organización privada:** *Solicitar entrada*; el líder la acepta o la rechaza. Solo se puede
       tener **una solicitud pendiente**, que se puede cancelar. Al entrar en un partido (o fundar uno)
       se borra.
     - Los botones piden una **segunda pulsación** para confirmar.
   - **Con partido:** ficha e ideología del partido, **programa** (el líder puede cambiarlo),
     **fondo y financiación** (capital actual y aportaciones desde tu patrimonio, §7.4), lista de **afiliados** y, si eres líder de
     una organización privada, las **solicitudes** pendientes.

---

**Chat del partido.** En pantallas anchas, Mi partido tiene una tercera columna con el chat interno
del partido; en pantallas estrechas va debajo. Solo los afiliados lo leen (al dejar el partido se
deja de ver), los mensajes llegan en directo, se envían con Intro (Mayús + Intro para saltar de
línea), tienen un máximo de 500 caracteres y no se puede enviar más de uno por segundo.

### 6.3 Notificaciones ✅

Campana en la cabecera, a la izquierda del nombre de usuario, con el número de avisos sin leer
(también sale en el título de la pestaña, p. ej. «(3) POLSIM»). Al pulsarla se despliega la lista;
pulsar un aviso lleva a Mi partido. «Marcar como leídas» vacía la campana.

- De momento solo avisa de **mensajes nuevos de otros afiliados en el chat del partido**.
- Lo leído se guarda en el servidor (`personajes.chat_leido_en`), así que el contador es el mismo en
  cualquier navegador. Abrir el chat, o tenerlo a la vista cuando llega un mensaje, lo da por leído.
- Llegan en directo (Supabase Realtime), con un pequeño sonido y la campana se balancea.
- Se pueden desactivar en **Opciones › Notificaciones › Chat del partido**: la campana se queda
  vacía y lo explica.

### 6.4 Perfil y logros ✅
- **Perfil**, en la barra lateral (debajo de Inicio): tu DNI, tu economía (patrimonio), tu
  influencia, dónde vives (ciudad y circunscripción), tu partido y tus **logros**.
- Un **logro** es algo que consigues hacer. Cada uno se consigue **una sola vez** y suma
  **influencia** para siempre. Los concede el servidor solo (con disparadores en la base de
  datos), nunca el cliente.
- Primeros logros:

  | Logro | Cuándo se consigue | Influencia |
  |---|---|---|
  | Funda un partido | Al fundar tu partido (también a quien ya lo había fundado) | +5 |
  | Consigue entrar en el Congreso | Al ocupar un escaño | +10 |

- Al conseguir un logro **suena la campana** (en directo si estás conectado) y aparece el
  aviso «Logro conseguido», que lleva al Perfil. Abrir el Perfil lo da por visto.
- Cada logro muestra el **% de personajes que lo tienen** y su **rareza**, que sale de ese %:

  | Rareza | % de personajes que lo tienen |
  |---|---|
  | Común | 50 % o más |
  | Poco común | del 20 % al 50 % |
  | Raro | del 5 % al 20 % |
  | Épico | del 1 % al 5 % |
  | Legendario | menos del 1 % (o nadie) |

  Se calcula en el momento. Si se borra una cuenta, se borran su personaje y sus logros, y
  deja de contar en el porcentaje.
- 🟡 Más logros más adelante.

## 7. Elecciones ✅

- Votan **los jugadores** y **los ciudadanos IA** (población simulada).
- **El voto de un jugador vale exactamente lo mismo que el de un ciudadano IA.** Todos los votos
  se suman en una sola urna.
- Los ciudadanos IA votan según su cercanía en los 3 ejes a cada partido, la popularidad, las
  campañas, los escándalos y la gestión. Por eso **la forma principal de ganar elecciones es
  convencer a la población IA**, no solo a los demás jugadores.
- ✅ **Población de Astoria: 1 283 327 habitantes** (suma de sus circunscripciones, §7.6).
- ✅ **Censo electoral:** votan los mayores de 18 años, que son el **85 %** de la población
  (**1 090 828 electores**).
- 🟡 Los electores IA se simulan **por grupos sociales** (cuántas personas hay en cada grupo y cómo
  votan), no persona a persona.
- ✅ Hay **6 circunscripciones** (§7.6). Cada partido decide **en cuáles se presenta**.

### 7.1 Ley electoral ✅
- **Fija para siempre:** la Constitución **no puede cambiarla**.
- Reparto de escaños con el **método Sainte-Laguë**, el más proporcional, para que el menor número
  posible de jugadores y partidos se quede fuera del Congreso (en pos de la diversión).
- 🟡 **Sin umbral mínimo** de votos.
- Nota: cuantos menos escaños reparta una circunscripción, más porcentaje de voto hace falta en
  ella para entrar. Habrá que tenerlo en cuenta al diseñar el reparto territorial.

### 7.2 Congreso ✅
- **52 escaños**, siempre. Mayoría absoluta: **27**.
- ✅ **Sección «Congreso»** en la barra lateral: modelo 3D sencillo del hemiciclo (Three.js, que solo
  se descarga al entrar). Herradura de 200° con 4 filas escalonadas (9 + 12 + 14 + 17 escaños)
  frente a la mesa de la presidencia (sillón rojo) y la tribuna de oradores. Se desplaza con el clic
  izquierdo, se gira con el derecho, se acerca con la rueda y tiene dos vistas: general y planta (desde arriba, con la presidencia abajo). Al pulsar un
  escaño o la presidencia se ven sus datos (de momento, todos vacantes). Al lado, dos tarjetas:
  la del escaño elegido y la composición (ocupados, presidencia y reparto por partido).
  Estilo **low poly** (caras planas y pocos polígonos): colgadas en la pared entre las pilastras de cada lado, de una barra de latón, la tricolor del régimen (a la derecha de la
  presidencia) y la bandera del águila del Directorio Militar (a su izquierda); sillones de oficina con cojines biselados, reposabrazos y pie giratorio de cinco patas con ruedas (tapizado gris, rojo en la presidencia, y estructura de aluminio); placa de latón grabada con «Congreso de
  Astoria», pilastras hexagonales, zócalo y cornisa; tribuna
  en tronco de pirámide con micrófono de cuello de cisne y folios; en la mesa de la presidencia,
  micrófonos, campanilla, vaso de agua y folios; un micrófono en cada escaño; moqueta con cenefa.
- ✅ En la **mesa de la presidencia** hay tres sillones: la **presidencia** (rojo, en el centro) y, a
  los lados, los de la **vicepresidencia** (a su derecha) y el **letrado mayor** (a su izquierda),
  iguales a los de los diputados. Estos dos son **solo decorativos**: no se eligen, no los ocupa
  ningún jugador y no tienen función en el juego. Al pasar el ratón
  se ve su nombre («Vicepresidente del Congreso», «Letrado mayor»), sin estado ni ficha.
  En ellos hay sentadas dos figuras lisas, como peones (cuerpo en tronco de cono y, separada por
  un hueco, una cabeza redonda), de color arena: neutro para que no se confundan con ningún partido.
- ✅ **Quién se sienta dónde:** la tabla `escanos` guarda los 52 escaños de cada país. Un escaño vacío
  no tiene figura. Cuando un partido lo ocupa, se sienta en él una figura del color del partido
  (diputado jugador, o diputado IA si no tiene personaje). Quien **preside** el Congreso se sienta en
  la presidencia con el color de su partido, y su escaño se ve vacío. La ficha, la etiqueta y la
  tarjeta «Composición» (con el reparto por partido) salen de `composicion_congreso()`.
  ✅ Los rellena el resultado de las elecciones (§3.4, domingo).
- ✅ **Lo que se vota:** tarjeta en la columna del Congreso con las votaciones abiertas (tablas
  `votaciones` y `votos`). De cada una se ve el título, la descripción, cuándo cierra y cómo va
  (porcentaje y número de sí, no y abstenciones, con barras verde, roja y amarilla). **Solo los
  diputados** (personajes con escaño) ven los botones «A favor», «En contra» y «Abstención»; hay que
  pulsar dos veces para confirmar y el voto **no se puede cambiar**. El servidor (`votar()`) lo
  comprueba todo. La columna baja por su cuenta y el 3D se queda quieto.
  🟡 Aún no hay leyes, así que no hay votaciones: falta decidir cómo se proponen, cuánto duran y
  cómo votan los diputados IA.
- Si un partido obtiene más escaños que candidatos tiene en su lista, los escaños sobrantes los
  ocupan **diputados IA**, que **votan automáticamente lo que diga el líder del partido**.

### 7.3 Avales ✅
- ✅ En «Mi partido» hay una tarjeta corta, **Actos de campaña**, con un botón que abre su propia
  pantalla: recogida de avales con stands, influencia de los afiliados, redes sociales y página web.
- Para presentarse en una circunscripción, un partido necesita avales de **al menos el 1 % de los
  electores de esa circunscripción**.
- Si quiere presentarse en **todas**, tiene que recoger avales en **todas**. En total, el 1 % del
  censo nacional son **10 912 avales**.
- Los avales **no se piden directamente**: salen de dos cosas:
  1. **La popularidad** del partido en esa circunscripción.
  2. **La capacidad logística**: el dinero que el partido gasta en desplegar gente que recoja
     firmas.
- Por eso habrá partidos que solo puedan recoger firmas en una circunscripción, y otros que lo
  intenten en todas pero solo consigan presentarse en la mitad.
- ✅ **Cómo se recogen:** los avales **no cuestan dinero por sí mismos**. Lo que cuesta es
  **montar stands** para recoger firmas. Solo el **líder** los monta, con el dinero de la caja del
  partido, en la tarjeta **Recogida de avales** de Mi partido. Montarlos no se puede deshacer.
  - 🟡 Un stand cuesta **500 coronas**. Cuántos avales recoge depende de la **popularidad** del
    partido en esa circunscripción y de su **afinidad** con ella (ver abajo): con un 5 % de
    popularidad y afinidad media, unos **200**; con un 0 % y poca afinidad, unos 50; con mucha
    popularidad y mucha afinidad, hasta unos 900.
  - ✅ Un stand, una vez montado, **se queda puesto hasta el final de la semana electoral**. Solo
    cuesta dinero montar uno nuevo (o más). Cada día de recogida, los stands puestos recogen
    avales.
  - ✅ Cada stand puesto **sube la popularidad 0,5 puntos cada día** que está puesto (hasta el
    domingo), en esa circunscripción.
  - Cuantos más stands hay puestos en un sitio, más avales, pero cada stand de más rinde un poco
    menos (la gente ya ha firmado); en las circunscripciones grandes se nota menos.
  - Los avales del día se **cuentan al cambiar de día** (a medianoche). Mientras, se ve una
    estimación.
  - Los afiliados ven cómo va la recogida en cada circunscripción; los demás partidos no.
- ✅ **Página web de recogida de avales:** el líder puede montarla **una vez** por
  🟡 **250 coronas**. Mientras el partido la tenga, cada día de recogida recoge avales sola en
  **todas las circunscripciones**, según la popularidad allí, pero **mucho más despacio** que los
  stands: 🟡 el **1 %** de los avales que hacen falta en cada una, al día (con popularidad media).
- ✅ **Popularidad y afinidad** (§7.4):
  - La **popularidad** es **cuánta gente conoce al partido** en cada circunscripción (% de los
    electores). Se ve en la tarjeta de avales.
  - La **afinidad** es cuánto encaja el programa del partido con el perfil ideológico de la
    circunscripción (§7.6). Es **interna: no se muestra**.
  - 🟡 Rendimiento de la recogida = (0,5 + afinidad) × (0,5 + popularidad / 10). La afinidad va
    de 0 (a 150 puntos de distancia o más en los 3 ejes) a 1; la popularidad cuenta hasta el 25 %.
- ✅ **Plazo:** de lunes a jueves de la semana electoral (4 días); el viernes se presentan en la
  Junta Electoral Central (§3.4).

### 7.4 Dinero y campaña de los partidos ✅
Cada partido tiene un **fondo del partido**, separado del patrimonio de sus miembros.

**De dónde sale el dinero:**
- ✅ **Aportaciones de los jugadores** desde su propio patrimonio, en la tarjeta **Fondo y financiación** de
  **Mi partido**: se elige una cantidad (de 1 corona a todo el patrimonio, con atajos de 10 %, 25 %,
  50 % y todo), se confirma y no se puede deshacer. Los afiliados ven las últimas 30 aportaciones.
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
- Es **cuánta gente conoce al partido**: el % de los electores de cada circunscripción.
- Todo partido **empieza con un 0 %** en todas las circunscripciones, **menos en la de su sede**,
  donde empieza con un **5 %**.
- Se mide **por circunscripción** (hacer campaña en un sitio no te hace popular en otro).
- Sube con los **stands de recogida de avales**: 0,5 puntos por stand y día (§7.3).
- Sube con **TicTac** (red social): forma muy pasiva de ganar popularidad en **todas** las
  circunscripciones. **Cada 10.000 seguidores = 1 punto** de popularidad (si se pierden
  seguidores, se pierde también).
  - Hace falta contratar un **community manager** (solo el líder). Su sueldo es anual (1 año =
    1 semana) y se paga **cada noche**: sueldo / 7.

    | CM | Experiencia | Sueldo | Al día | Seguidores al día (secreto) |
    |---|---|---:|---:|---:|
    | Daniel Rojas Pérez | Baja | 1.200 | 172 | ~100 |
    | Carlos Rodríguez Quintero | Media | 1.600 | 229 | ~350 |
    | Juan Pablo Ballesteros de León | Profesional | 2.200 | 315 | ~750 |

  - Los seguidores de cada día son algo aleatorios (de la mitad a una vez y media). El jugador
    solo ve la experiencia y el coste al día de cada CM, y los seguidores totales de la cuenta.
  - Se le puede despedir o cambiar por otro cuando se quiera. Si la caja no llega para pagarle,
    se va. **Sin CM, la cuenta pierde el 2 % de sus seguidores cada noche.**
  - Los posts de TicTac son automáticos y no se ven.
- **Chirper** (red social): **no tiene ningún efecto** en el juego. Lo leen todos los jugadores
  en la sección **«Internet»** del menú (icono de globo; el navegador tiene una pestaña por web:
  Chirper y el Instituto Astoriano de Opinión), en directo. Se ve como una web dentro
  de un **navegador** que ocupa todo el hueco: pestaña con el título de la página y barra con la
  dirección (`https://chirper.as`, `/usuario`, `/etiqueta/x`, `/siguiendo`), que no se puede
  cambiar, y botones de atrás, adelante y recargar.
  - **Cuentas**: no vienen con el partido, se crean a mano eligiendo **@usuario** (3 a 15 letras
    sin tildes, números o _, sin repetir), **nombre** y **biografía** (160 caracteres); se pueden
    editar.
    - **Del partido**: la crea el líder (una por partido); su foto es el logo. Escribe en ella el
      **encargado** que elige el líder (o el propio líder).
    - **Personal**: cada personaje puede tener una; su foto es la del **DNI**.
  - Para publicar se pulsa el **«+»**. Quien lleva la cuenta del partido y tiene la suya elige
    **«Publicar como»** partido o personal. Posts de hasta **10.000 caracteres**.
  - Las fotos de perfil son siempre redondas y llenas (el logo del partido se dibuja en círculo
    sea cual sea su forma).
  - La biografía también admite **@menciones** y #etiquetas (p. ej. «Miembro de @PTCM»).
  - Para **seguir** cuentas hace falta **tener una cuenta personal** (para animar a escribir). Pestaña **«Siguiendo»** con solo sus posts. Cada perfil muestra
    seguidores (y, si es personal, a cuántas sigue).
  - **Menciones** (@usuario) y **etiquetas** (#algo): se enlazan, se autocompletan al escribir y
    hay una página por etiqueta y una lista de «Etiquetas del momento» (últimos 7 días).
  - Quien escribe en una cuenta (y el líder, en la del partido) puede borrar sus posts.
- Sube con la **influencia de los afiliados**: cada noche se suma la influencia de todos los
  afiliados del partido y cada punto suma **0,01 puntos** de popularidad en **todas** las
  circunscripciones (por ejemplo, 40 de influencia = +0,4 al día en cada una). Pasa todos los
  días, no solo en semana electoral.
- Sube con los actos de campaña.
- **Baja** con el paso del tiempo (si no se trabaja), con los **escándalos** y con las **malas
  gestiones**.

### 7.5 Cómo vota un ciudadano IA ✅
El voto de los ciudadanos IA depende de:
1. **Cercanía ideológica** en los 3 ejes.
2. **Popularidad** del partido en su circunscripción.
3. **Voto útil:** si hay dos partidos parecidos, el ciudadano IA suele inclinarse por el que tiene
   **más posibilidades** de conseguir escaño.

**Modelo de voto ✅** (el mismo para las encuestas y para la votación del domingo), en cada
circunscripción:
- Solo vota a un partido quien lo **conoce** (popularidad). De ellos, le vota más gente cuanto más
  encaja su programa (afinidad): votos posibles = electores × popularidad × (0,2 + 0,8 ×
  afinidad^1,5) × 0,7.
- Si la suma pasa del **72 %** de los electores, se reparte a escala (quien conoce varios partidos
  solo vota a uno). Un **1,5 %** de los votantes vota en blanco.
- **Voto útil:** un partido por debajo de lo que hace falta para un escaño (1 / (2 × escaños) de
  los votos) pierde un **25 %** de sus votos, que van al partido más cercano en ideología que sí
  llega (si está a menos de 100 puntos; si no, se abstienen).
- Un poco de **azar** por partido y circunscripción. Escaños con **Sainte-Laguë**.

**Preocupaciones de la ciudadanía ✅:** cada circunscripción tiene el % de ciudadanos que menciona
cada problema (economía, sociedad, reparaciones, política, vivienda, seguridad, sanidad, educación
y medio ambiente; datos internos). La media nacional, ponderada por electores, da los temas que más
preocupan; los **4 primeros son los bloques del debate**. De momento: economía, sociedad,
reparaciones y política. 🟡 Más adelante cambiarán con las leyes y los sucesos.

**Encuestas ✅:** cada noche, al cambiar de día, el **Instituto Astoriano de Opinión** (IAO)
publica dos estudios en su web, `https://iao.as`, dentro de «Internet». El color del IAO es el
**rojo**.
- **Barómetro**: estimación de voto y de escaños (con la diferencia respecto al día anterior),
  participación y cuánto se conoce a cada partido. Los escaños se ven en un **hemiciclo en arco**:
  fuera, el barómetro del día; dentro, el anterior; los partidos de izquierda a derecha según su eje
  económico, y una línea en el centro marca la mayoría absoluta (27).
- **Encuesta de problemas**: los principales problemas de la ciudadanía, con la diferencia
  respecto al día anterior.
- Ficha técnica: entre 2.400 y 3.600 entrevistas (error de unos ±2 puntos). Usa el modelo de voto
  con más azar (±12 % por partido y circunscripción).
- Una vez proclamadas las candidaturas, cada partido solo cuenta donde se presenta.
- La web tiene tres secciones: **Inicio** (lo último publicado: hemiciclo, participación, los
  4 primeros problemas y las últimas publicaciones), **Último barómetro** y **Hemeroteca** (todos
  los estudios, con filtro por tipo). «Reiniciar la partida» los borra.

### 7.6 Circunscripciones ✅
**Astoria es una isla**: no tiene fronteras terrestres. Se divide en **6 circunscripciones**.
Los 52 escaños se reparten según la población (método del resto mayor; con Sainte-Laguë sale
exactamente igual). Los electores son el 85 % de la población y los avales, el 1 % de los
electores (redondeado hacia arriba).

| Circunscripción | Carácter | Población | Electores | Escaños | Avales | % aprox. para 1 escaño |
|---|---|---:|---:|---:|---:|---:|
| **Alcácer** | Capital, cosmopolita, industrial, administración y clases medias urbanas | 627 299 | 533 204 | 25 | 5 333 | ~2 % |
| **Aldama** | Agricultura, ganadería y pequeña industria | 215 892 | 183 508 | 9 | 1 836 | ~5,6 % |
| **Silves** | Turística, agricultura y ganadería, históricamente de izquierdas | 138 825 | 118 001 | 6 | 1 181 | ~8,3 % |
| **Haría** | Turística, agricultura y servicios | 119 623 | 101 680 | 5 | 1 017 | ~10 % |
| **Monsaraz** | Montañosa, turística, sector minero histórico | 99 407 | 84 496 | 4 | 845 | ~12,5 % |
| **Monreal** | Montes agrícolas, ganadería, interior silencioso | 82 281 | 69 939 | 3 | 700 | ~16,7 % |
| **Total** | | **1 283 327** | **1 090 828** | **52** | **10 912** | |

- Alcácer tiene casi la **mitad de la población** y de los escaños (25 de 52): quien no tenga
  presencia en la capital difícilmente gobernará.
- El carácter y la población de cada circunscripción son **datos internos** del juego (los usará
  la IA). El jugador ve los de las ciudades (§7.7).

### 7.7 Ciudades ✅
Los personajes no viven en una circunscripción (que en realidad es una provincia), sino en una
**ciudad** dentro de ella. De momento hay una ciudad por circunscripción, con el mismo nombre:

| Ciudad | Descripción | Habitantes |
|---|---|---:|
| **Alcácer** | La capital y la ciudad más grande, cosmopolita y llena de vida | 417 000 |
| **Aldama** | Ciudad portuaria tradicional e industrial | 112 000 |
| **Silves** | Una ciudad de interior preciosa, con mucha historia | 51 000 |
| **Haría** | Una ciudad con mucha vida nocturna y una ciudad antigua patrimonio de la humanidad | 65 000 |
| **Monsaraz** | Una tranquila ciudad encalada en un valle fértil | 45 000 |
| **Monreal** | Una ciudad tranquila, con un castillo que la corona y tradición agrícola | 32 000 |
- En las circunscripciones pequeñas hace falta mucho más voto para conseguir escaño (hasta
  ~16,7 % en Monreal). Los partidos pequeños tendrán que concentrarse donde sean fuertes.

**Perfil ideológico de cada circunscripción** 🟡 (propuesta; media de su población en los
3 ejes, dentro de cada una habrá grupos sociales muy distintos):

| Circunscripción | Económico | Político | Social | Por qué |
|---|---:|---:|---:|---|
| **Alcácer** | −10 | +20 | −20 | Urbana y cosmopolita, mezcla de obreros industriales y clases medias |
| **Aldama** | 0 | −10 | +25 | Rural y tradicional, con algo de industria |
| **Silves** | −40 | +10 | −15 | Tradición de izquierdas |
| **Haría** | +20 | +15 | 0 | Vive del turismo y los servicios: más pro-mercado |
| **Monsaraz** | −30 | 0 | +5 | Herencia minera y sindical, pero de montaña |
| **Monreal** | −5 | −25 | +40 | Interior aislado, el más conservador y apegado al orden |

- Convención de signos: Económico −100 = más intervención del Estado / +100 = menos;
  Político −100 = más autoritario / +100 = más libertario; Social −100 = más progresista /
  +100 = más conservador.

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
2. 🟡 **Perfil ideológico** de cada circunscripción. (§7.6)
3. ⏳ **Puntos constitucionales** y sus opciones. (§2.2)
4. ⏳ **Calendario semanal.**
5. ⏳ **Inactividad.**
6. ⏳ **Qué se hace dentro de un partido.**
7. ⏳ **Catálogo de actos de campaña** con coste y efecto. (§7.4)
8. ⏳ **Mudarse** de circunscripción: coste, plazos y límites. (§3.2)
