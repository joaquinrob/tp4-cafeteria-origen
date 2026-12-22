# Diseno · Migracion de la seguridad del TP4

## Rutas

| Ruta | Antes | Despues |
| --- | --- | --- |
| `/api/auth/*` | login, logout, yo | se borra: `login`, `logout`, `yo` (F8) |
| `/api/admin/usuarios*` | listar, editar | se borra: `usuarios`, `cambiarRol` (F9) |
| `/api/admin/probar-conexion` | ping | se borra: `probarConexion` (F9) |
| `/api/admin/productos*`, `/api/admin/cambiar-contrasena` | panel REST | se borran (fuera del esquema del TP final) |
| `/api/admin/subir-archivo` | subida | pasa a `POST /api/admin/imagenes` |
| `/api/_diagnostico` | diagnostico protegido | se borra |
| `/api/comentarios` | resenas | se borra: `resenas`, `crearResena` (F7) |

`/api/admin/imagenes` conserva el `express.json({ limit: '3mb' })` propio (la
imagen viaja en base64), `requiereSesion` + `requiereRol('admin')` y el
`verificarCsrf` de `/api`.

## Tests

- `tests/apoyo/rest.ts`: `login()` inicia sesion con la mutacion `login`; los
  helpers de REST siguen sirviendo para productos y pedidos.
- `tests/seguridad/tp4.test.ts`: las secciones de autenticacion, comandos,
  validacion de resenas y subidas, y diagnostico pasan a `/graphql` y a
  `/api/admin/imagenes`. Inyeccion SQL del catalogo, CSRF de pedidos y
  validacion de pedidos quedan sobre REST hasta F2-F5.
- `tests/seguridad/rutas-rest.test.ts` (nuevo): CA-1 a CA-10.

## check:security

Cada control que miraba un archivo borrado pasa a mirar el archivo que hoy
cumple esa funcion (por ejemplo AUTH-12 -> `resolvers/usuario.ts`, CMD-02 ->
`services/conexion.service.ts`). CFG-03 pasa de "el diagnostico esta
protegido" a "no existe endpoint ni query de diagnostico" y CFG-04 revisa que
`src/graphql` no lea variables de entorno salvo `NODE_ENV`.

## Riesgos

- Borrar rutas puede romper el front: se verifico que `public/js` solo usa
  `/graphql`, `/api/csrf-token` y `/api/admin/imagenes`.
