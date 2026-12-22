# Uso de IA · Bitácora

Cada entrada cuenta qué se le pidió al agente, qué devolvió, qué estaba mal o era inseguro, cómo se detectó (con qué test o en qué revisión) y cómo se corrigió. El agente usado fue Claude Code, con las reglas de `AGENTS.md`.

| # | Integrante | Tema | ¿Fallas 25 a 32? |
| --- | --- | --- | --- |
| 1 | García | F8: el límite de login con alias | Sí (26) |
| 2 | García | F1: tests de seguridad que nacían en verde | Sí (29 y 32) |
| 3 | García | F9: la lista blanca de `probarConexion` | No (falla 20 del TP4) |
| 4 | Robles | F6: el SQL de la cola armado por partes | No (falla 3 del TP4) |
| 5 | Robles | Frontend: el E2E del refresco de la barra | No |
| 6 | Robles | Falla 28: el rechazo por costo respondia 500 | Sí (28) |
| 7 | Robles | Falla 28: el valor por defecto de una variable esquivaba el costo | Sí (28) |
| 8 | García | Revisión final: rutas REST abiertas y logins simultáneos | Sí (26) |
| 9 | Bamberger | F4 y F5: un criterio que dependía de la API REST | No |
| 10 | Bamberger | F10: un tope de Mesa.pedidos que chocaba con el costo de la falla 28 | Si (28) |

---

## 1 · F8: el límite de login con alias no se comportaba como decía la spec

**Integrante:** García · **Spec:** `openspec/changes/f8-sesion` · **Falla:** 26

**Qué se le pidió.** Escribir la spec y los tests de F8 (`login`, `logout`, `yo`), con un límite de intentos contado por cada `login` y no por petición HTTP, para cerrar la falla 26.

**Qué devolvió.** Una spec con el CA-10: *"una operación con 10 alias de `login` con contraseñas incorrectas cuenta 10 intentos"*. El test esperaba 10 errores `UNAUTHENTICATED` en una sola respuesta.

**Qué estaba mal.** El agente supuso que GraphQL ejecuta todos los campos raíz de una mutación aunque alguno falle. No es así: `login` devuelve `Usuario!`, que no admite nulos, y cuando el primer `login` falla el error sube hasta `data`, que queda en `null`. Los demás alias no se ejecutan. El CA describía un comportamiento que el servidor no puede tener, y una implementación "a la fuerza" (por ejemplo, haciendo `login` anulable para que se ejecuten los 10) habría empeorado la defensa: cada petición habría probado 10 contraseñas en lugar de una.

**Cómo se detectó.** Al correr el test con la implementación terminada, la respuesta tenía un solo error y el contador había subido 1, no 10. En lugar de cambiar el código para que pasara, se revisó el comportamiento de GraphQL y se vio que el error estaba en la spec.

**Cómo se corrigió.** Siguiendo `AGENTS.md`, primero se corrigió la spec en su propio commit (`spec: corrige CA-10 de F8`), y después el test (`test: corrige CA-10 de F8 segun la spec`). El nuevo CA-10 dice que 5 envíos de una operación con 10 alias cuentan un intento cada uno y que el sexto envío recibe `TOO_MANY_REQUESTS`. Más adelante se sumó la regla de máximo 10 alias (`fallas-25-26-31`), que rechaza estas operaciones antes de ejecutarlas.

**Aprendizaje.** El agente razonó sobre GraphQL como si fuera una lista de llamadas independientes. Un test en rojo que no se pone en verde con la implementación correcta puede estar diciendo que la spec está mal: hay que verificarlo antes de tocar el código.

---

## 2 · F1: siete tests de seguridad nacían en verde

**Integrante:** García · **Spec:** `openspec/changes/f1-endpoint-unico` · **Fallas:** 29 y 32

**Qué se le pidió.** Escribir en rojo los tests de F1 y de las fallas 29 (batching) y 32 (tamaño del body), antes de tocar la configuración del servidor.

**Qué devolvió.** Diez tests. Al correrlos, siete ya pasaban sin haber cambiado nada: el batching, las mutaciones por `GET`, `csrfPrevention` y el límite de 100 KB ya los cubrían Apollo Server 4 por defecto y la base del proyecto. Solo fallaban tres: el `405` para `GET`, el Sandbox y el `413` sin formato GraphQL.

**Qué estaba mal.** Nada en el código, pero el commit "en rojo" no era rojo del todo. Un test que nunca falló no demuestra que detecta la falla: si el día de mañana alguien habilita el batching, no se sabe si el test lo va a notar. Además, la protección dependía de un valor por defecto que una actualización de Apollo podría cambiar sin aviso.

