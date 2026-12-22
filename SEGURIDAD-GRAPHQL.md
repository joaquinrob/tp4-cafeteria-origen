# Seguridad en GraphQL · Fallas 25 a 32

Una reflexión por falla, con este formato: **qué es**, **cómo se observa**, **cómo se corrigió**, **qué test la cubre** y **qué cambiaría en un proyecto real**. Todo se prueba contra `localhost`, a mano y sin scripts que automaticen ataques.

| # | Falla | Responsable | Spec |
| --- | --- | --- | --- |
| 25 | Introspección abierta en producción | García | `openspec/changes/fallas-25-26-31` |
| 26 | Abuso de alias | García | `openspec/changes/fallas-25-26-31` y `f8-sesion` |
| 27 | Consultas profundas | Bamberger y Robles | `openspec/changes/falla-27-28-profundidad-y-costo` |
| 28 | Consultas costosas | Bamberger y Robles | `openspec/changes/falla-27-28-profundidad-y-costo` |
| 29 | Batching sin límite | García | `openspec/changes/f1-endpoint-unico` |
| 30 | Autorización por campo ausente | Bamberger y Robles | `openspec/changes/falla-30-autorizacion-por-campo` |
| 31 | Mensajes que filtran el esquema | García | `openspec/changes/fallas-25-26-31` |
| 32 | Tamaño de petición sin límite | García | `openspec/changes/f1-endpoint-unico` |

> Las observaciones de las fallas 25, 26, 29, 31 y 32 se hicieron con Claude Code, comparando esta versión con una copia local sin las defensas. Los pasos de "Cómo se observa" permiten repetirlas a mano.

---

## Falla 25 · Introspección abierta en producción

**Qué es.** GraphQL puede describirse a sí mismo: con `__schema` y `__type`, cualquiera descarga el esquema completo, incluidos los nombres de las operaciones de administración (`cambiarRol`, `probarConexion`, `usuarios`). No da acceso por sí sola, pero le entrega al atacante el mapa de la API.

**Cómo se observa.**
1. Levantar la app con `NODE_ENV=production` (por ejemplo, cambiándolo en `docker-compose.yml`).
2. En la consola de las DevTools, sobre `http://localhost:8080`, mandar con `fetch` un `POST /graphql` con `{"query":"{ __schema { types { name } } }"}` y `Content-Type: application/json`.
3. Sin la corrección, la respuesta lista todos los tipos y campos. Con la corrección responde `GRAPHQL_VALIDATION_FAILED`.

**Qué se observó.** El 22/12/2026, en `localhost` y con `NODE_ENV=production`, mandando la misma petición una vez a cada versión:
- Sin la corrección: `200` con la lista completa de mutaciones, incluidas `cambiarRol` y `probarConexion`.
- Con la corrección: `400`, `GRAPHQL_VALIDATION_FAILED`, "GraphQL introspection is not allowed by Apollo Server...".

**Cómo se corrigió.** En `src/graphql/servidor.ts`, `introspection: !enProduccion`. Además, el Sandbox de Apollo está deshabilitado en todos los entornos (`ApolloServerPluginLandingPageDisabled`) y `/graphql` solo acepta `POST` (F1). En desarrollo y test la introspección sigue abierta porque la usan las herramientas.

**Qué test la cubre.** `tests/seguridad/esquema-oculto.test.ts` (CA-1 a CA-4) y `tests/integracion/endpoint.test.ts` (CA-4: sin Sandbox).

**En un proyecto real.** Cerrar la introspección no reemplaza la autorización: el front publica sus operaciones y cualquiera las lee del JavaScript. Lo que protege es el control de rol en cada resolver. En un proyecto grande se suma una lista de operaciones permitidas (*persisted queries*), así el servidor solo ejecuta las consultas que conoce.

---

## Falla 26 · Abuso de alias

**Qué es.** Un alias permite pedir el mismo campo varias veces en una sola operación (`a: login(...) b: login(...)`). Si el límite de intentos se cuenta por petición HTTP, como hacía `express-rate-limit` en el TP4, una sola petición con 100 alias prueba 100 contraseñas.

