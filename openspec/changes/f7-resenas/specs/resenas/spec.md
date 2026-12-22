# Resenas

## SDL

```graphql
type Resena {
  id: ID!
  autor: String!
  texto: String!
  puntaje: Int!
  creadaEn: String!
}

type Query {
  resenas: [Resena!]!
}

type Mutation {
  "Usuario logueado."
  crearResena(texto: String!, puntaje: Int!): Resena!
}
```

## ADDED Requirements

### Requirement: Listar resenas en forma publica

#### Scenario: CA-1 un anonimo ve las resenas
- **Dado** dos resenas guardadas
- **Cuando** un visitante sin sesion consulta `resenas`
- **Entonces** recibe ambas, de la mas nueva a la mas vieja, con `autor`, `texto`, `puntaje` y `creadaEn`

#### Scenario: CA-2 la fecha viaja en ISO 8601
- **Dado** una resena guardada
- **Cuando** se consulta `resenas { creadaEn }`
- **Entonces** `creadaEn` es una fecha ISO 8601 valida

### Requirement: Crear una resena con sesion

El autor es el nombre del usuario de la sesion (o su usuario si no tiene nombre).
No existe un argumento `autor`: el cliente no puede firmar con otro nombre.

#### Scenario: CA-3 un cliente logueado publica una resena
- **Dado** un usuario CLIENTE con sesion
- **Cuando** llama a `crearResena(texto: "Muy rico", puntaje: 5)`
- **Entonces** recibe la resena con su nombre como autor, el texto y el puntaje, y aparece en `resenas`

#### Scenario: CA-4 un anonimo no puede publicar
- **Dado** un visitante sin sesion
- **Cuando** llama a `crearResena`
- **Entonces** recibe `UNAUTHENTICATED` y no se guarda nada

#### Scenario: CA-5 texto vacio
- **Dado** un usuario con sesion
- **Cuando** manda un texto vacio o con solo espacios
- **Entonces** recibe `BAD_USER_INPUT`

#### Scenario: CA-6 largo maximo del texto
- **Dado** un usuario con sesion
- **Cuando** manda un texto de 501 caracteres
- **Entonces** recibe `BAD_USER_INPUT`, y con 500 caracteres la resena se guarda

#### Scenario: CA-7 puntaje fuera de rango
- **Dado** un usuario con sesion
- **Cuando** manda puntaje 0 o 6
- **Entonces** recibe `BAD_USER_INPUT`, y con 1 o 5 la resena se guarda

#### Scenario: CA-8 el texto se guarda tal cual
- **Dado** un usuario con sesion
- **Cuando** publica el texto `<img src=x onerror=alert(1)>`
- **Entonces** la API lo devuelve exactamente igual (sin escapar): el escape es responsabilidad del front

#### Scenario: CA-9 los errores no repiten la entrada
- **Dado** un usuario con sesion
- **Cuando** manda un texto de 501 caracteres que empieza con `<script>`
- **Entonces** el mensaje de error no contiene `<script>`

#### Scenario: CA-10 los espacios y saltos de linea tambien se conservan
- **Dado** un usuario con sesion
- **Cuando** publica un texto que empieza y termina con espacios o saltos de linea
- **Entonces** se guarda y se devuelve sin recortar

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Sin sesion | `UNAUTHENTICATED` |
| Texto vacio o de mas de 500 caracteres, puntaje fuera de 1 a 5 | `BAD_USER_INPUT` |
