# Diseno · F6 Cola de la barra

## Resolvers (`src/graphql/resolvers/barra.ts`)

Archivo propio para no pisar `pedido.ts` (F4 y F5 de Bamberger). Define solo
`Query.pedidos` y `Mutation.cambiarEstadoPedido`; `combinarResolvers` avisa si
alguien mas define los mismos campos.

```
pedidos(_, args, ctx)
  requiereRol(ctx, 'barista', 'mozo', 'admin')
  validar(esquemaFiltro, args)            -> mesaId entero positivo u omitido
  barra.listarPedidos({ mesa, estado })

cambiarEstadoPedido(_, args, ctx)
  requiereRol(ctx, 'barista', 'admin')
  validar(esquemaCambio, args)            -> id con solo digitos
  barra.cambiarEstado(id, estado)
    'no-encontrado'        -> noEncontrado()
    'transicion-invalida'  -> errorEntrada()
    'ok'                   -> pedido
```

El rol se controla antes de validar la entrada: un anonimo recibe
`UNAUTHENTICATED` aunque mande datos invalidos, y no aprende nada del formato.

Apollo ya traduce el enum (`EN_PREPARACION` -> `'preparando'`, ver `enums.ts`),
asi que el resolver y el servicio trabajan con los valores internos.

## Servicio (`src/services/barra.service.ts`)

- `TRANSICIONES`: mapa `estado -> estados siguientes`. Es la unica fuente de la regla.
- `esTransicionValida(desde, hasta)`: funcion pura, cubierta por tests unitarios.
- `listarPedidos({ mesa, estado })`: arma el `WHERE` con parametros (`$1`, `$2`),
  `ORDER BY id ASC` y `LIMIT 100` fijo (sin valores del usuario en el SQL).
- `cambiarEstado(id, estado)`: lee el estado actual, valida la transicion y hace
  `UPDATE ... WHERE id = $2 AND estado = $3`. Si otra barista lo cambio en el medio,
  el `UPDATE` no toca filas y se responde transicion invalida en vez de pisar el cambio.

## Zod

```ts
const esquemaFiltro = z.object({ mesaId: z.number().int().positive('La mesa no es valida.').nullish() });
const esquemaCambio = z.object({ id: z.string().regex(/^\d{1,9}$/, 'El pedido no es valido.') });
```

## Riesgos de seguridad

- Fallas 18-19: el rol se controla en el resolver, no en el front.
- Fallas 1-4: el filtro por mesa viaja como parametro.
- Fallas 5-7: los mensajes de error no repiten el id ni el estado recibidos.
- Falla 28: tope fijo de 100 filas hasta que entre la paginacion.
