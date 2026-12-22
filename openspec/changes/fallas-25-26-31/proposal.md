# Fallas 25, 26 y 31 · Introspeccion, alias y sugerencias

Responsable: Garcia

## Por que

Tres fallas propias de GraphQL que le cuentan al atacante como es la API o le
permiten multiplicar una operacion:

- **25 · Introspeccion abierta en produccion:** con `__schema` cualquiera
  descarga el esquema completo, incluidas las operaciones de administracion.
- **26 · Abuso de alias:** una sola operacion puede repetir el mismo campo con
  cientos de alias (por ejemplo, `login`) y esquivar limites pensados por
  peticion. El limite de intentos ya se cuenta por intento (F8); falta acotar
  cuantos alias trae una operacion.
- **31 · Mensajes que filtran el esquema:** los errores de validacion sugieren
  nombres parecidos («Did you mean "cambiarRol"?») y revelan operaciones aunque
  la introspeccion este cerrada.

## Que cambia

- Con `NODE_ENV=production`: `introspection: false` y
  `hideSchemaDetailsFromClientErrors: true` (sin sugerencias).
- En cualquier entorno: una regla de validacion rechaza las operaciones con
  mas de 10 alias.
- El Sandbox ya quedo deshabilitado en F1.

## Impacto

- `src/graphql/seguridad.ts` (regla `limiteDeAlias`).
- `src/graphql/servidor.ts` (opciones segun el entorno).
- No cambia `schema.graphql`.
