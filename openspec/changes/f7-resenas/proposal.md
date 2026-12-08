# F7 · Resenas

Responsable: Robles

## Por que

En el TP4 cualquiera podia publicar una resena con el nombre que quisiera, y el
XSS almacenado se corregia solo en el front. En GraphQL la resena exige sesion:
el autor sale del usuario logueado y no de un campo que manda el cliente.

## Que cambia

- `Query.resenas` es publica y devuelve las resenas de la mas nueva a la mas vieja.
- `Mutation.crearResena(texto, puntaje)` exige sesion, un texto de 1 a 500
  caracteres y un puntaje entero de 1 a 5.
- El texto se guarda tal cual (sin escapar ni sanitizar): el escape se hace al
  mostrarlo, con `textContent` (falla 6 del TP4).
- Los campos de `Resena` se resuelven en `resolvers/resena.ts` a partir de la fila
  `comentarios` (`calificacion -> puntaje`, `creado_en -> creadaEn`).

## Impacto

- `src/graphql/resolvers/resena.ts` (archivo propio, ya registrado en `index.ts`).
- Se reutiliza `src/services/comentarios.service.ts` del TP4, sin cambios.
- No cambia `schema.graphql`.
