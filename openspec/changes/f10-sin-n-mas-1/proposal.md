# F10 · Sin N+1

Responsable: Bamberger

## Por qué

La consigna pide que una consulta que trae 20 pedidos con sus productos y sus mesas no
haga una consulta SQL por ítem, que se resuelva con DataLoader y que un test de
integración HTTP cuente las consultas a la base para demostrarlo.

F4 y F5 (PR #9) ya agregaron los loaders `itemsPorPedido` y `productoPorId`, y su CA-21
cuenta consultas con 2 y 10 pedidos, pero con `executeOperation` y sin HTTP. Faltan dos
cosas:

- **`Mesa.pedidos` no tiene resolver.** El esquema lo declara, pero hoy
  `pedido { mesa { pedidos { id } } }` termina en `INTERNAL_SERVER_ERROR`: el resolver
  por defecto devuelve `undefined` para una lista no nula. Si se resolviera con una
  consulta por mesa, una lista de 20 pedidos haría 20 consultas más.
- **El caso de la consigna, medido de punta a punta:** 20 pedidos con ítems, productos y
  mesa, pedidos por `POST /graphql` con la cookie de sesión, como lo hace la barra.

## Qué cambia

- `Mesa.pedidos(estado)` se resuelve con un loader nuevo, `pedidosPorMesa`: todas las
  mesas de una respuesta se traen en **una** consulta SQL, aunque pidan estados distintos.
- Devuelve los pedidos de la mesa del más nuevo al más viejo, con un tope fijo de 20. La
  falla 28 lo convierte en el valor por defecto de `limit` y agrega `offset`.
- Un test de integración HTTP cuenta las consultas con 2 y con 20 pedidos.

## Sin control de rol, a propósito

`Mesa.pedidos` queda **sin** `requiereRol` en esta spec, como ya lo anticipa el diseño
de F4 y F5. Así la falla 30 se puede observar a mano en `localhost` (un anónimo llega a
los pedidos de toda la mesa desde `pedido(id)`) antes de corregirla en su propia spec.

Por eso **ningún test de F10 consulta `Mesa.pedidos` sin sesión ni con rol CLIENTE**:
todos usan una barista. Un test que afirmara que el anónimo ve los pedidos dejaría de
pasar con la falla 30, y los tests no se modifican para que pasen.

## Decisiones a revisar

- **Orden:** del más nuevo al más viejo (`id DESC`). `Query.pedidos` va del más viejo al
  más nuevo porque es una cola; en una mesa interesa primero lo último que pidió. Con un
  tope, el orden inverso escondería los pedidos actuales de una mesa con mucha historia.
- **Tope de 20 y no de 100 como `Query.pedidos`:** la falla 28 mide el costo de una
  consulta multiplicando cada lista por su tamaño máximo. Con 100 pedidos por mesa, la
  consulta del CA-10 (20 pedidos con ítems y con los pedidos de su mesa) costaría 14.200 y
  quedaría por encima del máximo de 10.000. Con 20 cuesta 6.200, y el test de F10 sigue
  pasando cuando entre la falla 28 sin tener que tocarlo.
- **Clave del loader:** el par `(mesa, estado)`. Una sola consulta resuelve todas las
  claves del lote, mezclen o no estados distintos.
- **Caché:** los loaders se crean por petición, así que nunca se comparten datos entre
  dos peticiones. Dentro de una misma petición, una mutación que cambia pedidos no limpia
  la caché (ver riesgos en `design.md`).

## Fuera de alcance

- El control de rol de `Mesa.pedidos`: falla 30 (`falla-30-autorizacion-por-campo`).
- `limit` y `offset`, el costo y la profundidad: fallas 27 y 28
  (`falla-27-28-profundidad-y-costo`).

## Depende de

- PR #9 (F4 y F5): los loaders `itemsPorPedido` y `productoPorId`, `Pedido.mesa` y
  `src/mesas.ts`. `db.contadorConsultas()` ya está en `dev`.

## Impacto

- `src/graphql/resolvers/mesa.ts` (propio): `Mesa.pedidos`.
- `src/graphql/loaders.ts` (compartido): un loader más, `pedidosPorMesa`.
- `src/services/pedidos.service.ts`: `pedidosDeMesas(claves)`.
- No cambian `schema.graphql`, la base ni el front.