**Cómo se observa.**
1. Desde la consola de las DevTools, mandar una operación con 11 `login` con alias, mismo usuario y contraseñas distintas.
2. Sin la corrección, se ejecutan los intentos y el contador por petición avanza una sola vez. Con la corrección, la operación responde `GRAPHQL_VALIDATION_FAILED` con el mensaje "La operacion tiene demasiados alias (maximo 10)." y no se ejecuta ningún `login`.

**Qué se observó.** El 22/12/2026, en `localhost` y con `NODE_ENV=production`, mandando la misma petición una vez a cada versión:
- Sin la corrección: `200` con un solo `UNAUTHENTICATED`, en el alias `a0`: la operación llega al resolver y prueba una contraseña.
- Con la corrección: `400`, `GRAPHQL_VALIDATION_FAILED`, "La operacion tiene demasiados alias (maximo 10).". No se prueba ninguna.

**Cómo se corrigió.** Hay dos defensas:
- **Límite de alias:** la regla de validación `limiteDeAlias` (`src/graphql/seguridad.ts`) rechaza los documentos con más de 10 alias antes de ejecutar nada.
- **Límite contado por intento:** `src/services/limite-login.service.ts` es el que llama el resolver de `login`, una vez por cada intento ejecutado (5 fallos por cuenta y 30 por IP en 15 minutos). El intento se cuenta antes de comparar la contraseña, para que muchas peticiones simultáneas no pasen el control a la vez (CA-20 de F8).

Un detalle que apareció en TDD: como `login` devuelve `Usuario!`, la ejecución se corta en el primer `login` que falla, así que con alias cada envío prueba a lo sumo una contraseña equivocada. Hubo que corregir el CA-10 de la spec de F8 (commit `spec: corrige CA-10 de F8`).

**Qué test la cubre.** `tests/unit/limite-alias.test.ts`, `tests/seguridad/alias.test.ts` (CA-9: 11 alias no cuentan ningún intento) y `tests/resolvers/sesion.test.ts` (CA-8 a CA-12) y `tests/seguridad/fuerza-bruta.test.ts` (CA-20).

**En un proyecto real.** El contador vive en la memoria del proceso: con varias instancias detrás de un balanceador, cada una tendría el suyo. Habría que guardarlo en un almacenamiento compartido (Redis) y sumar bloqueo progresivo o CAPTCHA después de varios fallos.

---

## Falla 27 · Consultas profundas

**Que es.** Un pedido tiene una mesa y una mesa tiene pedidos, asi que la consulta puede dar vueltas en ese circulo todas las veces que quiera: `pedidos { mesa { pedidos { mesa { ... } } } }`. El texto crece un renglon por vuelta y la respuesta se multiplica.

**Como se observo.** El 21/12/2026, en `localhost`, con sesion de barista y solo 4 pedidos, todos de la mesa 4, antes de poner el limite:

| Niveles | Respuesta |
| --- | --- |
| 3 | 291 bytes |
| 5 | 1.187 bytes |
| 7 | 4.771 bytes |
| 9 | 19.107 bytes |
| 11 | 76.451 bytes |

Cada vuelta mas multiplica la respuesta por 4, que es la cantidad de pedidos de la mesa. Con la correccion, la de 7 niveles responde `400` con `GRAPHQL_VALIDATION_FAILED` y el mensaje "La consulta es demasiado profunda (máximo 6 niveles)."

**Como se corrigio.** Con la regla de validacion `limiteDeProfundidad` (`src/graphql/seguridad.ts`), que corre antes de ejecutar nada: no se llega a consultar la base. Cuenta tambien lo que esta adentro de los fragmentos, asi repartir la consulta no la esquiva, y guarda la profundidad de cada fragmento para no recorrerlo dos veces.

**Que test la cubre.** `tests/seguridad/profundidad.test.ts` (CA-1 a CA-5 y CA-7) y `tests/unit/limite-profundidad.test.ts` (CA-3 y CA-6).

**En un proyecto real.** El maximo se elige mirando las consultas del front: la mas profunda de las nuestras llega a 3. Conviene ademas pensar si el circulo hace falta en el esquema, porque lo que no existe no hay que limitarlo.

---

## Falla 28 · Consultas costosas

**Que es.** Una consulta puede ser corta, poco profunda y carisima, porque pide listas adentro de listas o la misma lista varias veces con alias. Contar niveles no alcanza: hay que contar cuantos objetos puede devolver.

