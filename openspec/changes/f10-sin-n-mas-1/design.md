# Diseño · F10 Sin N+1

## Dónde se hace cada consulta

Para `pedidos { id mesa { numero pedidos { id } } items { cantidad producto { nombre } } }`:

| Campo | Cómo se resuelve | Consultas SQL |
| --- | --- | --- |
| `Query.pedidos` | `barra.listarPedidos` (F6) | 1 |
| `Pedido.mesa` | el número guardado en `pedidos.mesa` (F4) | 0 |
| `Mesa.pedidos` | `ctx.loaders.pedidosPorMesa` (F10) | 1 por lote |
| `Pedido.items` | `ctx.loaders.itemsPorPedido` (F5) | 1 por lote |
| `ItemPedido.producto` | `ctx.loaders.productoPorId` (F5) | 1 por lote |
| `Producto.precio`, `Producto.variedad` | `calcularPrecio()` y `NOTAS_ORIGEN` | 0 |

Un **lote** es lo que DataLoader junta en una vuelta del event loop. Como `Pedido.mesa`
es sincrónico, los `Mesa.pedidos` de los 20 pedidos se piden en la misma vuelta y salen
en una sola consulta. La cantidad de consultas depende de la forma de la consulta, nunca
de la cantidad de filas.

## Resolver (`src/graphql/resolvers/mesa.ts`)

```
Mesa.pedidos(mesa, args, ctx)
  ctx.loaders.pedidosPorMesa.load({ mesa: mesa.numero, estado: args.estado ?? null })
```

Sin `requiereRol` (lo agrega la falla 30). `args.estado` ya llega traducido por Apollo
(`PENDIENTE -> 'abierto'`, ver `enums.ts`), así que no hace falta Zod: el enum lo valida
GraphQL y no hay otro argumento.

## Loader (`src/graphql/loaders.ts`)

```ts
export interface ClavePedidosDeMesa { mesa: number; estado: string | null }

pedidosPorMesa: DataLoader<ClavePedidosDeMesa, Pedido[], string>
  batch:      (claves) => pedidos.pedidosDeMesas(claves), agrupados por `${mesa}|${estado}`
  cacheKeyFn: ({ mesa, estado }) => `${mesa}|${estado ?? ''}`
```

- `cacheKeyFn` hace falta porque la clave es un objeto: sin ella, dos `load` de la misma
  mesa serían dos claves distintas.
- Devuelve los resultados en el mismo orden que las claves y `[]` para una clave sin
  pedidos.
- Se crea por petición en `crearContexto`, como los otros dos.

## Servicio (`src/services/pedidos.service.ts`)

```ts
export const MAX_PEDIDOS_POR_MESA = 20;
export async function pedidosDeMesas(claves: readonly ClavePedidosDeMesa[]): Promise<FilaPedidoDeMesa[]>
```

Una sola sentencia para todo el lote, con las claves como arreglos paralelos:

```sql
SELECT *
  FROM (SELECT p.*, k.orden,
               ROW_NUMBER() OVER (PARTITION BY k.orden ORDER BY p.id DESC) AS n
          FROM unnest($1::text[], $2::text[]) WITH ORDINALITY AS k(mesa, estado, orden)
          JOIN pedidos p ON p.mesa = k.mesa
                        AND (k.estado IS NULL OR p.estado = k.estado)) t
 WHERE n <= $3
 ORDER BY orden, id DESC
```

- `$1` son los números de mesa pasados a texto (`'4'`), porque `pedidos.mesa` es `TEXT`;
  `$2` los estados internos o `null`; `$3` es `MAX_PEDIDOS_POR_MESA`.
- `orden` dice a qué clave pertenece cada fila; el loader las reparte con eso.
- `ROW_NUMBER` aplica el tope **por mesa**, no al total del lote.
- Usa el índice `idx_pedidos_mesa`, que ya existe.
- Todo viaja como parámetro, también las listas (fallas 1 a 4).

## Zod

No hay entrada nueva que validar: `estado` es un enum de GraphQL y la mesa sale de la
fila del pedido, no del usuario.

## Tests

- `tests/resolvers/mesa-pedidos.test.ts`: `executeOperation` con
  `contextoDePrueba('barista')`, contando consultas con `db.contadorConsultas()`.
- `tests/integracion/n-mas-1.test.ts`: Supertest contra `POST /graphql`, con login de la
  barista por GraphQL y cookie de sesión. El contador se reinicia justo antes de la
  consulta medida, después del login.
- Los datos se crean con `pedidos.crear` (el servicio), no con `crearPedido`, para que el
  contador mida solo la consulta de lectura.

## Riesgos de seguridad

- **Falla 30 abierta a propósito.** Entre que se integra F10 y se integra la falla 30, un
  anónimo puede leer los pedidos de toda una mesa con
  `pedido(id) { mesa { pedidos { id total items { producto { nombre } } } } }`. Las dos
  specs se integran juntas o una detrás de la otra, y nunca se llevan a `main` por
  separado.
- **Falla 27 y 28.** `Mesa.pedidos` habilita el ciclo `pedido { mesa { pedidos { mesa {
  pedidos … } } } }`. Con DataLoader cada nivel es una sola consulta, pero cada nivel
  puede traer hasta 20 pedidos por mesa. El tope fijo de 20 lo acota hasta que entren la
  profundidad máxima y el costo.
- **Caché dentro de una petición.** Si una misma petición cambia un pedido y después lee
  `mesa { pedidos }`, puede recibir la lista anterior al cambio. No expone datos de otro
  usuario, porque la caché es de la petición. Se acepta y se documenta: ninguna pantalla
  hace eso, y limpiar la caché desde las mutaciones tocaría `barra.ts` (F6).
- **Fallas 1 a 4:** sin concatenación; las claves viajan como arreglos parametrizados.
