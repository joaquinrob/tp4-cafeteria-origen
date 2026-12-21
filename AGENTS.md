# AGENTS.md · Cafetería Origen (TP Final GraphQL)

Contexto y reglas para cualquier agente de IA (Claude Code, OpenCode u otro) que trabaje en este repositorio. Las reglas marcadas como **obligatorias** no se negocian: si un pedido las contradice, el agente se detiene y lo avisa.

## Qué es el proyecto

La API de Cafetería Origen se migra de REST a GraphQL sin reabrir ninguna de las 24 fallas de seguridad corregidas en el TP4. La consigna completa está en el enunciado del TP final, y el reparto del trabajo en `PLAN-DE-TRABAJO.md`.

## Stack

| Pieza | Versión / herramienta |
| --- | --- |
| Runtime | Node ≥ 22, TypeScript con `"strict": true`, ejecutado con `tsx` |
| Servidor | Express 4 + Apollo Server 4 (`@apollo/server`, `expressMiddleware`) + `graphql` 16 |
| Tipos | GraphQL Code Generator (`typescript` + `typescript-resolvers`) |
| Base | PostgreSQL 16 en Docker; PGlite en memoria para los tests (`DB_DRIVER=pglite`) |
| Validación | Zod 4 dentro de los resolvers de mutación |
| N+1 | DataLoader, un juego de loaders por petición |
| Tests | Vitest (unit, resolvers, integración, seguridad) + Supertest; Playwright para E2E |
| SDD | **OpenSpec**: cada cambio en `openspec/changes/<cambio>/` (proposal, design, tasks y specs) |

Todas las versiones están fijadas en `package.json`. No se agregan dependencias sin avisarle al grupo.

## Estructura

```
src/graphql/
  schema.graphql      ← contrato y ÚNICA fuente de verdad de los tipos
  generated/tipos.ts  ← generado por `npm run codegen` (no se edita ni se commitea)
  resolvers/          ← un archivo por tipo, cada uno con su dueño (ver el encabezado)
    index.ts          ← junta los resolvers; falla si un campo se define dos veces
    enums.ts          ← EXPRESO <-> 'espresso', PENDIENTE <-> 'abierto', ADMIN <-> 'admin'
  contexto.ts         ← usuario de la sesión, ctx.sesion (login/logout), loaders, ip
  loaders.ts          ← DataLoaders
  seguridad.ts        ← formatError y reglas de validación (profundidad, costo, alias)
  errores.ts          ← errorEntrada, noEncontrado, noAutenticado, prohibido, demasiadosIntentos
  autorizacion.ts     ← requiereSesion, requiereRol
  validacion.ts       ← validar(esquemaZod, datos) -> BAD_USER_INPUT
src/services/         ← lógica de negocio y SQL (se conserva del TP4)
tests/unit/ tests/resolvers/ tests/integracion/ tests/seguridad/ tests/e2e/
tests/apoyo/graphql.ts ← contextoDePrueba(rol), ejecutar(), postGraphql(), codigoDeError()
```

## Comandos

```
npm run codegen          # regenera los tipos desde schema.graphql
npm run typecheck        # tsc --noEmit (corre codegen antes)
npm test                 # unit + resolvers + integración, sin Docker
npm run test:seguridad   # batería de seguridad del TP4 + fallas 25 a 32
npm run check:security   # checklist estático del TP4
npm run test:e2e         # Playwright
```

Antes de dar una tarea por terminada, el agente corre `npm run typecheck`, `npm test`, `npm run test:seguridad` y `npm run check:security`, y los cuatro tienen que estar en verde.

## Flujo de trabajo: SDD → TDD (obligatorio)

1. **Spec primero.** Ninguna funcionalidad se implementa sin una especificación aprobada por el grupo en un PR. La spec incluye: criterios de aceptación numerados (`CA-1`, `CA-2`…) en formato Dado / Cuando / Entonces, el fragmento de SDL, los casos de error con su `extensions.code`, el diseño (resolvers, servicios, loaders, Zod, riesgos de seguridad) y tareas chicas, cada una con su test.
2. **Test en rojo.** Cada CA se convierte en al menos un test, y el nombre del test lo referencia: `CA-3: rechaza cantidad 0 con BAD_USER_INPUT`. Se commitea fallando.
3. **Código en verde.** La implementación mínima que pone los tests en verde.
4. **Refactor**, si hace falta, con los tests en verde.

Orden de commits de cada funcionalidad:

```
spec: <funcionalidad>
test: <funcionalidad> (rojo)
feat: <funcionalidad> (verde)
refactor: <funcionalidad>
```

### Los tests no se tocan para que pasen (obligatorio)

**El agente nunca modifica, borra, saltea (`.skip`, `.todo`) ni debilita un test para que pase.** Si un test parece estar mal, se detiene y lo dice. Primero se corrige la especificación, en un commit propio (`spec: corrige CA-n de <funcionalidad>`), y recién después el test, que tiene que seguir reflejando la spec.

## Reglas de código (obligatorias)

- **Sin `any`**, tampoco en los resolvers ni en los tests. Se usan los tipos generados (`Resolvers`, `QueryResolvers`…) y `unknown` cuando hace falta.
- **El esquema manda.** Primero se cambia `schema.graphql`, después se corre `npm run codegen`, y recién ahí el código. Nunca se escriben a mano tipos que dupliquen el esquema.
- **Resolvers delgados:** validan la entrada con `validar()` + Zod, controlan el rol con `requiereRol()` y llaman a `src/services/`. La lógica de negocio (precios con `calcularPrecio()`, totales, transiciones de estado) vive en los servicios.
- **Consultas siempre parametrizadas** (`$1`, `$2`…). Nunca se concatenan valores en SQL, tampoco en `ORDER BY` ni en `LIMIT`: para eso se usan listas blancas.
- **Errores con `extensions.code`:** se lanzan con los helpers de `errores.ts`. Un error esperado nunca termina como `INTERNAL_SERVER_ERROR`. Los mensajes van en castellano y **no repiten la entrada del usuario**.
- **Autorización en el resolver de cada campo sensible**, no solo en la query raíz ni en el front (fallas 18-19 y 30).
- **Front:** solo `public/js/graphql.js` hace `fetch`. Operaciones con nombre, definidas como constantes, con los valores **siempre en variables** y nunca interpolados en el texto de la consulta. Los mensajes se muestran con `textContent`, nunca con `innerHTML`.
- **Nada de diagnósticos:** no se agregan queries, rutas ni logs que expongan variables de entorno, SQL o stack traces.

## Límites de seguridad que no se pueden aflojar

| Control | Valor |
| --- | --- |
| Tamaño del body | 100 KB (falla 32) |
| Profundidad de consulta | máximo 6 (falla 27) |
| Operaciones por petición (batching) | deshabilitado o máximo 5 (falla 29) |
| Alias por operación | con límite (falla 26) |
| Costo por operación / `limit` de listas | con límite (falla 28) |
| Introspección y sugerencias | deshabilitadas con `NODE_ENV=production` (fallas 25 y 31) |
| `csrfPrevention` de Apollo | siempre activo (falla 8) |
| Rate limit de login | contado por intento de login, no por petición HTTP (fallas 12 y 26) |
| `probarConexion` | host en lista blanca y sin shell (falla 20) |
| Usuario de la base | `origen_app`, nunca superusuario (falla 24) |

Si una tarea requiere subir alguno de estos valores, el agente se detiene y lo consulta.

## Todo se hace contra localhost

Las fallas se observan a mano en `localhost`. **No se escriben scripts que automaticen ataques.** Los tests de seguridad verifican que la defensa funciona, no son herramientas de ataque.
