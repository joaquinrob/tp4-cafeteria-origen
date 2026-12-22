# Esquema oculto en produccion y limite de alias

## ADDED Requirements

### Requirement: Introspeccion cerrada en produccion (falla 25)

#### Scenario: CA-1 sin __schema en produccion
- **Dado** el servidor con `NODE_ENV=production`
- **Cuando** se consulta `{ __schema { types { name } } }`
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED` y la respuesta no contiene `cambiarRol` ni `probarConexion`

#### Scenario: CA-2 sin __type en produccion
- **Dado** el servidor con `NODE_ENV=production`
- **Cuando** se consulta `{ __type(name: "Mutation") { fields { name } } }`
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED`

#### Scenario: CA-3 en desarrollo y test sigue abierta
- **Dado** el servidor con `NODE_ENV=development` o `test`
- **Cuando** se consulta `{ __schema { queryType { name } } }`
- **Entonces** responde `Query`

#### Scenario: CA-4 __typename sigue funcionando
- **Dado** el servidor con `NODE_ENV=production`
- **Cuando** se consulta `{ __typename }`
- **Entonces** responde `Query` (no es introspeccion del esquema)

### Requirement: Sin sugerencias en produccion (falla 31)

#### Scenario: CA-5 un campo mal escrito no revela el nombre real
- **Dado** el servidor con `NODE_ENV=production`
- **Cuando** se envia `mutation M { cambiarRo }`
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED` y el mensaje no contiene `Did you mean` ni `cambiarRol`

#### Scenario: CA-6 un argumento mal escrito tampoco
- **Dado** el servidor con `NODE_ENV=production`
- **Cuando** se envia `query Q { productos(filtr: {}) { id } }`
- **Entonces** el mensaje no contiene `Did you mean` ni `filtro`

#### Scenario: CA-7 en desarrollo las sugerencias ayudan
- **Dado** el servidor con `NODE_ENV=development`
- **Cuando** se envia `mutation M { cambiarRo }`
- **Entonces** el mensaje sugiere `cambiarRol`

### Requirement: Limite de alias por operacion (falla 26)

#### Scenario: CA-8 hasta 10 alias se aceptan
- **Dado** el servidor levantado
- **Cuando** llega una operacion con 10 alias
- **Entonces** se ejecuta normalmente

#### Scenario: CA-9 mas de 10 alias se rechazan sin ejecutar
- **Dado** el servidor levantado
- **Cuando** llega una operacion con 11 `login` con alias
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED` con el mensaje `La operacion tiene demasiados alias (maximo 10).` y no se cuenta ningun intento de login

#### Scenario: CA-10 los alias dentro de fragmentos tambien cuentan
- **Dado** el servidor levantado
- **Cuando** llega una operacion con 6 alias en la operacion y 6 en un fragmento
- **Entonces** se rechaza con `GRAPHQL_VALIDATION_FAILED`

#### Scenario: CA-11 las pantallas reales no se ven afectadas
- **Dado** el servidor levantado
- **Cuando** la barra pide `ColaDeLaBarra` (2 alias)
- **Entonces** la operacion pasa la validacion

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Introspeccion en produccion, campo inexistente, mas de 10 alias | `GRAPHQL_VALIDATION_FAILED` |
