# Frontend GraphQL

## ADDED Requirements

### Requirement: Un unico cliente GraphQL

`public/js/graphql.js` expone `OrigenGraphQL.consultar(operacion, variables)`,
que devuelve una promesa con `data` o la rechaza con un `ErrorGraphQL`
(`message` apto para mostrar y `codigo` con el `extensions.code`).

#### Scenario: CA-1 la consulta viaja por POST como JSON
- **Dado** la operacion `query Menu { productos { id } }` y variables `{}`
- **Cuando** se llama a `consultar`
- **Entonces** se hace un unico `fetch` a `POST /graphql` con `Content-Type: application/json`,
  `credentials: 'same-origin'` y el cuerpo `{ query, variables, operationName: "Menu" }`

#### Scenario: CA-2 errores con HTTP 200
- **Dado** una respuesta HTTP 200 con `errors: [{ message: "La cantidad debe estar entre 1 y 20", extensions: { code: "BAD_USER_INPUT" } }]`
- **Cuando** se llama a `consultar`
- **Entonces** la promesa se rechaza con ese `message` y `codigo` `BAD_USER_INPUT`

#### Scenario: CA-3 error de red
- **Dado** que `fetch` falla
- **Cuando** se llama a `consultar`
- **Entonces** la promesa se rechaza con `"No pudimos conectar con el servidor."` y `codigo` `RED`

#### Scenario: CA-4 respuesta que no es JSON
- **Dado** una respuesta 500 con HTML
- **Cuando** se llama a `consultar`
- **Entonces** la promesa se rechaza con un mensaje generico y `codigo` `INTERNAL_SERVER_ERROR`

#### Scenario: CA-5 operaciones sin nombre
- **Dado** la operacion anonima `{ productos { id } }`
- **Cuando** se llama a `consultar`
- **Entonces** la promesa se rechaza sin hacer `fetch`

#### Scenario: CA-6 solo graphql.js hace fetch
- **Dado** los archivos de `public/js/`
- **Cuando** se los revisa
- **Entonces** solo `graphql.js` usa `fetch` o `XMLHttpRequest`, y ningun otro arma
  consultas con template strings (`${...}` dentro de una operacion)

### Requirement: Sitio publico con GraphQL

#### Scenario: CA-7 el menu pide solo lo que muestra
- **Dado** la operacion del menu
- **Cuando** se la lee
- **Entonces** pide `id`, `nombre`, `tipo`, `variedad`, `tamanio` y `precio`, y no pide `gramosCafe`

#### Scenario: CA-8 un pedido rechazado no vacia el carrito
- **Dado** un carrito con productos
- **Cuando** la API rechaza el pedido
- **Entonces** el mensaje del error se muestra con `textContent` y el carrito sigue igual

#### Scenario: CA-9 un cliente arma y envia un pedido
- **Dado** el sitio recien sembrado
- **Cuando** un cliente agrega productos, indica la mesa y envia el pedido
- **Entonces** ve el numero de pedido y el total calculado por el servidor, y el carrito queda vacio

#### Scenario: CA-10 las resenas se muestran como texto
- **Dado** una resena con el texto `<img src=x onerror=alert(1)>`
- **Cuando** se carga el sitio
- **Entonces** el texto se ve literal y no se crea ningun elemento `img`

### Requirement: Pantalla de la cola de la barra

#### Scenario: CA-11 una sola consulta trae la cola
- **Dado** pedidos PENDIENTE y EN_PREPARACION
- **Cuando** una barista abre `barra.html`
- **Entonces** una sola peticion a `/graphql` trae los dos estados (con alias), cada pedido con sus items y su mesa

#### Scenario: CA-12 la barista avanza un pedido hasta LISTO
- **Dado** un pedido PENDIENTE en la cola
- **Cuando** la barista toca "Empezar" y despues "Listo"
- **Entonces** el pedido pasa a EN_PREPARACION y despues sale de la cola

#### Scenario: CA-13 refresco automatico
- **Dado** la pantalla abierta
- **Cuando** pasan 10 segundos
- **Entonces** la cola se vuelve a pedir sin recargar la pagina

#### Scenario: CA-14 sin sesion de personal
- **Dado** un visitante sin sesion o un cliente
- **Cuando** abre `barra.html`
- **Entonces** ve el formulario de login y ningun pedido
