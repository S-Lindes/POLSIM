# POLSIM

Juego web multijugador de política, por turnos asíncronos: **cada turno dura un día**.
Los jugadores entran a la hora que quieran durante el día para tomar sus decisiones;
el turno se resuelve automáticamente a una hora fija. Habrá eventos puntuales en directo.

## Arquitectura

| Pieza | Servicio | Función |
|---|---|---|
| Web (pantallas) | Cloudflare Pages | Sirve la interfaz a los jugadores (carpeta `web/`) |
| Base de datos | Supabase (PostgreSQL) | Estado persistente de la partida |
| Cuentas | Supabase Auth | Registro e inicio de sesión de jugadores |
| Lógica del juego | Supabase Edge Functions (TypeScript) | Validar acciones, resolver turnos, lanzar eventos (carpeta `supabase/functions/`) |
| Reloj de turnos | pg_cron | Llama a la resolución del turno cada día |
| Tiempo real | Supabase Realtime | Actualizaciones en directo durante eventos |

## Flujo de trabajo

1. Cambios en el código en local.
2. Pruebas en local.
3. `git commit` + `git push` a `main`.
4. Cloudflare Pages publica la web automáticamente; los cambios de base de datos y funciones se despliegan con la CLI de Supabase.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm install` | Instala las dependencias (solo la primera vez) |
| Doble clic en `Abrir POLSIM.bat` | Arranca el juego en local y lo abre en el navegador (Windows). Cerrar la ventana negra lo apaga |
| `npm run dev` | Arranca el juego en local en http://localhost:5173 |
| `npm run build` | Genera la versión publicable en `dist/` |
| `npx supabase migration new <nombre>` | Crea un archivo de migración nuevo |
| `npx supabase db push --remote` | Aplica las migraciones pendientes a la base de datos de Supabase |

## Estado

**v0.1 en construcción.** Hecho: cuentas, elección de país, creación de personaje (con género,
residencia y test ideológico), periódico de bienvenida y panel del jugador. Pendiente: partidos,
avales, campaña y elecciones.
