# POLSIM: notas para Claude

- El usuario dirige el diseño y Claude escribe todo el código. Comunicarse en español, explicando los pasos técnicos de forma sencilla.
- Juego de política asíncrono: un turno = un día, muchos jugadores que entran a horas distintas, eventos puntuales en directo.
- Arquitectura (ver README.md): web estática en `web/` (Cloudflare Pages) + Supabase (Postgres, Auth, Edge Functions en TypeScript, pg_cron, Realtime).
- Toda la lógica del juego se valida en el servidor (Edge Functions / funciones SQL); el cliente solo envía intenciones.
- Los cambios de esquema van como migraciones en `supabase/migrations/`.
- Nunca subir secretos (claves de Supabase con rol de servicio, `.env`).