**Cómo se detectó.** En la corrida de la etapa en rojo, revisando cuáles fallaban y cuáles no.

**Cómo se corrigió.**
- Se dejó constancia en el mensaje del commit `test: F1 endpoint unico y fallas 29 y 32 (rojo)` de qué tests eran de regresión.
- `allowBatchedHttpRequests: false` quedó escrito en forma explícita en `src/graphql/servidor.ts`, para que no dependa del valor por defecto.
- Al redactar esta bitácora se comprobó que el test sí detecta la falla: con `allowBatchedHttpRequests: true`, los dos tests de `tests/seguridad/batching.test.ts` (CA-6 y CA-7) se ponen en rojo. Después se volvió a dejar en `false`.

Lo mismo pasó con la introspección en `fallas-25-26-31`, que Apollo ya cierra en producción.

**Aprendizaje.** Con una biblioteca segura por defecto, el ciclo rojo → verde no siempre es literal. El riesgo es creer que un test cubre una falla cuando nunca se lo vio fallar.

---

## 3 · F9: la lista blanca de `probarConexion` desaparecía en los tests

**Integrante:** García · **Spec:** `openspec/changes/f9-administracion` · **Falla:** 20 del TP4 (inyección de comandos)

**Qué se le pidió.** Implementar `probarConexion(host)` con la defensa de la falla 20: el host se valida contra una lista blanca y el ping corre con `spawn`, sin shell.

**Qué devolvió.** La lista `HOSTS_PERMITIDOS` dentro de `src/services/conexion.service.ts`, y un resolver que la leía desde ese módulo.

**Qué estaba mal.** Los tests de resolvers reemplazan `conexion.service` por un mock que solo exporta `probar`, para no ejecutar `ping` de verdad. Con el mock, `HOSTS_PERMITIDOS` quedaba `undefined` y todas las llamadas terminaban en `INTERNAL_SERVER_ERROR`, incluso las de hosts permitidos. El error de fondo es de diseño: la validación de la entrada estaba en el servicio que ejecuta el comando, y no en el resolver, donde `AGENTS.md` y el `design.md` de F9 la ponen.

**Cómo se detectó.** Con `tests/resolvers/administracion.test.ts`, en la etapa en verde: los CA de `probarConexion` fallaban con `INTERNAL_SERVER_ERROR` en vez de `BAD_USER_INPUT` o `true`.

**Cómo se corrigió.** La tentación era agregar `HOSTS_PERMITIDOS` al mock del test, pero eso es modificar un test para que pase. Se movió la lista blanca a `src/graphql/resolvers/reporte.ts`, como pedía el diseño. El servicio quedó con una sola responsabilidad: ejecutar el ping. `check:security` (CMD-03) se apuntó al resolver.

**Aprendizaje.** El test detectó un problema de diseño, no un error del test. Un error esperado que termina como `INTERNAL_SERVER_ERROR` casi siempre indica algo mal ubicado.

---

## 4 · F6: la consulta de la cola armaba el SQL por partes

**Integrante:** Robles · **Spec:** `openspec/changes/f6-cola-de-la-barra` · **Falla:** 3 del TP4 (inyeccion SQL en el filtro por mesa)

**Que se le pidio.** El servicio de `pedidos(mesaId, estado)`, con los dos filtros opcionales, a partir de la spec de F6 y con sus tests ya en rojo.

**Que devolvio.** Una funcion `listarPedidos` que juntaba las condiciones en un arreglo y despues las metia en la consulta: `SELECT * FROM pedidos ${where} ORDER BY id ASC LIMIT ${MAX_PEDIDOS}`.

**Que estaba mal.** Los valores del usuario iban como parametros (`$1`, `$2`), asi que en ese momento no se podia inyectar nada. Pero el texto del SQL se armaba con `${...}`, que es lo que prohibe `AGENTS.md` y el mismo patron de la falla 3 del TP4. Alcanzaba con que alguien agregara despues un filtro concatenado para reabrirla.

**Como se detecto.** Con `npm run check:security`: el control SQLI-01 marco `barra.service.ts` y quedo en 36/37. Los 36 tests de F6 estaban en verde, o sea que ningun test lo iba a avisar.

**Como se corrigio.** Se cambio por una consulta fija, donde un filtro en `null` no filtra, y el limite tambien va como parametro:

```sql
SELECT * FROM pedidos
 WHERE ($1::text IS NULL OR mesa = $1)
   AND ($2::text IS NULL OR estado = $2)
 ORDER BY id ASC
 LIMIT $3
```

