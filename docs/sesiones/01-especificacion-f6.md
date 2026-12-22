# Sesion 1 · Especificacion de F6 (cola de la barra)

**Fecha:** 8/12/2026 · **Integrante:** Robles · **Herramienta:** Claude Code

Primera parte de la sesion del 8/12: el agente lee el plan y el codigo, y escribe la spec de F6. Sigue en `02-tdd-f6-f7.md`.

Es un recorte del log de Claude Code pasado a Markdown. El numero entre corchetes es la linea del log original. Las salidas largas estan cortadas, no se incluye el razonamiento interno del agente y donde se saco algo mas dice [recorte].

---

## [39] Usuario

@"~\Downloads\PLAN-DE-TRABAJO.md"
yo soy robles https://github.com/joaquinrob/tp4-cafeteria-origen/tree/feature/robles
ese es el repo q hago yo?, preparame todo [recorte: como subir los commits]

_[recorte: primeros intentos, cortados por el usuario]_

## [142] Agente

Es tu repo (sos admin de `joaquinrob/tp4-cafeteria-origen`) y `feature/robles` no tiene nada nuevo respecto de `dev`. Actualizo el clon local y leo la base que dejó García.

**PowerShell** Actualizar dev y crear rama local de trabajo

```
cd ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen; Move-Item package-lock.json <tmp>\package-lock.viejo.json; git checkout dev -q; git merge --ff-only origin/dev -q; git checkout -b robles-preparado -q; git status - ...
```

Resultado:

```
Exit code 1
## robles-preparado
Traceback (most recent call last):
  File "<string>", line 1, in <module>
    import pypdf; print('pypdf ok')
    ^^^^^^^^^^^^
ModuleNotFoundError: No module named 'pypdf'
```

**PowerShell** Extraer texto del PDF del enunciado

```
pip install -q pypdf 2>$null; python -I -c "import pypdf,sys; r=pypdf.PdfReader(sys.argv[1]); open(sys.argv[2],'w',encoding='utf-8').write('\n\n=====PAGE=====\n'.join(p.extract_text() for p in r.pages)); print(len(r.page ...
```

Resultado:

```
Exit code 1
pip : El término 'pip' no se reconoce como nombre de un cmdlet, función, archivo de script o programa ejecutable. 
Compruebe si escribió correctamente el nombre o, si incluyó una ruta de acceso, compruebe que dicha ruta es correcta e 
inténtelo de nuevo.
En línea: 1 Carácter: 302
+ ...  { $PSStyle.OutputRendering = 'PlainText' } catch {} } }; pip install ...
+                                                               ~~~
    + CategoryInfo          : ObjectNotFound: (pip:String) [], CommandNotFoundException
    + FullyQualifiedErrorId : CommandNotFoundException
 
Traceback (most recent call last):
  File "<string>", line 1, in <module>
    import pypdf,sys; r=pypdf.PdfReader(sys.argv[1]); open(sys.argv[2],'w',encoding='utf-8').write('\n\n=====PAGE=====\n'.join(p.extract_text() for p in r.pages)); print(len(r.pages))
    ^^^^^^^^^^^^^^^^
ModuleNotFoundError: No module named 'pypdf'
```

**PowerShell** Instalar pypdf y extraer texto del PDF

```
python -m pip install -q pypdf; python -I -c "import pypdf,sys; r=pypdf.PdfReader(sys.argv[1]); open(sys.argv[2],'w',encoding='utf-8').write('\n\n=====PAGE=====\n'.join(p.extract_text() for p in r.pages)); print(len(r.pa ...
```

Resultado:

```
[notice] A new release of pip is available: 26.2.2 -> 26.3
[notice] To update, run: <tmp> -m pip install --upgrade pip
15
```

**Read** <tmp>\enunciado.txt

```
{
 "file_path": "<tmp>\\enunciado.txt"
}
```

Resultado:

