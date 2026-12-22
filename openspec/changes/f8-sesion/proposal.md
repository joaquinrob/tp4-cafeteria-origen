# F8 · Sesion (login, logout, yo)

Responsable: Garcia

## Por que

El front (sitio, panel y barra) ya habla solo con `/graphql` y necesita
iniciar y cerrar sesion por GraphQL. La sesion tiene que seguir siendo la del
TP4: cookie `sid` aleatoria, HttpOnly y SameSite, que vence y se regenera en
cada login.

GraphQL ademas abre un problema nuevo: una sola peticion HTTP puede traer
muchos `login` con alias (falla 26). Por eso el limite de intentos del TP4
(falla 12), que se contaba por peticion con `express-rate-limit`, pasa a
contarse **por intento de login**, dentro del resolver.

## Que cambia

- `Mutation.login(usuario, contrasena)` usa la sesion con cookie del TP4 y
  devuelve el `Usuario`. El mensaje de error es el mismo si falla el usuario o
  la contrasena (falla 17).
- `Mutation.logout` borra la sesion en el servidor y la cookie.
- `Query.yo` devuelve el usuario de la sesion o `null`.
- Nuevo servicio `limite-login.service.ts`: cuenta los intentos fallidos por
  IP + usuario y por IP, y bloquea con `TOO_MANY_REQUESTS`.
- Los campos de `Usuario` se resuelven a partir de `UsuarioSesion`
  (`username -> usuario`).

## Impacto

- `src/graphql/resolvers/usuario.ts` (archivo propio).
- `src/services/limite-login.service.ts` (nuevo).
- Se reutilizan `usuarios.service.ts` (`autenticar`) y `middleware/sesion.ts`
  del TP4, a traves de `ctx.sesion`.
- No cambia `schema.graphql`.
- La ruta REST `/api/auth/*` se elimina en el cambio `migracion-seguridad-tp4`.
