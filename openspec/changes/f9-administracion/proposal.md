# F9 · Administracion

Responsable: Garcia

## Por que

El panel (`admin.html`) ya usa GraphQL para listar usuarios, cambiar roles, ver
el reporte por origen y probar la conexion con el proveedor. Son las
operaciones mas peligrosas de la API: en el TP4 dieron las fallas 2 (inyeccion
SQL en el reporte), 18-19 (autorizacion) y 20 (inyeccion de comandos). En
GraphQL el control de rol tiene que estar en cada resolver, no en el front ni
en una ruta.

## Que cambia

- `Query.usuarios`, `Query.reportePorOrigen`, `Mutation.cambiarRol` y
  `Mutation.probarConexion` exigen el rol ADMIN.
- `cambiarRol` no permite cambiarse el propio rol (falla 19) y cierra las
  sesiones abiertas del usuario modificado, para que el rol nuevo se aplique.
- `reportePorOrigen(desde, hasta)` devuelve unidades y facturado por origen del
  cafe, con fechas validadas y consulta parametrizada.
- `probarConexion(host)` valida el host contra una lista blanca y ejecuta
  `ping` con `spawn`, sin shell (falla 20).

## Impacto

- `src/graphql/resolvers/usuario.ts` (usuarios, cambiarRol) y
  `src/graphql/resolvers/reporte.ts` (reportePorOrigen, probarConexion).
- `src/services/reportes.service.ts`: nueva funcion `porOrigen(desde, hasta)`.
- `src/services/conexion.service.ts` (nuevo): el `ping` sale de `admin.routes.ts`.
- `src/middleware/sesion.ts`: `cerrarSesionesDe(idUsuario)` pasa a ser compartida.
- No cambia `schema.graphql`.