```
1	TP Final · Cafetería Origen: de REST a 
2	GraphQL
3	25 de noviembre de 2026 · @Gustavo Ramoscelli
4	Programación IV · TUP · UTN FRBB · Trabajo práctico final
5	Contexto
6	Gracias al TP4, la web de Origen ya es segura: las 24 fallas están corregidas y Valentina
7	duerme tranquila. Pero el negocio creció y aparecieron problemas nuevos, esta vez de
8	diseño.
9	El menú del celular es lento con mala señal. Para mostrar un pedido, el front hace una
10	llamada para el pedido, otra para cada producto y otra para la mesa. Con el 4G de la
11	vereda, el cliente espera varios segundos.
12	Cada pantalla quiere datos distintos. El menú necesita nombre y precio. El panel
13	necesita el precio, el stock y lo facturado. La API REST les devuelve a todos el mismo
14	objeto completo.
15	Cada pantalla nueva pide un endpoint nuevo. La barista quiere una pantalla con la
16	cola de pedidos pendientes y Valentina quiere un reporte que cruce origen, mesa y
17	fecha. Cada pedido de este tipo termina en otra ruta REST hecha a medida.
18	Una desarrolladora que conoció en un meetup le recomendó GraphQL. Con GraphQL, la
19	API publica un único esquema tipado y cada pantalla pide exactamente los campos que
20	necesita, en una sola llamada. Valentina te pide migrar la API de REST a GraphQL sin
21	perder ninguna de las correcciones de seguridad del TP4. Y como ya aprendió la lección,
22	también te pide que estudies las fallas nuevas que trae GraphQL.
23	Objetivo
24	El objetivo es reemplazar la API REST de Cafetería Origen por una API GraphQL y migrar el
25	front para que la consuma, conservando la seguridad del TP4. Este TP integra los temas
26	del cuatrimestre:
27	TypeScript y POO (TP1): un esquema tipado de punta a punta.
28	Testing con TDD (TP2 y TP3): la pirámide completa y el rojo antes del verde en el
29	historial de commits.
30	Front que consume una API real (TP3): un único módulo cliente y un contrato validado
... (524 lineas mas)
```

**Bash** Leer reglas y código GraphQL existente

```
cd "~/Documents/TP4-Ciberseguridad/tp4-cafeteria-origen" && for f in AGENTS.md CLAUDE.md src/graphql/schema.graphql src/graphql/contexto.ts src/graphql/autorizacion.ts src/graphql/errores.ts src/graphql/validacion.ts src ...
```

Resultado:

~~~~
=================== AGENTS.md
# AGENTS.md · Cafetería Origen (TP Final GraphQL)

Contexto y reglas para cualquier agente de IA (Claude Code, OpenCode u otro) que trabaje en este repositorio. Las reglas marcadas como **obligatorias** no se negocian: si un pedido las contradice, el agente se detiene y  ...

## Qué es el proyecto

La API de Cafetería Origen se migra de REST a GraphQL sin reabrir ninguna de las 24 fallas de seguridad corregidas en el TP4. La consigna completa está en el enunciado del TP final, y el reparto del trabajo en `PLAN-DE-T ...

## Stack

| Pieza | Versión / herramienta |
| --- | --- |
| Runtime | Node ≥ 22, TypeScript con `"strict": true`, ejecutado con `tsx` |
| Servidor | Express 4 + Apollo Server 4 (`@apollo/server`, `expressMiddleware`) + `graphql` 16 |
| Tipos | GraphQL Code Generator (`typescript` + `typescript-resolvers`) |
| Base | PostgreSQL 16 en Docker; PGlite en memoria para los tests (`DB_DRIVER=pglite`) |
| Validación | Zod 4 dentro de los resolvers de mutación |
| N+1 | DataLoader, un juego de loaders por petición |
| Tests | Vitest (unit, resolvers, integración, seguridad) + Supertest; Playwright para E2E |
| SDD | **A definir por el grupo: Spec-Kit u OpenSpec** (una sola para todo el TP) |

Todas las versiones están fijadas en `package.json`. No se agregan dependencias sin avisarle al grupo.

## Estructura

```
src/graphql/
  schema.graphql      ← contrato y ÚNICA fuente de verdad de los tipos
  generated/tipos.ts  ← generado por `npm run codegen` (no se edita ni se commitea)
