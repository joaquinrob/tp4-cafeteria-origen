# Profundidad, costo y paginación

## SDL

Cambian tres campos: suman `limit` y `offset`, opcionales y con valor por defecto. El
resto del esquema no cambia.

```graphql
type Mesa {
  id: ID!
  numero: Int!
  "Solo personal (BARISTA, MOZO, ADMIN). Del más nuevo al más viejo. limit de 1 a 100."
  pedidos(estado: EstadoPedido, limit: Int = 20, offset: Int = 0): [Pedido!]!
}

type Query {
  "BARISTA, MOZO, ADMIN. Del más viejo al más nuevo. limit de 1 a 100."
  pedidos(mesaId: Int, estado: EstadoPedido, limit: Int = 100, offset: Int = 0): [Pedido!]!
  "De la más nueva a la más vieja. limit de 1 a 100."
  resenas(limit: Int = 20, offset: Int = 0): [Resena!]!
}
```

`offset` va de 0 a 10.000 en los tres.

## ADDED Requirements

### Requirement: Profundidad máxima de 6 niveles (falla 27)

El campo raíz está en el nivel 0 y cada `{ }` de más abajo suma uno. Los fragmentos no
suman niveles: sus campos cuentan donde se usan. Los campos que empiezan con `__` no se
cuentan.

#### Scenario: CA-1 seis niveles se aceptan
- **Dado** un pedido de la mesa 4 y una barista
- **Cuando** consulta `pedido(id) { mesa { pedidos { mesa { pedidos { mesa { numero } } } } } }`
- **Entonces** recibe los datos sin errores

#### Scenario: CA-2 siete niveles se rechazan sin ejecutar
- **Dado** el mismo pedido y la misma barista
- **Cuando** manda `query Profunda { pedido(id) { mesa { pedidos { mesa { pedidos { mesa { pedidos { id } } } } } } } }`
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED` con el mensaje
  `La consulta es demasiado profunda (máximo 6 niveles).`, que no contiene `Profunda`,
  no recibe datos y no se hace ninguna consulta SQL

#### Scenario: CA-3 los fragmentos cuentan donde se usan
- **Dado** la consulta del CA-2 repartida en dos fragmentos con nombre y uno en línea
  (`... on Mesa { … }`)
- **Cuando** se la manda
- **Entonces** recibe el mismo `GRAPHQL_VALIDATION_FAILED`, y la del CA-1 repartida de la
  misma forma se acepta

#### Scenario: CA-4 un ciclo de fragmentos no rompe el servidor
- **Dado** el documento `query Q { ...A } fragment A on Query { ...B } fragment B on Query { ...A }`
- **Cuando** se lo manda
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED` y no `INTERNAL_SERVER_ERROR`, y la
  petición siguiente (`{ __typename }`) responde normalmente

