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

## Estado

En preparación: aún no hay código del juego.
