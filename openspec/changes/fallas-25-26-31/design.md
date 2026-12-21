# Diseno · Fallas 25, 26 y 31

## Opciones de Apollo (`src/graphql/servidor.ts`)

```ts
const enProduccion = process.env.NODE_ENV === 'production';
new ApolloServer({
  introspection: !enProduccion,                       // falla 25
  hideSchemaDetailsFromClientErrors: enProduccion,    // falla 31
  validationRules: reglasDeValidacion,                // incluye limiteDeAlias (falla 26)
  plugins: [ApolloServerPluginLandingPageDisabled()], // sin Sandbox (F1)
});
```

El entorno se lee al construir el servidor (igual que las mutaciones de test),
asi los tests pueden armar un servidor "de produccion" cambiando `NODE_ENV`.

## Regla `limiteDeAlias` (`src/graphql/seguridad.ts`)

```ts
export const MAX_ALIAS = 10;
export function limiteDeAlias(maximo = MAX_ALIAS): ValidationRule
```

Recorre el documento con un visitor de `graphql` y cuenta los `Field` con
`alias`, en operaciones y fragmentos. Si supera el maximo, reporta un
`GraphQLError` en la validacion: la operacion no se ejecuta (y por eso tampoco
cuenta intentos de login). Contar en el documento completo es mas estricto que
contar por operacion, pero con el batching apagado cada peticion trae un solo
documento.

## Riesgos de seguridad

- Ocultar el esquema no es una defensa en si misma (el front publica sus
  operaciones): la autorizacion por resolver sigue siendo la que protege. Esto
  solo le quita al atacante el mapa completo.
- El limite de alias convive con el limite por intento de login: aunque alguien
  mande 10 alias, cada `login` pasa por el contador.
