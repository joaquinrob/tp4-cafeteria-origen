# Sesion 2 · Implementacion con TDD de F6 y F7

**Fecha:** 8/12/2026 · **Integrante:** Robles · **Herramienta:** Claude Code

Segunda parte de la sesion del 8/12: tests en rojo, implementacion y verde de F6 y F7. Aca aparece el error de la entrada 4 de `USO-DE-IA.md`.

Es un recorte del log de Claude Code pasado a Markdown. El numero entre corchetes es la linea del log original. Las salidas largas estan cortadas, no se incluye el razonamiento interno del agente y donde se saco algo mas dice [recorte].

---

Resultado:

```
warning: in the working copy of 'openspec/changes/f6-cola-de-la-barra/design.md', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'openspec/changes/f6-cola-de-la-barra/proposal.md', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'openspec/changes/f6-cola-de-la-barra/specs/cola-de-la-barra/spec.md', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'openspec/changes/f6-cola-de-la-barra/tasks.md', LF will be replaced by CRLF the next time Git touches it
3e81eb6 spec: F6 cola de la barra
```

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\tests\unit\barra-transiciones.test.ts

```
import { describe, expect, test } from 'vitest';

import { esTransicionValida, TRANSICIONES } from '../../src/services/barra.service';

// Valores internos de la base (ver src/graphql/resolvers/enums.ts):
// PENDIENTE = abierto, EN_PREPARACION = preparando, LISTO = listo,
// ENTREGADO = entregado, CANCELADO = cancelado.

describe('F6 · transiciones de estado del pedido', () => {
  test.each([
    ['abierto', 'preparando'],
    ['preparando', 'listo'],
    ['listo', 'entregado'],
    ['abierto', 'cancelado'],
  ])('CA-8/CA-9/CA-10: acepta %s -> %s', (desde, hasta) => {
    expect(esTransicionValida(desde, hasta)).toBe(true);
  });

  test.each([
    ['abierto', 'listo'],
    ['abierto', 'entregado'],
    ['preparando', 'cancelado'],
    ['preparando', 'abierto'],
    ['listo', 'preparando'],
    ['listo', 'cancelado'],
    ['entregado', 'abierto'],
    ['entregado', 'cancelado'],
    ['cancelado', 'abierto'],
    ['cancelado', 'preparando'],
  ])('CA-11: rechaza %s -> %s', (desde, hasta) => {
    expect(esTransicionValida(desde, hasta)).toBe(false);
  });

  test('CA-11: rechaza quedarse en el mismo estado', () => {
    for (const estado of Object.keys(TRANSICIONES)) {
      expect(esTransicionValida(estado, estado)).toBe(false);
    }
  });

  test('CA-11: rechaza estados que no existen', () => {
    expect(esTransicionValida('abierto', 'volando')).toBe(false);
    expect(esTransicionValida('volando', 'listo')).toBe(false);
    expect(esTransicionValida('__proto__', 'listo')).toBe(false);
  });

  test('ENTREGADO y CANCELADO son estados finales', () => {
    expect(TRANSICIONES.entregado).toEqual([]);
    expect(TRANSICIONES.cancelado).toEqual([]);
  });
});
```

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\tests\resolvers\barra.test.ts

```
import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import * as pedidosService from '../../src/services/pedidos.service';
import type { Contexto } from '../../src/graphql/contexto';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

const PEDIDOS = /* GraphQL */ `
  query PedidosDeLaBarra($mesaId: Int, $estado: EstadoPedido) {
    pedidos(mesaId: $mesaId, estado: $estado) {
      id
      estado
    }
  }
`;

const CAMBIAR_ESTADO = /* GraphQL */ `
  mutation CambiarEstadoPedido($id: ID!, $estado: EstadoPedido!) {
    cambiarEstadoPedido(id: $id, estado: $estado) {
      id
      estado
    }
  }