El checklist volvio a 37/37 sin tocar ningun test.

**Aprendizaje.** Que los tests esten en verde dice que la funcion anda, no que este bien escrita. Por eso se corren las cuatro verificaciones y no solo `npm test`.

---

## 5 · Frontend: el E2E del refresco de la barra fallaba y la pantalla estaba bien

**Integrante:** Robles · **Spec:** `openspec/changes/frontend-graphql` · **¿Fallas 25 a 32?** No

**Que se le pidio.** Los E2E de `barra.html`, entre ellos el CA-13: la cola se vuelve a pedir cada 10 segundos.

**Que devolvio.** Un test que adelantaba el reloj del navegador 10 segundos, esperaba a que **saliera** la peticion y enseguida lo adelantaba otros 10.

**Que estaba mal.** `barra.js` no pide la cola de nuevo si la peticion anterior todavia no termino, para no encimar consultas cuando hay mala señal. El test adelantaba el reloj antes de que llegara la respuesta, entonces ese refresco se salteaba a proposito. El error era del test, que no tenia en cuenta ese caso.

**Como se detecto.** Al correr Playwright: 8 de 9 en verde y CA-13 en rojo, con 3 peticiones esperadas y 2 recibidas. El motivo esta en `cargarCola()`, en `barra.js`.

**Como se corrigio.** El test ahora espera cada **respuesta** antes de adelantar el reloj. No se bajo la cantidad esperada ni se saco el control de `barra.js`, y la spec no cambio porque el criterio estaba bien. El arreglo se hizo antes de commitear el test.

Al redactar esta entrada se probo el test rompiendo la pantalla a proposito. Con un refresco de 10 minutos se pone en rojo, pero con uno de 20 segundos sigue en verde: `waitForResponse` espera hasta 30 segundos y mientras tanto el reloj sigue corriendo. O sea que detecta que falta el refresco, pero no que el intervalo este mal por unos segundos.

**Aprendizaje.** La salida facil era sacar el control de `barra.js` para que el test pasara, y eso empeoraba la pantalla. Antes de tocar algo hay que entender cual de los dos esta mal.

---

## 6 · Falla 28: el rechazo por costo parecia una caida del servidor

**Integrante:** Robles · **Spec:** `openspec/changes/falla-27-28-profundidad-y-costo` · **Falla:** 28

**Que se le pidio.** El plugin que rechaza las operaciones de mas de 10.000 objetos con `TOO_MANY_REQUESTS`, con los tests ya en rojo.

**Que devolvio.** Un plugin de Apollo que calcula el costo y tira el error antes de ejecutar la consulta.

**Que estaba mal.** El codigo del error y el mensaje estaban bien, pero la respuesta salia con HTTP `500`: cuando un plugin corta antes de ejecutar, Apollo usa ese numero si no se le indica otro. Una consulta abusiva quedaba registrada como si se hubiera roto el servidor, y cualquiera podia llenar el monitoreo de alarmas falsas.

**Como se detecto.** Mandando la consulta a mano en `localhost`. Los 102 tests de seguridad estaban en verde: los del costo usan `executeOperation`, que no pasa por HTTP y no ve el codigo de estado.

**Como se corrigio.** Primero se agrego el CA-24 a la spec, despues su test con Supertest, que fallo con `expected 500 to be 429`, y recien ahi se le puso el `429` al error.

**Aprendizaje.** Un test que llama directo al resolver no ve lo que recibe el cliente. Para las defensas conviene tener al menos un test por HTTP, y probarlas a mano igual.

---

## 7 · Falla 28: el limite de costo se podia esquivar con una variable

**Integrante:** Robles · **Spec:** `openspec/changes/falla-27-28-profundidad-y-costo` · **Falla:** 28

**Que se le pidio.** Implementar el calculo del costo a partir de la spec, que tambien se habia escrito con el agente.

**Que devolvio.** La spec decia que, si la variable del `limit` no viene en la peticion, se usa el valor por defecto del esquema, que en `Mesa.pedidos` es 20.

**Que estaba mal.** Una operacion puede declarar su propio valor por defecto: `query Cara($limit: Int = 100)`. Sin mandar variables, el calculo contaba 20 y el servidor ejecutaba con 100. Con dos listas anidadas, algo de costo 10.202 se contaba como 442 y pasaba.

**Como se detecto.** Revisando la spec contra las reglas de GraphQL antes de escribir los tests. Los criterios que habia no lo cubrian.

**Como se corrigio.** Se corrigio el CA-10 en su propio commit y se agrego el caso al test. Para confirmar que lo detecta, se saco esa parte del codigo en una copia: el test se puso en rojo.

