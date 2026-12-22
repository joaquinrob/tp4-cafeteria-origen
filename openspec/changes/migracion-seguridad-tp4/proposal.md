# Migracion de la seguridad del TP4 (auth, administracion y diagnostico)

Responsable: Garcia

## Por que

Con F8 y F9 la sesion y la administracion ya viven en `/graphql`. Las rutas
REST que hacian lo mismo (`/api/auth/*`, `/api/admin/*`, `/api/_diagnostico`
y `/api/comentarios`, reemplazada por F7) siguen abiertas: son una segunda
puerta al mismo dominio que hay que mantener y que puede reabrir fallas del
TP4. Ademas, la bateria de seguridad y los tests funcionales del TP4 todavia
prueban esas rutas: hay que migrarlos, no borrarlos.

## Que cambia

- Se eliminan `auth.routes.ts`, `debug.routes.ts` y `comentarios.routes.ts`.
- `admin.routes.ts` queda con una sola ruta: `POST /api/admin/imagenes`, con
  las validaciones del TP4 (lista blanca de extensiones, firma real del
  archivo, 2 MB, nombre generado por el servidor), rol ADMIN y token CSRF.
  Las operaciones de productos y de cambio de contrasena del panel REST no
  estan en el esquema del TP final y se eliminan.
- Siguen sin cambios `GET /api/salud` y `GET /api/csrf-token`.
- Con F2 a F5 migradas se eliminan tambien `productos.routes.ts`,
  `pedidos.routes.ts` y `reportes.routes.ts` (CA-13). Los servicios se conservan.
- Los tests del TP4 que usaban las rutas eliminadas pasan a GraphQL.
- `check:security` apunta los controles de esas rutas a los archivos nuevos,
  sin aflojar ninguno.

## Impacto

- `src/app.ts`, `src/routes/` (se borran tres archivos y se recorta admin).
- `tests/integracion/auth.test.ts`, `tests/seguridad/login.test.ts`,
  `tests/seguridad/fuerza-bruta.test.ts` y secciones de `tests/seguridad/tp4.test.ts`.
- `tests/apoyo/rest.ts`: `login()` inicia sesion por `/graphql`.
- `scripts/check-security.ts`: rutas de archivos de 14 controles.