`;

interface PedidoMinimo {
  id: string;
  estado: string;
}

let servidor: ApolloServer<Contexto>;
let productoId: number;

/** Crea un pedido con el servicio del TP4 y lo deja en el estado pedido. */
async function crearPedido(mesa: string, estado = 'abierto'): Promise<string> {
  const pedido = await pedidosService.crear({ mesa, cliente: '', items: [{ productoId, cantidad: 1 }] });
  if (!pedido) throw new Error('no se pudo crear el pedido de prueba');
  if (estado !== 'abierto') {
    await db.query('UPDATE pedidos SET estado = $1 WHERE id = $2', [estado, pedido.id]);
  }
  return String(pedido.id);
}

async function estadoEnLaBase(id: string): Promise<string | undefined> {
  const { rows } = await db.query<{ estado: string }>('SELECT estado FROM pedidos WHERE id = $1', [id]);
  return rows[0]?.estado;
}

function listar(variables: Record<string, unknown>, rol: Parameters<typeof contextoDePrueba>[0]) {
  return ejecutar<{ pedidos: PedidoMinimo[] }>(servidor, PEDIDOS, variables, contextoDePrueba(rol));
}

function cambiar(id: string, estado: string, rol: Parameters<typeof contextoDePrueba>[0]) {
  return ejecutar<{ cambiarEstadoPedido: PedidoMinimo }>(servidor, CAMBIAR_ESTADO, { id, estado }, contextoDePrueba(rol));
}

beforeAll(async () => {
  await inicializarBase();
  const { rows } = await db.query<{ id: number }>('SELECT id FROM productos WHERE activo = true ORDER BY id LIMIT 1');
  productoId = rows[0].id;
  servidor = crearServidorDePrueba();
  await servidor.start();
});

describe('F6 · Query.pedidos', () => {
  test('CA-1: la barista filtra por estado y recibe la cola del mas viejo al mas nuevo', async () => {
    const primero = await crearPedido('4');
    const enPreparacion = await crearPedido('4', 'preparando');
    const segundo = await crearPedido('5');

    const res = await listar({ estado: 'PENDIENTE' }, 'barista');

    expect(res.errors).toBeUndefined();
    const ids = res.data?.pedidos.map((p) => p.id) ?? [];
    expect(ids).toContain(primero);
    expect(ids).toContain(segundo);
    expect(ids).not.toContain(enPreparacion);
    expect(ids.indexOf(primero)).toBeLessThan(ids.indexOf(segundo));
    expect(res.data?.pedidos.every((p) => p.estado === 'PENDIENTE')).toBe(true);
  });

  test('CA-2: sin filtros devuelve los pedidos de todos los estados', async () => {
    const listo = await crearPedido('6', 'listo');
    const pendiente = await crearPedido('6');

    const res = await listar({}, 'barista');

    expect(res.errors).toBeUndefined();
    const ids = res.data?.pedidos.map((p) => p.id) ?? [];
    expect(ids).toEqual(expect.arrayContaining([listo, pendiente]));
  });

  test('CA-3: el filtro por mesa devuelve solo los pedidos de esa mesa', async () => {
    const deLaSiete = await crearPedido('7');
    const deLaCuatro = await crearPedido('4');

    const res = await listar({ mesaId: 7 }, 'barista');

    expect(res.errors).toBeUndefined();
    const ids = res.data?.pedidos.map((p) => p.id) ?? [];
    expect(ids).toContain(deLaSiete);
    expect(ids).not.toContain(deLaCuatro);
  });

  test('CA-4: un anonimo recibe UNAUTHENTICATED y ningun dato', async () => {
    const res = await listar({}, null);
    expect(codigoDeError(res)).toBe('UNAUTHENTICATED');
    expect(res.data?.pedidos ?? null).toBeNull();
... (90 lineas mas)
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\tests\unit\barra-transiciones.test.ts (file state is current in your context — no need to Read it back)
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\tests\resolvers\barra.test.ts (file state is current in your context — no need to Read it back)
```

**Bash** Verificar que los tests de F6 fallan

```
npx vitest run tests/unit/barra-transiciones.test.ts tests/resolvers/barra.test.ts 2>&1 | grep -E "Test Files|Tests |FAIL|✓|×" | head -30
```

Resultado:

```
× CA-1: la barista filtra por estado y recibe la cola del mas viejo al mas nuevo 29ms
     × CA-2: sin filtros devuelve los pedidos de todos los estados 5ms
     × CA-3: el filtro por mesa devuelve solo los pedidos de esa mesa 5ms
     × CA-4: un anonimo recibe UNAUTHENTICATED y ningun dato 3ms
     × CA-5: un cliente recibe FORBIDDEN 1ms
     × CA-6: el rol mozo puede listar 1ms
     × CA-6: el rol admin puede listar 1ms
     × CA-7: una mesa invalida devuelve BAD_USER_INPUT 1ms
     × CA-8: la barista pasa un pedido PENDIENTE a EN_PREPARACION 4ms
     × CA-9: recorrido EN_PREPARACION -> LISTO -> ENTREGADO 3ms
     × CA-10: un admin cancela un pedido PENDIENTE 3ms
     × CA-11: rechaza pasar de abierto a LISTO con BAD_USER_INPUT sin cambiar el estado 3ms
     × CA-11: rechaza pasar de preparando a CANCELADO con BAD_USER_INPUT sin cambiar el estado 3ms
     × CA-11: rechaza pasar de entregado a PENDIENTE con BAD_USER_INPUT sin cambiar el estado 2ms
     × CA-12: un pedido inexistente devuelve NOT_FOUND 1ms
     × CA-13: un id mal formado devuelve BAD_USER_INPUT sin repetirlo 1ms
     × CA-14: el rol null recibe UNAUTHENTICATED y el estado no cambia 2ms
     × CA-14: el rol cliente recibe FORBIDDEN y el estado no cambia 3ms
     × CA-14: el rol mozo recibe FORBIDDEN y el estado no cambia 2ms
 FAIL  |unit| tests/unit/barra-transiciones.test.ts [ tests/unit/barra-transiciones.test.ts ]
⎯⎯⎯⎯⎯⎯ Failed Tests 19 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |resolvers| tests/resolvers/barra.test.ts > F6 · Query.pedidos > CA-1: la barista filtra por estado y recibe la cola del mas viejo al mas nuevo
 FAIL  |resolvers| tests/resolvers/barra.test.ts > F6 · Query.pedidos > CA-2: sin filtros devuelve los pedidos de todos los estados
 FAIL  |resolvers| tests/resolvers/barra.test.ts > F6 · Query.pedidos > CA-3: el filtro por mesa devuelve solo los pedidos de esa mesa
 FAIL  |resolvers| tests/resolvers/barra.test.ts > F6 · Query.pedidos > CA-4: un anonimo recibe UNAUTHENTICATED y ningun dato
 FAIL  |resolvers| tests/resolvers/barra.test.ts > F6 · Query.pedidos > CA-5: un cliente recibe FORBIDDEN
 FAIL  |resolvers| tests/resolvers/barra.test.ts > F6 · Query.pedidos > CA-6: el rol mozo puede listar
 FAIL  |resolvers| tests/resolvers/barra.test.ts > F6 · Query.pedidos > CA-6: el rol admin puede listar
 FAIL  |resolvers| tests/resolvers/barra.test.ts > F6 · Query.pedidos > CA-7: una mesa invalida devuelve BAD_USER_INPUT
 FAIL  |resolvers| tests/resolvers/barra.test.ts > F6 · Mutation.cambiarEstadoPedido > CA-8: la barista pasa un pedido PENDIENTE a EN_PREPARACION
```

