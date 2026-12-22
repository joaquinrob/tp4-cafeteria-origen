# Endpoint unico

## ADDED Requirements

### Requirement: Solo POST /graphql (F1)

#### Scenario: CA-1 una consulta por POST
- **Dado** el servidor levantado
- **Cuando** se hace `POST /graphql` con `Content-Type: application/json` y `query Minima { __typename }`
- **Entonces** responde `200` con `{ "data": { "__typename": "Query" } }`

#### Scenario: CA-2 una mutacion nunca por GET
- **Dado** el servidor levantado
- **Cuando** se hace `GET /graphql?query=mutation Salir { logout }`, aun con el header `apollo-require-preflight`
- **Entonces** responde `405` y no se ejecuta la mutacion (una sesion abierta sigue abierta)

#### Scenario: CA-3 tampoco consultas por GET
- **Dado** el servidor levantado
- **Cuando** se hace `GET /graphql?query={__typename}` con el header `apollo-require-preflight`
- **Entonces** responde `405`, con el header `Allow: POST`

#### Scenario: CA-4 sin Sandbox
- **Dado** el servidor levantado, en cualquier entorno
- **Cuando** un navegador hace `GET /graphql` con `Accept: text/html`
- **Entonces** responde `405` y el cuerpo no es una pagina HTML

#### Scenario: CA-5 csrfPrevention (falla 8)
- **Dado** el servidor levantado
- **Cuando** llega un `POST /graphql` "simple" con `Content-Type: text/plain` y sin header propio
- **Entonces** responde `400` y no se ejecuta la operacion

### Requirement: Sin batching (falla 29)

#### Scenario: CA-6 un arreglo de operaciones se rechaza
- **Dado** el servidor levantado
- **Cuando** llega un `POST /graphql` cuyo body es un arreglo de 2 operaciones
- **Entonces** responde `400` y ninguna se ejecuta

#### Scenario: CA-7 tampoco un arreglo de 500
- **Dado** el servidor levantado
- **Cuando** llega un `POST /graphql` con un arreglo de 500 `login` con contrasenas equivocadas
- **Entonces** responde `400` y no se cuenta ningun intento de login

### Requirement: Tamano maximo del body (falla 32)

#### Scenario: CA-8 body de mas de 100 KB
- **Dado** el servidor levantado
- **Cuando** llega un `POST /graphql` de 150 KB
- **Entonces** responde `413` con `errors[0].extensions.code = "PAYLOAD_TOO_LARGE"`, sin `data`, y el mensaje no repite el contenido

#### Scenario: CA-9 el servidor sigue atendiendo
- **Dado** que se rechazo un body de 150 KB
- **Cuando** llega una consulta normal
- **Entonces** responde `200`

#### Scenario: CA-10 un body grande pero dentro del limite pasa
- **Dado** el servidor levantado
- **Cuando** llega un `POST /graphql` de 90 KB (una consulta valida con un comentario largo)
- **Entonces** no responde `413`

### Requirement: Los errores de la consulta no repiten los valores (fallas 5-7)

Los errores que arma `graphql` copian en el mensaje el valor recibido y estan en
ingles. Los nombres de campos y tipos se conservan: solo admiten letras, numeros
y guion bajo, asi que no pueden llevar HTML.

#### Scenario: CA-11 una variable de tipo equivocado
- **Dado** el servidor levantado
- **Cuando** llega `crearPedido` con `mesaId: "<script>"` en las variables
- **Entonces** recibe `BAD_USER_INPUT` con un mensaje en castellano que no contiene `<script>`

#### Scenario: CA-12 un valor escrito en la consulta, un error de sintaxis o una operacion inexistente
- **Dado** el servidor levantado
- **Cuando** el texto `<script>` llega como literal de tipo equivocado, como error de sintaxis o en `operationName`
- **Entonces** el mensaje esta en castellano y no contiene `<script>`

## Errores

| Caso | HTTP | `extensions.code` |
| --- | --- | --- |
| Metodo distinto de POST | 405 | `METHOD_NOT_ALLOWED` |
| Sin header de CSRF / batching | 400 | (los de Apollo) |
| Body de mas de 100 KB | 413 | `PAYLOAD_TOO_LARGE` |
