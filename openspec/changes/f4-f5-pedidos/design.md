# Diseño · F4 y F5 Pedidos

## Resolvers

`src/graphql/resolvers/pedido.ts`:

```
crearPedido(_, args)
  { mesaId, items } = validar(esquemaNuevoPedido, args.input)
  pedidos.crearDesdeMesa({ mesaId, items })
    'mesa-inexistente'      -> errorEntrada('La mesa no existe.')
    'producto-inexistente'  -> errorEntrada('Uno de los productos no existe.')
    'ok'                    -> pedido

pedido(_, args)
  { id } = validar(esquemaId, args)            -> id con solo dígitos
  pedidos.obtener(id)                          -> fila o null

Pedido.items         -> ctx.loaders.itemsPorPedido.load(fila.id)
Pedido.total         -> Number(fila.total)     (NUMERIC llega como texto)
Pedido.creadoEn      -> fila.creado_en en ISO 8601

ItemPedido.producto  -> ctx.loaders.productoPorId.load(fila.producto_id)
ItemPedido.subtotal  -> Number(fila.precio_unitario) * fila.cantidad
```

`src/graphql/resolvers/mesa.ts`:

```
Pedido.mesa          -> /^[1-9]\d{0,3}$/.test(fila.mesa) ? { id: n, numero: n } : null
```

Las dos operaciones son públicas: no llaman a `requiereRol`. `pedidos` y
`cambiarEstadoPedido` siguen en `barra.ts`. `Pedido.mesa` va en `mesa.ts`, como ya lo
anuncian los encabezados de `mesa.ts` y `barra.ts`; `combinarResolvers` avisa si alguien
la define dos veces.

El servicio devuelve un resultado con `tipo`, como en F6, y el resolver lo traduce. No
sirve dejar pasar `errorValidacion()` del TP4: no lleva `extensions.code` y terminaría
como `INTERNAL_SERVER_ERROR`.

## Mesas (`src/mesas.ts`)

```ts
export const CANTIDAD_DE_MESAS = 20;
export const existeMesa = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= CANTIDAD_DE_MESAS;
```

`pedidos.mesa` sigue siendo texto y guarda el número (`'4'`), que es como filtra F6. Una
mesa es su número (`MesaModelo`), así que `Pedido.mesa` no consulta la base. Los pedidos
viejos con un número mayor que 20 lo siguen mostrando.

**Alternativa descartada: una tabla `mesas`.** `origen_app` no puede crear tablas (falla
24), así que obligaría a todo el grupo a recrear el volumen de Docker. Hoy una mesa no
tiene más datos que su número. Si más adelante los tiene, solo cambia `existeMesa`.

## Servicio (`src/services/pedidos.service.ts`)

- `crearDesdeMesa({ mesaId, items })`: controla `existeMesa`, y llama a `registrar`.
- `registrar({ mesa, cliente, items })`: alta que comparten `crearDesdeMesa` y `crear`.
  1. Trae los productos activos en una sola consulta (`WHERE id = ANY($1::int[]) AND activo = true`).
     Si falta alguno, devuelve `producto-inexistente` sin haber escrito nada.
  2. Calcula cada `precio_unitario` con `calcularPrecio()`, y el total.
  3. Guarda el pedido y sus ítems en **una sola sentencia**, que es atómica:
     `WITH nuevo AS (INSERT INTO pedidos ... RETURNING *), renglones AS (INSERT INTO pedido_items
     ... SELECT ... FROM nuevo, unnest($3::int[], $4::int[], $5::numeric[]) WITH ORDINALITY ... ORDER BY orden)
     SELECT * FROM nuevo`. Hace falta porque `db.query` usa un pool y no ofrece transacciones.
- `crear(datos)`: conserva su validación, su firma y sus mensajes, y pasa a usar
  `registrar`. La ruta REST la usa mientras exista. Cuando se borren las rutas, la función
  queda: la usan `sembrar`, los tests de la barra y CA-16.
