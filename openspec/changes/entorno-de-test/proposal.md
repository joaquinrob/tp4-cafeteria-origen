# Entorno de test · resetear y sembrar

Responsable: Robles

## Por que

Los E2E de Playwright usan la API real. Para que cada recorrido arranque siempre
con los mismos datos, la API necesita dos mutaciones que limpien y carguen la
base. Esas mutaciones son peligrosas en produccion (borran pedidos y resenas),
asi que no pueden existir fuera del entorno de test.

## Que cambia

- Con `NODE_ENV=test` el esquema suma `resetear` y `sembrar`, definidas en
  `src/graphql/schema.test.graphql` con `extend type Mutation`.
- Con cualquier otro `NODE_ENV` el servidor no carga esa extension: las
  mutaciones no estan en el esquema y una operacion que las nombre falla en la
  validacion (`GRAPHQL_VALIDATION_FAILED`), antes de ejecutar nada.
- `resetear` borra pedidos, items y resenas, devuelve a los usuarios de la carga
  inicial su rol original y cierra todas las sesiones.
- `sembrar` carga el catalogo y los usuarios (si faltan), una resena y el pedido de
  ejemplo del TP3: mesa 4, dos Espresso Mediano Colombia y un Muffin ($17.220).

## Impacto

- Nuevos: `src/graphql/schema.test.graphql`, `src/graphql/resolvers/test.ts`,
  `src/services/datos-de-prueba.service.ts`.
- `src/graphql/servidor.ts` (Garcia): suma la extension y sus resolvers solo en test.
- `schema.graphql` no cambia, asi que codegen tampoco.
