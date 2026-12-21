# Administracion

## SDL

```graphql
type Usuario { id: ID! usuario: String! rol: Rol! }
type ReporteOrigen { origen: String! unidades: Int! facturado: Int! }

type Query {
  "ADMIN."
  reportePorOrigen(desde: String, hasta: String): [ReporteOrigen!]!
  "ADMIN."
  usuarios: [Usuario!]!
}

type Mutation {
  "ADMIN. Nadie puede cambiarse su propio rol."
  cambiarRol(usuarioId: ID!, rol: Rol!): Usuario!
  "ADMIN. El host se valida contra una lista blanca."
  probarConexion(host: String!): Boolean!
}
```

## ADDED Requirements

### Requirement: Solo ADMIN (fallas 18-19)

#### Scenario: CA-1 anonimo
- **Dado** un visitante sin sesion
- **Cuando** llama a `usuarios`, `reportePorOrigen`, `cambiarRol` o `probarConexion`
- **Entonces** recibe `UNAUTHENTICATED`

#### Scenario: CA-2 personal sin rol ADMIN
- **Dado** un CLIENTE, un MOZO o un BARISTA con sesion
- **Cuando** llama a cualquiera de las cuatro operaciones
- **Entonces** recibe `FORBIDDEN`, y en el caso de `cambiarRol` el rol no cambia

### Requirement: Listar usuarios

#### Scenario: CA-3 el admin ve los usuarios sin contrasenas
- **Dado** un ADMIN con sesion
- **Cuando** consulta `usuarios { id usuario rol }`
- **Entonces** recibe todos los usuarios ordenados por id, con el rol como enum (`ADMIN`, `BARISTA`...), y el tipo `Usuario` no tiene ningun campo de contrasena

### Requirement: Cambiar el rol

#### Scenario: CA-4 cambio de rol
- **Dado** un ADMIN y un usuario CLIENTE
- **Cuando** el admin llama a `cambiarRol(usuarioId, rol: MOZO)`
- **Entonces** recibe el usuario con `rol: MOZO` y el cambio queda guardado

#### Scenario: CA-5 nadie se cambia su propio rol (falla 19)
- **Dado** un ADMIN con sesion
- **Cuando** llama a `cambiarRol` con su propio id
- **Entonces** recibe `FORBIDDEN` y su rol no cambia

#### Scenario: CA-6 usuario inexistente
- **Dado** un ADMIN
- **Cuando** llama a `cambiarRol` con un id que no existe
- **Entonces** recibe `NOT_FOUND`

#### Scenario: CA-7 id invalido
- **Dado** un ADMIN
- **Cuando** llama a `cambiarRol` con `usuarioId: "abc"` o `"0"`
- **Entonces** recibe `BAD_USER_INPUT`

#### Scenario: CA-8 se cierran las sesiones del usuario modificado
- **Dado** un usuario con una sesion abierta
- **Cuando** un ADMIN le cambia el rol
- **Entonces** su sesion deja de valer y tiene que volver a iniciar sesion

### Requirement: Reporte por origen

Suma, por origen del cafe (`variedad`), las unidades vendidas y lo facturado
(`cantidad * precio_unitario`). No incluye pasteleria (no tiene origen) ni
pedidos cancelados. `desde` y `hasta` son fechas `AAAA-MM-DD` opcionales y se
incluyen ambas puntas.

#### Scenario: CA-9 reporte sin filtros
- **Dado** el pedido de ejemplo (2 expresos medianos de Colombia y un muffin)
- **Cuando** un ADMIN consulta `reportePorOrigen`
- **Entonces** recibe `{ origen: "Colombia", unidades: 2, facturado: 14720 }` y ninguna fila de pasteleria

#### Scenario: CA-10 filtro por fechas
- **Dado** pedidos de distintos dias
- **Cuando** se consulta con `desde` y `hasta`
- **Entonces** solo cuentan los pedidos creados en ese rango

#### Scenario: CA-11 fecha invalida
- **Dado** un ADMIN
- **Cuando** manda `desde: "ayer"` o `hasta: "2026-13-45"`
- **Entonces** recibe `BAD_USER_INPUT`

#### Scenario: CA-12 sin inyeccion SQL (falla 2)
- **Dado** un ADMIN
- **Cuando** manda `desde: "2026-01-01' UNION SELECT username, 1, 1 FROM usuarios --"`
- **Entonces** recibe `BAD_USER_INPUT` y nunca aparecen datos de otra tabla

### Requirement: Probar conexion (falla 20)

#### Scenario: CA-13 host permitido
- **Dado** un ADMIN
- **Cuando** llama a `probarConexion(host: "localhost")`
- **Entonces** se ejecuta `ping` con `spawn`, los argumentos separados y `shell: false`, y recibe `true` si respondio o `false` si no

#### Scenario: CA-14 host fuera de la lista blanca
- **Dado** un ADMIN
- **Cuando** manda `host: "127.0.0.1; cat /etc/passwd"` o `"8.8.8.8"`
- **Entonces** recibe `BAD_USER_INPUT` con el mensaje `Host no permitido.`, que no repite el host ni lista los permitidos, y no se ejecuta ningun comando

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Sin sesion | `UNAUTHENTICATED` |
| Sesion sin rol ADMIN; cambiarse el propio rol | `FORBIDDEN` |
| Usuario inexistente en `cambiarRol` | `NOT_FOUND` |
| Id invalido, fecha invalida, host no permitido | `BAD_USER_INPUT` |