**Bash** Commitear tests en rojo de F6

```
git add tests && git commit -q -m "test: F6 cola de la barra (rojo)" && git log --oneline -1
```

Resultado:

```
warning: in the working copy of 'tests/resolvers/barra.test.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'tests/unit/barra-transiciones.test.ts', LF will be replaced by CRLF the next time Git touches it
1cfc05d test: F6 cola de la barra (rojo)
```

## [343] Agente

Spec y tests en rojo de F6 listos y commiteados en local. Ahora escribo el servicio y los resolvers para que pasen.

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\services\barra.service.ts

```
import * as db from '../db';
import type { Pedido } from '../tipos';

/**
 * Servicio de la cola de la barra (F6).
 *
 * Aca vive la regla de transiciones de estado del pedido. Los resolvers solo
 * controlan el rol y validan la entrada; la decision de si un cambio de
 * estado es valido se toma aca.
 *
 * Los estados son los valores internos de la base (ver resolvers/enums.ts):
 *   abierto = PENDIENTE, preparando = EN_PREPARACION, listo = LISTO,
 *   entregado = ENTREGADO, cancelado = CANCELADO.
 */

/** Estados a los que se puede pasar desde cada estado. */
export const TRANSICIONES: Readonly<Record<string, readonly string[]>> = {
  abierto: ['preparando', 'cancelado'],
  preparando: ['listo'],
  listo: ['entregado'],
  entregado: [],
  cancelado: [],
};

/** Tope fijo de filas hasta que entre la paginacion de la falla 28. */
const MAX_PEDIDOS = 100;

export function esTransicionValida(desde: string, hasta: string): boolean {
  if (!Object.prototype.hasOwnProperty.call(TRANSICIONES, desde)) return false;
  return TRANSICIONES[desde].includes(hasta);
}

export interface FiltroPedidos {
  mesa?: string | null;
  estado?: string | null;
}

/** Lista pedidos del mas viejo al mas nuevo (orden de llegada a la barra). */
export async function listarPedidos(filtro: FiltroPedidos = {}): Promise<Pedido[]> {
  const condiciones: string[] = [];
  const parametros: unknown[] = [];

  if (filtro.mesa) {
    parametros.push(filtro.mesa);
    condiciones.push(`mesa = $${parametros.length}`);
  }
  if (filtro.estado) {
    parametros.push(filtro.estado);
    condiciones.push(`estado = $${parametros.length}`);
  }

  const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
  const { rows } = await db.query<Pedido>(
    `SELECT * FROM pedidos ${where} ORDER BY id ASC LIMIT ${MAX_PEDIDOS}`,
    parametros
  );
  return rows;
}

export type ResultadoCambio =
  | { tipo: 'ok'; pedido: Pedido }
  | { tipo: 'no-encontrado' }
  | { tipo: 'transicion-invalida' };

/**
 * Cambia el estado de un pedido si la transicion es valida.
 *
 * El UPDATE incluye el estado leido en el WHERE: si otra persona cambio el
 * pedido en el medio, no se pisa su cambio y se informa transicion invalida.
 */
export async function cambiarEstado(id: number, estado: string): Promise<ResultadoCambio> {
  const { rows: actuales } = await db.query<Pedido>('SELECT * FROM pedidos WHERE id = $1', [id]);
  const actual = actuales[0];
  if (!actual) return { tipo: 'no-encontrado' };
  if (!esTransicionValida(actual.estado, estado)) return { tipo: 'transicion-invalida' };

  const { rows } = await db.query<Pedido>(
    'UPDATE pedidos SET estado = $1 WHERE id = $2 AND estado = $3 RETURNING *',
    [estado, id, actual.estado]
  );
  const pedido = rows[0];
  if (!pedido) return { tipo: 'transicion-invalida' };
  return { tipo: 'ok', pedido };
}
```

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\graphql\resolvers\barra.ts

