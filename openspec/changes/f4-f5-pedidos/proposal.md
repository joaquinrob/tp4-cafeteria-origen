# F4 y F5 · Pedidos

Responsable: Bamberger

## Por qué

El sitio ya manda `crearPedido` por GraphQL, pero la mutación todavía no tiene
resolver. En REST la mesa era un texto libre obligatorio: no se podía pedir para
retirar en la barra y se aceptaba cualquier mesa. Además, el pedido y sus renglones se
guardaban en consultas separadas, así que un error en el medio dejaba un pedido sin
productos.

## Qué cambia

- `Mutation.crearPedido(input)` es pública. Acepta `mesaId` opcional y de 1 a 20 ítems,
  cada uno con una cantidad entera de 1 a 20. La API calcula el total y crea el pedido
  en estado PENDIENTE.
- Una mesa o un producto inexistente devuelve `BAD_USER_INPUT` y no se guarda nada.
- `Query.pedido(id)` devuelve el estado, los ítems y el total. Es pública: conocer el id
  alcanza.
- Se resuelven los campos de `Pedido` (`mesa`, `items`, `total`, `creadoEn`) y de
  `ItemPedido` (`producto`, `subtotal`), con loaders para no tener N+1.

## Decisiones a revisar

- **Mesas:** la base no tiene tabla de mesas y la consigna no dice cuántas hay. Se
  propone que existan las mesas 1 a 20, en una constante (`src/mesas.ts`). Ver la
  alternativa en `design.md`.
- **Límites compartidos:** `MAX_ITEMS_PEDIDO` baja de 50 a 20 y `MAX_CANTIDAD_ITEM` de
  100 a 20 en `src/validacion.ts`. Así las rutas REST, mientras existan, no permiten
  saltear el límite de GraphQL.
- **Pedido inexistente:** `pedido(id)` devuelve `NOT_FOUND`, como pide la tabla de
  errores de la consigna. Solo `producto(id)` devuelve `null` sin error (F2).
- **Producto repetido:** dos ítems con el mismo producto quedan como dos renglones; el
  límite de 20 es por renglón.

## Fuera de alcance

- `Query.pedidos` y `Mutation.cambiarEstadoPedido` son de F6 (Robles), ya implementadas.
- `Mesa.pedidos` y su control de rol son de F10 y la falla 30.
- Los límites de alias, costo y profundidad son de las fallas 26 a 28.

## Impacto

- `src/graphql/resolvers/pedido.ts` y `src/graphql/resolvers/mesa.ts` (archivos propios,
  ya registrados en `index.ts`).
- `src/services/pedidos.service.ts`: alta atómica (compartida con REST mientras existan las
  rutas), `crearDesdeMesa`, `obtener` e `itemsDePedidos`. `crear` se conserva aunque se
  borren las rutas.
- `src/services/catalogo.service.ts`: `porIds`.
- Nuevo: `src/mesas.ts`.
- Archivos compartidos: `src/graphql/loaders.ts` (dos loaders) y `src/validacion.ts`
  (dos constantes).
- No cambian `schema.graphql`, la base ni el front.
- Al completarse, F6 y las pantallas de la barra y del panel reciben los campos de
  `Pedido` que les faltaban.
