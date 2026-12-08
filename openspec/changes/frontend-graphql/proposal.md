# Frontend con GraphQL y pantalla de la barra

Responsable: Robles

## Por que

El front del TP4 hace varias llamadas REST por pantalla y recibe objetos
completos aunque use dos campos. La consigna pide que el sitio y el panel
funcionen igual que antes, pero hablando solamente con `/graphql`, y una
pantalla nueva para la barista.

## Que cambia

- `public/js/graphql.js`: unico modulo que hace `fetch`. Expone
  `OrigenGraphQL.consultar(operacion, variables)`.
- `public/js/app.js` (sitio): menu, carrito, pedido y resenas con operaciones con
  nombre definidas como constantes. El menu no pide `gramosCafe`. Para dejar una
  resena hay que iniciar sesion (F7), asi que el formulario suma un login chico.
- `public/js/admin.js` (panel): pedidos, catalogo, reporte por origen, usuarios y
  cambio de rol con GraphQL. La subida de imagenes queda en REST
  (`POST /api/admin/imagenes`), pero tambien pasa por `graphql.js`.
- `public/barra.html` + `public/js/barra.js`: cola de la barra con los pedidos
  PENDIENTE y EN_PREPARACION, sus items y su mesa, en una sola consulta, con
  botones para avanzar el estado y refresco cada 10 segundos.

## Lo que se saca del panel (y por que)

| Seccion del TP4 | Motivo |
| --- | --- |
| Alta, edicion y borrado de productos | El esquema de referencia no tiene mutaciones de productos. El catalogo queda de solo lectura con el precio de `calcularPrecio()` |
| Cambiar mi contrasena | No hay mutacion en el esquema de referencia. Se propone para una version siguiente |
| Diagnostico del servidor | Fallas 21-22: no existe ninguna query de diagnostico |
| KPIs de facturacion, ticket promedio y mas vendido | Se reemplazan por `reportePorOrigen`, el unico reporte del esquema |

## Dependencias

Las pantallas usan operaciones de otros integrantes: `productos` (F2/F3),
`crearPedido` y los campos de `Pedido` (F4/F5/F10, Bamberger), `login`, `logout`,
`yo`, `usuarios`, `cambiarRol`, `reportePorOrigen` y `probarConexion`
(F8/F9, Garcia). El front se escribe contra el esquema de referencia y funciona
completo cuando esas funcionalidades estan en `dev`.