... (643 lineas mas)
~~~~

**Bash** Leer servicios, config y apoyo de tests

```
cd "~/Documents/TP4-Ciberseguridad/tp4-cafeteria-origen" && for f in codegen.ts vitest.config.ts tsconfig.json src/tipos.ts src/services/pedidos.service.ts src/services/comentarios.service.ts src/db.ts src/app.ts src/ser ...
```

Resultado:

```
<persisted-output>
Output too large (31.6KB). Full output saved to: <sesion>

Preview (first 2KB):
=================== codegen.ts
import type { CodegenConfig } from '@graphql-codegen/cli';

/**
 * Genera los tipos de TypeScript de los resolvers a partir del esquema SDL.
 *
 *   npm run codegen   (también corre solo antes de `npm test` y `npm run typecheck`)
 *
 * El archivo generado no se commitea (.gitignore): se regenera siempre.
 *
 * - mappers: lo que DEVUELVE cada resolver es la fila de la base (src/tipos.ts),
 *   no el tipo GraphQL. Los campos que cambian de nombre o se calculan
 *   (precio, gramosCafe, creadoEn...) se resuelven en el resolver del tipo.
 * - enumValues: los enums de GraphQL se traducen a los valores que guarda la
 *   base (EXPRESO <-> 'espresso'). La traducción en ejecución está en
 *   src/graphql/resolvers/enums.ts.
 */
const config: CodegenConfig = {
  schema: 'src/graphql/schema.graphql',
  generates: {
    'src/graphql/generated/tipos.ts': {
      plugins: ['typescript', 'typescript-resolvers'],
      config: {
        useTypeImports: true,
        contextType: '../contexto#Contexto',
        // Las filas importadas se renombran (Producto -> ProductoFila) para no
... (23 lineas mas)
```

_[recorte: mensajes sobre como firmar y cuando subir los commits]_

**Read** <sesion>

```
{
 "file_path": "<sesion>"
}
```

Resultado:

```
File does not exist. Note: your current working directory is ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen.
```

_[recorte: mensajes sobre como firmar y cuando subir los commits]_

**Bash** Leer codegen, vitest, tipos y servicio de pedidos

```
for f in codegen.ts vitest.config.ts src/tipos.ts src/services/pedidos.service.ts; do echo "=================== $f"; cat "$f"; done
```

Resultado:

```
=================== codegen.ts
import type { CodegenConfig } from '@graphql-codegen/cli';

/**
 * Genera los tipos de TypeScript de los resolvers a partir del esquema SDL.
 *
 *   npm run codegen   (también corre solo antes de `npm test` y `npm run typecheck`)
 *
 * El archivo generado no se commitea (.gitignore): se regenera siempre.
 *
 * - mappers: lo que DEVUELVE cada resolver es la fila de la base (src/tipos.ts),
 *   no el tipo GraphQL. Los campos que cambian de nombre o se calculan
 *   (precio, gramosCafe, creadoEn...) se resuelven en el resolver del tipo.
 * - enumValues: los enums de GraphQL se traducen a los valores que guarda la
 *   base (EXPRESO <-> 'espresso'). La traducción en ejecución está en
 *   src/graphql/resolvers/enums.ts.
 */
const config: CodegenConfig = {
  schema: 'src/graphql/schema.graphql',
  generates: {
    'src/graphql/generated/tipos.ts': {
      plugins: ['typescript', 'typescript-resolvers'],
      config: {
        useTypeImports: true,
        contextType: '../contexto#Contexto',
        // Las filas importadas se renombran (Producto -> ProductoFila) para no
        // chocar con los tipos GraphQL del mismo nombre.
        mapperTypeSuffix: 'Fila',
        enumsAsTypes: true,
        enumValues: {
... (341 lineas mas)
```

**Bash** Leer comentarios, db, app y apoyo de tests

