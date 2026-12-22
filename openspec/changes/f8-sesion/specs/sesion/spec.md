# Sesion

## SDL

```graphql
type Usuario {
  id: ID!
  usuario: String!
  rol: Rol!
}

type Query {
  yo: Usuario
}

type Mutation {
  login(usuario: String!, contrasena: String!): Usuario!
  logout: Boolean!
}
```

## ADDED Requirements

### Requirement: Iniciar sesion

#### Scenario: CA-1 login correcto
- **Dado** un usuario BARISTA con contrasena conocida
- **Cuando** llama a `login` con su usuario y contrasena
- **Entonces** recibe `{ id, usuario, rol: BARISTA }` y se inicia la sesion con ese usuario

#### Scenario: CA-2 contrasena incorrecta
- **Dado** un usuario existente
- **Cuando** llama a `login` con una contrasena equivocada
- **Entonces** recibe `UNAUTHENTICATED` con el mensaje `Usuario o contrasena incorrectos.` y no se inicia ninguna sesion

#### Scenario: CA-3 mismo mensaje para usuario inexistente (falla 17)
- **Dado** un usuario que no existe
- **Cuando** llama a `login`
- **Entonces** recibe `UNAUTHENTICATED` con exactamente el mismo mensaje que en CA-2

#### Scenario: CA-4 sin bypass por inyeccion SQL (falla 1)
- **Dado** cualquier estado de la base
- **Cuando** se llama a `login` con usuario `' OR 1=1 --` o `admin'--`
- **Entonces** recibe `UNAUTHENTICATED` y no se inicia ninguna sesion

#### Scenario: CA-5 datos vacios
- **Dado** cualquier visitante
- **Cuando** llama a `login` con usuario o contrasena vacios
- **Entonces** recibe `BAD_USER_INPUT` y el intento no se cuenta

#### Scenario: CA-6 datos demasiado largos
- **Dado** cualquier visitante
- **Cuando** llama a `login` con un usuario de mas de 50 caracteres o una contrasena de mas de 72
- **Entonces** recibe `UNAUTHENTICATED` con el mensaje generico, sin llegar a la base, y el intento se cuenta como fallido

#### Scenario: CA-7 el mensaje no repite la entrada (fallas 5-7)
- **Dado** cualquier visitante
- **Cuando** llama a `login` con usuario `<script>alert(1)</script>`
- **Entonces** el mensaje de error no contiene `<script>`

### Requirement: Limite de intentos por intento de login (fallas 12 y 26)

El limite se cuenta en el resolver, una vez por cada `login` ejecutado, no por
peticion HTTP. Ventana de 15 minutos: 5 intentos fallidos por IP + usuario y 30
por IP. Los logins correctos no cuentan.

#### Scenario: CA-8 bloqueo por cuenta
- **Dado** 5 intentos fallidos para el mismo usuario desde la misma IP
- **Cuando** se intenta el sexto, aunque la contrasena sea correcta
- **Entonces** recibe `TOO_MANY_REQUESTS` y no se inicia ninguna sesion

#### Scenario: CA-9 bloqueo por IP
- **Dado** 30 intentos fallidos desde la misma IP con usuarios distintos
- **Cuando** se intenta otro login desde esa IP
- **Entonces** recibe `TOO_MANY_REQUESTS`

#### Scenario: CA-10 alias en una sola operacion
Como `login` devuelve `Usuario!`, las mutaciones raiz se ejecutan en serie y la
ejecucion se corta en el primer `login` que falla: el resto de los alias no
llega a correr. Cada `login` que si se ejecuta cuenta como un intento.

- **Dado** una operacion con 10 `login` con alias, mismo usuario y contrasenas equivocadas
- **Cuando** se envia 5 veces desde la misma IP
- **Entonces** cada envio cuenta un solo intento fallido (`UNAUTHENTICATED` en el primer alias y ningun otro alias ejecutado), y el sexto envio da `TOO_MANY_REQUESTS`

#### Scenario: CA-11 la ventana vence
- **Dado** un usuario bloqueado
- **Cuando** pasan 15 minutos
- **Entonces** puede volver a iniciar sesion

#### Scenario: CA-12 otra IP no queda bloqueada
- **Dado** un usuario bloqueado desde una IP
- **Cuando** inicia sesion desde otra IP con la contrasena correcta
- **Entonces** el login funciona

#### Scenario: CA-20 peticiones simultaneas
El intento se cuenta antes de comparar la contrasena (bcrypt es asincronico) y
se descuenta si el login es correcto. Si se contara despues, muchas peticiones a
la vez pasarian el control antes de que se registre el primer fallo.

- **Dado** una cuenta sin fallos
- **Cuando** llegan 12 `login` a la vez, en peticiones distintas, con contrasenas equivocadas
- **Entonces** 5 reciben `UNAUTHENTICATED` y los otros 7 `TOO_MANY_REQUESTS`

#### Scenario: CA-21 los logins correctos no cuentan
- **Dado** una cuenta sin fallos
- **Cuando** inicia sesion bien 6 veces seguidas desde la misma IP
- **Entonces** las 6 funcionan

### Requirement: Cerrar sesion y consultar el usuario actual

#### Scenario: CA-13 yo sin sesion
- **Dado** un visitante sin sesion
- **Cuando** consulta `yo`
- **Entonces** recibe `null`, sin error

#### Scenario: CA-14 yo con sesion
- **Dado** un usuario ADMIN logueado
- **Cuando** consulta `yo { id usuario rol }`
- **Entonces** recibe sus datos con `rol: ADMIN`

#### Scenario: CA-15 logout
- **Dado** un usuario logueado
- **Cuando** llama a `logout`
- **Entonces** recibe `true`, la sesion se cierra y `yo` devuelve `null`

#### Scenario: CA-16 logout sin sesion
- **Dado** un visitante sin sesion
- **Cuando** llama a `logout`
- **Entonces** recibe `true`, sin error

### Requirement: Cookie de sesion de punta a punta (HTTP)

#### Scenario: CA-17 la cookie es la del TP4
- **Dado** un login correcto por `POST /graphql`
- **Cuando** llega la respuesta
- **Entonces** trae la cookie `sid` con `HttpOnly` y `SameSite`, y con esa cookie `yo` devuelve el usuario

#### Scenario: CA-18 el logout invalida la sesion en el servidor
- **Dado** una sesion iniciada por `POST /graphql`
- **Cuando** se llama a `logout` y despues se reenvia la cookie vieja
- **Entonces** `yo` devuelve `null`

#### Scenario: CA-19 el id de sesion cambia en cada login
- **Dado** un agente que ya tiene una cookie `sid`
- **Cuando** vuelve a iniciar sesion
- **Entonces** recibe un `sid` distinto y el anterior deja de valer

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Usuario o contrasena vacios | `BAD_USER_INPUT` |
| Usuario inexistente, contrasena incorrecta, datos demasiado largos | `UNAUTHENTICATED` |
| Limite de intentos superado | `TOO_MANY_REQUESTS` |
