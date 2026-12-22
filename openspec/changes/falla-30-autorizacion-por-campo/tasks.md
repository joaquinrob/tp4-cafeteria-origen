# Tareas · Falla 30 Autorización por campo

- [x] 1. Observar la falla a mano en `localhost` con F10 integrada (pasos en
  `proposal.md`) y anotar lo que se vio
  - Sin test: queda la evidencia en `SEGURIDAD-GRAPHQL.md`
- [x] 2. `ROLES_PERSONAL` en `autorizacion.ts` y `requiereRol` en `Mesa.pedidos`, antes
  del loader (CA-1, CA-2, CA-3, CA-7)
  - Test: `tests/seguridad/autorizacion-por-campo.test.ts`
- [x] 3. Respuesta parcial sin datos ajenos (CA-4)
  - Test: `tests/seguridad/autorizacion-por-campo.test.ts`
- [x] 4. La misma regla desde `crearPedido` (CA-5)
  - Test: `tests/seguridad/autorizacion-por-campo.test.ts`
- [x] 5. Sin consulta SQL cuando el rol no alcanza (CA-6)
  - Test: `tests/seguridad/autorizacion-por-campo.test.ts`
- [x] 6. De punta a punta por HTTP, con y sin cookie (CA-8)
  - Test: `tests/seguridad/autorizacion-por-campo.test.ts`
- [x] 7. Inventario de campos alcanzables desde operaciones abiertas (CA-9, CA-10)
  - Test: `tests/seguridad/campos-publicos.test.ts`
- [x] 8. Reflexión de la falla 30 en `SEGURIDAD-GRAPHQL.md`: qué es, cómo se observó,
  cómo se corrigió, qué test la cubre y qué cambiaría en un proyecto real
  - Sin test: se revisa en el PR
