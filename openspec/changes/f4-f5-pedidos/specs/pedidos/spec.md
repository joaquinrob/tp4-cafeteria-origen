# Pedidos

## SDL

Ya está en `schema.graphql`; esta spec lo implementa sin cambiarlo.

```graphql
type ItemPedido {
  producto: Producto!
  cantidad: Int!
  subtotal: Int!
}

type Pedido {
  id: ID!
  "null = para retirar en la barra."
  mesa: Mesa
  estado: EstadoPedido!
  items: [ItemPedido!]!
  total: Int!
  "ISO 8601."
  creadoEn: String!
}

input ItemPedidoInput {
  productoId: ID!
  cantidad: Int!
}

input NuevoPedidoInput {
  mesaId: Int
  items: [ItemPedidoInput!]!
}

type Query {
  "Público: conocer el id alcanza."
  pedido(id: ID!): Pedido
}

type Mutation {
  crearPedido(input: NuevoPedidoInput!): Pedido!
}
```

De `Mesa` se usan `id` y `numero`, que son el mismo número.

## ADDED Requirements

### Requirement: Crear un pedido

El total es la suma de `calcularPrecio(producto) x cantidad` y lo calcula la API. El
pedido nace en estado PENDIENTE. Si algo del pedido no es válido, no se guarda nada.

#### Scenario: CA-1 pedido de ejemplo
- **Dado** el catálogo inicial, donde el producto 5 vale $7.360 y el 19 vale $2.500
- **Cuando** se llama a `crearPedido` con
  `{ "mesaId": 4, "items": [{ "productoId": "5", "cantidad": 2 }, { "productoId": "19", "cantidad": 1 }] }`
- **Entonces** recibe un pedido con `estado` PENDIENTE, `mesa.numero` 4, `total` 17220 y
  dos ítems con `subtotal` 14720 y 2500, y el pedido queda guardado

#### Scenario: CA-2 pedido sin mesa, para retirar en la barra
- **Dado** un visitante sin sesión
- **Cuando** llama a `crearPedido` sin `mesaId`, o con `mesaId: null`
- **Entonces** el pedido se crea y `mesa` es `null`

#### Scenario: CA-3 el cliente no puede mandar el precio, el total ni el estado
- **Dado** un pedido válido
- **Cuando** se le agrega `precio` a un ítem, o `total` o `estado` al `input`
- **Entonces** recibe `BAD_USER_INPUT` y no se guarda nada

#### Scenario: CA-4 mesa inexistente
- **Dado** que existen las mesas 1 a 20
- **Cuando** se llama a `crearPedido` con `mesaId` 0, -1 o 21
- **Entonces** recibe `BAD_USER_INPUT` y no se guarda nada, y con las mesas 1 y 20 el
  pedido se crea

#### Scenario: CA-5 producto inexistente
- **Dado** un id que no corresponde a ningún producto
- **Cuando** se lo pide junto con un producto válido
- **Entonces** recibe `BAD_USER_INPUT`, y no se guarda ni el pedido ni el ítem válido

#### Scenario: CA-6 producto desactivado
- **Dado** un producto desactivado del catálogo
- **Cuando** se lo pide
- **Entonces** recibe el mismo `BAD_USER_INPUT` que con un producto inexistente

#### Scenario: CA-7 cantidad fuera de rango
- **Dado** un producto válido
- **Cuando** se pide con cantidad 0, -5 o 21
- **Entonces** recibe `BAD_USER_INPUT` y no se guarda nada, y con 1 o 20 el pedido se crea

#### Scenario: CA-8 cantidad que no es un entero
- **Dado** un producto válido
- **Cuando** se pide con cantidad 2.5 o `"muchos"` en las variables
- **Entonces** recibe `BAD_USER_INPUT` y no se guarda nada

#### Scenario: CA-9 cantidad de ítems fuera de rango
- **Dado** productos válidos
- **Cuando** se manda una lista vacía o de 21 ítems
- **Entonces** recibe `BAD_USER_INPUT` y no se guarda nada, y con 20 ítems el pedido se crea

#### Scenario: CA-10 id de producto mal formado
- **Dado** el `productoId` `"<script>"`
- **Cuando** se llama a `crearPedido`
- **Entonces** recibe `BAD_USER_INPUT` con un mensaje que no repite la entrada

#### Scenario: CA-11 el mismo producto en dos renglones
- **Dado** el producto 19 ($2.500)
- **Cuando** se lo pide en dos ítems, con cantidad 1 y 2
- **Entonces** el pedido tiene dos ítems, en el orden en que se mandaron, y `total` 7500

