# Tareas · F10 Sin N+1

Todos los tests de `Mesa.pedidos` usan una sesión de barista (ver `proposal.md`).

- [ ] 1. `pedidos.pedidosDeMesas(claves)`: una sentencia, tope de 20 por mesa, del más
  nuevo al más viejo (CA-1, CA-2, CA-3, CA-5)
  - Test: `tests/resolvers/mesa-pedidos.test.ts`
- [ ] 2. Loader `pedidosPorMesa` con `cacheKeyFn`, `[]` para una clave sin pedidos y el
  orden de las claves (CA-3, CA-7)
  - Test: `tests/resolvers/mesa-pedidos.test.ts`
- [ ] 3. `Mesa.pedidos` con el loader, sin control de rol (CA-1, CA-2, CA-4)
  - Test: `tests/resolvers/mesa-pedidos.test.ts`
- [ ] 4. Loaders por petición: un pedido nuevo se ve en la petición siguiente (CA-6)
  - Test: `tests/resolvers/mesa-pedidos.test.ts`
- [ ] 5. Consultas fijas con `Mesa.pedidos` en una lista (CA-7, CA-8)
  - Test: `tests/resolvers/mesa-pedidos.test.ts`
- [ ] 6. Los 20 pedidos de la consigna por `POST /graphql` con cookie (CA-9, CA-10)
  - Test: `tests/integracion/n-mas-1.test.ts`
