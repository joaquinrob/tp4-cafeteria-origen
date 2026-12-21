# Seguridad en GraphQL · Fallas 25 a 32

Una reflexión por falla, con este formato: **qué es**, **cómo se observa**, **cómo se corrigió**, **qué test la cubre** y **qué cambiaría en un proyecto real**. Todo se prueba contra `localhost`, a mano y sin scripts que automaticen ataques.

| # | Falla | Responsable | Spec |
| --- | --- | --- | --- |
| 25 | Introspección abierta en producción | García | `openspec/changes/fallas-25-26-31` |
| 26 | Abuso de alias | García | `openspec/changes/fallas-25-26-31` y `f8-sesion` |
| 27 | Consultas profundas | Bamberger | *pendiente* |
| 28 | Consultas costosas | Bamberger | *pendiente* |
| 29 | Batching sin límite | García | `openspec/changes/f1-endpoint-unico` |
| 30 | Autorización por campo ausente | Bamberger | *pendiente* |
| 31 | Mensajes que filtran el esquema | García | `openspec/changes/fallas-25-26-31` |
| 32 | Tamaño de petición sin límite | García | `openspec/changes/f1-endpoint-unico` |

> **Antes de entregar:** los pasos de "Cómo se observa" son los que hay que repetir a mano en `localhost`. Quien lo haga anota en cada falla la fecha y lo que vio (por ejemplo, el texto exacto del error o una captura de las DevTools).

---

## Falla 25 · Introspección abierta en producción

**Qué es.** GraphQL puede describirse a sí mismo: con `__schema` y `__type`, cualquiera descarga el esquema completo, incluidos los nombres de las operaciones de administración (`cambiarRol`, `probarConexion`, `usuarios`). No da acceso por sí sola, pero le entrega al atacante el mapa de la API.

**Cómo se observa.**
1. Levantar la app con `NODE_ENV=production` (por ejemplo, cambiándolo en `docker-compose.yml`).
2. En la consola de las DevTools, sobre `http://localhost:8080`, mandar con `fetch` un `POST /graphql` con `{"query":"{ __schema { types { name } } }"}` y `Content-Type: application/json`.
3. Sin la corrección, la respuesta lista todos los tipos y campos. Con la corrección responde `GRAPHQL_VALIDATION_FAILED`.

**Cómo se corrigió.** En `src/graphql/servidor.ts`, `introspection: !enProduccion`. Además, el Sandbox de Apollo está deshabilitado en todos los entornos (`ApolloServerPluginLandingPageDisabled`) y `/graphql` solo acepta `POST` (F1). En desarrollo y test la introspección sigue abierta porque la usan las herramientas.

**Qué test la cubre.** `tests/seguridad/esquema-oculto.test.ts` (CA-1 a CA-4) y `tests/integracion/endpoint.test.ts` (CA-4: sin Sandbox).

**En un proyecto real.** Cerrar la introspección no reemplaza la autorización: el front publica sus operaciones y cualquiera las lee del JavaScript. Lo que protege es el control de rol en cada resolver. En un proyecto grande se suma una lista de operaciones permitidas (*persisted queries*), así el servidor solo ejecuta las consultas que conoce.

---

## Falla 26 · Abuso de alias

**Qué es.** Un alias permite pedir el mismo campo varias veces en una sola operación (`a: login(...) b: login(...)`). Si el límite de intentos se cuenta por petición HTTP, como hacía `express-rate-limit` en el TP4, una sola petición con 100 alias prueba 100 contraseñas.

**Cómo se observa.**
1. Desde la consola de las DevTools, mandar una operación con 11 `login` con alias, mismo usuario y contraseñas distintas.
2. Sin la corrección, se ejecutan los intentos y el contador por petición avanza una sola vez. Con la corrección, la operación responde `GRAPHQL_VALIDATION_FAILED` con el mensaje "La operacion tiene demasiados alias (maximo 10)." y no se ejecuta ningún `login`.

**Cómo se corrigió.** Hay dos defensas:
- **Límite de alias:** la regla de validación `limiteDeAlias` (`src/graphql/seguridad.ts`) rechaza los documentos con más de 10 alias antes de ejecutar nada.
- **Límite contado por intento:** `src/services/limite-login.service.ts` es el que llama el resolver de `login`, una vez por cada intento ejecutado (5 fallos por cuenta y 30 por IP en 15 minutos).

Un detalle que apareció en TDD: como `login` devuelve `Usuario!`, la ejecución se corta en el primer `login` que falla, así que con alias cada envío prueba a lo sumo una contraseña equivocada. Hubo que corregir el CA-10 de la spec de F8 (commit `spec: corrige CA-10 de F8`).

