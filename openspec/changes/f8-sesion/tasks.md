# Tareas · F8 Sesion

- [x] 1. Servicio de limite de intentos con ventana de 15 minutos (CA-8, CA-9, CA-11, CA-12)
  - Test: `tests/unit/limite-login.test.ts`
- [x] 2. `Mutation.login` con sesion y mensaje unico (CA-1 a CA-7)
  - Test: `tests/resolvers/sesion.test.ts`
- [x] 3. Limite contado por intento, tambien con alias (CA-8, CA-10, CA-12)
  - Test: `tests/resolvers/sesion.test.ts`
- [x] 4. `Query.yo` y `Mutation.logout` (CA-13 a CA-16)
  - Test: `tests/resolvers/sesion.test.ts`
- [x] 5. Cookie `sid` de punta a punta por `POST /graphql` (CA-17 a CA-19)
  - Test: `tests/integracion/sesion-http.test.ts`
