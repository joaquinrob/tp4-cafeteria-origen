# Diseño · Falla 30 Autorización por campo

## Resolver (`src/graphql/resolvers/mesa.ts`)

```
Mesa.pedidos(mesa, args, ctx)
  requiereRol(ctx, 'barista', 'mozo', 'admin')       <- falla 30, antes del loader
  ctx.loaders.pedidosPorMesa.load({ mesa: mesa.numero, estado: args.estado ?? null })
```

`requiereRol` va **antes** del `load`: si va después, el loader ya encoló la clave y la
consulta SQL se hace igual, aunque el resultado no se devuelva (CA-6).

Los roles se escriben en una constante compartida con F6 para que no se separen:

```ts
// src/graphql/autorizacion.ts
export const ROLES_PERSONAL: readonly Rol[] = ['barista', 'mozo', 'admin'];
```

`barra.ts` (F6, Robles) puede pasar a usarla en un refactor propio; esta spec no lo toca.

## Qué ve cada uno

| Contexto | `pedido(id) { id mesa { numero pedidos { id } } }` |
| --- | --- |
| Anónimo | `pedido.id` y `mesa: null`, más un error `UNAUTHENTICATED` en `["pedido","mesa","pedidos"]` |
| CLIENTE | igual, con `FORBIDDEN` |
| BARISTA, MOZO, ADMIN | la mesa con todos sus pedidos |

Es la propagación de `null` de GraphQL: `Mesa.pedidos` no acepta `null`, así que el
error sube hasta el primer campo que sí lo acepta, que es `Pedido.mesa`. Sin pedir
`pedidos`, `mesa { numero }` sigue funcionando para todos.

## Inventario de campos públicos

`tests/seguridad/campos-publicos.test.ts` arma el esquema con `buildSchema` a partir de
`schema.graphql` y lo recorre desde las **operaciones abiertas**: las que puede llamar un
anónimo o un cliente.

```
Query:    productos, producto, pedido, resenas, yo
Mutation: login, logout, crearPedido, crearResena
```

Desde cada una sigue los tipos de los campos (listas y no nulos incluidos), visitando
cada tipo una sola vez porque `Pedido -> Mesa -> Pedido` es un ciclo, y junta todos los
`Tipo.campo` alcanzables. El test compara ese conjunto con dos listas escritas en el
propio test, que son las de esta spec:

- **Públicos:** todos los campos de `Producto`, `Variedad`, `ItemPedido`, `Pedido`,
  `Resena` y `Usuario`, y `Mesa.id` y `Mesa.numero`.
- **Solo personal:** `Mesa.pedidos`.

Si alguien agrega, por ejemplo, `Pedido.cliente` o `Usuario.pedidos`, el test falla hasta
que se decide en una spec en qué lista va y, si es "solo personal", se le agrega su
control y su test de CA-1 a CA-3. Así un campo nuevo no queda público por olvido.

## Zod

No hay entrada nueva.

## Riesgos de seguridad

- **Fallas 18-19 y 30:** el rol se decide en el resolver del campo, no en la query raíz
  ni en el front. `barra.html` y `admin.html` esconden pantallas, pero eso no protege
  nada.
- **Fallas 5-7:** los mensajes son los fijos de `errores.ts`; no repiten el id ni el
  estado pedidos.
- **Ids correlativos:** `pedido(id)` sigue siendo público, como pide la consigna, así que
  alguien puede recorrer ids y ver pedidos sueltos (mesa, productos, total y hora). Esta
  corrección impide ver **todos** los de una mesa a partir de uno, pero no lo otro. Se
  documenta en `SEGURIDAD-GRAPHQL.md`; en un proyecto real el seguimiento usaría un
  código aleatorio en vez del id.
- **Caché del loader:** como el control va antes del `load`, un anónimo nunca llena la
  caché de la petición con pedidos ajenos.
