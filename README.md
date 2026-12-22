# ☕ Cafetería Origen — proyecto didáctico de Ciberseguridad

> Sitio web + API de una cafetería de especialidad, para **Programación IV**.
>
> La historia es la de **Valentina**, que abrió una cafetería de especialidad y
> necesita ordenar los pedidos que hoy anota en un cuaderno.

Es la version del **TP final**: parte del TP4, con las 24 fallas ya corregidas, y
migra la API de REST a **GraphQL** sin perder esas correcciones. Suma las defensas
contra las fallas propias de GraphQL (25 a 32).

- **Specs:** el grupo usa **OpenSpec**. Hay una carpeta por funcionalidad en [`openspec/changes/`](openspec/changes).
- **Seguridad en GraphQL:** [`SEGURIDAD-GRAPHQL.md`](SEGURIDAD-GRAPHQL.md).
- **REST vs. GraphQL:** [`REST-VS-GRAPHQL.md`](REST-VS-GRAPHQL.md).
- **Uso de agentes:** las reglas estan en [`AGENTS.md`](AGENTS.md) y la bitacora en [`USO-DE-IA.md`](USO-DE-IA.md).
- **Sesiones exportadas:** [`docs/sesiones/`](docs/sesiones): especificacion, implementacion con TDD y seguridad.
- **Correcciones del TP4:** [`INFORME.md`](INFORME.md).

---

## 1. Levantar el proyecto

Requisitos: **Docker Desktop** (o Docker Engine + Compose v2).

```bash
cd tp4-cafeteria-origen
docker compose up -d --build
```

| Qué | Dónde |
|---|---|
| Sitio web | http://localhost:8080 |
| Panel de administración | http://localhost:8080/admin.html |
| Cola de la barra | http://localhost:8080/barra.html |
| API GraphQL | `POST` http://localhost:8080/graphql |
| Healthcheck | http://localhost:8080/api/salud |

> **Si el puerto 8080 está ocupado** (es muy común en máquinas con varios
> proyectos): `export APP_PORT=8090` (Linux/macOS) o `$env:APP_PORT=8090`
> (PowerShell) antes de `docker compose up -d`.

Otros comandos:

```bash
docker compose ps              # estado de los contenedores
docker compose logs -f app     # logs de la aplicación
docker compose restart app     # reiniciar tras editar código
docker compose down            # bajar los contenedores
docker compose down -v         # bajar TODO y borrar la base (volumen)
```

### Editar código

El código está **montado desde el host** (`./src`, `./tests`, `./scripts`), así que
se edita con el IDE y el contenedor toma los cambios al reiniciar:

```bash
docker compose restart app
```

### Correr los tests

Los tests no necesitan Docker: usan una base en memoria (PGlite). Se corren desde la carpeta del repo, con Node 22 o mas nuevo:

```bash
npm ci
npm test
```

| Comando | Que corre |
|---|---|
| `npm test` | Unitarios, resolvers e integracion |
| `npm run test:unit` | Solo unitarios: validaciones, transiciones, roles, `formatError` |
| `npm run test:resolvers` | Solo resolvers, con cada rol |
| `npm run test:integracion` | Solo integracion HTTP: cookie, CSRF, consultas SQL |
| `npm run test:seguridad` | La bateria del TP4 migrada y las fallas nuevas de GraphQL |
| `npm run test:todo` | Todo lo anterior junto |
| `npm run test:e2e` | Playwright (ver seccion 8) |
| `npm run typecheck` | Regenera los tipos y corre `tsc` |

### Correr la checklist de seguridad

```bash
npm run check:security
```

Es un analisis estatico: mira el codigo, no ejecuta ataques. Devuelve **1** mientras quede algun control critico sin cubrir.

---

## 2. Usuarios de prueba

| Usuario | Contraseña | Rol | Qué sirve para |
|---|---|---|---|
| `admin` | `Admin_Origen_24!` | admin | Cuenta de administracion |
| `valentina` | `Vale_Origen_24!` | admin | La duena del negocio |
| `barista` | `Barista_Cafe_24!` | barista | Usuario legitimo no administrador |
| `mozo` | `Mozo_Sala_24!` | mozo | Personal de sala |
| `cliente` | `Cliente_Web_24!` | cliente | Para probar que no puede entrar al panel |