```
for f in src/services/comentarios.service.ts src/db.ts src/inicializar.ts src/app.ts tests/apoyo/graphql.ts tests/resolvers/servidor.test.ts src/validacion.ts; do echo "=================== $f"; cat "$f"; done; grep -n "e ...
```

Resultado:

```
=================== src/services/comentarios.service.ts
import * as db from '../db';
import { errorValidacion, validarEntero, validarTexto } from '../validacion';
import type { Comentario } from '../tipos';

/** Datos de una resena nueva, tal como llegan en el cuerpo de la peticion. */
export interface NuevoComentario {
  autor: string;
  texto: string;
  calificacion: number;
}

export const MAX_LONGITUD_AUTOR = 40;
export const MAX_LONGITUD_TEXTO = 500;

/**
 * Servicio de comentarios / resenas.
 *
 * El texto se valida (largo y calificacion de 1 a 5) antes de guardarlo.
 * El XSS almacenado se corrige del lado del cliente: las resenas se pintan
 * con textContent y no con innerHTML, y ademas hay CSP.
 */

/** Lista todos los comentarios, del más nuevo al más viejo. */
export async function listar(): Promise<Comentario[]> {
  const { rows } = await db.query<Comentario>(
    'SELECT * FROM comentarios ORDER BY id DESC'
  );
  return rows;
}
... (560 lineas mas)
```

**PowerShell** Instalar dependencias y correr tests base

```
npm ci --no-audit --no-fund 2>&1 | Select-Object -Last 5; npm test 2>&1 | Select-Object -Last 25
```

Resultado:

```
npm notice
npm notice New major version of npm available! 11.12.1 -> 12.2.3
npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3
npm notice To update run: npm install -g npm@12.2.3
npm notice
> Generate to src/graphql/generated/tipos.ts
> Load GraphQL schemas
√ Load GraphQL schemas
> Load GraphQL documents
√ Load GraphQL documents
> Generate
√ Generate
√ Generate to src/graphql/generated/tipos.ts
√ Generate outputs

> cafeteria-origen@1.0.0 test
> vitest run --project unit --project resolvers --project integracion

node.exe : (!) Your Vite config uses features that are unsupported by `configLoader: 'native'`, which is planned to 
become the default in a future major version of Vite:
En línea: 1 Carácter: 1
+ & "C:\Program Files\nodejs/node.exe" "C:\Program Files\nodejs/node_mo ...
+ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: ((!) Your Vite c...ersion of Vite::String) [], RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 
  - ESM syntax in a file loaded as CommonJS (vitest.config.ts:1:1). Use a `.mjs` extension or set `"type": "module"` 
in the closest package.json
Set `VITE_CONFIG_NATIVE_IGNORE_WARNING=true` to suppress this warning.

... (7 lineas mas)
```

**Bash** Ver server, sesion, ejemplo de test y tamano del front

```
cat src/server.ts; echo ======; cat src/middleware/sesion.ts | head -80; echo =====; cat tests/integracion/pedidos.test.ts | head -50; echo ====; wc -l src/public/*.html src/public/js/*.js src/public/css/*.css; cat .giti ...
```

Resultado:

```
import app from './app';
import config from './config';
import { inicializarBase } from './inicializar';

export async function arrancar(): Promise<void> {
  try {
    await inicializarBase();
    console.log('[origen] datos iniciales verificados en la base de datos');
  } catch (err) {
    console.error('[origen] no se pudieron cargar los datos iniciales:', (err as Error).message);
  }

  app.listen(config.port, () => {
    // Puerto publicado en el host (docker-compose.yml). Fuera de Docker el
    // puerto real es el de la app; dentro del contenedor se usa APP_PORT.
    const puertoHost = process.env.APP_PORT || config.port;
    console.log(`[origen] Cafetería Origen escuchando en http://localhost:${puertoHost}`);
    console.log(`[origen] panel de administración: http://localhost:${puertoHost}/admin.html`);
  });
}

