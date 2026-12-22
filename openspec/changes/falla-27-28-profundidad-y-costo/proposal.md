# Fallas 27 y 28 · Profundidad y costo

Responsable: Bamberger

## Por qué

- **27 · Consultas profundas.** Con F10, `Pedido.mesa` y `Mesa.pedidos` forman un ciclo:
  `pedido { mesa { pedidos { mesa { pedidos … } } } }` se puede anidar sin fin. Cada nivel
  es otra consulta SQL y otra lista de pedidos que armar.
- **28 · Consultas costosas.** Sin anidar mucho, una sola consulta puede multiplicar
  listas (`pedidos { mesa { pedidos { items { producto { nombre } } } } }`) o repetir la
  misma lista cara con alias (la falla 26 permite hasta 10). Hoy los únicos topes son
  fijos y están repartidos: 100 en `Query.pedidos`, 20 en `Mesa.pedidos` (F10) y ninguno
  en `resenas` ni en `productos`.

## Qué cambia

- **Profundidad:** una regla de validación, `limiteDeProfundidad(6)`, rechaza con
  `GRAPHQL_VALIDATION_FAILED` cualquier operación de más de 6 niveles, antes de ejecutar
  nada.
- **Costo:** un plugin de Apollo calcula, antes de ejecutar, el costo de la operación que
  se va a correr (con sus variables). Si supera 10.000 responde `TOO_MANY_REQUESTS` y no
  se ejecuta ningún resolver.
- **Paginación:** `limit` y `offset` en `Query.pedidos`, `Query.resenas` y
  `Mesa.pedidos`. `limit` va de 1 a 100 y `offset` de 0 a 10.000; fuera de rango es
  `BAD_USER_INPUT`.
- **Tope fijo** de 100 en `productos`, en el servicio del catálogo.

## Cómo se observa la falla en localhost

Con F10 y la falla 30 integradas, y antes de aplicar esta corrección. Todo a mano, una
petición por vez, desde la consola de las DevTools.

**Preparación.** Levantar la app (`docker compose up -d --build`, o `npm run dev`), armar
desde el menú tres o cuatro pedidos para la mesa 4 y entrar a
`http://localhost:8080/barra.html` como `barista`, para que el navegador tenga la cookie
de sesión. Desde la falla 30 un anónimo no pasa de `mesa { pedidos }`, así que la falla se
ve con una cuenta del personal.

En esa pestaña, cada consulta se manda así, una vez:

```js
const consultar = (query) =>
  fetch('/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  }).then((r) => r.json()).then(console.log);
```

**Falla 27.**

1. `consultar('query Profunda { pedidos { mesa { pedidos { mesa { pedidos { mesa { pedidos { mesa { pedidos { id } } } } } } } } } }')`
2. **Sin la corrección:** responde con datos. Agregando más niveles `mesa { pedidos … }`
   sigue respondiendo, y en la pestaña Network el tiempo y el tamaño de la respuesta crecen
   con cada nivel.
3. **Con la corrección:** `GRAPHQL_VALIDATION_FAILED` con el mensaje "La consulta es
   demasiado profunda (máximo 6 niveles)." y sin datos. Con 6 niveles
   (`pedido(id: "N") { mesa { pedidos { mesa { pedidos { mesa { numero } } } } } }`)
   responde normalmente.

**Falla 28.**

1. `consultar('query Cara { a: pedidos { mesa { pedidos { items { producto { nombre } } } } } b: pedidos { mesa { pedidos { items { producto { nombre } } } } } }')`
   (5 niveles: la profundidad no la frena).
2. **Sin la corrección:** se ejecuta entera. Cada pedido repite los pedidos de su mesa con
   todos sus ítems, así que la respuesta crece con el cuadrado de los pedidos de cada mesa;
   en Network se compara el tamaño con el de `pedidos { id }`. También se ve que
   `pedidos(limit: 5)` responde `GRAPHQL_VALIDATION_FAILED`: el argumento no existe y no
   hay forma de pedir menos.
3. **Con la corrección:** `TOO_MANY_REQUESTS` con el mensaje "La consulta es demasiado
   costosa (máximo 10000)." y sin datos. `pedidos(limit: 5) { id }` trae 5 pedidos y
   `pedidos(limit: 1000) { id }` responde `BAD_USER_INPUT`.

Lo que se vio (fecha, respuesta o captura) se anota en `SEGURIDAD-GRAPHQL.md`.

## Qué test de `npm run test:seguridad` la cubre

- `tests/seguridad/profundidad.test.ts`: CA-1 a CA-5 y CA-7 (falla 27).
- `tests/seguridad/costo.test.ts`: CA-9 a CA-12 y CA-22 (falla 28).

Además, en `npm test`: `tests/unit/limite-profundidad.test.ts`, `tests/unit/costo.test.ts`,
`tests/unit/paginacion.test.ts` y `tests/resolvers/paginacion.test.ts`.