#### Scenario: CA-5 un fragmento que no existe
- **Dado** el documento `query Q { ...NoExiste }`
- **Cuando** se lo manda
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED` y no `INTERNAL_SERVER_ERROR`

#### Scenario: CA-6 la regla no tarda de forma exponencial
- **Dado** 30 fragmentos encadenados sobre `Query`, donde cada uno usa dos veces al
  siguiente y el último pide `__typename`
- **Cuando** se valida ese documento solo con `limiteDeProfundidad`
- **Entonces** termina en menos de un segundo

#### Scenario: CA-7 la introspección sigue funcionando fuera de producción
- **Dado** el servidor con `NODE_ENV=test`
- **Cuando** se manda la consulta de `getIntrospectionQuery()` de `graphql`, que tiene más
  de 6 niveles dentro de `__schema`
- **Entonces** responde sin errores

### Requirement: Costo máximo de 10.000 por operación (falla 28)

El costo es la cantidad máxima de objetos que puede devolver la operación: un escalar
vale 0, un objeto 1 más lo que tiene adentro, y una lista multiplica eso por su tamaño
máximo (`limit`, o el tamaño fijo de `design.md`). Los alias suman cada uno.

#### Scenario: CA-8 cálculo del costo
- **Dado** el esquema y `calcularCosto`
- **Cuando** se calcula el costo de las operaciones de ejemplo de `design.md`
- **Entonces** da 1 para `pedido(id) { id estado }`, 200 para `PedidosDelPanel`, 8.400
  para `ColaDeLaBarra`, 442 para `pedido(id) { mesa { pedidos { mesa { pedidos { id } } } } }`
  y 10.202 para la misma con `limit: 100` en los dos `pedidos`

#### Scenario: CA-9 una operación de más de 10.000 se rechaza sin ejecutar
- **Dado** un pedido de la mesa 4 y una barista
- **Cuando** consulta `pedido(id) { mesa { pedidos(limit: 100) { mesa { pedidos(limit: 100) { id } } } } }`
- **Entonces** recibe `TOO_MANY_REQUESTS` con el mensaje
  `La consulta es demasiado costosa (máximo 10000).`, no recibe datos y no se hace
  ninguna consulta SQL

#### Scenario: CA-10 el limit de las variables también cuenta
- **Dado** la consulta del CA-9 con `limit: $limit` en los dos `pedidos`
- **Cuando** se la manda con `{ "limit": 100 }` y después con `{ "limit": 20 }`
- **Entonces** la primera recibe `TOO_MANY_REQUESTS` y la segunda responde sin errores
- **Y** si no se mandan variables pero la operación declara `$limit: Int = 100`, también
  recibe `TOO_MANY_REQUESTS`

#### Scenario: CA-11 los alias no esquivan el costo
- **Dado** una barista
- **Cuando** manda dos alias de `pedidos { items { producto { nombre } } }` (8.200) y
  después tres (12.300)
- **Entonces** la primera responde sin errores y la segunda recibe `TOO_MANY_REQUESTS`

#### Scenario: CA-12 una mutación demasiado costosa no se ejecuta
- **Dado** un visitante sin sesión
- **Cuando** llama a `crearPedido` para la mesa 4 pidiendo
  `{ id mesa { pedidos(limit: 100) { mesa { pedidos(limit: 100) { id } } } } }`
- **Entonces** recibe `TOO_MANY_REQUESTS` y la cantidad de pedidos guardados no cambia

#### Scenario: CA-13 toda lista del esquema tiene tamaño
- **Dado** el esquema de `schema.graphql`
- **Cuando** se buscan las listas que no tienen `limit` ni entrada en `TAMANIO_DE_LISTAS`
- **Entonces** no hay ninguna, y en un esquema armado en el test con
  `extra: [Producto!]!` en `Query` aparece `Query.extra`, y `{ extra { id } }` cuesta más
  de 10.000

#### Scenario: CA-14 el cálculo no tarda de forma exponencial
- **Dado** 30 fragmentos encadenados sobre `Query`, donde cada uno usa dos veces al
  siguiente y el último pide `__typename`
- **Cuando** se calcula su costo
- **Entonces** termina en menos de un segundo

#### Scenario: CA-24 por HTTP el rechazo no parece una caída del servidor
- **Dado** la app levantada con Supertest
- **Cuando** se manda por `POST /graphql` una consulta de más de 10.000
- **Entonces** responde HTTP 429, y no 500, con `TOO_MANY_REQUESTS` en `errors`

### Requirement: Paginación con un limit máximo de 100

#### Scenario: CA-15 Query.pedidos sin limit trae hasta 100, como hoy
- **Dado** 101 pedidos y una barista
- **Cuando** consulta `pedidos { id }`
- **Entonces** recibe los 100 más viejos, del más viejo al más nuevo

#### Scenario: CA-16 una página de Query.pedidos
- **Dado** los mismos pedidos
- **Cuando** consulta `pedidos(limit: 2, offset: 2) { id }`
- **Entonces** recibe el tercero y el cuarto más viejos

#### Scenario: CA-17 Query.resenas trae 20 por defecto
- **Dado** 25 reseñas y un visitante sin sesión
- **Cuando** consulta `resenas { texto }` y después `resenas(limit: 5, offset: 5) { texto }`
- **Entonces** la primera trae las 20 más nuevas y la segunda de la sexta a la décima más
  nueva

#### Scenario: CA-18 una página de Mesa.pedidos
- **Dado** 4 pedidos de la mesa 4, 3 de la mesa 7 y una barista
- **Cuando** consulta los pedidos de las dos mesas en la misma operación, uno con
  `pedidos(limit: 2, offset: 1)` y otro con `pedidos(limit: 1)`
- **Entonces** la mesa 4 trae el segundo y el tercero más nuevos, la mesa 7 el más nuevo,
  y los pedidos de las dos mesas salen en una sola consulta SQL

#### Scenario: CA-19 limit u offset fuera de rango
- **Dado** una barista
- **Cuando** usa `limit` 0, -1 o 101, u `offset` -1 o 10001, en `Query.pedidos`,
  `Query.resenas` o `Mesa.pedidos`
- **Entonces** recibe `BAD_USER_INPUT` con `El límite tiene que estar entre 1 y 100.` o
  `El desplazamiento tiene que estar entre 0 y 10000.`, sin el valor que mandó, y con
  `limit` 100 o 1 se acepta

#### Scenario: CA-20 un null explícito usa el valor por defecto
- **Dado** una barista y 101 pedidos
- **Cuando** consulta `pedidos(limit: null, offset: null) { id }`
- **Entonces** recibe los 100 más viejos, sin errores

#### Scenario: CA-21 primero el rol, después el limit
- **Dado** un visitante sin sesión
- **Cuando** consulta `pedidos(limit: 0) { id }`
- **Entonces** recibe `UNAUTHENTICATED` y no `BAD_USER_INPUT`

#### Scenario: CA-22 las pantallas reales no se ven afectadas
- **Dado** el servidor con todos los límites
- **Cuando** se mandan las operaciones del front `Menu`, `Resenas`, `ColaDeLaBarra`,
  `PedidosDelPanel`, `CatalogoDelPanel`, `UsuariosDelPanel` y `ReportePorOrigen`, con el
  rol que usa cada pantalla
- **Entonces** ninguna recibe `GRAPHQL_VALIDATION_FAILED` ni `TOO_MANY_REQUESTS`

#### Scenario: CA-23 productos tiene un tope de 100
- **Dado** 101 productos activos
- **Cuando** un visitante consulta `productos { id }`
- **Entonces** recibe 100

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Más de 6 niveles | `GRAPHQL_VALIDATION_FAILED` |
| Ciclo de fragmentos o fragmento inexistente | `GRAPHQL_VALIDATION_FAILED` (lo informa `graphql`) |
| Costo mayor que 10.000 | `TOO_MANY_REQUESTS` |
| `limit` fuera de 1 a 100 u `offset` fuera de 0 a 10.000 | `BAD_USER_INPUT` |
| `limit` u `offset` que no son enteros, enviados en variables | `BAD_USER_INPUT` (lo rechaza Apollo) |
| Lo mismo, escrito en la consulta | `GRAPHQL_VALIDATION_FAILED` (lo rechaza Apollo) |
| `Query.pedidos` o `Mesa.pedidos` sin sesión, o con rol CLIENTE | `UNAUTHENTICATED` o `FORBIDDEN`, antes que el `limit` |

La profundidad se controla antes que el costo: una consulta de 7 niveles recibe
`GRAPHQL_VALIDATION_FAILED` aunque además sea costosa.
