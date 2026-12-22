# Entorno de test

## SDL (solo con NODE_ENV=test)

```graphql
extend type Mutation {
  "Solo NODE_ENV=test. Borra pedidos y resenas, restaura roles y cierra sesiones."
  resetear: Boolean!
  "Solo NODE_ENV=test. Carga catalogo, usuarios, una resena y el pedido de ejemplo."
  sembrar: Boolean!
}
```

## ADDED Requirements

### Requirement: Resetear la base en test

#### Scenario: CA-1 resetear borra pedidos y resenas
- **Dado** una base con pedidos y resenas, y `NODE_ENV=test`
- **Cuando** se llama a `resetear`
- **Entonces** devuelve `true` y no quedan pedidos, items ni resenas

#### Scenario: CA-2 resetear restaura los roles de la carga inicial
- **Dado** que al usuario `cliente` se le cambio el rol a ADMIN
- **Cuando** se llama a `resetear`
- **Entonces** `cliente` vuelve a tener el rol CLIENTE

#### Scenario: CA-3 resetear cierra las sesiones abiertas
- **Dado** una sesion abierta
- **Cuando** se llama a `resetear`
- **Entonces** no queda ninguna sesion guardada

#### Scenario: CA-8 resetear borra los intentos de login
- **Dado** una cuenta bloqueada por 5 logins fallidos
- **Cuando** se llama a `resetear`
- **Entonces** la cuenta puede iniciar sesion

### Requirement: Sembrar datos conocidos en test

#### Scenario: CA-4 sembrar carga los datos de ejemplo
- **Dado** una base recien reseteada
- **Cuando** se llama a `sembrar`
- **Entonces** devuelve `true`, el catalogo tiene sus 20 productos, hay una resena y un
  pedido PENDIENTE de la mesa 4 con total 17220

#### Scenario: CA-5 resetear y sembrar dejan siempre el mismo estado
- **Dado** cualquier estado de la base
- **Cuando** se llama a `resetear` y despues a `sembrar`, dos veces seguidas
- **Entonces** las dos veces quedan la misma cantidad de productos, usuarios, pedidos y resenas

### Requirement: Las mutaciones no existen fuera de test

#### Scenario: CA-6 en produccion no estan en el esquema
- **Dado** `NODE_ENV=production`
- **Cuando** alguien manda `mutation { resetear }` o `mutation { sembrar }`
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED` y la base no cambia

#### Scenario: CA-7 en desarrollo tampoco estan
- **Dado** `NODE_ENV=development`
- **Cuando** alguien manda `mutation { resetear }`
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED`

## Errores

| Caso | `extensions.code` |
| --- | --- |
| La mutacion se pide fuera de test | `GRAPHQL_VALIDATION_FAILED` |
