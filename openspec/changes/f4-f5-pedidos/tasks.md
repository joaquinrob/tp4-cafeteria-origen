# Tareas · F4 y F5 Pedidos

- [x] 1. `src/mesas.ts` con `existeMesa` (CA-4)
  - Test: `tests/unit/mesas.test.ts`
- [x] 2. Límites en 20 y validación del pedido y del id con Zod (CA-7, CA-9, CA-10, CA-15)
  - Test: `tests/unit/pedido-validacion.test.ts`
- [x] 3. `registrar`: alta atómica que también usa `pedidos.crear`, sin cambiar lo que devuelve (CA-5)
  - Tests: `tests/resolvers/pedidos.test.ts`, más dos que ya existen, llaman a
    `pedidos.crear` sin pasar por REST y no se tocan: `tests/resolvers/barra.test.ts` y
    `tests/resolvers/entorno-de-test.test.ts` (`sembrar`, total 17220)
- [x] 4. `Mutation.crearPedido` con mesa opcional y total calculado (CA-1, CA-2, CA-11)
  - Test: `tests/resolvers/pedidos.test.ts`
- [x] 5. Errores de `crearPedido` sin guardar nada (CA-4 a CA-10)
  - Test: `tests/resolvers/pedidos.test.ts`
- [x] 6. `Query.pedido` pública (CA-12 a CA-15)
  - Test: `tests/resolvers/pedidos.test.ts`
- [x] 7. Campos `total`, `creadoEn` y `mesa` de `Pedido` (CA-12, CA-17, CA-20)
  - Test: `tests/resolvers/pedidos.test.ts`
- [x] 8. Loader `itemsPorPedido`, `Pedido.items` e `ItemPedido.subtotal` (CA-12, CA-18)
  - Test: `tests/resolvers/pedidos.test.ts`
- [x] 9. Loader `productoPorId` e `ItemPedido.producto` (CA-19)
  - Test: `tests/resolvers/pedidos.test.ts`
- [x] 10. Cantidad fija de consultas SQL (CA-21)
  - Test: `tests/resolvers/pedidos-n-mas-1.test.ts`
- [x] 11. El cliente no fija precios ni ve datos de otros clientes (CA-3, CA-16)
  - Test: `tests/seguridad/pedidos.test.ts`