## Decisiones a revisar

- **Regla propia en vez de `graphql-depth-limit`.** La versión fijada (1.1.0) cuenta los
  niveles igual que esta spec, pero leyendo su código aparecen cuatro problemas:
  1. El mensaje está en inglés y repite el nombre de la operación
     (`'Profunda' exceeds maximum operation depth of 6`), contra la regla de mensajes en
     castellano que no repiten la entrada.
  2. Corre su recorrido entero al crearse la regla, antes que las reglas de `graphql`. Con
     un ciclo de fragmentos (`fragment A on Query { ...B } fragment B on Query { ...A }`)
     se llama a sí misma sin fin hasta agotar la pila.
  3. Con un fragmento que no existe (`...NoExiste`) lanza un `TypeError`.
  4. No recuerda la profundidad de cada fragmento: un fragmento que usa dos veces al
     siguiente, encadenado 30 veces, se recorre 2³⁰ veces.

  Los puntos 2 y 3 terminan en un error no previsto (`INTERNAL_SERVER_ERROR`) en vez de
  `GRAPHQL_VALIDATION_FAILED` (CA-4 y CA-5), y el 4 lo cubre el CA-6. La regla propia mide lo mismo,
  en unas 40 líneas, con el mismo estilo que `limiteDeAlias`. Se propone sacar
  `graphql-depth-limit`, `@types/graphql-depth-limit` y su `overrides` de `package.json`
  en el commit `feat`, **si el grupo está de acuerdo**.
- **Costo en un plugin y no en una regla de validación**, por dos motivos: Apollo
  convierte cualquier error de validación en `GRAPHQL_VALIDATION_FAILED` y la consigna pide
  `TOO_MANY_REQUESTS` para el costo; y la validación no ve las variables, que es por donde
  llega `limit`.
- **Cambio de firma en queries de Robles:** `Query.pedidos` y `Query.resenas` suman
  `limit` y `offset`, opcionales. Los valores por defecto son para no cambiar nada que hoy
  funcione:
  - `Query.pedidos`: 100, el tope fijo que ya tiene. La barra, el panel y los tests de F6
    siguen igual.
  - `Query.resenas`: 20. Hoy no tiene tope; el sitio pasa a mostrar las 20 más nuevas.
  - `Mesa.pedidos`: 20, el mismo tope de F10.
- **Máximo de costo: 10.000.** La pantalla más cara, `ColaDeLaBarra`, cuesta 8.400 (ver
  `design.md`). El ataque de dos niveles de `mesa { pedidos(limit: 100) }` cuesta 10.202.
- **Un `limit` fuera de rango cuenta como 100** en el costo, y después el resolver lo
  rechaza con `BAD_USER_INPUT`. Así quien pide `limit: 1000` recibe el error que explica
  qué hizo mal, y no uno de costo.
- **`usuarios` y `reportePorOrigen` (García) no cambian de firma.** El costo los estima en
  100 y 20 filas, pero sus servicios no aplican ese tope. Son solo para ADMIN; si García
  quiere, suma un `LIMIT` en su servicio.
- **Introspección:** los campos `__schema`, `__type` y `__typename` no suman niveles ni
  costo. La introspección solo está abierta fuera de producción (falla 25) y la usan las
  herramientas de desarrollo.

## Fuera de alcance

- Alias (falla 26), batching (falla 29) y tamaño del body (falla 32): ya corregidas.
- El control de rol de `Mesa.pedidos`: falla 30.

## Depende de

- `f10-sin-n-mas-1` y `falla-30-autorizacion-por-campo` (`Mesa.pedidos` y su loader).
- PR #8 (F2 y F3), para el tope de `productos` en `catalogo.listar`.

## Impacto

- `src/graphql/schema.graphql`: `limit` y `offset` en tres campos. **Avisar a Robles**
  antes del PR del código: cambian `Query.pedidos` y `Query.resenas`.
- `src/graphql/seguridad.ts`: `limiteDeProfundidad`, `calcularCosto`, `limiteDeCosto` y
  los tamaños de las listas.
- `src/graphql/servidor.ts`: suma la regla y el plugin.
- `src/graphql/validacion.ts`: `esquemaPagina`.
- `src/graphql/resolvers/barra.ts` y `src/services/barra.service.ts` (Robles):
  `listarPedidos` recibe `limit` y `offset`.
- `src/graphql/resolvers/resena.ts` y `src/services/comentarios.service.ts` (Robles):
  `listar` recibe `limit` y `offset`.
- `src/graphql/resolvers/mesa.ts`, `src/graphql/loaders.ts` y `pedidosDeMesas` (propios).
- `src/services/catalogo.service.ts` (propio): tope de 100.
- `package.json`: sacar `graphql-depth-limit`, si el grupo está de acuerdo.
- `SEGURIDAD-GRAPHQL.md`: fallas 27 y 28.
- El front no cambia: ninguna pantalla manda `limit`.
