# F1 · Endpoint unico (y fallas 29 y 32)

Responsable: Garcia

## Por que

Toda la API vive en `POST /graphql`. Un unico endpoint simplifica el front,
pero concentra el riesgo en la capa HTTP: si acepta mutaciones por `GET`, un
link o una imagen de otro sitio las dispara (CSRF); si acepta arreglos de
operaciones, un solo POST trae cientos (falla 29); y si no limita el tamano
del body, un documento de varios MB satura el parser (falla 32).

## Que cambia

- `/graphql` solo acepta `POST`. Cualquier otro metodo responde `405` sin
  ejecutar nada, y nunca se sirve el Sandbox ni otra pagina.
- `csrfPrevention` de Apollo sigue activo (falla 8 del TP4).
- Batching deshabilitado en forma explicita (`allowBatchedHttpRequests: false`):
  un arreglo de operaciones responde `400` (falla 29).
- Body de `/graphql` limitado a 100 KB: mas grande responde `413` con un
  error en formato GraphQL (falla 32).

## Impacto

- `src/graphql/servidor.ts` (middleware HTTP y opciones de Apollo).
- `src/app.ts` (el parser de JSON de `/graphql` pasa al middleware).
- No cambia `schema.graphql`.