arrancar();
======
/**
 * Gestion de sesiones.
 *
 * Cambios:
 *  - el id de sesion es aleatorio (crypto.randomBytes), antes era sesion_1,
 *    sesion_2... y se podia adivinar la sesion de otro
 *  - la cookie va con httpOnly, sameSite y secure (secure solo en produccion
... (141 lineas mas)
```

**Bash** Ver prepararBase y app.js del sitio

```
grep -n "prepararBase" -A15 tests/apoyo/rest.ts | head -30; cat src/public/js/app.js
```

Resultado:

```
37:export async function prepararBase(): Promise<void> {
38-  await inicializarBase();
39-}
40-
41-/** Agente que conserva la cookie de sesión entre peticiones. */
42-export function agente(): Agente {
43-  return request.agent(app);
44-}
45-
46-/**
47- * Devuelve el token anti-CSRF si la aplicación lo expone.
48- * Antes de las correcciones devuelve null (no hay token).
49- *
50- * Se prueban varias rutas posibles porque cada grupo puede llamarle distinto
51- * al endpoint (por ejemplo /api/csrf-token o /api/auth/csrf-token).
52- */
/* =============================================================================
   Cafetería Origen — lógica del sitio público
   Todo lo que viene del servidor se pinta con textContent / createElement,
   nunca armando HTML con strings (así un <script> en una reseña o en el
   buscador se muestra como texto y no se ejecuta).
   ============================================================================= */
