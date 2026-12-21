# Diseno · F9 Administracion

## Resolvers

`src/graphql/resolvers/usuario.ts`

```
usuarios(_, __, ctx)
  requiereRol(ctx, 'admin')
  usuarios.listar()

cambiarRol(_, args, ctx)
  admin = requiereRol(ctx, 'admin')
  { usuarioId } = validar(esquemaCambioRol, args)      -> BAD_USER_INPUT
  si usuarioId === admin.id                            -> FORBIDDEN
  fila = usuarios.actualizar(usuarioId, { rol })        -> NOT_FOUND si null
  cerrarSesionesDe(usuarioId)
  return fila
```

`src/graphql/resolvers/reporte.ts`

```
reportePorOrigen(_, args, ctx)
  requiereRol(ctx, 'admin')
  { desde, hasta } = validar(esquemaRango, args)
  reportes.porOrigen(desde, hasta)

probarConexion(_, args, ctx)
  requiereRol(ctx, 'admin')
  host en HOSTS_PERMITIDOS, si no                       -> BAD_USER_INPUT
  conexion.probar(host)
```

El rol se controla antes de validar la entrada: un no-admin no aprende nada
sobre el formato que se espera.

## Servicios

- `reportes.porOrigen(desde?: string, hasta?: string)`:
  ```sql
  SELECT pr.variedad AS origen, SUM(pi.cantidad)::int AS unidades,
         ROUND(SUM(pi.cantidad * pi.precio_unitario))::int AS facturado
    FROM pedido_items pi
    JOIN productos pr ON pr.id = pi.producto_id
    JOIN pedidos p ON p.id = pi.pedido_id
   WHERE pr.variedad IS NOT NULL
     AND p.estado <> 'cancelado'
     AND ($1::date IS NULL OR p.creado_en >= $1::date)
     AND ($2::date IS NULL OR p.creado_en < $2::date + 1)
   GROUP BY pr.variedad
   ORDER BY pr.variedad
  ```
- `conexion.probar(host)`: `spawn('ping', [...args, host], { shell: false, timeout })`
  con `-c 1` en Linux/Docker y `-n 1` en Windows; resuelve `true` si el codigo de
  salida es 0. Se mueve desde `admin.routes.ts`.
- `cerrarSesionesDe(idUsuario)` pasa de `admin.routes.ts` a `middleware/sesion.ts`.

## Zod

```ts
const id = z.string().regex(/^\d+$/, 'El id no es valido.').transform(Number)
  .refine((n) => n > 0, 'El id no es valido.');
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha tiene que tener el formato AAAA-MM-DD.')
  .refine(esFechaReal, 'La fecha tiene que tener el formato AAAA-MM-DD.');
const esquemaRango = z.object({ desde: fecha.nullish(), hasta: fecha.nullish() });
```

El enum `Rol` ya lo valida GraphQL: un rol inexistente no pasa la validacion
de la operacion.

## Riesgos de seguridad

- Fallas 18-19 y 30: `requiereRol` en cada resolver; el tipo `Usuario` no expone
  la contrasena; nadie se cambia su propio rol.
- Falla 2: el rango de fechas se valida con Zod y viaja como parametro.
- Falla 20: lista blanca + `spawn` sin shell; el mensaje no repite el host.
- Sesiones viejas con el rol anterior: se cierran al cambiar el rol.
