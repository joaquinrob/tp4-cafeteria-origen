# Tareas · Migracion de la seguridad del TP4

- [x] 1. Rutas REST eliminadas y las que se conservan (CA-1 a CA-5)
  - Test: `tests/seguridad/rutas-rest.test.ts`
- [x] 2. `POST /api/admin/imagenes` con las validaciones del TP4 (CA-6 a CA-10)
  - Test: `tests/seguridad/rutas-rest.test.ts`
- [x] 3. Bateria del TP4 y tests de autenticacion migrados a GraphQL (CA-11)
  - Test: `tests/seguridad/tp4.test.ts`, `login.test.ts`, `fuerza-bruta.test.ts`, `tests/integracion/auth.test.ts`
- [x] 4. `check:security` sobre los archivos nuevos (CA-12)
  - Test: `npm run check:security`
- [x] 5. Rutas REST de productos, pedidos y reportes eliminadas (CA-13)
  - Test: `tests/seguridad/rutas-rest.test.ts`
