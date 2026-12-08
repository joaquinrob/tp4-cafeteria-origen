# F6 · Cola de la barra

Responsable: Robles

## Por que

La barista necesita ver los pedidos que tiene que preparar y avanzarlos de estado
sin depender de una ruta REST hecha a medida. Hoy `PATCH /api/pedidos/:id/estado`
acepta cualquier estado de la lista blanca, asi que un pedido puede saltar de
PENDIENTE a ENTREGADO o volver atras.

## Que cambia

- `Query.pedidos(mesaId, estado)` lista pedidos, solo para el personal
  (BARISTA, MOZO, ADMIN).
- `Mutation.cambiarEstadoPedido(id, estado)` cambia el estado, solo BARISTA y ADMIN.
- Solo se aceptan las transiciones validas:
  `PENDIENTE -> EN_PREPARACION -> LISTO -> ENTREGADO`, y `CANCELADO` unicamente
  desde `PENDIENTE`. Cualquier otra devuelve `BAD_USER_INPUT`.
- La regla de transiciones vive en un servicio nuevo (`src/services/barra.service.ts`),
  no en el resolver.

## Fuera de alcance

- Los campos de `Pedido` (`items`, `mesa`, `total`, `creadoEn`) y sus loaders son
  de F5 y F10 (Bamberger). Esta spec solo usa `id` y `estado` en sus tests.
- El limite de costo y la paginacion de listas son de la falla 28 (Bamberger).
  Mientras tanto la consulta tiene un tope fijo de 100 filas.

## Impacto

- Archivos nuevos: `src/services/barra.service.ts`, `src/graphql/resolvers/barra.ts`.
- Archivo compartido: `src/graphql/resolvers/index.ts` (una linea).
- No cambia `schema.graphql`: las operaciones ya estan en el esquema de referencia.
