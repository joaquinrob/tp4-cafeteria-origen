# Autorización por campo

## SDL

No cambia el esquema. Solo se cumple lo que ya anota la descripción de `Mesa.pedidos`.

```graphql
type Mesa {
  id: ID!
  numero: Int!
  "Solo personal (BARISTA, MOZO, ADMIN). Ver falla 30."
  pedidos(estado: EstadoPedido): [Pedido!]!
}
```

## ADDED Requirements

### Requirement: Mesa.pedidos solo para el personal

El rol se controla en el resolver de `Mesa.pedidos`, sin importar por qué consulta raíz
se llegó al campo.

#### Scenario: CA-1 un anónimo no llega a los pedidos de la mesa
- **Dado** dos pedidos de la mesa 4, de clientes distintos, y un visitante sin sesión que
  conoce el id de uno
- **Cuando** consulta `pedido(id) { id estado mesa { numero pedidos { id total } } }`
- **Entonces** recibe `pedido.id` y `pedido.estado`, `pedido.mesa` es `null`, y
  `errors[0]` tiene `extensions.code` `UNAUTHENTICATED` y `path`
  `["pedido", "mesa", "pedidos"]`

#### Scenario: CA-2 un cliente tampoco
- **Dado** los mismos pedidos y un usuario con rol CLIENTE
- **Cuando** hace la consulta del CA-1
- **Entonces** `pedido.mesa` es `null` y recibe `FORBIDDEN` en el mismo `path`

#### Scenario: CA-3 el personal sí
- **Dado** los mismos pedidos
- **Cuando** una barista, un mozo o un admin hacen la consulta del CA-1
- **Entonces** reciben los dos pedidos de la mesa 4, sin errores

#### Scenario: CA-4 la respuesta no filtra el otro pedido
- **Dado** el CA-1
- **Cuando** se revisa la respuesta completa del anónimo, serializada
- **Entonces** no contiene el id ni el total del pedido del otro cliente

#### Scenario: CA-5 crearPedido no es otra puerta
- **Dado** un visitante sin sesión y un pedido previo de la mesa 4
- **Cuando** llama a `crearPedido` para la mesa 4 pidiendo `{ id mesa { pedidos { id } } }`
- **Entonces** el pedido se crea y su `id` llega, `mesa` es `null`, y recibe
  `UNAUTHENTICATED` en `["crearPedido", "mesa", "pedidos"]`

#### Scenario: CA-6 sin permiso no se consulta la base
- **Dado** un visitante sin sesión
- **Cuando** consulta `pedido(id) { mesa { pedidos { id } } }`
- **Entonces** se hace una sola consulta SQL, la del pedido

#### Scenario: CA-7 el número de mesa sigue siendo público
- **Dado** un pedido de la mesa 4 y un visitante sin sesión
- **Cuando** consulta `pedido(id) { mesa { numero } }`
- **Entonces** recibe `mesa.numero` 4, sin errores

#### Scenario: CA-8 lo mismo por HTTP, con y sin cookie
- **Dado** la app levantada con Supertest
- **Cuando** se manda la consulta del CA-1 por `POST /graphql` sin cookie, y después con
  la cookie de sesión de la barista
- **Entonces** la primera responde `UNAUTHENTICATED` con `mesa: null` y la segunda trae
  los pedidos de la mesa

### Requirement: Inventario de lo que alcanza una operación abierta

Las operaciones abiertas son las que puede llamar un anónimo o un cliente:
`productos`, `producto`, `pedido`, `resenas`, `yo`, `login`, `logout`, `crearPedido` y
`crearResena`.

#### Scenario: CA-9 solo se alcanzan campos revisados
- **Dado** el esquema de `schema.graphql`
- **Cuando** se lo recorre desde las operaciones abiertas, siguiendo los tipos de cada
  campo
- **Entonces** cada campo alcanzado está en la lista de públicos (todos los de
  `Producto`, `Variedad`, `ItemPedido`, `Pedido`, `Resena` y `Usuario`, más `Mesa.id` y
  `Mesa.numero`) o en la de solo personal (`Mesa.pedidos`), y no sobra ni falta ninguno

#### Scenario: CA-10 un campo nuevo sin revisar hace fallar el inventario
- **Dado** el esquema con un campo agregado a `Pedido` que no está en ninguna lista
  (por ejemplo `cliente: String`), armado dentro del test
- **Cuando** se lo recorre igual que en el CA-9
- **Entonces** el inventario informa `Pedido.cliente` como campo sin revisar

## Errores

| Caso | `extensions.code` | `path` |
| --- | --- | --- |
| `Mesa.pedidos` sin sesión | `UNAUTHENTICATED` | `[<raíz>, "mesa", "pedidos"]` |
| `Mesa.pedidos` con rol CLIENTE | `FORBIDDEN` | `[<raíz>, "mesa", "pedidos"]` |

En los dos casos `mesa` queda en `null` y el resto de la respuesta llega. Los mensajes son
los fijos de `errores.ts` ("Necesitás iniciar sesión." y "No tenés permisos para esta
operación.").
