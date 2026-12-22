# Diseno · Entorno de test

## Esquema

`src/graphql/schema.test.graphql` tiene solo el `extend type Mutation`.
`crearServidorApollo()` decide al construirse, leyendo `process.env.NODE_ENV`:

```ts
const enTest = process.env.NODE_ENV === 'test';
typeDefs  = enTest ? [esquema, esquemaTest] : esquema
resolvers = enTest ? combinarResolvers([resolvers, testResolvers]) : resolvers
```

Que la mutacion no exista es mas fuerte que controlarla en el resolver: en
produccion ni siquiera aparece en la introspeccion ni en las sugerencias.
Igual, el resolver vuelve a mirar `NODE_ENV` antes de tocar la base (defensa en
profundidad, por si alguien arma el servidor a mano).

Los tipos de `resetear` y `sembrar` no salen de codegen porque no estan en
`schema.graphql`; se escriben como funciones que devuelven `Promise<boolean>`.

## Servicio (`src/services/datos-de-prueba.service.ts`)

```
resetear()
  DELETE FROM pedido_items; DELETE FROM pedidos; DELETE FROM comentarios
  UPDATE usuarios SET rol = $1 WHERE username = $2   (por cada usuario inicial)
  sesiones.clear()

sembrar()
  inicializarBase()                       (catalogo y usuarios, idempotente)
  INSERT de una resena de ejemplo
  pedidos.crear({ mesa: '4', items: 2 x Espresso Mediano Colombia + 1 x Muffin })
```

No se usa `TRUNCATE` ni `ALTER SEQUENCE` porque el usuario `origen_app` no tiene
esos permisos (falla 24): los ids siguen creciendo entre tests, asi que los E2E
no dependen de ids fijos.

## Riesgos de seguridad

- Borrado de datos en produccion: mitigado porque la mutacion no esta en el esquema.
- Falla 25 (introspeccion): en produccion no aparece en el esquema publicado.
- El script de Playwright arranca el servidor con `NODE_ENV=test` y la base PGlite
  en memoria, nunca contra la base de Docker.
