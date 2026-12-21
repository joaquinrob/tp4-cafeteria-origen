# ☕ Cafetería Origen — proyecto didáctico de Ciberseguridad

> Sitio web + API de una cafetería de especialidad **deliberadamente vulnerable**,
> para el práctico de **Redes y Seguridad (Programación IV)**.
>
> La historia es la de **Valentina**, que abrió una cafetería de especialidad y
> necesita ordenar los pedidos que hoy anota en un cuaderno.

El proyecto **funciona**: la web anda, la API responde, los pedidos se calculan
y los tests pasan. Sobre esa base hay **fallas de seguridad reales** (OWASP Top 10)
que los alumnos tienen que encontrar, observar, explicar y corregir.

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
| API | http://localhost:8080/api |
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

Hay **dos baterías**, y conviene entender la diferencia:

| Comando | Qué mide | Al empezar | Al terminar |
|---|---|---|---|
| `npm test` | **Funcional**: el negocio (catálogo, pedidos, login, reportes) | ✔ en verde | ✔ en verde |
| `npm run test:seguridad` | **Seguridad**: comprueba que las fallas estén corregidas | ✘ en rojo | ✔ en verde |
| `npm run test:todo` | Las dos juntas | — | — |

```bash
docker compose exec app npm test              # tests funcionales
docker compose exec app npm run test:seguridad # batería de seguridad
docker compose exec app npm run test:todo      # todo junto
```

> **La batería funcional** describe el comportamiento del negocio. Debe quedar
> **en verde antes de las correcciones y en verde después** (los helpers ya
> buscan el token anti-CSRF si existe, así que el token no los rompe).
>
> **La batería de seguridad** (`tests/seguridad*.test.ts`) es la que comprueba que
> las vulnerabilidades estén **solucionadas**: al principio falla casi entera,
> porque el proyecto es vulnerable a propósito. Cada test que falla dice **qué
> corregir y en qué archivo**. Es la **rúbrica automática** del práctico.

### Correr la checklist de seguridad

```bash
docker compose exec app npm run check:security
```

Devuelve **1** mientras queden controles críticos sin cubrir. Es el **análisis
estático** que complementa a la batería: mira el código, no ejecuta ataques.
El objetivo es que termine en `✔` sin que se rompan los tests.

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
cafeteria-origen/
├── docker-compose.yml          # app + base de datos, red propia (10.89.0.0/24)
├── Dockerfile
├── tsconfig.json               # configuración de TypeScript
├── docker/initdb/              # esquema SQL + usuario de mínimos privilegios
├── src/
│   ├── server.ts               # arranque
│   ├── app.ts                  # Express, middlewares, rutas
│   ├── config.ts               # configuración  ← secretos hardcodeados (falla)
│   ├── db.ts                   # pool de PostgreSQL
│   ├── catalogo.ts             # catálogo y cálculo de precios
│   ├── inicializar.ts          # carga inicial de datos
│   ├── tipos.ts                # tipos compartidos (filas de la base, sesión)
│   ├── middleware/             # sesión, auth, errores
│   ├── services/               # lógica de negocio  ← inyecciones SQL
│   ├── routes/                 # endpoints REST
│   └── public/                 # el sitio web (HTML + CSS + JS)
├── tests/                      # tests funcionales (npm test)
│   ├── productos.test.ts
│   ├── pedidos.test.ts
│   ├── auth.test.ts
│   ├── reportes.test.ts
│   ├── seguridad.test.ts            # batería de seguridad (npm run test:seguridad)
│   ├── seguridad-login.test.ts      # (aislada: usa el rate limiter)
│   └── seguridad-fuerza-bruta.test.ts
└── scripts/check-security.ts   # checklist de seguridad (npm run check:security)
```

---

## 4. API

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/productos?tipo=&variedad=&q=` | Catálogo con filtros |
| GET | `/api/productos/variedades` | Orígenes disponibles |
| GET | `/api/productos/:id` | Un producto |
| POST | `/api/pedidos` | Crear pedido (devuelve el total) |
| GET | `/api/pedidos?mesa=` | Pedidos de todas las mesas |
| GET | `/api/pedidos/:id` | Pedido con sus items |
| PATCH | `/api/pedidos/:id/estado` | Cambiar estado |
| GET | `/api/reportes/facturacion` | Total facturado |
| GET | `/api/reportes/cantidad-vendida` | Unidades por tipo |
| GET | `/api/reportes/mas-vendido` | Producto más vendido |
| GET | `/api/reportes/ticket-promedio` | Ticket promedio |
| GET | `/api/reportes/ventas-por-variedad?variedad=` | Ventas por origen |
| GET | `/api/comentarios` · POST `/api/comentarios` | Reseñas |
| POST | `/api/auth/login` · `/api/auth/logout` · GET `/api/auth/yo` | Sesión |
| GET | `/api/csrf-token` | Token anti-CSRF |
| — | `/api/admin/*` | Panel (usuarios, productos, conexión, subida de archivos) |
| GET | `/api/_diagnostico` | Diagnóstico del servidor |

