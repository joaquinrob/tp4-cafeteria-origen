# Tareas · Fallas 27 y 28 Profundidad y costo

- [x] 1. Observar las dos fallas a mano en `localhost`, con F10 y la falla 30 integradas
  (pasos en `proposal.md`), y anotar lo que se vio
  - Sin test: queda la evidencia en `SEGURIDAD-GRAPHQL.md`
- [x] 2. Regla `limiteDeProfundidad` con fragmentos recordados y sin seguir ciclos ni
  fragmentos inexistentes (CA-3, CA-6)
  - Test: `tests/unit/limite-profundidad.test.ts`
- [x] 3. La regla en `reglasDeValidacion` del servidor (CA-1, CA-2, CA-4, CA-5, CA-7)
  - Test: `tests/seguridad/profundidad.test.ts`
- [x] 4. `calcularCosto`, `TAMANIO_DE_LISTAS` y `listasSinTamanio` (CA-8, CA-13, CA-14)
  - Test: `tests/unit/costo.test.ts`
- [x] 5. Plugin `limiteDeCosto` en el servidor (CA-9 a CA-12 y CA-24)
  - Test: `tests/seguridad/costo.test.ts`
- [x] 6. `limit` y `offset` en `schema.graphql`, `npm run codegen` y `esquemaPagina`
  (CA-19, CA-20)
  - Test: `tests/unit/paginacion.test.ts`
- [x] 7. Paginación de `Query.pedidos` en `barra.ts` y `barra.service.ts` (CA-15, CA-16,
  CA-19, CA-20, CA-21)
  - Test: `tests/resolvers/paginacion.test.ts`; los de F6 (`tests/resolvers/barra.test.ts`)
    no se tocan y tienen que seguir en verde
- [x] 8. Paginación de `Query.resenas` en `resena.ts` y `comentarios.service.ts` (CA-17,
  CA-19)
  - Test: `tests/resolvers/paginacion.test.ts`; los de F7 (`tests/resolvers/resenas.test.ts`)
    no se tocan
- [x] 9. Paginación de `Mesa.pedidos` en la clave del loader y en `pedidosDeMesas` (CA-18,
  CA-19)
  - Test: `tests/resolvers/paginacion.test.ts`; los de F10 y la falla 30 no se tocan
- [x] 10. Tope de 100 en `catalogo.listar` (CA-23)
  - Test: `tests/resolvers/paginacion.test.ts`
- [x] 11. Las pantallas reales pasan los dos límites (CA-22)
  - Test: `tests/seguridad/costo.test.ts`
- [ ] 12. Sacar `graphql-depth-limit`, `@types/graphql-depth-limit` y su `overrides` de
  `package.json`, solo si el grupo lo aprueba en el PR de esta spec
  - Test: `npm run typecheck`, `npm test` y `npm run test:seguridad` en verde
- [ ] 13. Reflexiones de las fallas 27 y 28 en `SEGURIDAD-GRAPHQL.md`
  - Sin test: se revisa en el PR