- `obtener(id)`: solo la fila del pedido. Los ítems los trae el loader si se piden.
- `itemsDePedidos(ids)`: `WHERE pi.pedido_id = ANY($1::int[]) ORDER BY pi.id`.

En `catalogo.service.ts`, `porIds(ids)` trae productos con `= ANY($1::int[])` **sin**
filtrar por `activo`, para que los pedidos viejos muestren sus productos (CA-19).

## Loaders (`src/graphql/loaders.ts`)

```
itemsPorPedido: DataLoader<number, PedidoItem[]>      -> pedidos.itemsDePedidos(ids)
productoPorId:  DataLoader<number, Producto | null>   -> catalogo.porIds(ids)
```

Cada uno devuelve los resultados en el mismo orden que `ids`: `[]` para un pedido sin
ítems y `null` para un producto que no está. `ItemPedido.producto` nunca da `null` porque
`pedido_items.producto_id` es clave foránea y los productos se desactivan, no se borran.
Los loaders se crean por petición en `crearContexto`, así que no comparten datos entre
usuarios.

## Zod

```ts
const MENSAJE_ITEMS = `El pedido tiene que tener entre 1 y ${MAX_ITEMS_PEDIDO} productos.`;
const MENSAJE_CANTIDAD = `La cantidad debe estar entre 1 y ${MAX_CANTIDAD_ITEM}.`;

const esquemaNuevoPedido = z.object({
  mesaId: z.number().int().nullish(),
  items: z.array(z.object({
    productoId: z.string().regex(/^\d{1,9}$/, 'Hay un producto que no es válido.').transform(Number),
    cantidad: z.number().int(MENSAJE_CANTIDAD).min(1, MENSAJE_CANTIDAD).max(MAX_CANTIDAD_ITEM, MENSAJE_CANTIDAD),
  })).min(1, MENSAJE_ITEMS).max(MAX_ITEMS_PEDIDO, MENSAJE_ITEMS),
});

const esquemaId = z.object({
  id: z.string().regex(/^\d{1,9}$/, 'El pedido no es válido.').transform(Number),
});
```

Las dos constantes salen de `src/validacion.ts`, con valor 20. Que la mesa exista es una
regla del negocio y la decide el servicio.

## Riesgos de seguridad

- Manipulación de precios: el `input` no tiene precio, total ni estado (CA-3). El total
  provisorio del carrito es solo visual y nunca se manda.
- Validación de pedidos del TP4: cantidades negativas, no numéricas o enormes se rechazan
  en el servidor (CA-7, CA-8). El máximo posible es 20 x 20 unidades.
- Fallas 1-4: ids, mesa y cantidades viajan como parámetros, también las listas
  (`ANY($1::int[])` y `unnest`).
- Fallas 5-7: los mensajes propios son fijos (CA-10, CA-15). Los que genera Apollo al
  convertir variables sí repiten el valor; se trata en `formatearError`, junto con la
  falla 31 (ver `f2-f3-catalogo`).
- **Pedido público por id:** los ids son correlativos, así que alguien puede recorrerlos.
  La consigna lo acepta. Lo que se ve es la mesa, los productos, el total y la hora; el
  nombre del cliente no está en el esquema (CA-16).
- **Falla 30:** desde un pedido público se llega a `mesa { pedidos }`. Ese campo no tiene
  resolver todavía, así que falla sin mostrar datos. F10 lo agrega **sin control de rol**,
  a propósito, para poder observar la falla en `localhost`: un anónimo ve los pedidos de
  toda la mesa. Se corrige en la falla 30, con `requiereRol` en el propio campo y no en
  la consulta raíz.
- Falla 8: `csrfPrevention` sigue activo; crear un pedido no requiere sesión.
- Abuso: un anónimo puede crear muchos pedidos, también con alias en una sola petición.
  Lo limitan las fallas 26, 28 y 29.
