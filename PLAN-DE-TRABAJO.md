# Plan de trabajo · TP Final GraphQL

Integrantes: **García**, **Bamberger**, **Robles**
Inicio: 2/12/2026 · Entrega: **21/12/2026**

## 1. Flujo de ramas

```
main  ◄── (PR final, 20/12) ── dev ◄── PRs revisados por otro integrante
                                 ▲
         feature/garcia ─────────┤
         feature/bamberger ──────┤
         feature/robles ─────────┘
```

- Cada uno trabaja en su rama `feature/<apellido>`, que **siempre sale de `dev`** y se actualiza seguido (`git pull origin dev` al empezar cada día).
- **Un PR a `dev` por funcionalidad**, no un PR gigante al final. El TP pide "una rama por funcionalidad" y mira la frecuencia de commits: después de cada merge, se reinicia la rama personal desde `dev` o se usa una rama corta `garcia-f8-sesion`, `robles-barra`, etc. (no puede llamarse `feature/garcia/...` porque choca con `feature/garcia`).
- Cada PR lo revisa **otro integrante** (rotación: García → revisa a Bamberger, Bamberger → a Robles, Robles → a García).
- Primero va el **PR de la spec** (se aprueba antes de codear), después el PR con el código.
- Orden de commits en cada funcionalidad, con el trailer `Co-Authored-By` del agente en los commits que generó:
  1. `spec: <funcionalidad>`
  2. `test: <funcionalidad> (rojo)`
  3. `feat: <funcionalidad> (verde)`
  4. `refactor: <funcionalidad>` (si hace falta)
- `dev` → `main` solo al final, con todo en verde.

### Para evitar conflictos

- `schema.graphql` se escribe **completo en la Fase 0**. Después, solo cambios chicos y avisados por el grupo.
- Resolvers en un archivo por tipo (`resolvers/producto.ts`, `pedido.ts`, `mesa.ts`, `usuario.ts`, `resena.ts`, `reporte.ts`): cada archivo tiene un solo dueño.
- `resolvers/index.ts` y `package.json` son archivos compartidos: cambios mínimos y merge rápido.
- Los tipos generados por codegen no se commitean: se regeneran con `npm run codegen` (en `pretest` y `pretypecheck`).

## 2. Fase 0 · Base común (2 al 4 de diciembre) — bloqueante

La hace **García** con el apoyo de los otros dos en revisión. Nadie empieza su parte hasta que esto esté en `dev`.

| Tarea | Detalle |
| --- | --- |
| Verde del TP4 | `npm test`, `npm run test:seguridad` y `npm run check:security` en verde sobre `dev` |
| Herramienta SDD | Elegir **Spec-Kit u OpenSpec** (una sola) e indicarlo en el README |
| `AGENTS.md` | Stack, SDD → TDD, sin `any`, no tocar tests para que pasen, consultas parametrizadas, límites de seguridad |
| Dependencias fijadas | `@apollo/server@4`, `graphql@16`, `@graphql-codegen/*`, `dataloader`, `zod`, `vitest`, `graphql-depth-limit`, `@playwright/test` |
| Vitest | Migrar el runner de `node:test` a Vitest, con los tests existentes funcionando |
| Base en memoria/test | `npm test` sin Docker |
| Esqueleto GraphQL | `src/graphql/schema.graphql` completo, `contexto.ts` (usuario de sesión + loaders vacíos), `seguridad.ts` con `formatError`, `expressMiddleware` en `POST /graphql`, `csrfPrevention` |
| Helpers compartidos | `requiereRol()`, conversión Zod → `BAD_USER_INPUT`, helper de test con contextos anónimo/cliente/barista/admin para `executeOperation` |

## 3. Reparto por integrante

### García — Sesión, administración y seguridad del servidor

| Funcionalidad / falla | Archivos principales |
| --- | --- |
| F1 · Endpoint único (`POST /graphql`, mutaciones nunca por GET) | `app.ts` |
| F8 · Sesión: `login`, `logout`, `yo`, mensaje único de error (falla 17) | `resolvers/usuario.ts` |
| F9 · Admin: `usuarios`, `cambiarRol` (no a sí mismo, falla 19), `reportePorOrigen`, `probarConexion` (lista blanca, sin shell, falla 20) | `resolvers/usuario.ts`, `resolvers/reporte.ts` |
| Falla 25 · Introspección cerrada en producción, sin Sandbox | `seguridad.ts` |
| Falla 26 · Límite de alias + rate limit contado por intento de login | `seguridad.ts` |
| Falla 29 · Batching deshabilitado o máximo 5 | `app.ts` |
| Falla 31 · Sugerencias desactivadas en producción | `seguridad.ts` |
| Falla 32 · Body máximo de 100 KB | `app.ts` |
| Batería de seguridad del TP4 (auth, fuerza bruta, login) migrada a GraphQL | `tests/seguridad-*` |
| Eliminar `routes/*.routes.ts` y `debug.routes.ts` (fallas 21-22); dejar `/api/admin/imagenes` y `/api/salud` | `routes/` |

### Bamberger — Catálogo, pedidos y rendimiento

