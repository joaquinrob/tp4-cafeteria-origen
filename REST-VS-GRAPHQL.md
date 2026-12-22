# REST vs. GraphQL

Que gano y que perdio la cafeteria al pasar la API de REST a GraphQL.

## Peticiones de la pantalla de pedidos

Se midio el 21/12/2026 en `localhost`, con las dos versiones levantadas a la vez (la del TP4 y la nueva) y los mismos 10 pedidos de 2 items cada uno. Son las peticiones que registro Chrome al cargar la pagina, contadas con un script de Playwright: las mismas que muestra la pestania Network de las DevTools. Los bytes son del cuerpo de las respuestas, sin cabeceras.

| Que se carga | REST (TP4) | GraphQL |
| --- | --- | --- |
| Los pedidos con sus items | 11 peticiones, 4.830 bytes | 1 peticion, 2.267 bytes |
| El panel de administracion entero | 10 peticiones, 7.895 bytes | 5 peticiones, 4.448 bytes |

- **Primera fila.** En REST hay que pedir la lista (`GET /api/pedidos`, que no trae los items) y despues cada pedido: 1 + N, o sea que con 50 pedidos serian 51. La pantalla del TP4 se quedaba en la lista y no mostraba que habia que preparar. `barra.html` trae todo con la operacion `ColaDeLaBarra`, y es una sola peticion con 10 pedidos o con 50. Al abrirla se suma otra, `yo`, para saber quien esta logueado.
- **Segunda fila.** El panel no muestra exactamente lo mismo que antes: el del TP4 pedia mas reportes, y algunos dos veces. La mejora es real, pero no toda es merito de GraphQL.

Del lado del servidor el problema no desaparece solo: sin DataLoader, esa unica peticion haria una consulta SQL por cada pedido. Eso lo resuelve F10.

## Lo que ganamos

- **Se pide lo justo.** Cada pantalla elige sus campos, y agregar uno no obliga a tocar la API.
- **Un contrato con tipos.** Del esquema salen los tipos de TypeScript, y una entrada mal formada se rechaza antes de llegar al resolver.
- **Un solo lugar para el front.** Todo pasa por `consultar()`, con el mismo formato de error.

## Lo que perdimos

- **Cache HTTP.** En REST, `GET /api/productos` tiene su URL y su `ETag`: si el menu no cambio, el servidor responde `304` sin cuerpo (0 bytes en vez de 5.793). En GraphQL todo es `POST` a la misma URL y la respuesta sale con `Cache-Control: no-store`, asi que ni el navegador ni un proxy la guardan. El menu, que casi no cambia, se baja entero cada vez. Para recuperarlo hay que usar un cliente con cache propia o consultas guardadas por `GET`.
- **Codigos de estado.** En REST un producto inexistente es `404`. En GraphQL es `200` con `producto: null`, y un `limit` invalido tambien es `200`, con el error en `errors[]`. Mirar el codigo HTTP ya no alcanza, ni para el front ni para el monitoreo: hay que leer `extensions.code`. Quedan con codigo propio los rechazos anteriores a la ejecucion: `400` si la consulta no es valida, `413` si es muy grande y `429` si es muy costosa.
- **Subida de archivos.** GraphQL viaja en JSON y no tiene un tipo para archivos. La alternativa es sumar una libreria de `multipart`, que abre otra puerta a CSRF. Por eso la subida de imagenes sigue en REST (`POST /api/admin/imagenes`), con su token CSRF y su propio limite de tamanio.
- **Mas superficie para defender.** En REST el servidor decide cuanto trabajo cuesta cada ruta, y en GraphQL lo decide el cliente. De ahi salen los limites de alias, profundidad, costo y paginacion, y el control de rol por campo (`SEGURIDAD-GRAPHQL.md`).

## Conclusion

Para la cola de la barra, que necesita datos relacionados y se refresca cada 10 segundos, el cambio valio la pena. Para el menu solo, que es publico y casi no cambia, REST con cache era mas simple y mas barato.
