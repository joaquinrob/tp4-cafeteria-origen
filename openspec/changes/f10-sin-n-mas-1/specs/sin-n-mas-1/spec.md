# Sin N+1

## SDL

Ya está en `schema.graphql`; esta spec implementa `Mesa.pedidos` sin cambiar el esquema.
`limit` y `offset` los agrega la falla 28, y el control de rol la falla 30.

```graphql
type Mesa {
  id: ID!
  numero: Int!
  "Solo personal (BARISTA, MOZO, ADMIN). Ver falla 30."
  pedidos(estado: EstadoPedido): [Pedido!]!
}

type Pedido {
  id: ID!
  "null = para retirar en la barra."
  mesa: Mesa
  estado: EstadoPedido!
  items: [ItemPedido!]!
  total: Int!
  creadoEn: String!
}
```

## ADDED Requirements

### Requirement: Pedidos de una mesa

`Mesa.pedidos` devuelve los pedidos de esa mesa, del más nuevo al más viejo, con un tope
de 20. El filtro `estado` es opcional. Todos los escenarios usan una sesión de barista:
el acceso del anónimo y del cliente lo define la falla 30.

#### Scenario: CA-1 la barista ve los pedidos de la mesa
- **Dado** tres pedidos de la mesa 4 y uno de la mesa 7
- **Cuando** una barista consulta `pedido(id) { mesa { numero pedidos { id } } }` con el
  id del último pedido de la mesa 4
- **Entonces** `mesa.numero` es 4 y `mesa.pedidos` trae los tres pedidos de la mesa 4, del
  más nuevo al más viejo, y ninguno de la mesa 7

#### Scenario: CA-2 filtro por estado
- **Dado** dos pedidos PENDIENTE y uno EN_PREPARACION de la mesa 4
- **Cuando** una barista consulta `mesa { pedidos(estado: PENDIENTE) { id estado } }`
- **Entonces** recibe solo los dos pedidos PENDIENTE

#### Scenario: CA-3 ningún pedido con ese estado
- **Dado** una mesa sin pedidos ENTREGADO
- **Cuando** una barista consulta `mesa { pedidos(estado: ENTREGADO) { id } }`
- **Entonces** recibe `[]`, sin errores

#### Scenario: CA-4 pedido para retirar en la barra
- **Dado** un pedido sin mesa
- **Cuando** una barista consulta `pedido(id) { mesa { pedidos { id } } }`
- **Entonces** `mesa` es `null`, sin errores, y se hace una sola consulta SQL (la del pedido)

#### Scenario: CA-5 tope de 20 pedidos por mesa
- **Dado** 21 pedidos de la mesa 9
- **Cuando** una barista consulta `mesa { pedidos { id } }` desde uno de ellos
- **Entonces** recibe los 20 más nuevos, y no el más viejo

#### Scenario: CA-6 la caché no pasa de una petición a otra
- **Dado** una consulta de `mesa { pedidos { id } }` de la mesa 4 que trae 3 pedidos
- **Cuando** se crea otro pedido para la mesa 4 y se repite la consulta en una petición nueva
- **Entonces** la segunda respuesta trae 4 pedidos

### Requirement: Cantidad fija de consultas SQL

La cantidad de consultas depende de los campos pedidos, nunca de la cantidad de pedidos,
ítems o mesas.

#### Scenario: CA-7 una mesa con dos filtros es una sola consulta
- **Dado** un pedido de la mesa 4
- **Cuando** una barista consulta
  `pedido(id) { mesa { pendientes: pedidos(estado: PENDIENTE) { id } todos: pedidos { id } } }`
- **Entonces** se hacen 2 consultas SQL: el pedido y los pedidos de la mesa, para las dos
  claves juntas

#### Scenario: CA-8 Mesa.pedidos de muchos pedidos en una consulta
- **Dado** 2 pedidos y después 20, repartidos en 10 mesas
- **Cuando** una barista consulta `pedidos { id mesa { numero pedidos { id } } }`
- **Entonces** las dos veces se hacen 2 consultas SQL: la lista y los pedidos de todas las
  mesas

#### Scenario: CA-9 los 20 pedidos de la consigna, por HTTP
- **Dado** 20 pedidos de las mesas 1 a 20, cada uno con 3 ítems de productos distintos, y
  una barista logueada con su cookie de sesión
- **Cuando** manda por `POST /graphql`
  `query ColaCompleta { pedidos { id mesa { numero } items { cantidad producto { nombre precio } } } }`
- **Entonces** recibe 20 pedidos con 60 ítems y se hacen exactamente 3 consultas SQL:
  pedidos, ítems y productos

#### Scenario: CA-10 sumar Mesa.pedidos agrega una sola consulta
- **Dado** los mismos 20 pedidos y la misma barista
- **Cuando** manda por `POST /graphql` la consulta del CA-9 agregando
  `mesa { numero pedidos { id } }`
- **Entonces** se hacen exactamente 4 consultas SQL, y con 2 pedidos también 4

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Estado inexistente en `Mesa.pedidos(estado:)`, enviado en variables | `BAD_USER_INPUT` (lo rechaza Apollo) |
| Lo mismo, escrito en la consulta | `GRAPHQL_VALIDATION_FAILED` (lo rechaza Apollo) |
| Pedido sin mesa | sin error: `mesa` es `null` |
| Ningún pedido con ese estado | sin error: `pedidos` es `[]` |

Esta spec no agrega `UNAUTHENTICATED` ni `FORBIDDEN`: los agrega la falla 30.
