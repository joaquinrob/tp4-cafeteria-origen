# Seguridad del TP4 sobre GraphQL

## ADDED Requirements

### Requirement: Las rutas REST reemplazadas ya no existen

#### Scenario: CA-1 sin /api/auth
- **Dado** el servidor levantado
- **Cuando** se hace `POST /api/auth/login`, `POST /api/auth/logout` o `GET /api/auth/yo`
- **Entonces** responde `404`

#### Scenario: CA-2 sin administracion REST
- **Dado** un ADMIN con sesion y token CSRF
- **Cuando** llama a `GET /api/admin/usuarios`, `PUT /api/admin/usuarios/1` o `POST /api/admin/probar-conexion`
- **Entonces** responde `404`

#### Scenario: CA-3 sin diagnostico (fallas 21-22)
- **Dado** el servidor levantado
- **Cuando** se hace `GET /api/_diagnostico`, con o sin sesion de ADMIN
- **Entonces** responde `404`, y el esquema no tiene ninguna query de diagnostico

#### Scenario: CA-4 sin resenas por REST
- **Dado** el servidor levantado
- **Cuando** se hace `GET /api/comentarios` o `POST /api/comentarios`
- **Entonces** responde `404`

#### Scenario: CA-5 lo que se conserva
- **Dado** el servidor levantado
- **Cuando** se consulta `GET /api/salud` y `GET /api/csrf-token`
- **Entonces** ambas responden `200`

#### Scenario: CA-13 sin productos, pedidos ni reportes por REST
Con F2 a F5 ya migradas, estas rutas eran una segunda puerta sin control de
rol: cualquiera podia listar los pedidos o cambiarles el estado (fallas 18 y 30).

- **Dado** el servidor levantado
- **Cuando** se llama a `GET /api/productos`, `GET /api/productos/1`, `POST /api/pedidos`, `GET /api/pedidos`, `GET /api/pedidos/1`, `PATCH /api/pedidos/1/estado` o `GET /api/reportes/facturacion`, con token CSRF
- **Entonces** responde `404` y no se crea ni se modifica ningun pedido

### Requirement: Subida de imagenes como unica ruta REST del panel

#### Scenario: CA-6 un admin sube una imagen
- **Dado** un ADMIN con sesion y token CSRF
- **Cuando** hace `POST /api/admin/imagenes` con `{ nombre: "logo.png", contenidoBase64 }` de un PNG real
- **Entonces** responde `200` con `url` bajo `/uploads/`, con un nombre generado por el servidor y extension `.png`

#### Scenario: CA-7 solo ADMIN
- **Dado** un visitante sin sesion, o un BARISTA con sesion y token
- **Cuando** intenta subir una imagen
- **Entonces** responde `401` o `403` y no se guarda nada

#### Scenario: CA-8 token CSRF obligatorio (falla 8)
- **Dado** un ADMIN con sesion
- **Cuando** sube una imagen sin el header `X-CSRF-Token`
- **Entonces** responde `403`

#### Scenario: CA-9 solo imagenes reales (fallas 10-11)
- **Dado** un ADMIN con sesion y token
- **Cuando** sube `prueba.html`, o un `.png` cuyo contenido es HTML
- **Entonces** responde `400` y no se guarda nada

#### Scenario: CA-10 sin path traversal
- **Dado** un ADMIN con sesion y token
- **Cuando** sube un archivo con nombre `../../pwned-prueba.png`
- **Entonces** el archivo, si se acepta, queda dentro de `uploads` con un nombre generado

### Requirement: La bateria del TP4 sigue en verde contra /graphql

Cada test del TP4 que usaba una ruta eliminada se reescribe contra `/graphql`
con el mismo objetivo: mensajes de login genericos, sin bypass SQL en el login,
fuerza bruta limitada, cookie HttpOnly y SameSite, id de sesion aleatorio,
logout que invalida la sesion, panel solo para ADMIN, nadie se cambia su propio
rol, inyeccion de comandos bloqueada, resenas con largo maximo y mensajes de
error sin HTML.

#### Scenario: CA-11 bateria migrada
- **Dado** la bateria de `npm run test:seguridad`
- **Cuando** se ejecuta
- **Entonces** ningun test usa `/api/auth`, `/api/admin/usuarios`, `/api/admin/probar-conexion`, `/api/_diagnostico` ni `/api/comentarios`, y todos pasan

#### Scenario: CA-12 checklist estatico
- **Dado** `npm run check:security`
- **Cuando** se ejecuta despues de borrar las rutas
- **Entonces** los 37 controles criticos siguen cubiertos, ahora sobre los resolvers y servicios