Las contrasenas ahora se guardan hasheadas con bcrypt. Si tenian la base de
la version anterior, al arrancar la app se migran solas. Igual conviene
recrear todo con `docker compose down -v && docker compose up -d --build`
(la base vieja se creo con `trust` y sin eso no se aplica la contrasena).

---

## 3. Estructura

```
├── docker-compose.yml          # app + base de datos, red propia (10.89.0.0/24)
├── Dockerfile
├── codegen.ts                  # genera los tipos desde el esquema
├── docs/sesiones/              # sesiones exportadas del agente
├── docker/initdb/              # esquema SQL + usuario de minimos privilegios
├── openspec/changes/           # una spec por funcionalidad
├── src/
│   ├── server.ts               # arranque
│   ├── app.ts                  # Express, middlewares, /graphql
│   ├── config.ts               # configuracion por variables de entorno
│   ├── db.ts                   # PostgreSQL, o PGlite en los tests
│   ├── catalogo.ts             # catalogo y calculo de precios
│   ├── mesas.ts                # mesas del local
│   ├── graphql/
│   │   ├── schema.graphql      # el contrato
│   │   ├── resolvers/          # un archivo por tipo
│   │   ├── contexto.ts         # usuario de la sesion y loaders
│   │   ├── loaders.ts          # DataLoader
│   │   └── seguridad.ts        # alias, profundidad, costo y formatError
│   ├── middleware/             # sesion, auth, CSRF, errores
│   ├── services/               # logica de negocio y SQL
│   ├── routes/                 # unica ruta REST del panel: subir imagenes
│   └── public/                 # sitio, panel y pantalla de la barra
├── tests/
│   ├── unit/ resolvers/ integracion/ seguridad/
│   └── e2e/                    # Playwright
├── scripts/check-security.ts   # checklist de seguridad
├── SEGURIDAD-GRAPHQL.md        # fallas 25 a 32
├── REST-VS-GRAPHQL.md          # que se gano y que se perdio
└── USO-DE-IA.md                # bitacora
```

---

## 4. API

La API es GraphQL y tiene un unico endpoint: `POST /graphql`, con `Content-Type: application/json`.
El contrato esta en [`src/graphql/schema.graphql`](src/graphql/schema.graphql), y de ahi salen los tipos con `npm run codegen`.

### Esquema

```graphql
enum TipoProducto {
  EXPRESO
  FILTRADO
  PASTELERIA
}

enum EstadoPedido {
  PENDIENTE
  EN_PREPARACION
  LISTO
  ENTREGADO
  CANCELADO
}

enum Rol {
  ADMIN
  BARISTA
  MOZO
  CLIENTE
}

type Variedad {
  nombre: String!
  descripcion: String!
}

type Producto {
  id: ID!
  tipo: TipoProducto!
  nombre: String!
  tamanio: String
  gramosCafe: Int
  variedad: Variedad
  "Resultado de calcularPrecio(), en pesos."
  precio: Int!
}

type ItemPedido {
  producto: Producto!
  cantidad: Int!
  subtotal: Int!
}

type Mesa {
  id: ID!
  numero: Int!
  "Solo personal (BARISTA, MOZO, ADMIN). Del más nuevo al más viejo. limit de 1 a 100."
  pedidos(estado: EstadoPedido, limit: Int = 20, offset: Int = 0): [Pedido!]!
}

type Pedido {
  id: ID!
  "null = para retirar en la barra."
  mesa: Mesa
  estado: EstadoPedido!
  items: [ItemPedido!]!
  total: Int!
  "ISO 8601."
  creadoEn: String!
}

type Resena {
  id: ID!
  autor: String!
  texto: String!
  puntaje: Int!
  creadaEn: String!
}

type Usuario {
  id: ID!
  usuario: String!
  rol: Rol!
}

type ReporteOrigen {
  origen: String!
  unidades: Int!
  facturado: Int!
}

input FiltroProductos {
  tipo: TipoProducto
  origen: String
  texto: String
  precioMax: Int
}

input ItemPedidoInput {
  productoId: ID!
  cantidad: Int!
}

input NuevoPedidoInput {
  mesaId: Int
  items: [ItemPedidoInput!]!
}

type Query {
  productos(filtro: FiltroProductos): [Producto!]!
  producto(id: ID!): Producto
  "Público: conocer el id alcanza."
  pedido(id: ID!): Pedido
  "BARISTA, MOZO, ADMIN. Del más viejo al más nuevo. limit de 1 a 100."
  pedidos(mesaId: Int, estado: EstadoPedido, limit: Int = 100, offset: Int = 0): [Pedido!]!
  "De la más nueva a la más vieja. limit de 1 a 100."
  resenas(limit: Int = 20, offset: Int = 0): [Resena!]!
  "ADMIN."
  reportePorOrigen(desde: String, hasta: String): [ReporteOrigen!]!
  "ADMIN."
  usuarios: [Usuario!]!
  yo: Usuario
}

type Mutation {
  login(usuario: String!, contrasena: String!): Usuario!
  logout: Boolean!
  crearPedido(input: NuevoPedidoInput!): Pedido!
  "BARISTA, ADMIN."
  cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido!
  "Usuario logueado."
  crearResena(texto: String!, puntaje: Int!): Resena!
  "ADMIN. Nadie puede cambiarse su propio rol."
  cambiarRol(usuarioId: ID!, rol: Rol!): Usuario!
  "ADMIN. El host se valida contra una lista blanca."
  probarConexion(host: String!): Boolean!
}
```

