# F2 y F3 · Catálogo

Responsable: Bamberger

## Por qué

El menú del sitio ya pide `productos(filtro)` por GraphQL, pero la consulta todavía
no tiene resolver. En REST el catálogo se filtraba solo por tipo, variedad y texto,
y devolvía la fila completa de la base (`precio_base`, `precio_por_gramo`, `activo`).
En GraphQL el cliente elige los campos y puede filtrar también por precio máximo.

## Qué cambia

- `Query.productos(filtro)` es pública y filtra por tipo, origen, texto y precio
  máximo. Los filtros son opcionales y se combinan.
- `Query.producto(id)` es pública y devuelve `null` si el producto no existe.
- `Producto.precio` sale siempre de `calcularPrecio()` (`src/catalogo.ts`), la única
  implementación de la regla de precios. Ni el SQL, ni los resolvers, ni el front
  la repiten.
- Los campos de `Producto` y `Variedad` se resuelven en `resolvers/producto.ts` a
  partir de la fila `productos` (`tamano -> tamanio`, `gramos -> gramosCafe`,
  `variedad -> variedad { nombre descripcion }`).

## Decisiones a revisar

- Un origen que no está en la carta devuelve una lista vacía y no un error, igual
  que en el TP4.
- Un producto desactivado no existe para el público: `producto(id)` devuelve `null`,
  igual que `productos` no lo lista.
- Un id mal formado (`"abc"`) devuelve `BAD_USER_INPUT`, como en F6. `null` queda
  para un id bien formado que no existe.

## Fuera de alcance

- El límite de costo y la paginación de las listas son de la falla 28.
- Alta, edición y borrado de productos: el esquema de referencia no tiene esas
  mutaciones.
- El loader `productoPorId` se agrega en `f4-f5-pedidos`, que es donde hace falta.

## Impacto

- `src/graphql/resolvers/producto.ts` (archivo propio, ya registrado en `index.ts`).
- `src/services/catalogo.service.ts`: `listar` suma `precioMax` y se agrega
  `obtenerActivo`. Las rutas REST siguen igual mientras existan.
- No cambia `schema.graphql`: los tipos y las consultas ya están en el esquema de
  referencia.
- No cambia el front: `app.js` y `admin.js` ya usan estas operaciones.