### Reglas de negocio

`total de un pedido = Σ (calcularPrecio(producto) × cantidad)`
`calcularPrecio = gramos × precioPorGramo + precioBase`

Precio por gramo: Brasil 140 · Colombia 180 · Etiopía 240.
Precio base: espresso 2500 · filtrado 3200 · muffin 2500 · torta 4200.

El catálogo son **20 productos**: 9 espressos + 9 filtrados + 2 de pastelería.

---

## 5. Las fallas que hay que encontrar

Están alineadas con las planillas de seguridad del apunte y con OWASP Top 10.
La tabla es un resumen; el **inventario detallado con archivo y línea** está en
[`VULNERABILIDADES.md`](VULNERABILIDADES.md).

| # | Falla | Dónde | Control del checklist |
|---|---|---|---|
| 1 | **Inyección SQL** en el login | `services/usuarios.service.ts` | SQLI-01/02 |
| 2 | **Inyección SQL** en los filtros del catálogo | `services/catalogo.service.ts` | SQLI-01/02 |
| 3 | **Inyección SQL** en el filtro por mesa | `services/pedidos.service.ts` | SQLI-01/02 |
| 4 | **Inyección SQL** en el reporte por origen | `services/reportes.service.ts` | SQLI-01/02 |
| 5 | **XSS reflejado** en el buscador y en los mensajes de error | `public/js/app.js`, `routes/` | XSS-01/02 |
| 6 | **XSS almacenado** en las reseñas | `public/js/app.js` | XSS-01/02 |
| 7 | **XSS de DOM** en el panel | `public/js/admin.js` | XSS-01 |
| 8 | **CSRF** en todos los formularios que cambian estado | `routes/` | CSRF-01/02 |
| 9 | **Validación débil**: cantidades negativas, sin límites | `services/pedidos.service.ts` | VAL-01/02/03 |
| 10 | **Subida de archivos sin restricciones** (ni extensión, ni MIME, ni tamaño) | `routes/admin.routes.ts` | VAL-04/05 |
| 11 | **Contraseñas en texto plano** | `services/usuarios.service.ts`, `inicializar.ts` | AUTH-01/02/03 |
| 12 | **Sin protección contra fuerza bruta** | `routes/auth.routes.ts` | AUTH-04 |
| 13 | **Cookie de sesión sin HttpOnly/Secure/SameSite** | `middleware/sesion.ts` | AUTH-05/06 |
| 14 | **ID de sesión predecible** (contador) | `middleware/sesion.ts` | AUTH-07/08 |
| 15 | **Sesiones que nunca expiran** | `middleware/sesion.ts` | AUTH-09/10 |
| 16 | **Logout que no invalida la sesión en el servidor** | `routes/auth.routes.ts` | AUTH-11 |
| 17 | **Enumeración de usuarios** en el login | `routes/auth.routes.ts` | AUTH-12 |
| 18 | **Autorización ausente**: cualquier usuario entra al panel | `routes/admin.routes.ts` | AUTH-14 |
| 19 | **Escalada de privilegios**: cualquiera se cambia el rol a admin | `routes/admin.routes.ts` | AUTH-15 |
| 20 | **Inyección de comandos** en "probar conexión" | `routes/admin.routes.ts` | CMD-01/02/03 |
| 21 | **Exposición de secretos** por `/api/_diagnostico` | `routes/debug.routes.ts` | CFG-03/04 |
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

Para usar el Chrome ya instalado en vez de descargar Chromium: `E2E_CANAL=chrome npm run test:e2e`.
El servidor de los E2E arranca solo, en el puerto 3100, con `NODE_ENV=test` y la base en memoria.

## 9. API GraphQL · endpoint, sesión y administración

Specs en `openspec/changes/` (`f1-endpoint-unico`, `f8-sesion`, `f9-administracion`, `fallas-25-26-31`, `migracion-seguridad-tp4`).

### Endpoint único (F1)

- Toda la API va por `POST /graphql` con `Content-Type: application/json`. Cualquier otro método responde `405`.
- No hay Sandbox, no se aceptan arreglos de operaciones (batching) y el body tiene un máximo de 100 KB (`413`, `PAYLOAD_TOO_LARGE`).
- Más de 10 alias en una operación: `GRAPHQL_VALIDATION_FAILED`.
- Con `NODE_ENV=production` la introspección está cerrada y los errores no sugieren nombres de campos.
- Quedan tres rutas REST: `GET /api/salud`, `GET /api/csrf-token` y `POST /api/admin/imagenes` (solo ADMIN, con token CSRF). Productos, pedidos y reportes siguen en REST hasta que se migren F2 a F5.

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
