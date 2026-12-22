# Diseño · Fallas 27 y 28 Profundidad y costo

## Profundidad (`src/graphql/seguridad.ts`)

### Cómo se cuenta

El campo raíz está en el nivel 0 y cada `{ }` que se abre debajo suma un nivel. La
profundidad de una operación es el nivel de su campo más hondo. Los fragmentos, con
nombre o en línea, no suman niveles: sus campos cuentan en el lugar donde se usan. Es la
misma cuenta que hace `graphql-depth-limit`.

| Operación | Profundidad |
| --- | --- |
| `Menu`: `productos { nombre variedad { nombre } }` | 2 |
| `ColaDeLaBarra`: `pedidos { items { producto { nombre } } }` | 3 |
| `pedido { mesa { pedidos { mesa { pedidos { mesa { numero } } } } } }` | 6, se acepta |
| `pedido { mesa { pedidos { mesa { pedidos { mesa { pedidos { id } } } } } } }` | 7, se rechaza |

### Regla

```ts
export const MAX_PROFUNDIDAD = 6;
export function limiteDeProfundidad(maximo = MAX_PROFUNDIDAD): ValidationRule
```

- Un visitor sobre cada `OperationDefinition`, igual que `limiteDeAlias`.
- `profundidad(seleccion)` devuelve la profundidad relativa de un conjunto de campos:
  0 para un campo sin selección, 1 + el máximo de sus hijos para uno con selección.
- Los fragmentos con nombre se buscan con `contexto.getFragment(nombre)` y su profundidad
  relativa se **guarda en un `Map`**: cada fragmento se recorre una sola vez, así el
  trabajo crece con el tamaño del documento y no con las veces que se usa cada fragmento.
- Un fragmento que no existe, o que ya se está recorriendo (ciclo), cuenta 0 y se sigue:
  esos errores los informan las reglas de `graphql` (`KnownFragmentNames` y
  `NoFragmentCycles`), con `GRAPHQL_VALIDATION_FAILED`.
- Los campos que empiezan con `__` no se recorren.
- Si pasa el máximo informa un solo error por operación, con un mensaje fijo:
  `La consulta es demasiado profunda (máximo 6 niveles).`

`reglasDeValidacion` queda `[limiteDeAlias(), limiteDeProfundidad()]`.

## Costo (`src/graphql/seguridad.ts`)

### Cómo se calcula

El costo es la **cantidad máxima de objetos que puede devolver la operación**:

| Campo | Costo |
| --- | --- |
| Escalar o enum (`id`, `nombre`, `estado`…) y `__typename` | 0 |
| Objeto (`pedido`, `mesa`, `producto`…) | 1 + costo de su selección |
| Lista de objetos | n × (1 + costo de su selección) |

Los alias suman cada uno por separado y los fragmentos suman sus campos donde se usan. Los
campos `__schema` y `__type` cuestan 0.

`n` es el tamaño máximo de la lista:

| Lista | n |
| --- | --- |
| `Query.pedidos` | `limit` (por defecto 100) |
| `Mesa.pedidos` | `limit` (por defecto 20) |
| `Query.resenas` | `limit` (por defecto 20) |
| `Query.productos` | 100, el tope del servicio |
| `Query.usuarios` | 100, estimado |
| `Query.reportePorOrigen` | 20, estimado (una fila por origen) |
| `Pedido.items` | 20, `MAX_ITEMS_PEDIDO` |

- `limit` se toma del literal o de la variable. Si la variable no viene, se usa el valor
  por defecto que declara la operación (`$limit: Int = 100`), que también lo escribe el
  cliente; y si tampoco hay, el del esquema. Si no es un entero entre 1 y 100 se cuenta como 100, y el resolver lo rechaza
  después con `BAD_USER_INPUT`.
- Las listas sin `limit` están en `TAMANIO_DE_LISTAS`, una constante con clave
  `'Tipo.campo'`. Una lista que no tiene ni `limit` ni entrada cuenta como `MAX_COSTO + 1`
  (rechaza siempre: con `MAX_COSTO` justo, una lista de escalares costaría 10.000 y pasaría), y además un test unitario recorre el esquema y falla si hay alguna
  (CA-13): así nadie agrega una lista sin pensar su tamaño.

### Ejemplos

| Operación | Costo |
| --- | --- |
| `pedido(id) { id estado }` | 1 |
| `PedidosDelPanel`: `pedidos { id estado total creadoEn mesa { numero } }` | 100 × (1 + 1) = 200 |
| `Menu`: `productos { … variedad { nombre } }` | 100 × (1 + 1) = 200 |
| `ColaDeLaBarra`: dos alias de `pedidos { mesa { numero } items { cantidad producto { nombre } } }` | 2 × 100 × (1 + 1 + 20 × 2) = 8.400 |
| `pedido(id) { mesa { pedidos { mesa { pedidos { id } } } } }` | 1 + 1 + 20 × (1 + 1 + 20) = 442 |
| Lo mismo con `limit: 100` en los dos `pedidos` | 1 + 1 + 100 × (1 + 1 + 100) = 10.202, se rechaza |
| Tres alias de `pedidos { items { producto { nombre } } }` | 3 × 100 × (1 + 20 × 2) = 12.300, se rechaza |

### Plugin

