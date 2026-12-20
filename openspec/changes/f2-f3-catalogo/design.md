# Diseño · F2 y F3 Catálogo

## Resolvers (`src/graphql/resolvers/producto.ts`)

```
productos(_, args)
  { tipo, origen, texto, precioMax } = validar(esquemaFiltro, args.filtro ?? {})
  catalogo.listar({ tipo, variedad: origen, q: texto, precioMax })

producto(_, args)
  { id } = validar(esquemaId, args)       -> id con solo dígitos
  catalogo.obtenerActivo(id)              -> fila o null

Producto.tamanio     -> fila.tamano
Producto.gramosCafe  -> fila.gramos
Producto.variedad    -> fila.variedad ? { nombre, descripcion: NOTAS_ORIGEN[fila.variedad] } : null
Producto.precio      -> calcularPrecio(fila)
```

Las dos consultas son públicas: no llaman a `requiereRol`. `id`, `nombre` y `tipo` usan
el resolver por defecto (Apollo traduce el enum, ver `enums.ts`). `Variedad` tampoco
necesita resolvers: `Producto.variedad` ya arma el objeto con sus dos campos.

`Producto.precio` se calcula en el resolver del tipo y no se lee de la fila, porque a
un `Producto` también se llega desde `ItemPedido.producto`.

## Servicio (`src/services/catalogo.service.ts`)

- `listar(filtros)`: se conserva el SQL del TP4, que ya usa `$1, $2…`, la lista blanca
  de variedades y el escape de `\`, `%` y `_`. Se agrega `precioMax?: number`.
- `precioMax` se aplica **después** de la consulta, sobre el precio que devolvió
  `calcularPrecio()`: `precio <= precioMax`. Pasarlo al `WHERE` obligaría a escribir la
  fórmula de nuevo en SQL. La carta tiene 20 productos, así que filtrar en memoria no
  tiene costo apreciable.
- `obtenerActivo(id)`: función nueva, `SELECT * FROM productos WHERE id = $1 AND activo = true`.
  `obtener(id)` queda como está mientras existan las rutas REST, que son las que la usan.

## Loaders

Ninguno. `productos` es una sola consulta SQL y los campos de `Producto` y `Variedad`
salen de la misma fila, así que no hay N+1.

## Zod

```ts
const textoFiltro = (mensaje: string) => z.string().trim().max(50, mensaje).nullish();

const esquemaFiltro = z.object({
  tipo: z.enum(['espresso', 'filtrado', 'pasteleria']).nullish(),
  origen: textoFiltro('El origen puede tener hasta 50 caracteres.'),
  texto: textoFiltro('La búsqueda puede tener hasta 50 caracteres.'),
  precioMax: z.number().int().min(1, 'El precio máximo tiene que ser mayor que cero.').nullish(),
});

const esquemaId = z.object({
  id: z.string().regex(/^\d{1,9}$/, 'El producto no es válido.').transform(Number),
});
```

`tipo` llega ya traducido por Apollo (`'espresso'`). Un texto vacío o con solo espacios
equivale a no filtrar. REST recortaba la búsqueda a 50 caracteres en silencio; acá se avisa.

## Front

No cambia. Muestra el `precio` que manda la API. El carrito multiplica ese precio por la
cantidad solo para mostrar un total provisorio; el total que vale es el de `crearPedido`
(ver `f4-f5-pedidos`).

## Riesgos de seguridad

- Fallas 1-4 (inyección SQL): `tipo`, `origen` y `texto` viajan como parámetros (CA-8) y
  `ORDER BY` es fijo. `precioMax` nunca llega al SQL.
- Fallas 5-7: los mensajes de Zod son fijos y no repiten la entrada (CA-10, CA-13).
- Los mensajes que genera Apollo al convertir variables **sí** repiten el valor recibido
  (`got invalid value "..."`) y sugieren nombres. No se resuelve acá: es de
  `formatearError` en `seguridad.ts`, junto con la falla 31. El front los pinta con
  `textContent`, así que no se ejecutan.
- Datos internos: `precio_base`, `precio_por_gramo` y `activo` no están en el esquema.
- Falla 28: la lista no tiene tope propio porque la carta es fija y chica. El límite de
  costo lo cubre esa falla.
- `precio` es `Int!` y las columnas son `NUMERIC(10, 2)`: un precio con centavos cargado
  por la API REST de administración haría fallar la lista con `INTERNAL_SERVER_ERROR`.
  La carta inicial usa solo enteros. No se redondea, para no mostrar un precio distinto
  del que se cobra. El riesgo vale mientras exista esa ruta; si se conserva, tiene que
  exigir enteros.
