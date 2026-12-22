# Sesion 3 · Seguridad: fallas 27, 28 y 30

**Fecha:** 21/12/2026 · **Integrante:** Robles · **Herramienta:** Claude Code

Parte de la sesion del 21/12: las fallas observadas en `localhost`, los tests en rojo y la correccion. Aca aparecen los errores de las entradas 6 y 7 de `USO-DE-IA.md`.

Es un recorte del log de Claude Code pasado a Markdown. El numero entre corchetes es la linea del log original. Las salidas largas estan cortadas, no se incluye el razonamiento interno del agente y donde se saco algo mas dice [recorte].

---

## [1698] Agente

F10 en verde. Antes de tapar los agujeros, observo las fallas 30, 27 y 28 abiertas en localhost, que la consigna pide documentar, y escribo los tests en rojo de la 30.

**Bash** Queue F10 and observe fallas 30, 27 and 28 on localhost

```
cd ~/Documents/TP4-Ciberseguridad/tp4-cafeteria-origen; SP=<tmp>; L=$SP/logs
bash $SP/encolar.sh "feat: F10 sin N+1 con loader de pedidos por mesa (verde)" src openspec
cat > $SP/observar.mjs <<'E'
const B='http://localhost:3188/graphql';let ck='';
async function q(query,variables={},con=false){const t=performance.now();const r=await fetch(B,{method:'POST',headers:{'Content-Type':'application/json',...(con&&ck?{cookie:ck}:{})},body:JSON.stringify({query,variables}) ...
const ver=(n,r,m=420)=>console.log(`\n## ${n}\nHTTP ${r.http}, ${r.bytes} bytes, ${r.ms} ms\n${r.body.slice(0,m)}`);
await q('mutation { resetear }');
const N='mutation N($i: NuevoPedidoInput!) { crearPedido(input: $i) { id total } }';
const it=(p,c)=>({productoId:p,cantidad:c});
await q(N,{i:{mesaId:4,items:[it('5',2),it('19',1)]}});await q(N,{i:{mesaId:4,items:[it('20',3)]}});await q(N,{i:{mesaId:4,items:[it('1',1),it('10',2)]}});
const mio=JSON.parse((await q(N,{i:{mesaId:4,items:[it('19',1)]}})).body).data.crearPedido.id;
const E='query Espiar($id: ID!) { pedido(id: $id) { id mesa { numero pedidos { id total items { cantidad producto { nombre } } } } } }';
ver('F30 anonimo con el id de su pedido '+mio,await q(E,{id:mio}),700);
await q('mutation { login(usuario:"cliente", contrasena:"Cliente_Web_24!") { rol } }');ver('F30 cliente',await q(E,{id:mio},true),300);
ck='';await q('mutation { login(usuario:"barista", contrasena:"Barista_Cafe_24!") { rol } }');ver('F30 barista',await q(E,{id:mio},true),200);
const prof=n=>{let s='{ id }';for(let i=n-1;i>=0;i--)s=(i%2===0)?`{ mesa ${s} }`:`{ pedidos ${s} }`;return s};
const P=k=>{let s='{ id }';for(let i=0;i<k;i++)s=`{ mesa { pedidos ${s} } }`;return `query Profunda { pedidos ${s} }`};
for(const k of[1,2,3,4,5])ver(`F27 ${1+2*k} niveles`,await q(P(k),{},true),k===4?160:90);
ver('F28 base pedidos{id}',await q('query B { pedidos { id } }',{},true),90);
ver('F28 cara',await q('query Cara { a: pedidos { mesa { pedidos { items { producto { nombre } } } } } b: pedidos { mesa { pedidos { items { producto { nombre } } } } } }',{},true),120);
ver('F28 limit 5',await q('query L { pedidos(limit: 5) { id } }',{},true));
ver('F28 limit 1000',await q('query L { pedidos(limit: 1000) { id } }',{},true));
E
( NODE_ENV=test DB_DRIVER=pglite PORT=3188 timeout 40 node --import tsx src/server.ts >$L/srv3.txt 2>&1 ) & 
for i in $(seq 1 30); do curl -sf localhost:3188/api/salud >/dev/null && break; sleep 1; done; date; node $SP/observar.mjs | tee $L/antes.txt
```

**Bash** Write falla 30 tests and confirm they fail

```
cd ~/Documents/TP4-Ciberseguridad/tp4-cafeteria-origen; SP=<tmp>
cat > tests/seguridad/autorizacion-por-campo.test.ts <<'E'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import type { ApolloServer } from '@apollo/server';

import app from '../../src/app';
import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import * as pedidos from '../../src/services/pedidos.service';
import type { Contexto } from '../../src/graphql/contexto';
import type { Rol } from '../../src/tipos';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar, postGraphql } from '../apoyo/graphql';
import { crearUsuarioDePrueba, login } from '../apoyo/rest';

/**
 * Falla 30 · Autorizacion por campo: Mesa.pedidos es solo del personal, sin
 * importar por que operacion se llegue.
 * Spec: openspec/changes/falla-30-autorizacion-por-campo (CA-1 a CA-8).
 */

const PEDIDO_Y_MESA = /* GraphQL */ `
  query PedidoYMesa($id: ID!) {
    pedido(id: $id) { id estado mesa { numero pedidos { id total } } }
  }
`;

interface Respuesta {
  pedido: { id: string; estado: string; mesa: { numero: number; pedidos: { id: string; total: number }[] } | null };
}

const PERSONAL: Rol[] = ['barista', 'mozo', 'admin'];

let servidor: ApolloServer<Contexto>;
let propio: string;
let ajeno: string;