```ts
export const MAX_COSTO = 10_000;
export const TAMANIO_DE_LISTAS: Readonly<Record<string, number>> = { … };

export function calcularCosto(
  schema: GraphQLSchema,
  operacion: OperationDefinitionNode,
  fragmentos: Record<string, FragmentDefinitionNode>,
  variables: Record<string, unknown>
): number

export function listasSinTamanio(schema: GraphQLSchema): string[]

export const limiteDeCosto: ApolloServerPlugin<Contexto> = {
  async requestDidStart() {
    return {
      async didResolveOperation({ schema, document, operation, request }) {
        if (calcularCosto(schema, operation, fragmentosDe(document), request.variables ?? {}) > MAX_COSTO) {
          throw demasiadosIntentos('La consulta es demasiado costosa (máximo 10000).');
        }
      },
    };
  },
};
```

- `didResolveOperation` corre después de validar y antes de ejecutar: si el costo no
  alcanza, no se llama a ningún resolver, ni siquiera en una mutación (CA-12).
- Solo cuenta la operación que se va a ejecutar (`operation`), no las demás del documento.
- Para saber el tipo de cada campo usa el esquema (`getNamedType`, `isListType` sobre el
  tipo sin `NonNull`).
- Guarda el costo de cada fragmento en un `Map` por operación, por el mismo motivo que la
  profundidad (CA-14). Como la validación ya rechazó los ciclos, acá no puede haber uno.
- Los `@skip` y `@include` no se evalúan: el campo cuenta como incluido.

`servidor.ts` suma `plugins: [ApolloServerPluginLandingPageDisabled(), limiteDeCosto]`.

## Paginación

### Zod (`src/graphql/validacion.ts`)

```ts
export const MAX_LIMIT = 100;
export const MAX_OFFSET = 10_000;
const MENSAJE_LIMIT = 'El límite tiene que estar entre 1 y 100.';
const MENSAJE_OFFSET = 'El desplazamiento tiene que estar entre 0 y 10000.';

export function esquemaPagina(limitPorDefecto: number) {
  return z.object({
    limit: z.number().int(MENSAJE_LIMIT).min(1, MENSAJE_LIMIT).max(MAX_LIMIT, MENSAJE_LIMIT)
      .nullish().transform((v) => v ?? limitPorDefecto),
    offset: z.number().int(MENSAJE_OFFSET).min(0, MENSAJE_OFFSET).max(MAX_OFFSET, MENSAJE_OFFSET)
      .nullish().transform((v) => v ?? 0),
  });
}
```

El `nullish` hace falta porque un cliente puede mandar `limit: null` explícito, y en
GraphQL eso no usa el valor por defecto.

### Resolvers

Igual que en F6: primero el rol, después la validación, así un anónimo recibe
`UNAUTHENTICATED` aunque mande un `limit` inválido.

```
Query.pedidos   requiereRol -> validar(esquemaFiltro + esquemaPagina(100)) -> barra.listarPedidos({ mesa, estado, limit, offset })
Query.resenas   validar(esquemaPagina(20)) -> comentarios.listar({ limit, offset })
Mesa.pedidos    requiereRol -> validar(esquemaPagina(20)) -> loaders.pedidosPorMesa.load({ mesa, estado, limit, offset })
```

### Servicios

Todo parametrizado; `LIMIT` y `OFFSET` también van como `$n`.

- `barra.listarPedidos`: `ORDER BY id ASC LIMIT $3 OFFSET $4`. La constante
  `MAX_PEDIDOS` se va: el tope pasa a ser `MAX_LIMIT`, controlado en el resolver, y el
  servicio igual hace `Math.min(limit, MAX_LIMIT)` por las dudas.
- `comentarios.listar({ limit, offset } = { limit: 20, offset: 0 })`:
  `ORDER BY id DESC LIMIT $1 OFFSET $2`.
- `pedidos.pedidosDeMesas`: la clave del loader suma `limit` y `offset`, también en
  `cacheKeyFn`. La sentencia de F10 recibe dos arreglos más y filtra
  `n > k.offset AND n <= k.offset + k.limit`. Sigue siendo una sola consulta por lote,
  aunque cada mesa pida una página distinta. `MAX_PEDIDOS_POR_MESA` se va: el valor por
  defecto pasa al esquema.
- `catalogo.listar`: `LIMIT $n` con `MAX_PRODUCTOS = 100`.

## Riesgos de seguridad

- **El control mismo como ataque.** Una regla que recorre el documento sin recordar los
  fragmentos tarda de forma exponencial con fragmentos que se usan dos veces cada uno. Las
  dos funciones guardan el resultado por fragmento (CA-6 y CA-14), y el documento ya está
  acotado a 100 KB (falla 32).
- **Errores no previstos en la validación:** un fragmento inexistente o un ciclo no pueden
  terminar en `INTERNAL_SERVER_ERROR` (CA-4, CA-5).
- **El costo es una estimación.** Cuenta objetos, no el trabajo de cada consulta SQL. Junto
  con los loaders de F10 (una consulta por lista y por nivel), alcanza para que el trabajo
  de una petición tenga un techo conocido.
- **`usuarios` y `reportePorOrigen`** se estiman pero no se acotan en el servicio. Son
  solo para ADMIN.
- **`offset` grande:** Postgres igual recorre las filas salteadas; el máximo de 10.000 lo
  acota.
- **Fallas 5-7:** los mensajes son fijos; no repiten el nombre de la operación, el
  `limit` ni el costo calculado.
- **Muchas peticiones baratas:** el costo es por operación. Un límite por IP o por usuario
  queda fuera de esta spec y se discute en `SEGURIDAD-GRAPHQL.md`.