```
import { z } from 'zod';

import type { Resolvers } from '../generated/tipos';
import { requiereRol } from '../autorizacion';
import { errorEntrada, noEncontrado } from '../errores';
import { validar } from '../validacion';
import * as barra from '../../services/barra.service';

/**
 * Cola de la barra: Query.pedidos y Mutation.cambiarEstadoPedido (F6).
 * Duenio: Robles. Spec: openspec/changes/f6-cola-de-la-barra.
 *
 * Esta en su propio archivo para no pisar pedido.ts (F4 y F5). Los campos de
 * Pedido (items, mesa, total, creadoEn) se resuelven en pedido.ts y mesa.ts.
 *
 * El rol se controla antes de validar la entrada, asi un anonimo recibe
 * UNAUTHENTICATED aunque mande datos invalidos.
 */

const esquemaFiltro = z.object({
  mesaId: z.number().int().positive('La mesa no es valida.').max(9999, 'La mesa no es valida.').nullish(),
});

const esquemaCambio = z.object({
  id: z.string().regex(/^\d{1,9}$/, 'El pedido no es valido.').transform(Number),
});

export const barraResolvers: Resolvers = {
  Query: {
    pedidos: (_padre, args, ctx) => {
      requiereRol(ctx, 'barista', 'mozo', 'admin');
      const { mesaId } = validar(esquemaFiltro, { mesaId: args.mesaId });
      return barra.listarPedidos({
        mesa: mesaId ? String(mesaId) : null,
        estado: args.estado ?? null,
      });
    },
  },

  Mutation: {
    cambiarEstadoPedido: async (_padre, args, ctx) => {
      requiereRol(ctx, 'barista', 'admin');
      const { id } = validar(esquemaCambio, { id: args.id });

      const resultado = await barra.cambiarEstado(id, args.estado);
      if (resultado.tipo === 'no-encontrado') throw noEncontrado('El pedido no existe.');
      if (resultado.tipo === 'transicion-invalida') {
        throw errorEntrada('El pedido no puede pasar a ese estado desde el estado actual.');
      }
      return resultado.pedido;
    },
  },
};
```

**Edit** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\graphql\resolvers\index.ts

```
- import type { Resolvers } from '../generated/tipos';
import { enumsResolvers } from './enums';
+ import type { Resolvers } from '../generated/tipos';
import { barraResolvers } from './barra';
import { enumsResolvers } from './enums';
```

**Edit** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\graphql\resolvers\index.ts

```
-   reporteResolvers,
]);
+   reporteResolvers,
  barraResolvers,
]);
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\services\barra.service.ts (file state is current in your context — no need to Read it back)
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\graphql\resolvers\barra.ts (file state is current in your context — no need to Read it back)
```

Resultado:

```
The file ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\graphql\resolvers\index.ts has been updated successfully.
```

Resultado:

```
The file ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\graphql\resolvers\index.ts has been updated successfully.
```

**Bash** Typecheck, tests F6 y check de seguridad

```
npm run typecheck 2>&1 | tail -5; npx vitest run tests/unit/barra-transiciones.test.ts tests/resolvers/barra.test.ts 2>&1 | grep -E "Test Files|Tests |FAIL|×" | head -20; npm run check:security 2>&1 | tail -15
```

Resultado:

```
✔ Generate outputs

> cafeteria-origen@1.0.0 typecheck
> tsc --noEmit

 Test Files  2 passed (2)
      Tests  36 passed (36)
    ✔ CMD-03    El host se valida contra una lista blanca

  CONFIGURACIÓN
    ✔ CFG-01    Se usan cabeceras de seguridad (helmet)
    ✔ CFG-02    No hay secretos escritos en el código
    ✔ CFG-03    El endpoint de diagnóstico está protegido
    ✔ CFG-04    El diagnóstico no filtra variables de entorno
    ✔ CFG-05    El contenedor no corre como root

  ────────────────────────────────────────────────────────────
  ✘ Faltan 1 control(es) crítico(s): 36/37.

  Recordá: este script sólo analiza el código. No explotás nada,
  observás los síntomas desde la interfaz y recién ahí corregís.
```

**Bash** Ver que control falla y si ya fallaba antes

```
npm run check:security 2>&1 | grep -B2 -A3 "✘" | head; git stash -q; npm run check:security 2>&1 | grep "✘"; git stash pop -q; git status -s
```

Resultado:

```
INYECCIÓN SQL
    ✘ SQLI-01   Ninguna consulta SQL interpola la entrada del usuario
               → se encontró en src\services\barra.service.ts:54
                 src\services\barra.service.ts:54  `SELECT * FROM pedidos ${where} ORDER BY id ASC LIMIT ${
               Qué hacer: No debe aparecer SQL con ${...} dentro. Usar consultas parametrizadas ($1, $2, ...) y valores por separado. Excepción: la lista de columnas de un UPDATE puede armarse con .join() si cada campo s ...
--

  ────────────────────────────────────────────────────────────
  ✘ Faltan 1 control(es) crítico(s): 36/37.
    ✘ SQLI-01   Ninguna consulta SQL interpola la entrada del usuario
  ✘ Faltan 1 control(es) crítico(s): 36/37.
 M src/graphql/resolvers/index.ts
?? src/graphql/resolvers/barra.ts
?? src/services/barra.service.ts
```

## [380] Agente

El checklist del TP4 marca el `${...}` en el SQL (aunque solo arma placeholders). Lo reescribo con una consulta fija y parámetros opcionales.

**Edit** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\services\barra.service.ts

```
- /** Lista pedidos del mas viejo al mas nuevo (orden de llegada a la barra). */
export async function listarPedidos(filtro: FiltroPedidos = {}): Promise<Pedido[]> {
  const condiciones: string[] = [];
  const parametros: unknown[] = [];

  if (filtro.mesa) {
    parametros.push(filtro.mesa);
    condiciones.push(`mesa = $${parametros.length}`);
  }
  if (filtro.estado) {
    parametros.push(filtro.estado);
    condiciones.push(`estado = $${parametros.length}`);
  }

  const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
  const { rows } = await db.query<Pedido>(
    `SELECT * FROM pedidos ${where} ORDER BY id ASC LIMIT ${MAX_PEDIDOS}`,
    parametros
  );
  return rows;
}
+ /**
 * Lista pedidos del mas viejo al mas nuevo (orden de llegada a la barra).
 * La consulta es siempre la misma: un filtro en null no filtra.
 */
export async function listarPedidos(filtro: FiltroPedidos = {}): Promise<Pedido[]> {
  const { rows } = await db.query<Pedido>(
    `SELECT * FROM pedidos
      WHERE ($1::text IS NULL OR mesa = $1)
        AND ($2::text IS NULL OR estado = $2)
      ORDER BY id ASC
      LIMIT $3`,
    [filtro.mesa || null, filtro.estado || null, MAX_PEDIDOS]
  );
  return rows;
}
```

Resultado:

```
The file ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\services\barra.service.ts has been updated successfully. (file state is current in your context — no need to Read it back)
```

**Bash** Correr las cuatro verificaciones

```
npm run typecheck 2>&1 | grep -i error; npm test 2>&1 | grep -E "Test Files|Tests |FAIL"; npm run test:seguridad 2>&1 | grep -E "Test Files|Tests |FAIL"; npm run check:security 2>&1 | grep -E "✘|controles"
```

Resultado:

```
Test Files  12 passed (12)
      Tests  90 passed (90)
 Test Files  3 passed (3)
      Tests  29 passed (29)
  ✔ Todos los controles críticos están cubiertos (37/37).
```

**Bash** Commitear implementacion de F6

```
sed -i 's/- \[ \]/- [x]/' openspec/changes/f6-cola-de-la-barra/tasks.md && git add -A src openspec && git commit -q -m "feat: F6 cola de la barra con transiciones validas (verde)" && git log --oneline -4
```

Resultado:

```
warning: in the working copy of 'openspec/changes/f6-cola-de-la-barra/tasks.md', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'src/graphql/resolvers/barra.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'src/services/barra.service.ts', LF will be replaced by CRLF the next time Git touches it
4e4093b feat: F6 cola de la barra con transiciones validas (verde)
1cfc05d test: F6 cola de la barra (rojo)
3e81eb6 spec: F6 cola de la barra
abb5fdd Merge pull request #4 from joaquinrob/feature/garcia
[This command modified 1 file you've previously read: openspec\changes\f6-cola-de-la-barra\tasks.md. Call Read before editing.]
```

## [403] Agente

F6 queda en verde (90 tests + seguridad + checklist 37/37). Sigo con F7 (reseñas): spec, tests en rojo y después la implementación.

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f7-resenas\proposal.md

```
# F7 · Resenas

Responsable: Robles

## Por que

En el TP4 cualquiera podia publicar una resena con el nombre que quisiera, y el
XSS almacenado se corregia solo en el front. En GraphQL la resena exige sesion:
el autor sale del usuario logueado y no de un campo que manda el cliente.

## Que cambia

- `Query.resenas` es publica y devuelve las resenas de la mas nueva a la mas vieja.
- `Mutation.crearResena(texto, puntaje)` exige sesion, un texto de 1 a 500
  caracteres y un puntaje entero de 1 a 5.
- El texto se guarda tal cual (sin escapar ni sanitizar): el escape se hace al
  mostrarlo, con `textContent` (falla 6 del TP4).
- Los campos de `Resena` se resuelven en `resolvers/resena.ts` a partir de la fila
  `comentarios` (`calificacion -> puntaje`, `creado_en -> creadaEn`).

## Impacto

- `src/graphql/resolvers/resena.ts` (archivo propio, ya registrado en `index.ts`).
- Se reutiliza `src/services/comentarios.service.ts` del TP4, sin cambios.
- No cambia `schema.graphql`.
```

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f7-resenas\specs\resenas\spec.md

~~~~
# Resenas

## SDL

```graphql
type Resena {
  id: ID!
  autor: String!
  texto: String!
  puntaje: Int!
  creadaEn: String!
}

type Query {
  resenas: [Resena!]!
}

type Mutation {
  "Usuario logueado."
  crearResena(texto: String!, puntaje: Int!): Resena!
}
```

## ADDED Requirements

### Requirement: Listar resenas en forma publica

#### Scenario: CA-1 un anonimo ve las resenas
- **Dado** dos resenas guardadas
- **Cuando** un visitante sin sesion consulta `resenas`
- **Entonces** recibe ambas, de la mas nueva a la mas vieja, con `autor`, `texto`, `puntaje` y `creadaEn`

#### Scenario: CA-2 la fecha viaja en ISO 8601
- **Dado** una resena guardada
- **Cuando** se consulta `resenas { creadaEn }`
- **Entonces** `creadaEn` es una fecha ISO 8601 valida

### Requirement: Crear una resena con sesion

El autor es el nombre del usuario de la sesion (o su usuario si no tiene nombre).
No existe un argumento `autor`: el cliente no puede firmar con otro nombre.

#### Scenario: CA-3 un cliente logueado publica una resena
- **Dado** un usuario CLIENTE con sesion
- **Cuando** llama a `crearResena(texto: "Muy rico", puntaje: 5)`
- **Entonces** recibe la resena con su nombre como autor, el texto y el puntaje, y aparece en `resenas`

#### Scenario: CA-4 un anonimo no puede publicar
- **Dado** un visitante sin sesion
- **Cuando** llama a `crearResena`
- **Entonces** recibe `UNAUTHENTICATED` y no se guarda nada

#### Scenario: CA-5 texto vacio
- **Dado** un usuario con sesion
- **Cuando** manda un texto vacio o con solo espacios
- **Entonces** recibe `BAD_USER_INPUT`

#### Scenario: CA-6 largo maximo del texto
- **Dado** un usuario con sesion
- **Cuando** manda un texto de 501 caracteres
- **Entonces** recibe `BAD_USER_INPUT`, y con 500 caracteres la resena se guarda

#### Scenario: CA-7 puntaje fuera de rango
- **Dado** un usuario con sesion
- **Cuando** manda puntaje 0 o 6
- **Entonces** recibe `BAD_USER_INPUT`, y con 1 o 5 la resena se guarda

#### Scenario: CA-8 el texto se guarda tal cual
- **Dado** un usuario con sesion
- **Cuando** publica el texto `<img src=x onerror=alert(1)>`
- **Entonces** la API lo devuelve exactamente igual (sin escapar): el escape es responsabilidad del front

#### Scenario: CA-9 los errores no repiten la entrada
- **Dado** un usuario con sesion
- **Cuando** manda un texto de 501 caracteres que empieza con `<script>`
- **Entonces** el mensaje de error no contiene `<script>`

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Sin sesion | `UNAUTHENTICATED` |
| Texto vacio o de mas de 500 caracteres, puntaje fuera de 1 a 5 | `BAD_USER_INPUT` |
~~~~

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f7-resenas\design.md

~~~~
# Diseno · F7 Resenas

## Resolvers (`src/graphql/resolvers/resena.ts`)

```
resenas()                      -> comentarios.listar()

crearResena(_, args, ctx)
  usuario = requiereSesion(ctx)
  validar(esquemaResena, args)
  comentarios.crear({ autor: nombre del usuario, texto, calificacion: puntaje })

Resena.autor     -> fila.autor ?? 'Anonimo'      (filas viejas del TP4)
Resena.texto     -> fila.texto ?? ''
Resena.puntaje   -> fila.calificacion ?? 0
Resena.creadaEn  -> fila.creado_en en ISO 8601
```

La sesion se controla antes de validar.

## Zod

```ts
const esquemaResena = z.object({
  texto: z.string()
    .refine((t) => t.trim().length > 0, 'La resena no puede estar vacia.')
    .refine((t) => t.length <= 500, 'La resena puede tener hasta 500 caracteres.'),
  puntaje: z.number().int('El puntaje tiene que ser un numero entero.')
    .min(1, 'El puntaje tiene que estar entre 1 y 5.')
    .max(5, 'El puntaje tiene que estar entre 1 y 5.'),
});
```

## Servicio

Se usa `comentarios.service.ts` del TP4 sin cambios. Ese servicio vuelve a
validar largo y calificacion: como Zod valida antes, sus errores no deberian
dispararse nunca desde GraphQL.

## Riesgos de seguridad

- Falla 6 (XSS almacenado): la API guarda y devuelve el texto tal cual; el front lo
  pinta con `textContent`. Hay un test de API (CA-8) y la pantalla se cubre en el E2E.
- Fallas 5-7: los mensajes de error son fijos y no repiten el texto recibido.
- Suplantacion: el autor sale de la sesion, no de la entrada.
~~~~

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f7-resenas\tasks.md

```
# Tareas · F7 Resenas

- [ ] 1. Validacion de la entrada con Zod (CA-5, CA-6, CA-7, CA-9)
  - Test: `tests/unit/resena-validacion.test.ts`
- [ ] 2. `Query.resenas` publica y campos de `Resena` (CA-1, CA-2)
  - Test: `tests/resolvers/resenas.test.ts`
- [ ] 3. `Mutation.crearResena` con sesion y autor de la sesion (CA-3, CA-4)
  - Test: `tests/resolvers/resenas.test.ts`
- [ ] 4. Errores de entrada desde la API (CA-5, CA-6, CA-7, CA-9)
  - Test: `tests/resolvers/resenas.test.ts`
- [ ] 5. Texto guardado tal cual (CA-8)
  - Test: `tests/resolvers/resenas.test.ts`
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f7-resenas\proposal.md (file state is current in your context — no need to Read it back)
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f7-resenas\specs\resenas\spec.md (file state is current in your context — no need to Read it back)
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f7-resenas\design.md (file state is current in your context — no need to Read it back)
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\openspec\changes\f7-resenas\tasks.md (file state is current in your context — no need to Read it back)
```

**Bash** Commitear spec de F7

```
git add openspec && git commit -q -m "spec: F7 resenas" && git log --oneline -1
```

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\tests\unit\resena-validacion.test.ts

```
import { describe, expect, test } from 'vitest';
import { GraphQLError } from 'graphql';

import { esquemaResena } from '../../src/graphql/resolvers/resena';
import { validar } from '../../src/graphql/validacion';

function codigo(fn: () => unknown): unknown {
  try {
    fn();
  } catch (err) {
    if (err instanceof GraphQLError) return err.extensions.code;
    throw err;
  }
  return undefined;
}

describe('F7 · validacion de la resena (Zod)', () => {
  test('acepta una resena valida', () => {
    expect(validar(esquemaResena, { texto: 'Muy rico', puntaje: 5 })).toEqual({ texto: 'Muy rico', puntaje: 5 });
  });

  test.each(['', '   ', '\n\t'])('CA-5: rechaza el texto %j con BAD_USER_INPUT', (texto) => {
    expect(codigo(() => validar(esquemaResena, { texto, puntaje: 4 }))).toBe('BAD_USER_INPUT');
  });

  test('CA-6: acepta 500 caracteres y rechaza 501', () => {
    expect(codigo(() => validar(esquemaResena, { texto: 'a'.repeat(500), puntaje: 4 }))).toBeUndefined();
    expect(codigo(() => validar(esquemaResena, { texto: 'a'.repeat(501), puntaje: 4 }))).toBe('BAD_USER_INPUT');
  });

  test.each([0, 6, -1, 2.5])('CA-7: rechaza el puntaje %d', (puntaje) => {
    expect(codigo(() => validar(esquemaResena, { texto: 'Bien', puntaje }))).toBe('BAD_USER_INPUT');
  });

  test.each([1, 5])('CA-7: acepta el puntaje %d', (puntaje) => {
    expect(codigo(() => validar(esquemaResena, { texto: 'Bien', puntaje }))).toBeUndefined();
  });

  test('CA-9: el mensaje de error no repite el texto recibido', () => {
    try {
      validar(esquemaResena, { texto: '<script>' + 'x'.repeat(500), puntaje: 3 });
      expect.unreachable('tenia que fallar');
    } catch (err) {
      expect(err).toBeInstanceOf(GraphQLError);
      expect((err as GraphQLError).message).not.toContain('<script>');
    }
  });
});
```

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\tests\resolvers\resenas.test.ts

```
import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import type { Contexto } from '../../src/graphql/contexto';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar, USUARIOS_DE_PRUEBA } from '../apoyo/graphql';

const RESENAS = /* GraphQL */ `
  query Resenas {
    resenas {
      id
      autor
      texto
      puntaje
      creadaEn
    }
  }
`;

const CREAR_RESENA = /* GraphQL */ `
  mutation CrearResena($texto: String!, $puntaje: Int!) {
    crearResena(texto: $texto, puntaje: $puntaje) {
      id
      autor
      texto
      puntaje
      creadaEn
    }
  }
`;

interface ResenaRespuesta {
  id: string;
  autor: string;
  texto: string;
  puntaje: number;
  creadaEn: string;
}

let servidor: ApolloServer<Contexto>;

function crear(texto: string, puntaje: number, rol: Parameters<typeof contextoDePrueba>[0] = 'cliente') {
  return ejecutar<{ crearResena: ResenaRespuesta }>(servidor, CREAR_RESENA, { texto, puntaje }, contextoDePrueba(rol));
}

function listar() {
  return ejecutar<{ resenas: ResenaRespuesta[] }>(servidor, RESENAS);
}

async function cantidadDeResenas(): Promise<number> {
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM comentarios');
  return rows[0].n;
}

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

describe('F7 · Query.resenas', () => {
  test('CA-1: un anonimo ve las resenas de la mas nueva a la mas vieja', async () => {
    await db.query("INSERT INTO comentarios (autor, texto, calificacion) VALUES ('Ana', 'Primera', 4)");
    await db.query("INSERT INTO comentarios (autor, texto, calificacion) VALUES ('Beto', 'Segunda', 5)");

    const res = await listar();

    expect(res.errors).toBeUndefined();
    const textos = res.data?.resenas.map((r) => r.texto) ?? [];
    expect(textos.indexOf('Segunda')).toBeLessThan(textos.indexOf('Primera'));
    expect(res.data?.resenas.find((r) => r.texto === 'Primera')).toMatchObject({ autor: 'Ana', puntaje: 4 });
  });

  test('CA-2: creadaEn es una fecha ISO 8601', async () => {
    const res = await listar();
    const fecha = res.data?.resenas[0]?.creadaEn ?? '';
    expect(fecha).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    expect(Number.isNaN(Date.parse(fecha))).toBe(false);
  });
});

describe('F7 · Mutation.crearResena', () => {
  test('CA-3: un cliente logueado publica una resena firmada con su nombre', async () => {
    const res = await crear('Muy rico el filtrado', 5);

    expect(res.errors).toBeUndefined();
    expect(res.data?.crearResena).toMatchObject({
      autor: USUARIOS_DE_PRUEBA.cliente.nombre,
      texto: 'Muy rico el filtrado',
      puntaje: 5,
    });

    const lista = await listar();
    expect(lista.data?.resenas.map((r) => r.id)).toContain(res.data?.crearResena.id);
  });

  test('CA-4: un anonimo recibe UNAUTHENTICATED y no se guarda nada', async () => {
    const antes = await cantidadDeResenas();

    const res = await crear('Sin sesion', 3, null);

    expect(codigoDeError(res)).toBe('UNAUTHENTICATED');
    expect(await cantidadDeResenas()).toBe(antes);
  });

  test.each(['', '    '])('CA-5: el texto %j devuelve BAD_USER_INPUT', async (texto) => {
    const res = await crear(texto, 4);
    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
  });
... (40 lineas mas)
```

Resultado:

```
warning: in the working copy of 'openspec/changes/f6-cola-de-la-barra/tasks.md', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'openspec/changes/f7-resenas/design.md', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'openspec/changes/f7-resenas/proposal.md', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'openspec/changes/f7-resenas/specs/resenas/spec.md', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'openspec/changes/f7-resenas/tasks.md', LF will be replaced by CRLF the next time Git touches it
55c17f3 spec: F7 resenas
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\tests\unit\resena-validacion.test.ts (file state is current in your context — no need to Read it back)
```

Resultado:

```
File created successfully at: ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\tests\resolvers\resenas.test.ts (file state is current in your context — no need to Read it back)
```

**Bash** Ver archivos del commit y correr tests F7

```
git show --stat HEAD | tail -6; npx vitest run tests/unit/resena-validacion.test.ts tests/resolvers/resenas.test.ts 2>&1 | grep -E "Test Files|Tests "
```

Resultado:

```
openspec/changes/f7-resenas/design.md             | 45 ++++++++++++
 openspec/changes/f7-resenas/proposal.md           | 25 +++++++
 openspec/changes/f7-resenas/specs/resenas/spec.md | 83 +++++++++++++++++++++++
 openspec/changes/f7-resenas/tasks.md              | 12 ++++
 4 files changed, 165 insertions(+)
⎯⎯⎯⎯⎯⎯ Failed Tests 25 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  2 failed (2)
      Tests  25 failed (25)
```

**Bash** Commitear tests en rojo de F7

```
git add tests && git commit -q -m "test: F7 resenas (rojo)" 2>/dev/null; git log --oneline -1
```

**Write** ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\graphql\resolvers\resena.ts

```
import { z } from 'zod';

import type { Resolvers } from '../generated/tipos';
import { requiereSesion } from '../autorizacion';
import { validar } from '../validacion';
import * as comentarios from '../../services/comentarios.service';

/**
 * Resolvers de Resena, resenas y crearResena (F7).
 * Duenio: Robles. Spec: openspec/changes/f7-resenas.
 *
 * Resolvers delgados: validan la entrada (validar + Zod), controlan la sesion
 * y llaman a src/services/. El texto se guarda tal cual: el escape se hace al
 * mostrarlo con textContent (falla 6 del TP4).
 */

const MENSAJE_PUNTAJE = 'El puntaje tiene que estar entre 1 y 5.';

export const esquemaResena = z.object({
  texto: z
    .string()
    .refine((t) => t.trim().length > 0, 'La resena no puede estar vacia.')
    .refine((t) => t.length <= comentarios.MAX_LONGITUD_TEXTO, 'La resena puede tener hasta 500 caracteres.'),
  puntaje: z.number().int(MENSAJE_PUNTAJE).min(1, MENSAJE_PUNTAJE).max(5, MENSAJE_PUNTAJE),
});

export const resenaResolvers: Resolvers = {
  Query: {
    resenas: () => comentarios.listar(),
  },

  Mutation: {
    crearResena: (_padre, args, ctx) => {
      const usuario = requiereSesion(ctx);
      const { texto, puntaje } = validar(esquemaResena, { texto: args.texto, puntaje: args.puntaje });
      const autor = (usuario.nombre || usuario.username).slice(0, comentarios.MAX_LONGITUD_AUTOR);
      return comentarios.crear({ autor, texto, calificacion: puntaje });
    },
  },

  Resena: {
    autor: (fila) => fila.autor ?? 'Anonimo',
    texto: (fila) => fila.texto ?? '',
    puntaje: (fila) => fila.calificacion ?? 0,
    creadaEn: (fila) => new Date(fila.creado_en).toISOString(),
  },
};
```

Resultado:

```
warning: in the working copy of 'tests/resolvers/resenas.test.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'tests/unit/resena-validacion.test.ts', LF will be replaced by CRLF the next time Git touches it
199a430 test: F7 resenas (rojo)
```

Resultado:

```
The file ~\Documents\TP4-Ciberseguridad\tp4-cafeteria-origen\src\graphql\resolvers\resena.ts has been updated successfully. (file state is current in your context — no need to Read it back)
```

**Bash** Correr verificaciones despues de F7

```
npm run typecheck 2>&1 | grep -iE "error" ; npm test 2>&1 | grep -E "Test Files|Tests |FAIL|×"; npm run test:seguridad 2>&1 | grep -E "Tests "; npm run check:security 2>&1 | grep -E "✘|controles"
```

Resultado:

```
Test Files  14 passed (14)
      Tests  115 passed (115)
      Tests  29 passed (29)
  ✔ Todos los controles críticos están cubiertos (37/37).
```

**Bash** Commitear implementacion de F7

```
sed -i 's/- \[ \]/- [x]/' openspec/changes/f7-resenas/tasks.md && git add -A src openspec && git commit -q -m "feat: F7 resenas con sesion y validacion (verde)" 2>/dev/null; git log --oneline -1
```

Resultado:

```
warning: in the working copy of 'openspec/changes/f7-resenas/tasks.md', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'src/graphql/resolvers/resena.ts', LF will be replaced by CRLF the next time Git touches it
55ffdcc feat: F7 resenas con sesion y validacion (verde)
[This command modified 1 file you've previously read: openspec\changes\f7-resenas\tasks.md. Call Read before editing.]
```
