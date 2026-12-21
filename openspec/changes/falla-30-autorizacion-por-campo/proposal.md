# Falla 30 · Autorización por campo ausente

Responsable: Bamberger

## Por qué

`Query.pedidos` está reservada al personal desde F6, pero F10 agrega `Mesa.pedidos` sin
control de rol. Como `pedido(id)` y `crearPedido` son públicos y devuelven un `Pedido`,
cualquiera puede ir de un pedido propio a su mesa y de la mesa a los pedidos de los demás:

```graphql
query Espiar($id: ID!) {
  pedido(id: $id) {
    mesa { pedidos { id estado total creadoEn items { cantidad producto { nombre } } } }
  }
}
```

La query raíz no sirve de barrera: en GraphQL los datos privados también se alcanzan a
través de una relación. El control tiene que estar en el resolver de cada campo sensible.

## Qué cambia

- `Mesa.pedidos` llama a `requiereRol(ctx, 'barista', 'mozo', 'admin')` antes de usar el
  loader: los mismos roles que `Query.pedidos`.
- Un anónimo recibe `UNAUTHENTICATED` y un cliente `FORBIDDEN`. Como `mesa` acepta `null`,
  el resto del pedido sigue llegando: el cliente puede seguir su pedido igual que antes.
- Si el rol no alcanza, no se hace la consulta SQL.
- Un test de inventario recorre el esquema desde las operaciones públicas y falla si
  aparece un campo alcanzable que nadie revisó.

## Cómo se observa la falla en localhost

Con F10 integrada y antes de aplicar esta corrección. Todo a mano, una petición por vez.

1. Levantar la app (`docker compose up -d --build`, o `npm run dev`) y abrir
   `http://localhost:8080`.
2. En una ventana normal, armar un pedido desde el menú para la **mesa 4**. Es el
   "otro cliente".
3. En una ventana de incógnito, sin iniciar sesión, armar otro pedido para la mesa 4 y
   anotar el número que muestra el sitio ("Pedido #N recibido").
4. En la consola de las DevTools de la ventana de incógnito, mandar una sola vez:

   ```js
   fetch('/graphql', {
     method: 'POST',
     headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({
       query: 'query Espiar($id: ID!) { pedido(id: $id) { id mesa { numero pedidos { id total items { cantidad producto { nombre } } } } } }',
       variables: { id: 'N' },
     }),
   }).then((r) => r.json()).then(console.log);
   ```

5. **Sin la corrección:** `mesa.pedidos` trae también el pedido del otro cliente, con sus
   productos, cantidades y total. En la pestaña Network se ve que la petición no llevaba
   cookie de sesión.
6. **Con la corrección:** `pedido.id` llega, `pedido.mesa` es `null` y `errors[0]` tiene
   `extensions.code = "UNAUTHENTICATED"` y `path = ["pedido", "mesa", "pedidos"]`. La
   respuesta no trae ningún dato del otro pedido.
7. Repetir el paso 4 después de iniciar sesión como `cliente`: responde `FORBIDDEN`. Como
   `barista`, la lista llega completa.

Lo que se vio (fecha, respuesta o captura) se anota en `SEGURIDAD-GRAPHQL.md`.

## Qué test de `npm run test:seguridad` la cubre

- `tests/seguridad/autorizacion-por-campo.test.ts`: CA-1 a CA-8.
- `tests/seguridad/campos-publicos.test.ts`: CA-9 y CA-10 (inventario del esquema).

## Decisiones a revisar

- **Roles:** los mismos de `Query.pedidos` (BARISTA, MOZO, ADMIN). El mozo atiende las
  mesas, así que necesita verlas.
- **`requiereRol` y no una directiva `@auth`.** Hoy hay un solo campo de relación
  sensible, y el resto del grupo ya controla el rol con `requiereRol`. Una directiva
  obliga a transformar el esquema (por ejemplo con `@graphql-tools/utils`), que es una
  dependencia nueva. Si aparecen más campos sensibles, se reconsidera.
- **Respuesta parcial:** no se cambia el esquema. `Mesa.pedidos` es `[Pedido!]!` dentro
  de `mesa: Mesa`, así que el error deja `mesa` en `null` y no borra el pedido entero.
- **`Mesa.id` y `Mesa.numero` siguen siendo públicos:** el número de la mesa del propio
  pedido no es un dato de otra persona.

## Fuera de alcance

- `Mesa.pedidos` en sí, su loader y su orden: F10.
- La profundidad del ciclo `pedido { mesa { pedidos { mesa … } } }`: falla 27.

## Depende de

- `f10-sin-n-mas-1` (y por lo tanto del PR #9). F10 y esta spec se integran juntas o una
  detrás de la otra: F10 sola nunca llega a `main`.

## Impacto

- `src/graphql/resolvers/mesa.ts` (propio): una línea en `Mesa.pedidos`.
- `SEGURIDAD-GRAPHQL.md`: la reflexión de la falla 30.
- No cambian `schema.graphql`, los servicios, los loaders ni el front.