**Qué test la cubre.** `tests/unit/limite-alias.test.ts`, `tests/seguridad/alias.test.ts` (CA-9: 11 alias no cuentan ningún intento) y `tests/resolvers/sesion.test.ts` (CA-8 a CA-12).

**En un proyecto real.** El contador vive en la memoria del proceso: con varias instancias detrás de un balanceador, cada una tendría el suyo. Habría que guardarlo en un almacenamiento compartido (Redis) y sumar bloqueo progresivo o CAPTCHA después de varios fallos.

---

## Falla 27 · Consultas profundas

*Pendiente: la redacta Bamberger con F10.*

---

## Falla 28 · Consultas costosas

*Pendiente: la redacta Bamberger con F10.*

---

## Falla 29 · Batching sin límite

**Qué es.** Apollo puede aceptar un arreglo de operaciones en un solo `POST`. Con 500 operaciones en una petición se multiplica el trabajo del servidor y se esquivan los límites pensados por petición.

**Cómo se observa.**
1. Desde la consola de las DevTools, mandar un `POST /graphql` cuyo body sea un arreglo: `[{"query":"{ __typename }"},{"query":"{ __typename }"}]`.
2. Con el batching habilitado, la respuesta es un arreglo con dos resultados. Con la corrección responde `400`.

**Cómo se corrigió.** `allowBatchedHttpRequests: false` en `src/graphql/servidor.ts`, puesto en forma explícita aunque sea el valor por defecto de Apollo 4, para que una actualización o un cambio de configuración no lo reabra sin que falle un test.

**Qué test la cubre.** `tests/seguridad/batching.test.ts` (CA-6 y CA-7: 500 `login` en un arreglo no cuentan ningún intento).

**En un proyecto real.** Si el front necesitara batching (por ejemplo, para agrupar consultas de una pantalla), se habilita con un máximo chico de operaciones por petición y con el costo sumado de todas contra el mismo límite.

---

## Falla 30 · Autorización por campo ausente

*Pendiente: la redacta Bamberger con F10 (`Mesa.pedidos`).*

---

## Falla 31 · Mensajes que filtran el esquema

**Qué es.** Cuando una consulta pide un campo que no existe, `graphql-js` sugiere nombres parecidos: *Cannot query field "cambiarRo" on type "Mutation". Did you mean "cambiarRol"?* Con la introspección cerrada, igual se puede reconstruir el esquema probando nombres.

**Cómo se observa.**
1. Con `NODE_ENV=production`, mandar desde la consola `{"query":"mutation M { cambiarRo }"}`.
2. Sin la corrección, el mensaje sugiere `cambiarRol`. Con la corrección, el mensaje solo dice que el campo no existe.

**Cómo se corrigió.** `hideSchemaDetailsFromClientErrors: enProduccion` en `src/graphql/servidor.ts`. En desarrollo las sugerencias se mantienen porque ayudan a programar.

**Qué test la cubre.** `tests/seguridad/esquema-oculto.test.ts` (CA-5 a CA-7).

**En un proyecto real.** Vale lo mismo que en la falla 25: ocultar detalles le cuesta más al atacante, pero no es la defensa. Conviene además registrar en el log las consultas con muchos errores de validación seguidos: suelen ser alguien explorando la API.

---

## Falla 32 · Tamaño de petición sin límite

**Qué es.** Un documento GraphQL de varios MB obliga al servidor a recibirlo y parsearlo entero antes de rechazarlo, y alcanza con unas pocas peticiones así para saturarlo.

**Cómo se observa.**
1. Desde la consola, mandar un `POST /graphql` con una consulta válida precedida por un comentario de 150 KB (`"# xxxx…\nquery { __typename }"`).
2. Sin límite, el servidor la procesa. Con la corrección responde `413` con `extensions.code = "PAYLOAD_TOO_LARGE"` y el mensaje no repite el contenido.

**Cómo se corrigió.** `/graphql` tiene su propio `express.json({ limit: '100kb' })` (`src/graphql/servidor.ts`), montado antes que el parser global, y un manejador que convierte el error del parser en un error con formato GraphQL.

**Qué test la cubre.** `tests/seguridad/tamano-body.test.ts` (CA-8 a CA-10).

**En un proyecto real.** El límite se pondría también en el proxy de entrada (nginx, el balanceador), para cortar la petición antes de que llegue a Node, junto con un límite de peticiones por IP.
