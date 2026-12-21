# Uso de IA · Bitácora

Cada entrada cuenta qué se le pidió al agente, qué devolvió, qué estaba mal o era inseguro, cómo se detectó (con qué test o en qué revisión) y cómo se corrigió. El agente usado fue Claude Code, con las reglas de `AGENTS.md`.

| # | Integrante | Tema | ¿Fallas 25 a 32? |
| --- | --- | --- | --- |
| 1 | García | F8: el límite de login con alias | Sí (26) |
| 2 | García | F1: tests de seguridad que nacían en verde | Sí (29 y 32) |
| 3 | García | F9: la lista blanca de `probarConexion` | No (falla 20 del TP4) |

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

<!-- Entradas de Bamberger y Robles: al menos 2 por persona. -->
