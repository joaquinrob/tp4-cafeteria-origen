# Diseno · F1 Endpoint unico

## Middleware HTTP (`src/graphql/servidor.ts`)

`middlewareGraphql()` pasa a devolver una cadena de middlewares para `/graphql`:

```
soloPost          -> si req.method !== 'POST': 405, Allow: POST, error GraphQL METHOD_NOT_ALLOWED
express.json({ limit: '100kb' })
errorDeTamano     -> si el parser falla con 413: error GraphQL PAYLOAD_TOO_LARGE
apollo            -> expressMiddleware(...)
```

`app.ts` monta `/graphql` ANTES del `express.json` global, asi el limite de
`/graphql` es el propio y no depende del orden de otros middlewares. Cualquier
otro error del parser (JSON mal formado) responde `400` en formato GraphQL.

## Opciones de Apollo

```ts
csrfPrevention: true,
allowBatchedHttpRequests: false,   // falla 29, explicito aunque sea el valor por defecto
```

## Riesgos de seguridad

- CSRF (falla 8): ni GET ni formularios simples llegan a ejecutar nada.
- Falla 29: con el batching apagado, el limite de alias (falla 26) y el de
  intentos de login (F8) no se pueden esquivar mandando muchas operaciones.
- Falla 32: el limite se aplica antes de parsear el documento GraphQL.
- Cache HTTP: sin GET se pierde la cache del navegador para consultas
  publicas; queda anotado en REST-VS-GRAPHQL.md.