**Como se observo.** El 21/12/2026, en `localhost`, con los mismos 4 pedidos: `pedidos { id }` devolvio 67 bytes, y pedir dos veces con alias `pedidos { mesa { pedidos { items { producto { nombre } } } } }` devolvio 2.983 bytes, con solo 4 niveles. Ademas las listas no se podian paginar: `pedidos(limit: 5)` daba `Unknown argument "limit"`. Con la correccion, esa misma consulta responde `429` con `TOO_MANY_REQUESTS` y el mensaje "La consulta es demasiado costosa (máximo 10000).", y `pedidos(limit: 1000)` responde `BAD_USER_INPUT`.

**Como se corrigio.** Son dos defensas:
- **Costo maximo:** el plugin `limiteDeCosto` (`src/graphql/seguridad.ts`) calcula cuantos objetos puede devolver la operacion en el peor caso, multiplicando el tamanio de cada lista por lo que tiene adentro, y rechaza las de mas de 10.000 antes de ejecutarlas. Una lista nueva sin tamanio declarado se rechaza siempre.
- **Paginacion:** `pedidos`, `resenas` y `Mesa.pedidos` aceptan `limit` (de 1 a 100) y `offset`, y el catalogo trae como maximo 100 productos.

La primera version rechazaba bien pero respondia `500`, como si se hubiera caido el servidor. Se vio probando a mano y quedo como CA-24.

**Que test la cubre.** `tests/seguridad/costo.test.ts` (CA-9 a CA-12, CA-22 y CA-24), `tests/unit/costo.test.ts`, `tests/unit/paginacion.test.ts` y `tests/resolvers/paginacion.test.ts`. El CA-22 manda las consultas reales de las pantallas, para que el limite no rompa el sitio.

**En un proyecto real.** El limite es por consulta, asi que alguien puede mandar muchas seguidas que esten justo abajo. Se sumaria un cupo de costo por usuario y por minuto, un tiempo maximo por consulta en la base, y paginacion por cursor, porque un `offset` grande igual obliga a la base a recorrer las filas que saltea.

---

## Falla 29 · Batching sin límite

**Qué es.** Apollo puede aceptar un arreglo de operaciones en un solo `POST`. Con 500 operaciones en una petición se multiplica el trabajo del servidor y se esquivan los límites pensados por petición.

**Cómo se observa.**
1. Desde la consola de las DevTools, mandar un `POST /graphql` cuyo body sea un arreglo: `[{"query":"{ __typename }"},{"query":"{ __typename }"}]`.
2. Con el batching habilitado, la respuesta es un arreglo con dos resultados. Con la corrección responde `400`.

**Qué se observó.** El 22/12/2026, en `localhost` y con `NODE_ENV=production`, mandando la misma petición una vez a cada versión:
- Sin la corrección: `200` con un arreglo de dos resultados.
- Con la corrección: `400`, `BAD_REQUEST`, "Operation batching disabled.".

**Cómo se corrigió.** `allowBatchedHttpRequests: false` en `src/graphql/servidor.ts`, puesto en forma explícita aunque sea el valor por defecto de Apollo 4, para que una actualización o un cambio de configuración no lo reabra sin que falle un test.

**Qué test la cubre.** `tests/seguridad/batching.test.ts` (CA-6 y CA-7: 500 `login` en un arreglo no cuentan ningún intento).

**En un proyecto real.** Si el front necesitara batching (por ejemplo, para agrupar consultas de una pantalla), se habilita con un máximo chico de operaciones por petición y con el costo sumado de todas contra el mismo límite.

---

## Falla 30 · Autorización por campo ausente

**Que es.** Controlar el rol solo en las operaciones no alcanza, porque a un mismo dato se llega por varios caminos. `pedidos` ya era solo del personal, pero `pedido(id)` es publico (el cliente sigue su pedido sin cuenta) y desde ahi se pasaba a `mesa { pedidos }`.

**Como se observo.** El 21/12/2026, en `localhost`, sin sesion y con el id de un pedido propio de la mesa 4:

```graphql
query Espiar($id: ID!) {
  pedido(id: $id) { id mesa { numero pedidos { id total items { cantidad producto { nombre } } } } }
}
```