### Donde esta el ejemplo de cada operacion

| Operacion | Quien puede | Ejemplo |
|---|---|---|
| `productos`, `producto` | Todos | [Catalogo](#catalogo) |
| `crearPedido`, `pedido` | Todos | [Pedidos](#pedidos) |
| `pedidos` | BARISTA, MOZO, ADMIN | Seccion 8 |
| `cambiarEstadoPedido` | BARISTA, ADMIN | Seccion 8 |
| `resenas` | Todos | Seccion 8 |
| `crearResena` | Con sesion | Seccion 8 |
| `login`, `logout`, `yo` | Todos | Seccion 9 |
| `usuarios`, `cambiarRol`, `reportePorOrigen`, `probarConexion` | ADMIN | Seccion 9 |

### Catalogo

```graphql
query Menu($filtro: FiltroProductos) {
  productos(filtro: $filtro) { id nombre tamanio precio variedad { nombre } }
}

query Producto($id: ID!) {
  producto(id: $id) { id tipo nombre tamanio gramosCafe precio variedad { nombre descripcion } }
}
```

- Variables de `Menu`: `{ "filtro": { "tipo": "EXPRESO", "origen": "Colombia", "precioMax": 8000 } }`. Todos los filtros son opcionales y tambien se puede buscar por `texto`.
- Variables de `Producto`: `{ "id": "5" }`. Si no existe, devuelve `null`.
- Un filtro o un id mal formado devuelve `BAD_USER_INPUT`.

### Pedidos

```graphql
mutation CrearPedido($input: NuevoPedidoInput!) {
  crearPedido(input: $input) { id estado total mesa { numero } }
}

query Pedido($id: ID!) {
  pedido(id: $id) {
    id estado total creadoEn
    mesa { numero }
    items { cantidad subtotal producto { nombre } }
  }
}
```

- Variables de `CrearPedido`: `{ "input": { "mesaId": 4, "items": [ { "productoId": "5", "cantidad": 2 }, { "productoId": "19", "cantidad": 1 } ] } }`. El total es `17220`.
- Sin `mesaId`, el pedido es para retirar en la barra y `mesa` viene en `null`.
- De 1 a 20 items, con cantidad entera de 1 a 20. Si no, o si la mesa o el producto no existen, devuelve `BAD_USER_INPUT`.
- Variables de `Pedido`: `{ "id": "1" }`. No hace falta sesion: con saber el id alcanza. Si el pedido no existe, devuelve `NOT_FOUND`.

### Errores

Los errores vienen en `errors[]`, con un mensaje para mostrar y un codigo en `extensions.code`:

| Codigo | Cuando |
|---|---|
| `BAD_USER_INPUT` | La entrada es invalida |
| `NOT_FOUND` | El pedido o el usuario buscado por id no existe (`producto(id)` devuelve `null`) |
| `UNAUTHENTICATED` | Hace falta sesion, o el login es incorrecto |
| `FORBIDDEN` | Hay sesion, pero el rol no alcanza |
| `TOO_MANY_REQUESTS` | Demasiados intentos de login, o una consulta demasiado costosa |
| `INTERNAL_SERVER_ERROR` | Error no previsto, con mensaje generico |

### Reglas de negocio

`total de un pedido = Σ (calcularPrecio(producto) × cantidad)`
`calcularPrecio = gramos × precioPorGramo + precioBase`

Precio por gramo: Brasil 140 · Colombia 180 · Etiopía 240.
Precio base: espresso 2500 · filtrado 3200 · muffin 2500 · torta 4200.

El catálogo son **20 productos**: 9 espressos + 9 filtrados + 2 de pastelería.

---

## 5. Las fallas del TP4 (ya corregidas)

Están alineadas con las planillas de seguridad del apunte y con OWASP Top 10.
La tabla es un resumen; el **inventario detallado con archivo y línea** está en
[`VULNERABILIDADES.md`](VULNERABILIDADES.md).

| # | Falla | Dónde | Control del checklist |
|---|---|---|---|
| 1 | **Inyección SQL** en el login | `services/usuarios.service.ts` | SQLI-01/02 |
| 2 | **Inyección SQL** en los filtros del catálogo | `services/catalogo.service.ts` | SQLI-01/02 |
| 3 | **Inyección SQL** en el filtro por mesa | `services/pedidos.service.ts` | SQLI-01/02 |
| 4 | **Inyección SQL** en el reporte por origen | `services/reportes.service.ts` | SQLI-01/02 |
| 5 | **XSS reflejado** en el buscador y en los mensajes de error | `public/js/app.js`, `graphql/seguridad.ts` | XSS-01/02 |
| 6 | **XSS almacenado** en las reseñas | `public/js/app.js` | XSS-01/02 |
| 7 | **XSS de DOM** en el panel | `public/js/admin.js` | XSS-01 |
| 8 | **CSRF** en todos los formularios que cambian estado | `graphql/servidor.ts`, `middleware/csrf.ts` | CSRF-01/02 |
| 9 | **Validación débil**: cantidades negativas, sin límites | `services/pedidos.service.ts` | VAL-01/02/03 |
| 10 | **Subida de archivos sin restricciones** (ni extensión, ni MIME, ni tamaño) | `routes/admin.routes.ts` | VAL-04/05 |
| 11 | **Contraseñas en texto plano** | `services/usuarios.service.ts`, `inicializar.ts` | AUTH-01/02/03 |
| 12 | **Sin protección contra fuerza bruta** | `services/limite-login.service.ts` | AUTH-04 |
| 13 | **Cookie de sesión sin HttpOnly/Secure/SameSite** | `middleware/sesion.ts` | AUTH-05/06 |
| 14 | **ID de sesión predecible** (contador) | `middleware/sesion.ts` | AUTH-07/08 |
| 15 | **Sesiones que nunca expiran** | `middleware/sesion.ts` | AUTH-09/10 |
| 16 | **Logout que no invalida la sesión en el servidor** | `graphql/contexto.ts` | AUTH-11 |
| 17 | **Enumeración de usuarios** en el login | `graphql/resolvers/usuario.ts` | AUTH-12 |
| 18 | **Autorización ausente**: cualquier usuario entra al panel | `graphql/autorizacion.ts` y cada resolver | AUTH-14 |
| 19 | **Escalada de privilegios**: cualquiera se cambia el rol a admin | `graphql/resolvers/usuario.ts` | AUTH-15 |
| 20 | **Inyección de comandos** en "probar conexión" | `graphql/resolvers/reporte.ts`, `services/conexion.service.ts` | CMD-01/02/03 |
| 21 | **Exposición de secretos** por `/api/_diagnostico` | eliminado | CFG-03/04 |
| 22 | **Stack traces al cliente** | `middleware/errores.ts` | VAL-06 |
| 23 | **Sin cabeceras de seguridad** (helmet, CSP) | `app.ts` | XSS-03 / CFG-01 |
| 24 | **Base de datos sin contraseña y con el superusuario** | `docker-compose.yml` | SQLI-03/05 |

Los detalle de cada falla, cómo observarlas **sin automatizar** y cómo
corregirlas están en:

- **[`VULNERABILIDADES.md`](VULNERABILIDADES.md)** — **catálogo completo** con la
  ubicación exacta (archivo y línea) de las 28 fallas, por qué ocurre cada una,
  cómo se observa a mano y qué control del checklist cubre.
- **[`GUIA-PRACTICA.md`](GUIA-PRACTICA.md)** — para los alumnos.


Cada falla de la tabla tiene además **un test que la detecta** en
`npm run test:seguridad`. El mapeo falla → test está en
[`VULNERABILIDADES.md`](VULNERABILIDADES.md) (columna *Test que la detecta*).

---

## 6. Reglas de la práctica

El apunte es explícito: **se observa y se defiende, no se automatiza**.

- Todo se hace **contra la instalación local** (`localhost`). Nunca contra sistemas ajenos.
- **No se escriben scripts que automatiquen ataques** (ni de fuerza bruta, ni de CSRF).
  La observación es manual, desde la interfaz.
- Cada práctica va acompañada de una **reflexión**: ¿qué habría que cambiar en un
  proyecto real para que esto no pasara?

---

## 7. Entregables del alumno

Copiar el link del repositorio en [`Documento de Google Sheet`](https://docs.google.com/spreadsheets/d/1pDqMmQXn5BgECrv8xF_jXD2uE_Iyz9xq38HmnOxnvBU/edit?gid=0#gid=0)

## 8. API GraphQL · cola de la barra, resenas y entorno de test

Todas las operaciones van por `POST /graphql` con `Content-Type: application/json`.
Specs en `openspec/changes/` (`f6-cola-de-la-barra`, `f7-resenas`, `entorno-de-test`, `frontend-graphql`).

### Cola de la barra (BARISTA, MOZO y ADMIN listan; BARISTA y ADMIN cambian estados)

```graphql
query ColaDeLaBarra {
  pendientes: pedidos(estado: PENDIENTE) { id mesa { numero } items { cantidad producto { nombre } } }
  enPreparacion: pedidos(estado: EN_PREPARACION) { id mesa { numero } items { cantidad producto { nombre } } }
}

mutation AvanzarPedido($id: ID!, $estado: EstadoPedido!) {
  cambiarEstadoPedido(id: $id, estado: $estado) { id estado }
}
```

Variables: `{ "id": "31", "estado": "EN_PREPARACION" }`. Transiciones validas:
`PENDIENTE -> EN_PREPARACION -> LISTO -> ENTREGADO`, y `CANCELADO` solo desde `PENDIENTE`.
Una transicion invalida devuelve `BAD_USER_INPUT`; un pedido inexistente, `NOT_FOUND`.

### Resenas (listar es publico; crear exige sesion)

```graphql
query Resenas { resenas { id autor texto puntaje creadaEn } }

mutation CrearResena($texto: String!, $puntaje: Int!) {
  crearResena(texto: $texto, puntaje: $puntaje) { id autor puntaje }
}
```

Variables: `{ "texto": "Muy rico el filtrado", "puntaje": 5 }`. El autor sale de la sesion.
Texto de 1 a 500 caracteres y puntaje de 1 a 5; si no, `BAD_USER_INPUT`.

### Entorno de test (solo con `NODE_ENV=test`)

```graphql
mutation Resetear { resetear }
mutation Sembrar { sembrar }
```

Con cualquier otro `NODE_ENV` estas mutaciones no existen en el esquema.

### Pantallas

- `/` sitio publico: menu, carrito, pedido y resenas.
- `/admin.html` panel del personal.
- `/barra.html` cola de la barra (refresco cada 10 segundos).

Solo `public/js/graphql.js` hace `fetch`.

### E2E con Playwright

```bash
npx playwright install chromium   # una sola vez
npm run test:e2e
```

Para usar un navegador ya instalado en vez de descargar Chromium: `E2E_CANAL=chrome npm run test:e2e` (o `msedge`). En PowerShell: `$env:E2E_CANAL='msedge'; npm run test:e2e`.
El servidor de los E2E arranca solo, en el puerto 3100, con `NODE_ENV=test` y la base en memoria.

## 9. API GraphQL · endpoint, sesión y administración

Specs en `openspec/changes/` (`f1-endpoint-unico`, `f8-sesion`, `f9-administracion`, `fallas-25-26-31`, `migracion-seguridad-tp4`).

### Endpoint único (F1)

- Toda la API va por `POST /graphql` con `Content-Type: application/json`. Cualquier otro método responde `405`.
- No hay Sandbox, no se aceptan arreglos de operaciones (batching) y el body tiene un máximo de 100 KB (`413`, `PAYLOAD_TOO_LARGE`).
- Más de 10 alias o más de 6 niveles de profundidad en una operación: `GRAPHQL_VALIDATION_FAILED`.
- Una operación que puede devolver más de 10.000 objetos: `429`, `TOO_MANY_REQUESTS`.
- `pedidos`, `resenas` y `Mesa.pedidos` se paginan con `limit` (de 1 a 100) y `offset` (hasta 10.000). Fuera de rango: `BAD_USER_INPUT`.
- Con `NODE_ENV=production` la introspección está cerrada y los errores no sugieren nombres de campos.
- Quedan tres rutas REST: `GET /api/salud`, `GET /api/csrf-token` y `POST /api/admin/imagenes` (solo ADMIN, con token CSRF). El token existe solo para esa subida; todo lo demás va por `/graphql`.

### Sesión (F8)

```graphql
mutation Login($usuario: String!, $contrasena: String!) {
  login(usuario: $usuario, contrasena: $contrasena) { id usuario rol }
}

query Yo { yo { id usuario rol } }

mutation Logout { logout }
```

Variables de `Login`: `{ "usuario": "barista", "contrasena": "Barista_Cafe_24!" }`.

- El login deja la cookie `sid` (HttpOnly, SameSite). `yo` devuelve `null` sin sesión y `logout` borra la sesión en el servidor.
- Credenciales incorrectas: `UNAUTHENTICATED`, con el mismo mensaje exista o no el usuario.
- Más de 5 fallos por cuenta o 30 por IP en 15 minutos: `TOO_MANY_REQUESTS`. Se cuenta cada `login` ejecutado, no cada petición HTTP.
- Usuario o contraseña vacíos: `BAD_USER_INPUT`.

### Administración (F9, solo ADMIN)

```graphql
query Usuarios { usuarios { id usuario rol } }

mutation CambiarRol($usuarioId: ID!, $rol: Rol!) {
  cambiarRol(usuarioId: $usuarioId, rol: $rol) { id usuario rol }
}

query ReportePorOrigen($desde: String, $hasta: String) {
  reportePorOrigen(desde: $desde, hasta: $hasta) { origen unidades facturado }
}

mutation ProbarConexion($host: String!) { probarConexion(host: $host) }
```

Variables de ejemplo:

- `CambiarRol`: `{ "usuarioId": "3", "rol": "MOZO" }`.
- `ReportePorOrigen`: `{ "desde": "2026-12-01", "hasta": "2026-12-31" }`. Las dos fechas son opcionales y van en formato `AAAA-MM-DD`.
- `ProbarConexion`: `{ "host": "localhost" }`.

Errores:

| Caso | `extensions.code` |
| --- | --- |
| Sin sesión | `UNAUTHENTICATED` |
| Con sesión pero sin rol ADMIN | `FORBIDDEN` |
| Un admin intenta cambiar su propio rol | `FORBIDDEN` |
| `usuarioId` que no existe | `NOT_FOUND` |
| `usuarioId` que no es un entero positivo, fecha mal formada o host fuera de la lista blanca (`proveedor.origen.com`, `localhost`) | `BAD_USER_INPUT` |

Al cambiarle el rol a un usuario se cierran sus sesiones abiertas. El reporte no cuenta los pedidos cancelados. `probarConexion` hace un solo ping sin shell y devuelve `true` si el host respondió.

### Subir una imagen (REST)

`POST /api/admin/imagenes` con la cookie de sesión de un ADMIN, el header `X-CSRF-Token` y el body `{ "nombre": "logo.png", "contenidoBase64": "..." }`.

- Acepta solo imágenes reales, comprobando la firma del archivo y no solo la extensión, de hasta 2 MB.
- El servidor genera el nombre y responde `{ "url": "/uploads/<nombre>.png" }`.
