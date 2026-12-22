import path from 'path';
import { defineConfig } from 'vitest/config';

/**
 * Niveles de la pirámide de tests. Cada nivel es un "project" de Vitest:
 *
 *   npm test                → unit + resolvers + integracion (sin Docker)
 *   npm run test:seguridad  → seguridad
 *   npm run test:e2e        → Playwright (no pasa por Vitest)
 *
 * Todos corren con NODE_ENV=test y la base PGlite en memoria. Cada archivo
 * de test corre en su propio módulo, así que cada uno tiene su propia base,
 * sus propias sesiones y su propio contador de intentos de login.
 */
const entorno = { NODE_ENV: 'test', DB_DRIVER: 'pglite' };

function nivel(nombre: string) {
  return {
    extends: true as const,
    test: {
      name: nombre,
      include: [`tests/${nombre}/**/*.test.ts`],
    },
  };
}

export default defineConfig({
  resolve: {
    // Una sola copia de graphql, la misma que usa Apollo. Si no, Vite toma
    // index.mjs para nuestro codigo e isObjectType() no reconoce el esquema.
    alias: [{ find: /^graphql$/, replacement: path.resolve(__dirname, 'node_modules/graphql/index.js') }],
  },
  test: {
    environment: 'node',
    env: entorno,
    // bcrypt con 12 rondas y PGlite arrancando en frío llevan su tiempo
    testTimeout: 30_000,
    hookTimeout: 60_000,
    projects: [nivel('unit'), nivel('resolvers'), nivel('integracion'), nivel('seguridad')],
  },
});