La respuesta trajo los 4 pedidos de la mesa, con el total y los productos de los otros tres. Con la sesion de un cliente pasaba lo mismo. Con la correccion, el anonimo recibe `UNAUTHENTICATED` ("Necesitás iniciar sesión.") y el cliente `FORBIDDEN`, los dos con `mesa: null` y el resto de su pedido intacto. La barista los sigue viendo.

**Como se corrigio.** `requiereRol(ctx, ...ROLES_PERSONAL)` adentro del resolver de `Mesa.pedidos` (`src/graphql/resolvers/mesa.ts`), asi no importa por donde se llegue. Va antes de llamar al loader: si no, la consulta a la base se hace igual aunque despues se rechace.

**Que test la cubre.** `tests/seguridad/autorizacion-por-campo.test.ts` (CA-1 a CA-8) y `tests/seguridad/campos-publicos.test.ts` (CA-9 y CA-10), que arma la lista de todos los campos a los que llega una operacion publica y falla si aparece uno que nadie reviso.

**En un proyecto real.** Los ids de los pedidos son numeros seguidos, asi que cualquiera puede probar otros en `pedido(id)`. No muestra datos del cliente, pero en un sistema real el enlace de seguimiento llevaria un codigo al azar. Las reglas de acceso, ademas, irian en la capa de negocio o en la base, para que valgan tambien fuera de GraphQL.

---

## Falla 31 · Mensajes que filtran el esquema

**Qué es.** Cuando una consulta pide un campo que no existe, `graphql-js` sugiere nombres parecidos: *Cannot query field "cambiarRo" on type "Mutation". Did you mean "cambiarRol"?* Con la introspección cerrada, igual se puede reconstruir el esquema probando nombres.

**Cómo se observa.**
1. Con `NODE_ENV=production`, mandar desde la consola `{"query":"mutation M { cambiarRo }"}`.
2. Sin la corrección, el mensaje sugiere `cambiarRol`. Con la corrección, el mensaje solo dice que el campo no existe.

**Qué se observó.** El 22/12/2026, en `localhost` y con `NODE_ENV=production`, mandando la misma petición una vez a cada versión:
- Sin la corrección: `Cannot query field "cambiarRo" on type "Mutation". Did you mean "cambiarRol"?`
- Con la corrección: `Cannot query field "cambiarRo" on type "Mutation".`

**Cómo se corrigió.** `hideSchemaDetailsFromClientErrors: enProduccion` en `src/graphql/servidor.ts`. En desarrollo las sugerencias se mantienen porque ayudan a programar.

**Qué test la cubre.** `tests/seguridad/esquema-oculto.test.ts` (CA-5 a CA-7).

**En un proyecto real.** Vale lo mismo que en la falla 25: ocultar detalles le cuesta más al atacante, pero no es la defensa. Conviene además registrar en el log las consultas con muchos errores de validación seguidos: suelen ser alguien explorando la API.

---

## Falla 32 · Tamaño de petición sin límite

**Qué es.** Un documento GraphQL de varios MB obliga al servidor a recibirlo y parsearlo entero antes de rechazarlo, y alcanza con unas pocas peticiones así para saturarlo.

**Cómo se observa.**
1. Desde la consola, mandar un `POST /graphql` con una consulta válida precedida por un comentario de 150 KB (`"# xxxx…\nquery { __typename }"`).
2. Sin límite, el servidor la procesa. Con la corrección responde `413` con `extensions.code = "PAYLOAD_TOO_LARGE"` y el mensaje no repite el contenido.

**Qué se observó.** El 22/12/2026, en `localhost` y con `NODE_ENV=production`, mandando la misma petición una vez a cada versión:
- Sin la corrección: `200`: el servidor recibe y procesa los 150 KB.
- Con la corrección: `413`, `PAYLOAD_TOO_LARGE`, "La peticion supera los 100 KB.".

**Cómo se corrigió.** `/graphql` tiene su propio `express.json({ limit: '100kb' })` (`src/graphql/servidor.ts`), montado antes que el parser global, y un manejador que convierte el error del parser en un error con formato GraphQL.

**Qué test la cubre.** `tests/seguridad/tamano-body.test.ts` (CA-8 a CA-10).

**En un proyecto real.** El límite se pondría también en el proxy de entrada (nginx, el balanceador), para cortar la petición antes de que llegue a Node, junto con un límite de peticiones por IP.