(function () {
  'use strict';

  var API = '/api';
  var CARRITO_KEY = 'origen.carrito';

  var estado = {
    tipo: '',
... (390 lineas mas)
```

**Read** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\public\index.html

```
{
 "file_path": "~\\Documents\\TP4-Ciberseguridad\\tp4-cafeteria-origen\\src\\public\\index.html"
}
```

Resultado:

```
1	<!DOCTYPE html>
2	<html lang="es-AR">
3	<head>
4	  <meta charset="UTF-8">
5	  <meta name="viewport" content="width=device-width, initial-scale=1.0">
6	  <title>Origen — Cafetería de especialidad</title>
7	  <meta name="description" content="Cafetería Origen: café de especialidad de Colombia, Etiopía y Brasil, tostado y preparado en el origen.">
8	  <link rel="stylesheet" href="/css/styles.css">
9	  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>&#9749;</text></svg>">
10	</head>
11	<body>
12	
13	<header class="site-header">
14	  <div class="wrap header-inner">
15	    <a class="brand" href="/">
16	      <span class="brand-mark">O</span>
17	      <span class="brand-text">
18	        <strong>Origen</strong>
19	        <small>cafetería de especialidad</small>
20	      </span>
21	    </a>
22	    <nav class="nav">
23	      <a href="#cafe">Café</a>
24	      <a href="#origenes">Orígenes</a>
25	      <a href="#resenas">Reseñas</a>
26	      <a href="/admin.html" class="nav-admin">Panel</a>
27	    </nav>
28	  </div>
29	</header>
30	
... (232 lineas mas)
```

**Bash** Leer admin.js y estructura de admin.html

```
cat src/public/js/admin.js; sed -n 1,216p src/public/admin.html | grep -n "id=\|<section\|<form\|<h2\|<h3"
```

Resultado:

```
/* =============================================================================
   Cafetería Origen — lógica del panel de administración
   Los datos del servidor se agregan al DOM con textContent / createElement.
   Las peticiones que cambian algo llevan el token anti-CSRF.
   ============================================================================= */
(function () {
  'use strict';

  var API = '/api';
  var usuario = null;
  var productosCache = {};
  var tokenCsrf = null;

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function money(valor) {
    return Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
  }

  /* ------------------------------------------------------------- helpers DOM */
  function crear(tag, clase, texto) {
    var el = document.createElement(tag);
    if (clase) el.className = clase;
    if (texto !== undefined && texto !== null) el.textContent = String(texto);
    return el;
  }

  function vaciar(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
... (556 lineas mas)
```

**Bash** Ver identidad git, tablas y catalogo

```
git config user.name; git config user.email; sed -n 25,50p docker/initdb/01-esquema.sql; grep -n "estado" src/routes/pedidos.routes.ts | head; grep -rn "Colombia\|Muffin" src/catalogo.ts | head -30
```

Resultado:

```
Joaquin Robles
[correo]
    activo           BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS pedidos (
    id        SERIAL PRIMARY KEY,
    mesa      TEXT,
    cliente   TEXT,
    estado    TEXT NOT NULL DEFAULT 'abierto',
    total     NUMERIC(12, 2) NOT NULL DEFAULT 0,
    creado_en TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pedido_items (
    id             SERIAL PRIMARY KEY,
    pedido_id      INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    producto_id    INTEGER NOT NULL REFERENCES productos(id),
    cantidad       INTEGER NOT NULL,
    precio_unitario NUMERIC(10, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS comentarios (
    id           SERIAL PRIMARY KEY,
    autor        TEXT,
    texto        TEXT,
    calificacion INTEGER,
    creado_en    TIMESTAMPTZ DEFAULT now()
49:/** PATCH /api/pedidos/:id/estado (solo estados de la lista blanca) */
50:router.patch('/:id/estado', async (req, res, next) => {
... (9 lineas mas)
```

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f6-cola-de-la-barra\proposal.md

```
# F6 · Cola de la barra

Responsable: Robles

## Por que

La barista necesita ver los pedidos que tiene que preparar y avanzarlos de estado
sin depender de una ruta REST hecha a medida. Hoy `PATCH /api/pedidos/:id/estado`
acepta cualquier estado de la lista blanca, asi que un pedido puede saltar de
PENDIENTE a ENTREGADO o volver atras.

## Que cambia

- `Query.pedidos(mesaId, estado)` lista pedidos, solo para el personal
  (BARISTA, MOZO, ADMIN).
- `Mutation.cambiarEstadoPedido(id, estado)` cambia el estado, solo BARISTA y ADMIN.
- Solo se aceptan las transiciones validas:
  `PENDIENTE -> EN_PREPARACION -> LISTO -> ENTREGADO`, y `CANCELADO` unicamente
  desde `PENDIENTE`. Cualquier otra devuelve `BAD_USER_INPUT`.
- La regla de transiciones vive en un servicio nuevo (`src/services/barra.service.ts`),
  no en el resolver.

## Fuera de alcance

- Los campos de `Pedido` (`items`, `mesa`, `total`, `creadoEn`) y sus loaders son
  de F5 y F10 (Bamberger). Esta spec solo usa `id` y `estado` en sus tests.
- El limite de costo y la paginacion de listas son de la falla 28 (Bamberger).
  Mientras tanto la consulta tiene un tope fijo de 100 filas.

## Impacto

- Archivos nuevos: `src/services/barra.service.ts`, `src/graphql/resolvers/barra.ts`.
- Archivo compartido: `src/graphql/resolvers/index.ts` (una linea).
- No cambia `schema.graphql`: las operaciones ya estan en el esquema de referencia.
```

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f6-cola-de-la-barra\specs\cola-de-la-barra\spec.md

~~~~
# Cola de la barra

## SDL

```graphql
type Query {
  "BARISTA, MOZO, ADMIN."
  pedidos(mesaId: Int, estado: EstadoPedido): [Pedido!]!
}

type Mutation {
  "BARISTA, ADMIN."
  cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido!
}
```

## ADDED Requirements

### Requirement: Listar pedidos solo para el personal

`pedidos` devuelve los pedidos ordenados del mas viejo al mas nuevo (la cola se
atiende por orden de llegada). Los filtros son opcionales y se combinan.

#### Scenario: CA-1 la barista filtra por estado
- **Dado** un pedido PENDIENTE y otro EN_PREPARACION
- **Cuando** una barista consulta `pedidos(estado: PENDIENTE)`
- **Entonces** recibe solo los pedidos PENDIENTE, del mas viejo al mas nuevo

#### Scenario: CA-2 sin filtros devuelve todos
- **Dado** pedidos en distintos estados
- **Cuando** una barista consulta `pedidos` sin argumentos
- **Entonces** recibe todos los pedidos

#### Scenario: CA-3 filtro por mesa
- **Dado** pedidos de la mesa 4 y de la mesa 7
- **Cuando** una barista consulta `pedidos(mesaId: 7)`
- **Entonces** recibe solo los pedidos de la mesa 7

#### Scenario: CA-4 un anonimo no puede listar
- **Dado** un visitante sin sesion
- **Cuando** consulta `pedidos`
- **Entonces** recibe `UNAUTHENTICATED` y ningun dato

#### Scenario: CA-5 un cliente no puede listar
- **Dado** un usuario con rol CLIENTE
- **Cuando** consulta `pedidos`
- **Entonces** recibe `FORBIDDEN`

#### Scenario: CA-6 el mozo y el admin pueden listar
- **Dado** un usuario MOZO o ADMIN
- **Cuando** consulta `pedidos`
- **Entonces** recibe la lista sin errores

#### Scenario: CA-7 mesa invalida
- **Dado** una barista
- **Cuando** consulta `pedidos(mesaId: 0)`
- **Entonces** recibe `BAD_USER_INPUT`

### Requirement: Cambiar el estado con transiciones validas

Transiciones permitidas:

| Desde | Hacia |
| --- | --- |
| PENDIENTE | EN_PREPARACION, CANCELADO |
| EN_PREPARACION | LISTO |
| LISTO | ENTREGADO |
| ENTREGADO | (ninguna) |
| CANCELADO | (ninguna) |

#### Scenario: CA-8 la barista empieza a preparar un pedido
- **Dado** un pedido PENDIENTE
- **Cuando** una barista llama a `cambiarEstadoPedido(id, EN_PREPARACION)`
- **Entonces** recibe el pedido con estado EN_PREPARACION y el cambio queda guardado

#### Scenario: CA-9 recorrido completo hasta ENTREGADO
- **Dado** un pedido EN_PREPARACION
- **Cuando** se lo pasa a LISTO y despues a ENTREGADO
- **Entonces** cada paso devuelve el estado nuevo

#### Scenario: CA-10 cancelar un pedido pendiente
- **Dado** un pedido PENDIENTE
- **Cuando** un admin lo pasa a CANCELADO
- **Entonces** recibe el pedido con estado CANCELADO

#### Scenario: CA-11 transicion invalida
- **Dado** un pedido PENDIENTE
- **Cuando** se lo intenta pasar a LISTO (o un pedido EN_PREPARACION a CANCELADO, o uno ENTREGADO a PENDIENTE)
- **Entonces** recibe `BAD_USER_INPUT` con un mensaje que no repite la entrada, y el estado no cambia

#### Scenario: CA-12 pedido inexistente
- **Dado** un id que no corresponde a ningun pedido
- **Cuando** una barista llama a `cambiarEstadoPedido`
- **Entonces** recibe `NOT_FOUND`

#### Scenario: CA-13 id mal formado
- **Dado** el id `"abc"`
- **Cuando** una barista llama a `cambiarEstadoPedido`
- **Entonces** recibe `BAD_USER_INPUT`

#### Scenario: CA-14 solo BARISTA y ADMIN cambian estados
- **Dado** un pedido PENDIENTE
- **Cuando** lo intenta cambiar un anonimo, un cliente o un mozo
- **Entonces** el anonimo recibe `UNAUTHENTICATED`, el cliente y el mozo `FORBIDDEN`, y el estado no cambia

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Sin sesion | `UNAUTHENTICATED` |
... (3 lineas mas)
~~~~

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f6-cola-de-la-barra\design.md

~~~~
# Diseno · F6 Cola de la barra

## Resolvers (`src/graphql/resolvers/barra.ts`)

Archivo propio para no pisar `pedido.ts` (F4 y F5 de Bamberger). Define solo
`Query.pedidos` y `Mutation.cambiarEstadoPedido`; `combinarResolvers` avisa si
alguien mas define los mismos campos.

```
pedidos(_, args, ctx)
  requiereRol(ctx, 'barista', 'mozo', 'admin')
  validar(esquemaFiltro, args)            -> mesaId entero positivo u omitido
  barra.listarPedidos({ mesa, estado })

cambiarEstadoPedido(_, args, ctx)
  requiereRol(ctx, 'barista', 'admin')
  validar(esquemaCambio, args)            -> id con solo digitos
  barra.cambiarEstado(id, estado)
    'no-encontrado'        -> noEncontrado()
    'transicion-invalida'  -> errorEntrada()
    'ok'                   -> pedido
```

El rol se controla antes de validar la entrada: un anonimo recibe
`UNAUTHENTICATED` aunque mande datos invalidos, y no aprende nada del formato.

Apollo ya traduce el enum (`EN_PREPARACION` -> `'preparando'`, ver `enums.ts`),
asi que el resolver y el servicio trabajan con los valores internos.

## Servicio (`src/services/barra.service.ts`)

- `TRANSICIONES`: mapa `estado -> estados siguientes`. Es la unica fuente de la regla.
- `esTransicionValida(desde, hasta)`: funcion pura, cubierta por tests unitarios.
- `listarPedidos({ mesa, estado })`: arma el `WHERE` con parametros (`$1`, `$2`),
  `ORDER BY id ASC` y `LIMIT 100` fijo (sin valores del usuario en el SQL).
- `cambiarEstado(id, estado)`: lee el estado actual, valida la transicion y hace
  `UPDATE ... WHERE id = $2 AND estado = $3`. Si otra barista lo cambio en el medio,
  el `UPDATE` no toca filas y se responde transicion invalida en vez de pisar el cambio.

## Zod

```ts
const esquemaFiltro = z.object({ mesaId: z.number().int().positive('La mesa no es valida.').nullish() });
const esquemaCambio = z.object({ id: z.string().regex(/^\d{1,9}$/, 'El pedido no es valido.') });
```

## Riesgos de seguridad

- Fallas 18-19: el rol se controla en el resolver, no en el front.
- Fallas 1-4: el filtro por mesa viaja como parametro.
- Fallas 5-7: los mensajes de error no repiten el id ni el estado recibidos.
- Falla 28: tope fijo de 100 filas hasta que entre la paginacion.
~~~~

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f6-cola-de-la-barra\tasks.md

```
# Tareas · F6 Cola de la barra

- [ ] 1. Tabla de transiciones y `esTransicionValida` en `barra.service.ts`
  - Test: `tests/unit/barra-transiciones.test.ts`
- [ ] 2. `Query.pedidos` con control de rol (CA-4, CA-5, CA-6)
  - Test: `tests/resolvers/barra.test.ts`
- [ ] 3. Filtros por estado y por mesa, del mas viejo al mas nuevo (CA-1, CA-2, CA-3, CA-7)
  - Test: `tests/resolvers/barra.test.ts`
- [ ] 4. `Mutation.cambiarEstadoPedido` con transiciones validas (CA-8, CA-9, CA-10, CA-11)
  - Test: `tests/resolvers/barra.test.ts`
- [ ] 5. Errores de id y pedido inexistente (CA-12, CA-13)
  - Test: `tests/resolvers/barra.test.ts`
- [ ] 6. Solo BARISTA y ADMIN cambian estados (CA-14)
  - Test: `tests/resolvers/barra.test.ts`
- [ ] 7. Registrar `barraResolvers` en `resolvers/index.ts`
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f6-cola-de-la-barra\proposal.md (file state is current in your context — no need to Read it back)
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f6-cola-de-la-barra\specs\cola-de-la-barra\spec.md (file state is current in your context — no need to Read it back)
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f6-cola-de-la-barra\design.md (file state is current in your context — no need to Read it back)
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f6-cola-de-la-barra\tasks.md (file state is current in your context — no need to Read it back)
```

**Bash** Commitear spec de F6

```
git add openspec && git commit -q -m "spec: F6 cola de la barra" && git log --oneline -1
```