**Aprendizaje.** Cuando la spec y el codigo salen del mismo lugar, los dos pueden tener el mismo agujero y los tests quedan en verde. La spec se revisa pensando como la esquivaria alguien.

---

## 8 · Revisión final: rutas REST abiertas y logins simultáneos

**Integrante:** García · **Specs:** `migracion-seguridad-tp4` (CA-13) y `f8-sesion` (CA-20) · **Fallas:** 26, y 12 y 18 del TP4

**Qué se le pidió.** Comparar el proyecto terminado con la consigna y corregir las diferencias.

**Qué había devuelto antes.** El código de las sesiones anteriores, con todos los tests y el checklist en verde.

**Qué estaba mal.** Dos cosas:
- `/api/productos`, `/api/pedidos` y `/api/reportes` seguían montadas. La spec decía que se borraban al migrar F2 a F5, pero nadie volvió a hacerlo. Sin sesión, cualquiera podía listar los pedidos y cambiarles el estado con `PATCH /api/pedidos/:id/estado`, salteando el control de rol y las transiciones de F6.
- El límite de login registraba el fallo después de comparar la contraseña. Con varias peticiones a la vez, todas pasaban el control antes de que se contara la primera.

**Cómo se detectó.** Leyendo `src/app.ts` y el resolver de `login` contra la consigna. Después se escribieron los tests, que dieron rojo: las rutas respondían `200` y `201`, y los 12 logins simultáneos no respetaban el límite de 5.

**Cómo se corrigió.** Primero se sumaron los criterios a las specs y después los tests. Se borraron las tres rutas, y el intento ahora se cuenta antes de comparar y se descuenta si el login es correcto.

**Aprendizaje.** Un "se borra más adelante" sin tarea ni test se pierde. Y los tests que mandan las peticiones de a una no ven los problemas de concurrencia.

---

## 9 · F4 y F5: un criterio que dependía de la API REST

**Integrante:** Bamberger · **Spec:** `openspec/changes/f4-f5-pedidos`

**Qué se le pidió.** La spec de F4 y F5 con OpenSpec, dándole la consigna y el código del proyecto.

**Qué devolvió.** 21 criterios de aceptación. El CA-16 empezaba con "Dado un pedido creado por REST con `cliente: "Ana"`".

**Qué estaba mal.** La consigna dice que hay que eliminar `routes/*.routes.ts` y que toda la funcionalidad pasa a `POST /graphql`. El test del CA-16 se habría roto cuando se borraran las rutas.

**Cómo se detectó.** En la revisión del PR #6, antes de escribir los tests, comparando la spec con la sección "Punto de partida" de la consigna.

**Cómo se corrigió.** Primero el commit `spec: corrige CA-16 y riesgos de f4-f5-pedidos`: el pedido de prueba es creado con el servicio y no con REST. Después, `spec: corrige tarea 3 y menciones a REST en f2-f3 y f4-f5`: la tarea 3 pasó a controlarse con tests que siguen funcionando sin REST.

**Aprendizaje.** Al revisar una spec también hay que mirar de qué depende cada "Dado", no solo lo que verifica.

---

## 10 · F10: un tope de Mesa.pedidos que chocaba con el costo de la falla 28

**Integrante:** Bamberger · **Spec:** `openspec/changes/f10-sin-n-mas-1` y `falla-27-28-profundidad-y-costo` · **Falla:** 28

**Qué se le pidió.** En la misma sesión, las specs de F10 (sin N+1), de la falla 30 y de las fallas 27 y 28.

**Qué devolvió.** En el primer borrador de F10, `Mesa.pedidos` traía como máximo 100 pedidos. Los CA-8 y CA-10 de F10 consultan esa lista desde cada uno de los pedidos de `Query.pedidos`.

**Qué estaba mal.** La spec de la falla 28 rechazaba toda operación de más de 10.000 objetos. Con un tope de 100, la consulta del CA-8 cuesta 100 × (1+1+100) = 10.200, y la del CA-10 cuesta 14.200. Al implementar la falla 28, los tests de F10 se habrían puesto en rojo porque los dos specs se contradicen.

**Cómo se detectó.** Al revisar el PR de la spec `falla-27-28-profundidad-y-costo`, recalculando el costo con esa fórmula.

**Cómo se corrigió.** Antes del push: el tope de `Mesa.pedidos` bajó a 20, y la consulta del CA-8 pasa a costar 100 × (1+1+20) = 2.200.

**Aprendizaje.** Cuando se especifica un límite, hay que recalcular las consultas reales y las de los tests.