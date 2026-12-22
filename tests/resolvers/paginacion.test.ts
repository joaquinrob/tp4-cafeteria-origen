import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import * as catalogo from '../../src/services/catalogo.service';
import * as comentarios from '../../src/services/comentarios.service';
import type { Contexto } from '../../src/graphql/contexto';
import type { Rol } from '../../src/tipos';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/**
 * Falla 28 · Paginacion con un limit maximo de 100.
 * Spec: openspec/changes/falla-27-28-profundidad-y-costo (CA-15 a CA-21 y CA-23).
 */

const MENSAJE_LIMIT = 'El límite tiene que estar entre 1 y 100.';
const MENSAJE_OFFSET = 'El desplazamiento tiene que estar entre 0 y 10000.';

let servidor: ApolloServer<Contexto>;

function como<TData>(rol: Rol | null, query: string, variables: Record<string, unknown> = {}) {
  db.reiniciarContadorConsultas();
  return ejecutar<TData>(servidor, query, variables, contextoDePrueba(rol));
}

/** Crea pedidos sin items (aca solo importan el id y la mesa) y devuelve sus ids. */
async function crearPedidos(cantidad: number, mesa: string): Promise<string[]> {
  const { rows } = await db.query<{ id: number }>(
    "INSERT INTO pedidos (mesa, estado, total) SELECT $1, 'abierto', 0 FROM generate_series(1, $2::int) RETURNING id",
    [mesa, cantidad]
  );
  return rows.map((r) => String(r.id)).sort((a, b) => Number(a) - Number(b));
}

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

beforeEach(async () => {
  await db.query('DELETE FROM pedido_items');
  await db.query('DELETE FROM pedidos');
  await db.query('DELETE FROM comentarios');
});

afterAll(async () => {
  await db.cerrar();
});

describe('Falla 28 · Query.pedidos', () => {
  test('CA-15: sin limit trae los 100 mas viejos', async () => {
    const ids = await crearPedidos(101, '4');
    const res = await como<{ pedidos: { id: string }[] }>('barista', 'query Todos { pedidos { id } }');
    expect(res.data?.pedidos.map((p) => p.id)).toEqual(ids.slice(0, 100));
  });

  test('CA-16: limit y offset traen una pagina', async () => {
    const ids = await crearPedidos(6, '4');
    const res = await como<{ pedidos: { id: string }[] }>('barista', 'query Pagina { pedidos(limit: 2, offset: 2) { id } }');
    expect(res.data?.pedidos.map((p) => p.id)).toEqual([ids[2], ids[3]]);
  });

  test('CA-20: un null explicito usa el valor por defecto', async () => {
    const ids = await crearPedidos(101, '4');
    const res = await como<{ pedidos: { id: string }[] }>('barista', 'query Nulos { pedidos(limit: null, offset: null) { id } }');
    expect(res.errors).toBeUndefined();
    expect(res.data?.pedidos.map((p) => p.id)).toEqual(ids.slice(0, 100));
  });

  test('CA-21: primero se controla el rol y despues el limit', async () => {
    expect(codigoDeError(await como(null, 'query Anonimo { pedidos(limit: 0) { id } }'))).toBe('UNAUTHENTICATED');
  });
});

describe('Falla 28 · Query.resenas', () => {
  test('CA-17: trae 20 por defecto, de la mas nueva a la mas vieja, y se puede paginar', async () => {
    for (let i = 1; i <= 25; i++) await comentarios.crear({ autor: 'Ana', texto: `Resena ${i}`, calificacion: 5 });
    const textos = (desde: number, cantidad: number) => Array.from({ length: cantidad }, (_, i) => ({ texto: `Resena ${desde - i}` }));

    const primera = await como<{ resenas: { texto: string }[] }>(null, 'query Resenas { resenas { texto } }');
    expect(primera.data?.resenas).toEqual(textos(25, 20));

    const segunda = await como<{ resenas: { texto: string }[] }>(null, 'query Pagina { resenas(limit: 5, offset: 5) { texto } }');
    expect(segunda.data?.resenas).toEqual(textos(20, 5));
  });
});

describe('Falla 28 · Mesa.pedidos', () => {
  test('CA-18: cada mesa trae su pagina y sale todo en una consulta', async () => {
    const cuatro = await crearPedidos(4, '4');
    const siete = await crearPedidos(3, '7');
    const res = await como<Record<'a' | 'b', { mesa: { pedidos: { id: string }[] } }>>(
      'barista',
      `query DosMesas($a: ID!, $b: ID!) {
        a: pedido(id: $a) { mesa { pedidos(limit: 2, offset: 1) { id } } }
        b: pedido(id: $b) { mesa { pedidos(limit: 1) { id } } }
      }`,
      { a: cuatro[0], b: siete[0] }
    );
    expect(res.errors).toBeUndefined();
    expect(res.data?.a.mesa.pedidos.map((p) => p.id)).toEqual([cuatro[2], cuatro[1]]);
    expect(res.data?.b.mesa.pedidos.map((p) => p.id)).toEqual([siete[2]]);
    // Los dos pedido(id) y una sola consulta para los pedidos de las dos mesas.
    expect(db.contadorConsultas()).toBe(3);
  });
});

describe('Falla 28 · limit y offset fuera de rango', () => {
  const CAMPOS: [string, string][] = [
    ['Query.pedidos', 'query P($limit: Int, $offset: Int) { pedidos(limit: $limit, offset: $offset) { id } }'],
    ['Query.resenas', 'query R($limit: Int, $offset: Int) { resenas(limit: $limit, offset: $offset) { id } }'],
    ['Mesa.pedidos', 'query M($id: ID!, $limit: Int, $offset: Int) { pedido(id: $id) { mesa { pedidos(limit: $limit, offset: $offset) { id } } } }'],
  ];

  test.each(CAMPOS)('CA-19: %s', async (_campo, consulta) => {
    const [id] = await crearPedidos(1, '4');
    const variables = (v: Record<string, number>) => (consulta.includes('$id') ? { id, ...v } : v);

    for (const limit of [0, -1, 101]) {
      const res = await como('barista', consulta, variables({ limit }));
      expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
      expect(res.errors?.[0].message).toBe(MENSAJE_LIMIT);
    }
    for (const offset of [-1, 10_001]) {
      const res = await como('barista', consulta, variables({ offset }));
      expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
      expect(res.errors?.[0].message).toBe(MENSAJE_OFFSET);
    }
    for (const limit of [1, 100]) {
      expect((await como('barista', consulta, variables({ limit }))).errors).toBeUndefined();
    }
  });
});

describe('Falla 28 · Query.productos', () => {
  test('CA-23: trae como maximo 100', async () => {
    const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM productos WHERE activo = true');
    for (let i = rows[0].n; i < 101; i++) {
      await catalogo.crear({ nombre: `Producto ${i}`, tipo: 'pasteleria', precio_base: 1000 });
    }
    const res = await como<{ productos: { id: string }[] }>(null, 'query Menu { productos { id } }');
    expect(res.data?.productos).toHaveLength(100);
  });
});