### Requirement: Consultar un pedido por id

#### Scenario: CA-12 un anónimo consulta su pedido
- **Dado** el pedido del CA-1
- **Cuando** un visitante sin sesión consulta `pedido(id)`
- **Entonces** recibe `estado` PENDIENTE, los dos ítems con su producto, cantidad y
  subtotal, y `total` 17220

#### Scenario: CA-13 el cliente ve el avance
- **Dado** un pedido que la barista pasó a EN_PREPARACION
- **Cuando** un visitante sin sesión consulta `pedido(id) { estado }`
- **Entonces** recibe EN_PREPARACION

#### Scenario: CA-14 pedido inexistente
- **Dado** un id que no corresponde a ningún pedido
- **Cuando** se consulta `pedido(id)`
- **Entonces** recibe `NOT_FOUND`, con `pedido: null` (la tabla de errores de la
  consigna lo pide para el pedido; `producto(id)` es la excepcion que devuelve `null`)

#### Scenario: CA-15 id mal formado
- **Dado** el id `"abc"`
- **Cuando** se consulta `pedido(id)`
- **Entonces** recibe `BAD_USER_INPUT` con un mensaje que no repite el id

#### Scenario: CA-16 no se expone el nombre del cliente
- **Dado** un pedido creado con el servicio (`pedidos.crear`) con `cliente: "Ana"`
- **Cuando** se consulta `pedido(id) { cliente }`
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED`: el campo no existe en el esquema

### Requirement: Campos de Pedido e ItemPedido

| Campo GraphQL | Columna o fuente |
| --- | --- |
| `Pedido.id` | `pedidos.id` |
| `Pedido.mesa` | `pedidos.mesa` (texto) convertida a número; `null` si está vacía o no es un número |
| `Pedido.estado` | `pedidos.estado` (`abierto -> PENDIENTE`, en `enums.ts`) |
| `Pedido.items` | filas de `pedido_items`, en el orden en que se pidieron |
| `Pedido.total` | `pedidos.total`, guardado al crear el pedido |
| `Pedido.creadoEn` | `pedidos.creado_en` en ISO 8601 |
| `ItemPedido.producto` | `productos` por `producto_id`, esté activo o no |
| `ItemPedido.cantidad` | `pedido_items.cantidad` |
| `ItemPedido.subtotal` | `pedido_items.precio_unitario x cantidad` |

#### Scenario: CA-17 la fecha viaja en ISO 8601
- **Dado** un pedido guardado
- **Cuando** se consulta `pedido(id) { creadoEn }`
- **Entonces** `creadoEn` es una fecha ISO 8601 válida

#### Scenario: CA-18 un cambio de precio no toca los pedidos hechos
- **Dado** el pedido del CA-1
- **Cuando** el `precio_base` del producto 5 sube $500 y se vuelve a consultar el pedido
- **Entonces** el `subtotal` sigue en 14720 y el `total` en 17220, aunque
  `producto.precio` ya es 7860

#### Scenario: CA-19 un producto desactivado sigue en el pedido
- **Dado** un pedido con un producto que después se desactivó
- **Cuando** se consulta `pedido(id) { items { producto { nombre } } }`
- **Entonces** recibe el nombre del producto, sin errores

#### Scenario: CA-20 una mesa vieja que no es un número
- **Dado** un pedido del TP4 con la mesa `"Barra"`
- **Cuando** se consulta `pedido(id) { mesa { numero } }`
- **Entonces** `mesa` es `null`, sin errores

#### Scenario: CA-21 sin N+1
- **Dado** 2 pedidos y después 10, cada uno con varios ítems
- **Cuando** una barista consulta `pedidos { mesa { numero } items { cantidad producto { nombre } } }`
- **Entonces** las dos veces se hacen 3 consultas SQL: pedidos, ítems y productos

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Mesa inexistente | `BAD_USER_INPUT` |
| Producto inexistente o desactivado | `BAD_USER_INPUT` |
| Menos de 1 o más de 20 ítems, cantidad fuera de 1 a 20 | `BAD_USER_INPUT` |
| Id de producto o de pedido mal formado | `BAD_USER_INPUT` |
| Tipo equivocado, campo de más o campo faltante, enviado en variables | `BAD_USER_INPUT` (lo rechaza Apollo) |
| Lo mismo, escrito en la consulta | `GRAPHQL_VALIDATION_FAILED` (lo rechaza Apollo) |
| Pedido inexistente en `pedido(id)` | `NOT_FOUND` |