| Funcionalidad / falla | Archivos principales |
| --- | --- |
| F2 · Catálogo con filtros parametrizados, `producto(id)` → `null` | `resolvers/producto.ts` |
| F3 · Precio desde `calcularPrecio()` (expreso mediano Colombia = $7.360) | `resolvers/producto.ts` |
| F4 · `crearPedido`: 1-20 ítems, cantidad 1-20, mesa/producto inexistente → `BAD_USER_INPUT` | `resolvers/pedido.ts` |
| F5 · `pedido(id)` público | `resolvers/pedido.ts` |
| F10 · DataLoader (productos, mesas, ítems) + test que cuenta consultas SQL | `loaders.ts` |
| Falla 27 · Profundidad máxima 6 | `seguridad.ts` |
| Falla 28 · Límite de costo + paginación con `limit` máximo | `seguridad.ts` |
| Falla 30 · Autorización por campo (`Mesa.pedidos` solo personal) | `resolvers/mesa.ts` |
| Tests funcionales del TP4 de productos, pedidos y reportes migrados | `tests/` |
| `REST-VS-GRAPHQL.md` (caché HTTP, códigos de estado, subida de archivos, peticiones medidas con DevTools) | raíz |

### Robles — Cola de la barra, reseñas y frontend

| Funcionalidad / falla | Archivos principales |
| --- | --- |
| F6 · `pedidos(estado)` y `cambiarEstadoPedido` (solo personal, transiciones válidas) | `resolvers/pedido.ts` (coordinar con Bamberger) o `resolvers/barra.ts` |
| F7 · `crearResena` (sesión, texto 1-500, puntaje 1-5), escape al mostrar | `resolvers/resena.ts` |
| Mutaciones `resetear` y `sembrar` solo con `NODE_ENV=test` | `resolvers/test.ts` |
| `public/js/graphql.js` con `consultar(operacion, variables)`, único `fetch` | `public/js/` |
| Migración de `index.html` (menú, carrito, reseñas) y `admin.html` | `public/` |
| Pantalla nueva `barra.html` (PENDIENTE y EN_PREPARACION, refresco cada 10 s) | `public/` |
| E2E con Playwright: cliente arma un pedido / barista lo pasa a LISTO | `tests/e2e/` |
| Opcional (+10): menú de mesa del TP3 con MSW `graphql.query/mutation` y Zod | repo TP3 |

> Robles puede empezar el front desde el día 1 contra el esquema de la Fase 0, con respuestas simuladas, y conectarlo con la API real cuando entren F2, F4 y F5.

## 4. Cronograma

| Fechas | García | Bamberger | Robles |
| --- | --- | --- | --- |
| 2-4 dic | **Fase 0** | Specs de F2, F3, F4, F5 | Specs de F6, F7 y del front |
| 5-8 dic | Specs + F1, F8 | F2, F3 | F6, `resetear`/`sembrar` |
| 9-11 dic | F9 | F4, F5 | F7, `graphql.js`, menú |
| 12-14 dic | Fallas 25, 26, 31 | F10 (N+1), falla 30 | `admin.html`, `barra.html` |
| 15-17 dic | Fallas 29, 32 + batería TP4 | Fallas 27, 28 + tests TP4 | E2E Playwright |
| 18-19 dic | **Integración en `dev`**: todo en verde, Docker, revisión cruzada de seguridad | | |
| 20 dic | Documentación final, video, PR `dev` → `main` | | |
| 21 dic | Entrega | | |

## 5. Entregables compartidos

| Entregable | Responsable | Aporte de todos |
| --- | --- | --- |
| `AGENTS.md` | García | Revisan en la Fase 0 |
| Specs (`specs/` u `openspec/`) | Cada uno las suyas | Revisión cruzada en el PR de la spec |
| `SEGURIDAD-GRAPHQL.md` (fallas 25 a 32: qué es, cómo se observó, cómo se corrigió, qué test la cubre) | García consolida | Cada uno escribe las fallas que corrigió |
| `USO-DE-IA.md` (5 entradas o más, 2 sobre fallas 25-32) | Robles consolida | **Al menos 2 entradas por persona** |
| `docs/sesiones/` (spec, implementación TDD, seguridad) | Todos | Una sesión exportada de cada tipo por persona, como mínimo |
| `README.md` (levantar, correr tests, esquema, ejemplo por operación) | Robles | Cada uno los ejemplos de sus operaciones |
| `REST-VS-GRAPHQL.md` | Bamberger | — |
| Video de 3 a 5 minutos | Todos | Una funcionalidad: spec → rojo → verde → error del agente corregido |

## 6. Definición de "terminado" para cada PR a `dev`

- [ ] La spec fue aprobada en un PR previo y tiene CA numerados en formato Dado / Cuando / Entonces.
- [ ] Cada CA tiene un test cuyo nombre lo referencia (`CA-3: rechaza cantidad 0 con BAD_USER_INPUT`).
- [ ] El commit `test: … (rojo)` va antes que `feat: … (verde)`.
- [ ] `npm run typecheck`, `npm test` y `npm run test:seguridad` en verde. Sin `any`.
- [ ] Los errores esperados usan su `extensions.code`, nunca `INTERNAL_SERVER_ERROR`.
- [ ] Sin SQL concatenado. El rol se controla en el resolver.
- [ ] Una entrada nueva en `USO-DE-IA.md` si el agente cometió un error.
- [ ] Lo revisó otro integrante.
