# Cola de la barra

## SDL

```graphql
type Query {
  "BARISTA, MOZO, ADMIN."
  pedidos(mesaId: Int, estado: EstadoPedido): [Pedido!]!
}

type Mutation {
  "BARISTA, ADMIN."
  cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido!
}
```

## ADDED Requirements

### Requirement: Listar pedidos solo para el personal

`pedidos` devuelve los pedidos ordenados del mas viejo al mas nuevo (la cola se
atiende por orden de llegada). Los filtros son opcionales y se combinan.

#### Scenario: CA-1 la barista filtra por estado
- **Dado** un pedido PENDIENTE y otro EN_PREPARACION
- **Cuando** una barista consulta `pedidos(estado: PENDIENTE)`
- **Entonces** recibe solo los pedidos PENDIENTE, del mas viejo al mas nuevo

#### Scenario: CA-2 sin filtros devuelve todos
- **Dado** pedidos en distintos estados
- **Cuando** una barista consulta `pedidos` sin argumentos
- **Entonces** recibe todos los pedidos

#### Scenario: CA-3 filtro por mesa
- **Dado** pedidos de la mesa 4 y de la mesa 7
- **Cuando** una barista consulta `pedidos(mesaId: 7)`
- **Entonces** recibe solo los pedidos de la mesa 7

#### Scenario: CA-4 un anonimo no puede listar
- **Dado** un visitante sin sesion
- **Cuando** consulta `pedidos`
- **Entonces** recibe `UNAUTHENTICATED` y ningun dato

#### Scenario: CA-5 un cliente no puede listar
- **Dado** un usuario con rol CLIENTE
- **Cuando** consulta `pedidos`
- **Entonces** recibe `FORBIDDEN`

#### Scenario: CA-6 el mozo y el admin pueden listar
- **Dado** un usuario MOZO o ADMIN
- **Cuando** consulta `pedidos`
- **Entonces** recibe la lista sin errores

#### Scenario: CA-7 mesa invalida
- **Dado** una barista
- **Cuando** consulta `pedidos(mesaId: 0)`
- **Entonces** recibe `BAD_USER_INPUT`

### Requirement: Cambiar el estado con transiciones validas

Transiciones permitidas:

| Desde | Hacia |
| --- | --- |
| PENDIENTE | EN_PREPARACION, CANCELADO |
| EN_PREPARACION | LISTO |
| LISTO | ENTREGADO |
| ENTREGADO | (ninguna) |
| CANCELADO | (ninguna) |

#### Scenario: CA-8 la barista empieza a preparar un pedido
- **Dado** un pedido PENDIENTE
- **Cuando** una barista llama a `cambiarEstadoPedido(id, EN_PREPARACION)`
- **Entonces** recibe el pedido con estado EN_PREPARACION y el cambio queda guardado

#### Scenario: CA-9 recorrido completo hasta ENTREGADO
- **Dado** un pedido EN_PREPARACION
- **Cuando** se lo pasa a LISTO y despues a ENTREGADO
- **Entonces** cada paso devuelve el estado nuevo

#### Scenario: CA-10 cancelar un pedido pendiente
- **Dado** un pedido PENDIENTE
- **Cuando** un admin lo pasa a CANCELADO
- **Entonces** recibe el pedido con estado CANCELADO

#### Scenario: CA-11 transicion invalida
- **Dado** un pedido PENDIENTE
- **Cuando** se lo intenta pasar a LISTO (o un pedido EN_PREPARACION a CANCELADO, o uno ENTREGADO a PENDIENTE)
- **Entonces** recibe `BAD_USER_INPUT` con un mensaje que no repite la entrada, y el estado no cambia

#### Scenario: CA-12 pedido inexistente
- **Dado** un id que no corresponde a ningun pedido
- **Cuando** una barista llama a `cambiarEstadoPedido`
- **Entonces** recibe `NOT_FOUND`

#### Scenario: CA-13 id mal formado
- **Dado** el id `"abc"`
- **Cuando** una barista llama a `cambiarEstadoPedido`
- **Entonces** recibe `BAD_USER_INPUT`

#### Scenario: CA-14 solo BARISTA y ADMIN cambian estados
- **Dado** un pedido PENDIENTE
- **Cuando** lo intenta cambiar un anonimo, un cliente o un mozo
- **Entonces** el anonimo recibe `UNAUTHENTICATED`, el cliente y el mozo `FORBIDDEN`, y el estado no cambia

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Sin sesion | `UNAUTHENTICATED` |
| Rol que no alcanza | `FORBIDDEN` |
| Transicion invalida, id mal formado, mesa invalida | `BAD_USER_INPUT` |
| Pedido inexistente | `NOT_FOUND` |
