# Diseno · Frontend GraphQL

## graphql.js

```js
OrigenGraphQL.consultar(operacion, variables) -> Promise<data>
OrigenGraphQL.ErrorGraphQL                    -> { name, message, codigo }
OrigenGraphQL.subirImagen(archivo)            -> unica llamada REST (POST /api/admin/imagenes)
```

- `operationName` se saca del texto (`query Nombre` / `mutation Nombre`). Sin
  nombre no se manda nada: asi los logs y MSW identifican cada operacion.
- Se revisa `errors` aunque el HTTP sea 200. El primer error define el mensaje.
- Los mensajes se muestran siempre con `textContent`.

## Operaciones (constantes en cada pantalla)

```graphql
query Menu($filtro: FiltroProductos) { productos(filtro: $filtro) { id nombre tipo variedad { nombre } tamanio precio } }
mutation CrearPedido($input: NuevoPedidoInput!) { crearPedido(input: $input) { id estado total mesa { numero } } }
query Resenas { resenas { id autor texto puntaje } }
mutation CrearResena($texto: String!, $puntaje: Int!) { crearResena(texto: $texto, puntaje: $puntaje) { id } }
query ColaDeLaBarra {
  pendientes: pedidos(estado: PENDIENTE) { ...PedidoDeLaBarra }
  enPreparacion: pedidos(estado: EN_PREPARACION) { ...PedidoDeLaBarra }
}
mutation AvanzarPedido($id: ID!, $estado: EstadoPedido!) { cambiarEstadoPedido(id: $id, estado: $estado) { id estado } }
```

Los valores del usuario viajan siempre en `variables`.

## Mesa

En el sitio la mesa pasa de texto libre a un numero (`mesaId: Int`), igual que en
el esquema. El campo vacio manda `mesaId: null` (para retirar en la barra).

## Sesion en el sitio

El formulario de resenas muestra un login chico si `yo` es `null`. Despues del
login se muestra "Publicando como <nombre>" con `textContent`.

## Tests

- Unitarios (Vitest): `graphql.js` se carga en un contexto de `vm` con un `fetch`
  falso (CA-1 a CA-5). Un test estatico revisa `public/js` (CA-6) y la operacion
  del menu (CA-7).
- E2E (Playwright): recorrido del cliente (CA-8 a CA-10) y de la barista (CA-11 a CA-14).

## Riesgos de seguridad

- Inyeccion GraphQL: nunca se interpola en el texto de la operacion.
- XSS (fallas 5-7): todo se pinta con `textContent` / `createElement`.
- CSRF (falla 8): `Content-Type: application/json` satisface `csrfPrevention`.
- Autorizacion (fallas 18-19): la barra esconde los botones sin sesion, pero quien
  decide es el resolver.