/** Deja ids y totales faciles de reconocer en la respuesta serializada. */
async function crearPedido(productoId: number, cantidad: number): Promise<string> {
  const resultado = await pedidos.registrar({ mesa: '4', cliente: null, items: [{ productoId, cantidad }] });
  if (resultado.tipo !== 'ok') throw new Error('no se pudo crear el pedido de prueba');
  return String(resultado.pedido.id);
}

beforeAll(async () => {
  await inicializarBase();
  await db.query("SELECT setval(pg_get_serial_sequence('pedidos', 'id'), 7000)").catch(() => undefined);
  servidor = crearServidorDePrueba();
  await servidor.start();
});

beforeEach(async () => {
  await db.query('DELETE FROM pedido_items');
  await db.query('DELETE FROM pedidos');
  propio = await crearPedido(19, 1); // $2.500
  ajeno = await crearPedido(5, 7); // $51.520
});

afterAll(async () => {
  await db.cerrar();
});

describe('Falla 30 · Mesa.pedidos solo para el personal', () => {
  test('CA-1: un anonimo recibe su pedido, pero no los de la mesa', async () => {
    const res = await ejecutar<Respuesta>(servidor, PEDIDO_Y_MESA, { id: propio }, contextoDePrueba(null));

    expect(res.data?.pedido).toEqual({ id: propio, estado: 'PENDIENTE', mesa: null });
    expect(codigoDeError(res)).toBe('UNAUTHENTICATED');
    expect(res.errors?.[0].path).toEqual(['pedido', 'mesa', 'pedidos']);
  });

  test('CA-2: un cliente recibe FORBIDDEN en el mismo campo', async () => {
    const res = await ejecutar<Respuesta>(servidor, PEDIDO_Y_MESA, { id: propio }, contextoDePrueba('cliente'));

    expect(res.data?.pedido.mesa).toBeNull();
    expect(codigoDeError(res)).toBe('FORBIDDEN');
    expect(res.errors?.[0].path).toEqual(['pedido', 'mesa', 'pedidos']);
  });

  test.each(PERSONAL)('CA-3: %s ve los dos pedidos de la mesa', async (rol) => {
    const res = await ejecutar<Respuesta>(servidor, PEDIDO_Y_MESA, { id: propio }, contextoDePrueba(rol));

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido.mesa?.pedidos.map((p) => p.id)).toEqual([ajeno, propio]);
  });

  test('CA-4: la respuesta no trae ningun dato del otro pedido', async () => {
    const res = await ejecutar<Respuesta>(servidor, PEDIDO_Y_MESA, { id: propio }, contextoDePrueba(null));

    const texto = JSON.stringify(res);
    expect(texto).toContain(`"${propio}"`);
    expect(texto).not.toContain(`"${ajeno}"`);
    expect(texto).not.toContain('51520');
  });

  test('CA-5: crearPedido no es otra puerta', async () => {
    const res = await ejecutar<{ crearPedido: { id: string; mesa: unknown } }>(
      servidor,
      'mutation Crear($input: NuevoPedidoInput!) { crearPedido(input: $input) { id mesa { pedidos { id } } } }',
      { input: { mesaId: 4, items: [{ productoId: '19', cantidad: 1 }] } },
      contextoDePrueba(null)
    );

    expect(res.data?.crearPedido.id).toMatch(/^\d+$/);
    expect(res.data?.crearPedido.mesa).toBeNull();
    expect(codigoDeError(res)).toBe('UNAUTHENTICATED');
    expect(res.errors?.[0].path).toEqual(['crearPedido', 'mesa', 'pedidos']);
  });

  test('CA-6: sin permiso no se consultan los pedidos de la mesa', async () => {
... (117 lineas mas)
```

Resultado:

```
encolado 003: feat: F10 sin N+1 con loader de pedidos por mesa (verde)
Mon Dec 21 21:11:18     2026

## F30 anonimo con el id de su pedido 4
HTTP 200, 579 bytes, 9 ms
{"data":{"pedido":{"id":"4","mesa":{"numero":4,"pedidos":[{"id":"4","total":2500,"items":[{"cantidad":1,"producto":{"nombre":"Muffin de chocolate"}}]},{"id":"3","total":13100,"items":[{"cantidad":1,"producto":{"nombre":" ...


## F30 cliente
HTTP 200, 579 bytes, 5 ms
{"data":{"pedido":{"id":"4","mesa":{"numero":4,"pedidos":[{"id":"4","total":2500,"items":[{"cantidad":1,"producto":{"nombre":"Muffin de chocolate"}}]},{"id":"3","total":13100,"items":[{"cantidad":1,"producto":{"nombre":" ...

## F30 barista
HTTP 200, 579 bytes, 5 ms
{"data":{"pedido":{"id":"4","mesa":{"numero":4,"pedidos":[{"id":"4","total":2500,"items":[{"cantidad":1,"producto":{"nombre":"Muffin de chocolate"}}]},{"id":"3","total":13100,"items":[{"cantidad":1,"p

## F27 3 niveles
HTTP 200, 291 bytes, 4 ms
{"data":{"pedidos":[{"mesa":{"pedidos":[{"id":"4"},{"id":"3"},{"id":"2"},{"id":"1"}]}},{"m

## F27 5 niveles
HTTP 200, 1187 bytes, 4 ms
{"data":{"pedidos":[{"mesa":{"pedidos":[{"mesa":{"pedidos":[{"id":"4"},{"id":"3"},{"id":"2

## F27 7 niveles
HTTP 200, 4771 bytes, 6 ms
{"data":{"pedidos":[{"mesa":{"pedidos":[{"mesa":{"pedidos":[{"mesa":{"pedidos":[{"id":"4"}

## F27 9 niveles
HTTP 200, 19107 bytes, 11 ms
... (23 lineas mas)
```

Resultado:

```
× CA-1: un anonimo recibe su pedido, pero no los de la mesa 31ms
     × CA-2: un cliente recibe FORBIDDEN en el mismo campo 6ms
     × CA-4: la respuesta no trae ningun dato del otro pedido 8ms
     × CA-5: crearPedido no es otra puerta 8ms
     × CA-6: sin permiso no se consultan los pedidos de la mesa 6ms
     × CA-8: por HTTP, sin cookie no se ve la mesa y con la cookie de la barista si 39ms
Error: PGlite is closed
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 6 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected { id: '1', estado: 'PENDIENTE', …(1) } to deeply equal { id: '1', estado: 'PENDIENTE', …(1) }
AssertionError: expected { numero: 4, pedidos: [ …(2) ] } to be null
AssertionError: expected '{"data":{"pedido":{"id":"11","estado"…' not to contain '"12"'
AssertionError: expected { pedidos: [ { id: '15' }, …(2) ] } to be null
AssertionError: expected undefined to be 'UNAUTHENTICATED' // Object.is equality
AssertionError: expected { numero: 4, pedidos: [ …(2) ] } to be null
 Test Files  1 failed | 1 passed (2)
      Tests  6 failed | 6 passed (12)
```

## [1728] Agente

La falla 30 se ve clarísima: un anónimo con su pedido lee los otros tres de la mesa. Y en la 27 la respuesta se cuadruplica cada dos niveles, con solo 4 pedidos. Corrijo la 30.

**Bash** Fix falla 30, verify and queue commits

```
cd ~/Documents/TP4-Ciberseguridad/tp4-cafeteria-origen; SP=<tmp>
node -e '
const ed=require(process.argv[1]);
ed("tests/seguridad/autorizacion-por-campo.test.ts",[["afterAll(async () => {\n  await db.cerrar();\n});\n\n",""],["import { afterAll, beforeAll,","import { beforeAll,"]]);' $SP/f10.js
npx vitest run tests/seguridad/autorizacion-por-campo.test.ts 2>&1 | grep -E "Unhandled|closed|Tests |Test Files"
bash $SP/encolar.sh "test: falla 30 autorizacion por campo (rojo)" tests
node -e '
const ed=require(process.argv[1]),fs=require("fs");
ed("src/graphql/autorizacion.ts",[["/** Devuelve el usuario de la sesión o lanza UNAUTHENTICATED. */","/** Roles que pueden ver los pedidos de todas las mesas. */\nexport const ROLES_PERSONAL: readonly Rol[] = [\u0027bar ...
ed("src/graphql/resolvers/mesa.ts",[["    pedidos: (mesa, args, ctx) =>\n      ctx.loaders.pedidosPorMesa.load({ mesa: mesa.numero, estado: args.estado ?? null }),\n","    pedidos: (mesa, args, ctx) => {\n      // Falla  ...
["import type { MesaModelo } from \u0027../modelos\u0027;","import { requiereRol, ROLES_PERSONAL } from \u0027../autorizacion\u0027;\nimport type { MesaModelo } from \u0027../modelos\u0027;"],
[" * openspec/changes/f10-sin-n-mas-1 (Mesa.pedidos).\n"," * openspec/changes/f10-sin-n-mas-1 (Mesa.pedidos) y\n * openspec/changes/falla-30-autorizacion-por-campo (quien puede verlos).\n"]]);
const f="openspec/changes/falla-30-autorizacion-por-campo/tasks.md";let t=fs.readFileSync(f,"utf8");fs.writeFileSync(f,t.replace(/- \[ \] ([1-7])\./g,"- [x] $1."));' $SP/f10.js
npx tsc --noEmit | head; npx vitest run tests/seguridad/autorizacion-por-campo.test.ts tests/seguridad/campos-publicos.test.ts tests/resolvers/mesa-pedidos.test.ts tests/integracion/n-mas-1.test.ts 2>&1 | grep -E "×|Erro ...
bash $SP/encolar.sh "feat: falla 30 autorizacion por campo (verde)" src openspec
cat tests/apoyo/rest.ts | sed -n 150,200p; grep -n "comentarios" docker/initdb/01-esquema.sql; grep -n "MAX_ITEMS_PEDIDO\|MAX_CANTIDAD" src/validacion.ts; cat tests/unit/graphql-validacion.test.ts | head -30; grep -rn "c ...
```

Resultado:

```
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 6 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  1 failed (1)
      Tests  6 failed | 4 passed (10)
encolado 004: test: falla 30 autorizacion por campo (rojo)
 Test Files  4 passed (4)
      Tests  23 passed (23)
encolado 005: feat: falla 30 autorizacion por campo (verde)
    valor = await bcrypt.hash(password, 12);
  }

  await db.query(
    `INSERT INTO usuarios (username, password, rol, nombre)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (username) DO UPDATE SET password = EXCLUDED.password, rol = EXCLUDED.rol`,
    [username, valor, rol, 'Usuario de prueba']
  );

  const res = await login(agente(), username, password);
  const { rows } = await db.query<{ id: number }>('SELECT id FROM usuarios WHERE username = $1', [username]);

  const id: number | null = rows[0] ? rows[0].id : null;
  return { res, id, hash: usaHash };
}

/** Elimina un usuario de prueba de la base. */
export async function borrarUsuarioDePrueba(username: string): Promise<void> {
  await db.query('DELETE FROM usuarios WHERE username = $1', [username]);
}

/**
... (71 lineas mas)
```

**Bash** Fix the spec gaps and write tests for fallas 27 and 28

```
cd ~/Documents/TP4-Ciberseguridad/tp4-cafeteria-origen; SP=<tmp>
cat > $SP/spec28.js <<'E'
const ed=require('./f10.js'),d='openspec/changes/falla-27-28-profundidad-y-costo/';
ed(d+'design.md',[
["- `limit` se toma del literal o de la variable; si no viene, del valor por defecto del\n  esquema.","- `limit` se toma del literal o de la variable. Si la variable no viene, se usa el valor\n  por defecto que declara l ...
["Una lista que no tiene ni `limit` ni entrada cuenta como `MAX_COSTO`\n  (rechaza siempre)","Una lista que no tiene ni `limit` ni entrada cuenta como `MAX_COSTO + 1`\n  (rechaza siempre: con `MAX_COSTO` justo, una lista ...
ed(d+'specs/profundidad-y-costo/spec.md',[
["- **Entonces** la primera recibe `TOO_MANY_REQUESTS` y la segunda responde sin errores\n","- **Entonces** la primera recibe `TOO_MANY_REQUESTS` y la segunda responde sin errores\n- **Y** si no se mandan variables pero  ...
["  `extra: [Producto!]!` en `Query` aparece `Query.extra`\n","  `extra: [Producto!]!` en `Query` aparece `Query.extra`, y `{ extra { id } }` cuesta más\n  de 10.000\n"]]);
E
node $SP/spec28.js && git diff --stat && bash $SP/encolar.sh "spec: corrige CA-10 y CA-13 de las fallas 27 y 28" openspec
cat > tests/unit/limite-profundidad.test.ts <<'E'
import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { buildSchema, parse, validate } from 'graphql';

import { MAX_PROFUNDIDAD, limiteDeProfundidad } from '../../src/graphql/seguridad';

/** Falla 27. Spec: openspec/changes/falla-27-28-profundidad-y-costo (CA-3 y CA-6). */

const esquema = buildSchema(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'graphql', 'schema.graphql'), 'utf8'));
const MENSAJE = 'La consulta es demasiado profunda (máximo 6 niveles).';

function errores(documento: string): string[] {
  return validate(esquema, parse(documento), [limiteDeProfundidad()]).map((e) => e.message);
}

describe('limiteDeProfundidad', () => {
  test('el maximo es 6', () => {
    expect(MAX_PROFUNDIDAD).toBe(6);
  });

  test('CA-3: los fragmentos no suman niveles, pero sus campos si cuentan', () => {
    const seis = `
      query Seis { pedido(id: "1") { ...DelPedido } }
      fragment DelPedido on Pedido { mesa { pedidos { ...ConMesa } } }
      fragment ConMesa on Pedido { mesa { ... on Mesa { pedidos { mesa { numero } } } } }
    `;
    const siete = `
      query Siete { pedido(id: "1") { ...DelPedido } }
      fragment DelPedido on Pedido { mesa { pedidos { ...ConMesa } } }
      fragment ConMesa on Pedido { mesa { ... on Mesa { pedidos { mesa { pedidos { id } } } } } }
    `;
    expect(errores(seis)).toEqual([]);
    expect(errores(siete)).toEqual([MENSAJE]);
  });

  test('CA-6: 30 fragmentos que usan dos veces al siguiente se validan en menos de un segundo', () => {
    const fragmentos = Array.from({ length: 30 }, (_, i) =>
      i === 29 ? 'fragment F29 on Query { __typename }' : `fragment F${i} on Query { ...F${i + 1} ...F${i + 1} }`
    );
    const inicio = performance.now();
    expect(errores(`query Encadenada { ...F0 } ${fragmentos.join('\n')}`)).toEqual([]);
    expect(performance.now() - inicio).toBeLessThan(1000);
  });
});
E
cat > tests/unit/costo.test.ts <<'E'
import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { Kind, buildSchema, parse, type FragmentDefinitionNode, type GraphQLSchema, type OperationDefinitionNode } from 'graphql';

import { MAX_COSTO, calcularCosto, listasSinTamanio } from '../../src/graphql/seguridad';

/** Falla 28. Spec: openspec/changes/falla-27-28-profundidad-y-costo (CA-8, CA-13 y CA-14). */

const SDL = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'graphql', 'schema.graphql'), 'utf8');
const esquema = buildSchema(SDL);

function costo(documento: string, schema: GraphQLSchema = esquema): number {
  const { definitions } = parse(documento);
  const operacion = definitions.find((d): d is OperationDefinitionNode => d.kind === Kind.OPERATION_DEFINITION);
  if (!operacion) throw new Error('falta la operacion');
  const fragmentos: Record<string, FragmentDefinitionNode> = {};
  for (const d of definitions) if (d.kind === Kind.FRAGMENT_DEFINITION) fragmentos[d.name.value] = d;
  return calcularCosto(schema, operacion, fragmentos, {});
}

describe('calcularCosto', () => {
  test('el maximo es 10.000', () => {
    expect(MAX_COSTO).toBe(10_000);
  });

  test.each([
    ['un pedido', 'query Uno { pedido(id: "1") { id estado } }', 1],
    ['PedidosDelPanel', 'query PedidosDelPanel { pedidos { id estado total creadoEn mesa { numero } } }', 200],
    [
      'ColaDeLaBarra',
      `query ColaDeLaBarra {
        pendientes: pedidos(estado: PENDIENTE) { ...PedidoDeLaBarra }
        enPreparacion: pedidos(estado: EN_PREPARACION) { ...PedidoDeLaBarra }
      }
      fragment PedidoDeLaBarra on Pedido { id mesa { numero } items { cantidad producto { nombre } } }`,
      8_400,
    ],
    ['dos niveles de mesa', 'query Dos { pedido(id: "1") { mesa { pedidos { mesa { pedidos { id } } } } } }', 442],
    [
      'dos niveles con limit 100',
      'query Cara { pedido(id: "1") { mesa { pedidos(limit: 100) { mesa { pedidos(limit: 100) { id } } } } } }',
      10_202,
    ],
  ])('CA-8: %s', (_nombre, documento, esperado) => {
    expect(costo(documento)).toBe(esperado);
  });

  test('CA-13: todas las listas del esquema tienen un tamanio', () => {
    expect(listasSinTamanio(esquema)).toEqual([]);
  });
... (410 lineas mas)
```

Resultado:

```
openspec/changes/falla-27-28-profundidad-y-costo/design.md       | 9 +++++----
 .../specs/profundidad-y-costo/spec.md                            | 5 ++++-
 2 files changed, 9 insertions(+), 5 deletions(-)
encolado 006: spec: corrige CA-10 y CA-13 de las fallas 27 y 28
     × el maximo es 6 6ms
     × CA-3: los fragmentos no suman niveles, pero sus campos si cuentan 1ms
     × CA-6: 30 fragmentos que usan dos veces al siguiente se validan en menos de un segundo 1ms
     × el maximo es 10.000 7ms
     × CA-8: un pedido 1ms
     × CA-8: PedidosDelPanel 0ms
     × CA-8: ColaDeLaBarra 1ms
     × CA-8: dos niveles de mesa 0ms
     × CA-8: dos niveles con limit 100 1ms
     × CA-13: todas las listas del esquema tienen un tamanio 0ms
     × CA-13: una lista nueva sin tamanio se informa y se rechaza siempre 3ms
     × CA-14: 30 fragmentos que usan dos veces al siguiente se calculan en menos de un segundo 1ms
     × CA-2: siete niveles se rechazan sin consultar la base 12ms
     × CA-3: repartir la consulta en fragmentos no esquiva el limite 7ms
     × CA-9: una operacion de mas de 10.000 se rechaza sin consultar la base 22ms
     × CA-10: el limit que llega en las variables tambien cuenta 5ms
     × CA-10: el valor por defecto de la variable tampoco esquiva el costo 6ms
     × CA-11: cada alias suma su costo 20ms
     × CA-12: una mutacion demasiado costosa no guarda nada 4ms
     × CA-16: limit y offset traen una pagina 19ms
     × CA-20: un null explicito usa el valor por defecto 7ms
     × CA-21: primero se controla el rol y despues el limit 6ms
     × CA-17: trae 20 por defecto, de la mas nueva a la mas vieja, y se puede paginar 14ms
     × CA-18: cada mesa trae su pagina y sale todo en una consulta 4ms
     × CA-19: Query.pedidos 4ms
     × CA-19: Query.resenas 3ms
... (6 lineas mas)
```

_[recorte: mensajes sobre como firmar y cuando subir los commits]_

**Bash** Implement depth, cost and pagination limits

```
cd ~/Documents/TP4-Ciberseguridad/tp4-cafeteria-origen; SP=<tmp>; date
cat > $SP/f28.js <<'E'
const ed=require('./f10.js'),fs=require('fs');
ed('src/graphql/schema.graphql',[
[`  "Solo personal (BARISTA, MOZO, ADMIN). Ver falla 30."
  pedidos(estado: EstadoPedido): [Pedido!]!`,`  "Solo personal (BARISTA, MOZO, ADMIN). Del más nuevo al más viejo. limit de 1 a 100."
  pedidos(estado: EstadoPedido, limit: Int = 20, offset: Int = 0): [Pedido!]!`],
[`  "BARISTA, MOZO, ADMIN."
  pedidos(mesaId: Int, estado: EstadoPedido): [Pedido!]!
  resenas: [Resena!]!`,`  "BARISTA, MOZO, ADMIN. Del más viejo al más nuevo. limit de 1 a 100."
  pedidos(mesaId: Int, estado: EstadoPedido, limit: Int = 100, offset: Int = 0): [Pedido!]!
  "De la más nueva a la más vieja. limit de 1 a 100."
  resenas(limit: Int = 20, offset: Int = 0): [Resena!]!`]]);
ed('src/graphql/validacion.ts',[["z.config(z.locales.es());\n",`z.config(z.locales.es());

/** Falla 28: tamanio maximo de una pagina y desplazamiento maximo. */
export const MAX_LIMIT = 100;
export const MAX_OFFSET = 10_000;

const MENSAJE_LIMIT = \`El límite tiene que estar entre 1 y \${MAX_LIMIT}.\`;
const MENSAJE_OFFSET = \`El desplazamiento tiene que estar entre 0 y \${MAX_OFFSET}.\`;

/**
 * \`limit\` y \`offset\` de una lista paginada. El \`nullish\` hace falta porque un
 * null explicito no usa el valor por defecto del esquema.
 */
export function esquemaPagina(limitPorDefecto: number) {
  return z.object({
    limit: z
      .number()
      .int(MENSAJE_LIMIT)
      .min(1, MENSAJE_LIMIT)
      .max(MAX_LIMIT, MENSAJE_LIMIT)
      .nullish()
      .transform((valor) => valor ?? limitPorDefecto),
    offset: z
      .number()
      .int(MENSAJE_OFFSET)
      .min(0, MENSAJE_OFFSET)
      .max(MAX_OFFSET, MENSAJE_OFFSET)
      .nullish()
      .transform((valor) => valor ?? 0),
  });
}
`]]);
ed('src/graphql/resolvers/barra.ts',[
["import { validar } from '../validacion';","import { esquemaPagina, validar } from '../validacion';"],
["const esquemaFiltro = z.object({\n","// Pagina de 100 por defecto: la cola de la barra se ve entera (falla 28).\nconst esquemaFiltro = esquemaPagina(100).extend({\n"],
["      const { mesaId } = validar(esquemaFiltro, { mesaId: args.mesaId });","      const { mesaId, limit, offset } = validar(esquemaFiltro, {\n        mesaId: args.mesaId,\n        limit: args.limit,\n        offset: ar ...
["        estado: args.estado ?? null,\n      });","        estado: args.estado ?? null,\n        limit,\n        offset,\n      });"]]);
ed('src/services/barra.service.ts',[
["/** Tope fijo de filas hasta que entre la paginacion de la falla 28. */\nconst MAX_PEDIDOS = 100;","/** Tope de filas por pagina. El resolver ya lo valida; aca se asegura igual. */\nconst MAX_PEDIDOS = 100;"],
["  estado?: string | null;\n}","  estado?: string | null;\n  limit?: number;\n  offset?: number;\n}"],
["      LIMIT $3`,\n    [filtro.mesa || null, filtro.estado || null, MAX_PEDIDOS]","      LIMIT $3 OFFSET $4`,\n    [filtro.mesa || null, filtro.estado || null, Math.min(filtro.limit ?? MAX_PEDIDOS, MAX_PEDIDOS), filtro. ...
ed('src/graphql/resolvers/resena.ts',[
["import { validar } from '../validacion';","import { esquemaPagina, validar } from '../validacion';"],
["export const resenaResolvers","const esquemaListado = esquemaPagina(20);\n\nexport const resenaResolvers"],
["    resenas: () => comentarios.listar(),","    resenas: (_padre, args) => comentarios.listar(validar(esquemaListado, { limit: args.limit, offset: args.offset })),"]]);
ed('src/services/comentarios.service.ts',[
["/** Lista todos los comentarios, del más nuevo al más viejo. */\nexport async function listar(): Promise<Comentario[]> {","/** Lista una pagina de comentarios, del más nuevo al más viejo. */\nexport async function list ...
["    'SELECT * FROM comentarios ORDER BY id DESC'\n","    'SELECT * FROM comentarios ORDER BY id DESC LIMIT $1 OFFSET $2',\n    [limit, offset]\n"]]);
ed('src/services/catalogo.service.ts',[
["/** Lista productos aplicando los filtros del menu. */","/** Tope de productos por consulta (falla 28). El catalogo tiene 20. */\nexport const MAX_PRODUCTOS = 100;\n\n/** Lista productos aplicando los filtros del menu. ...
["  sql += ' ORDER BY tipo, variedad NULLS FIRST, id';","  params.push(MAX_PRODUCTOS);\n  sql += ' ORDER BY tipo, variedad NULLS FIRST, id LIMIT $' + params.length;"]]);
ed('src/services/pedidos.service.ts',[
["/** Mesa y estado (null = todos) de los que se piden los pedidos (F10). */","/** Mesa, estado (null = todos) y pagina de los pedidos que se piden (F10 y falla 28). */"],
["  mesa: number;\n  estado: string | null;\n}\n\n/** Fila de","  mesa: number;\n  estado: string | null;\n  limit: number;\n  offset: number;\n}\n\n/** Fila de"],
["/** Tope de pedidos por mesa en Mesa.pedidos. */\nexport const MAX_PEDIDOS_POR_MESA = 20;\n\n",""],
[" * viejo. El tope se aplica a cada mesa y no al total."," * viejo. La pagina se aplica a cada mesa y no al total."],
["`SELECT *\n       FROM (SELECT p.*, k.orden::int AS orden,","`SELECT *\n       FROM (SELECT p.*, k.orden::int AS orden, k.desde, k.cantidad,"],
["unnest($1::text[], $2::text[]) WITH ORDINALITY AS k(mesa, estado, orden)","unnest($1::text[], $2::text[], $3::int[], $4::int[])\n                    WITH ORDINALITY AS k(mesa, estado, cantidad, desde, orden)"],
["      WHERE n <= $3\n","      WHERE n > desde AND n <= desde + cantidad\n"],
["    [claves.map((c) => String(c.mesa)), claves.map((c) => c.estado), MAX_PEDIDOS_POR_MESA]","    [\n      claves.map((c) => String(c.mesa)),\n      claves.map((c) => c.estado),\n      claves.map((c) => c.limit),\n      ...
ed('src/graphql/loaders.ts',[
["{ cacheKeyFn: ({ mesa, estado }) => `${mesa}|${estado ?? ''}` }","{ cacheKeyFn: ({ mesa, estado, limit, offset }) => `${mesa}|${estado ?? ''}|${limit}|${offset}` }"],
["Pedidos de cada mesa, con filtro de estado opcional (F10)","Pedidos de cada mesa, con filtro de estado opcional y paginados (F10)"]]);
ed('src/graphql/resolvers/mesa.ts',[
["      return ctx.loaders.pedidosPorMesa.load({ mesa: mesa.numero, estado: args.estado ?? null });","      const { limit, offset } = validar(esquemaListado, { limit: args.limit, offset: args.offset });\n      return ctx ...
["import type { MesaModelo } from '../modelos';","import type { MesaModelo } from '../modelos';\nimport { esquemaPagina, validar } from '../validacion';"],
["export const mesaResolvers","const esquemaListado = esquemaPagina(20);\n\nexport const mesaResolvers"]]);
ed('src/graphql/seguridad.ts',[
["import { GraphQLError, type GraphQLFormattedError, type ValidationRule } from 'graphql';\n\nimport { CODIGOS } from './errores';",`import type { ApolloServerPlugin } from '@apollo/server';
import {
  GraphQLError,
  Kind,
  getNamedType,
  getNullableType,
  isCompositeType,
  isInterfaceType,
  isListType,
  isObjectType,
  type DocumentNode,
  type FragmentDefinitionNode,
  type GraphQLField,
  type GraphQLFormattedError,
  type GraphQLNamedType,
  type GraphQLSchema,
  type FieldNode,
  type OperationDefinitionNode,
  type SelectionSetNode,
  type ValidationRule,
} from 'graphql';

import type { Contexto } from './contexto';
import { CODIGOS, demasiadosIntentos } from './errores';
import { MAX_LIMIT } from './validacion';
import { MAX_PRODUCTOS } from '../services/catalogo.service';
import { MAX_ITEMS_PEDIDO } from '../validacion';`],
["export const reglasDeValidacion: ValidationRule[] = [limiteDeAlias()];",`/** Falla 27: niveles maximos de una operacion. El campo raiz es el nivel 0. */
export const MAX_PROFUNDIDAD = 6;
... (187 lineas mas)
```

Resultado:

```
Mon Dec 21 21:14:20     2026
src/graphql/seguridad.ts(240,45): error TS2345: Argument of type 'OperationDefinitionNode | undefined' is not assignable to parameter of type 'OperationDefinitionNode'.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
     × CA-1: seis niveles se aceptan 24ms
     × CA-3: repartir la consulta en fragmentos no esquiva el limite 7ms
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Mutation" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
[graphql] error no previsto en (sin path) Error: Cannot use GraphQLObjectType "Query" from another module or realm.
     × CA-9: una operacion de mas de 10.000 se rechaza sin consultar la base 26ms
     × CA-10: el limit que llega en las variables tambien cuenta 5ms
     × CA-10: el valor por defecto de la variable tampoco esquiva el costo 4ms
     × CA-11: cada alias suma su costo 6ms
     × CA-12: una mutacion demasiado costosa no guarda nada 4ms
     × CA-22: app.js puede mandar Menu 5ms
     × CA-22: app.js puede mandar Resenas 4ms
     × CA-22: barra.js puede mandar ColaDeLaBarra 5ms
     × CA-22: admin.js puede mandar PedidosDelPanel 5ms
     × CA-22: admin.js puede mandar CatalogoDelPanel 4ms
     × CA-22: admin.js puede mandar UsuariosDelPanel 5ms
     × CA-22: admin.js puede mandar ReportePorOrigen 5ms
... (39 lineas mas)
```

**Bash** Fix duplicate graphql module, run suites and re-observe fallas

```
cd ~/Documents/TP4-Ciberseguridad/tp4-cafeteria-origen; SP=<tmp>; L=$SP/logs
cat > $SP/fix.js <<'E'
const ed=require('./f10.js');
ed('src/graphql/seguridad.ts',[["        const costo = calcularCosto(schema, operation,","        if (!operation) return;\n        const costo = calcularCosto(schema, operation,"]]);
ed('vitest.config.ts',[["import { defineConfig } from 'vitest/config';","import path from 'path';\nimport { defineConfig } from 'vitest/config';"],
["export default defineConfig({\n","export default defineConfig({\n  resolve: {\n    // Una sola copia de graphql, la misma que usa Apollo. Si no, Vite toma\n    // index.mjs para nuestro codigo e isObjectType() no recon ...
E
node $SP/fix.js; npm run typecheck 2>&1 | grep -E "error" | head
( npm test >$L/a1.txt 2>&1 ) & A=$!
( NODE_ENV=test DB_DRIVER=pglite PORT=3188 timeout 45 node --import tsx src/server.ts >$L/srv4.txt 2>&1 ) &
for i in $(seq 1 30); do curl -sf localhost:3188/api/salud >/dev/null && break; sleep 1; done; node $SP/observar.mjs | tee $L/despues.txt | cut -c1-330
wait $A; grep -E "×|Error:|Tests |Test Files|exit code" $L/a1.txt; npm run test:seguridad 2>&1 | grep -E "×|Error:|Tests |Test Files|exit code"; npm run check:security 2>&1 | grep -E "✘|→|controles"; date; cat <tmp>
```

Resultado:

```
## F30 anonimo con el id de su pedido 4
HTTP 200, 206 bytes, 7 ms
{"errors":[{"message":"Necesitás iniciar sesión.","locations":[{"line":1,"column":61}],"path":["pedido","mesa","pedidos"],"extensions":{"code":"UNAUTHENTICATED"}}],"data":{"pedido":{"id":"4","mesa":null}}}


## F30 cliente
HTTP 200, 213 bytes, 3 ms
{"errors":[{"message":"No tenés permisos para esta operación.","locations":[{"line":1,"column":61}],"path":["pedido","mesa","pedidos"],"extensions":{"code":"FORBIDDEN"}}],"data":{"pedido":{"id":"4","mesa":null}}}


## F30 barista
HTTP 200, 579 bytes, 8 ms
{"data":{"pedido":{"id":"4","mesa":{"numero":4,"pedidos":[{"id":"4","total":2500,"items":[{"cantidad":1,"producto":{"nombre":"Muffin de chocolate"}}]},{"id":"3","total":13100,"items":[{"cantidad":1,"p

## F27 3 niveles
HTTP 200, 291 bytes, 5 ms
{"data":{"pedidos":[{"mesa":{"pedidos":[{"id":"4"},{"id":"3"},{"id":"2"},{"id":"1"}]}},{"m

## F27 5 niveles
HTTP 500, 118 bytes, 2 ms
{"errors":[{"message":"La consulta es demasiado costosa (máximo 10000).","extensions":{"co

## F27 7 niveles
HTTP 400, 167 bytes, 5 ms
{"errors":[{"message":"La consulta es demasiado profunda (máximo 6 niveles).","locations":

## F27 9 niveles
HTTP 400, 167 bytes, 2 ms
{"errors":[{"message":"La consulta es demasiado profunda (máximo 6 niveles).","locations":[{"line":1,"column":1}],"extensions":{"code":"GRAPHQL_VALIDATION_FAILE

... (31 lineas mas)
```

**Bash** Add CA-24, queue commits and list REST tests to migrate

```
cd ~/Documents/TP4-Ciberseguridad/tp4-cafeteria-origen; SP=<tmp>; L=$SP/logs
cat > $SP/ca24.js <<'E'
const ed=require('./f10.js'),d='openspec/changes/falla-27-28-profundidad-y-costo/';
ed(d+'specs/profundidad-y-costo/spec.md',[["### Requirement: Paginación con un limit máximo de 100",`#### Scenario: CA-24 por HTTP el rechazo no parece una caída del servidor
- **Dado** la app levantada con Supertest
- **Cuando** se manda por \`POST /graphql\` una consulta de más de 10.000
- **Entonces** responde HTTP 429, y no 500, con \`TOO_MANY_REQUESTS\` en \`errors\`

### Requirement: Paginación con un limit máximo de 100`]]);
ed(d+'tasks.md',[["CA-12)\n  - Test: `tests/seguridad/costo.test.ts`","CA-12 y CA-24)\n  - Test: `tests/seguridad/costo.test.ts`"]]);
E
sed -i 's/(CA-9 a CA-12 y CA-24)/&/' $SP/ca24.js; grep -n "CA-9 a CA-12" openspec/changes/falla-27-28-profundidad-y-costo/tasks.md
node $SP/ca24.js; bash $SP/encolar.sh "spec: CA-24 de la falla 28, codigo HTTP del rechazo por costo" openspec/changes/falla-27-28-profundidad-y-costo/specs
cat > $SP/ca24t.js <<'E'
const ed=require('./f10.js');
ed('tests/seguridad/costo.test.ts',[
["import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';\n","import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';\nimport request from 'supertest';\n"],
["import * as db from '../../src/db';","import app from '../../src/app';\nimport * as db from '../../src/db';"],
["crearServidorDePrueba, ejecutar } from","crearServidorDePrueba, ejecutar, postGraphql } from"],
["(CA-9 a CA-12 y CA-22).","(CA-9 a CA-12, CA-22 y CA-24)."],
["    expect(rows[0].n).toBe(1);\n  });\n","    expect(rows[0].n).toBe(1);\n  });\n\n  test('CA-24: por HTTP responde 429 y no 500', async () => {\n    const lista = 'pedidos { items { producto { nombre } } }';\n    cons ...
E
node $SP/ca24t.js; npx vitest run tests/seguridad/costo.test.ts 2>&1 | grep -E "×|AssertionError|Tests "
bash $SP/encolar.sh "test: CA-24 el rechazo por costo responde 429 (rojo)" tests
cat > $SP/ca24f.js <<'E'
const ed=require('./f10.js');
ed('src/graphql/seguridad.ts',[["        if (costo > MAX_COSTO) throw demasiadosIntentos(`La consulta es demasiado costosa (máximo ${MAX_COSTO}).`);","        if (costo <= MAX_COSTO) return;\n        const error = demasi ...
E
node $SP/ca24f.js; npm run typecheck 2>&1 | grep error; npx vitest run tests/seguridad tests/resolvers/paginacion.test.ts tests/unit/costo.test.ts 2>&1 | grep -E "×|AssertionError|Tests |exit code"
bash $SP/encolar.sh "feat: fallas 27 y 28 profundidad, costo y paginacion (verde)" src openspec vitest.config.ts
sed -n '/^describe/,$p' tests/seguridad/tp4.test.ts | grep -nE "/api/(productos|pedidos|reportes|comentarios|auth|admin)|test\(|describe\(" ; grep -nE "test\(" tests/integracion/{pedidos,productos,reportes}.test.ts tests ...
```

Resultado:

```
13:- [x] 5. Plugin `limiteDeCosto` en el servidor (CA-9 a CA-12)
encolado 008: spec: CA-24 de la falla 28, codigo HTTP del rechazo por costo
     × CA-24: por HTTP responde 429 y no 500 44ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected 500 to be 429 // Object.is equality
      Tests  1 failed | 12 passed (13)
encolado 009: test: CA-24 el rechazo por costo responde 429 (rojo)
      Tests  122 passed (122)
encolado 010: feat: fallas 27 y 28 profundidad, costo y paginacion (verde)
1:describe('Seguridad · Inyección SQL', () => {
6:  test('la búsqueda del catálogo NO se puede ampliar con SQL', async () => {
8:    const res = await agente().get(`/api/productos?q=${encodeURIComponent(payload)}`);
21:  test('el filtro por origen NO se puede ampliar con SQL', async () => {
23:      `/api/productos?variedad=${encodeURIComponent("Colombia' OR '1'='1")}`
35:  test('el filtro por mesa NO se puede ampliar con SQL', async () => {
37:      `/api/pedidos?mesa=${encodeURIComponent("' OR '1'='1")}`
49:  test('el reporte por origen NO filtra otras tablas con UNION', async () => {
51:      `/api/reportes/ventas-por-variedad?variedad=${encodeURIComponent(
71:  test('la aplicación NO se conecta con un superusuario de la base', async () => {
86:describe('Seguridad · Cross-Site Scripting', () => {
91:  test('el servidor NO devuelve HTML sin escapar en los errores', async () => {
93:    const res = await agente().get(`/api/productos/${encodeURIComponent(payload)}`);
97:      !/<script/i.test(texto),
102:  test('el login NO devuelve HTML sin escapar en el mensaje de error', async () => {
107:      !/<img/i.test(texto),
112:  test('el cliente NO inserta datos con innerHTML', () => {
120:      if (/DOMPurify/i.test(contenido)) continue;
121:      if (/\.innerHTML\s*=/.test(contenido)) {
136:describe('Seguridad · CSRF', () => {
145:  test('existe un token anti-CSRF y las peticiones sin token se rechazan', async () => {
... (116 lineas mas)
```

_[1846] [la herramienta resumio la conversacion anterior]_
