import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import * as pedidos from '../../src/services/pedidos.service';
import type { Contexto } from '../../src/graphql/contexto';
import { contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/**
 * F10 · Mesa.pedidos con DataLoader.
 * Spec: openspec/changes/f10-sin-n-mas-1 (CA-1 a CA-8).
 *
 * Todos los tests usan una barista: quien puede ver Mesa.pedidos lo define la
 * falla 30 en su propia spec.
 */

interface MesaConPedidos {
  numero: number;
  pedidos: { id: string; estado?: string }[];
}

let servidor: ApolloServer<Contexto>;

async function crearPedido(mesa: string | null): Promise<string> {
  const resultado = await pedidos.registrar({ mesa, cliente: null, items: [{ productoId: 19, cantidad: 1 }] });
  if (resultado.tipo !== 'ok') throw new Error('no se pudo crear el pedido de prueba');
  return String(resultado.pedido.id);
}

async function crearVarios(cantidad: number, mesa: string): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < cantidad; i++) ids.push(await crearPedido(mesa));
  return ids;
}

/** Corre la consulta como barista y cuenta las consultas SQL que hizo. */
async function medir<TData>(query: string, variables: Record<string, unknown> = {}) {
  db.reiniciarContadorConsultas();
  const res = await ejecutar<TData>(servidor, query, variables, contextoDePrueba('barista'));
  return { ...res, consultas: db.contadorConsultas() };
}

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

beforeEach(async () => {
  await db.query('DELETE FROM pedido_items');
  await db.query('DELETE FROM pedidos');
});

describe('F10 · Mesa.pedidos', () => {
  const PEDIDOS_DE_LA_MESA = 'query DeLaMesa($id: ID!) { pedido(id: $id) { mesa { numero pedidos { id } } } }';

  test('CA-1: trae los pedidos de la mesa, del mas nuevo al mas viejo', async () => {
    const ids = await crearVarios(3, '4');
    await crearPedido('7');

    const res = await medir<{ pedido: { mesa: MesaConPedidos } }>(PEDIDOS_DE_LA_MESA, { id: ids[2] });

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido.mesa.numero).toBe(4);
    expect(res.data?.pedido.mesa.pedidos.map((p) => p.id)).toEqual([...ids].reverse());
  });

  test('CA-2: filtra por estado', async () => {
    const [primero, segundo, tercero] = await crearVarios(3, '4');
    await pedidos.cambiarEstado(segundo, 'preparando');

    const res = await medir<{ pedido: { mesa: MesaConPedidos } }>(
      'query Pendientes($id: ID!) { pedido(id: $id) { mesa { numero pedidos(estado: PENDIENTE) { id estado } } } }',
      { id: primero }
    );

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido.mesa.pedidos).toEqual([
      { id: tercero, estado: 'PENDIENTE' },
      { id: primero, estado: 'PENDIENTE' },
    ]);
  });

  test('CA-3: sin pedidos en ese estado devuelve una lista vacia', async () => {
    const id = await crearPedido('4');

    const res = await medir<{ pedido: { mesa: MesaConPedidos } }>(
      'query Entregados($id: ID!) { pedido(id: $id) { mesa { numero pedidos(estado: ENTREGADO) { id } } } }',
      { id }
    );

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido.mesa.pedidos).toEqual([]);
  });

  test('CA-4: un pedido para retirar en la barra no tiene mesa y hace una sola consulta', async () => {
    const id = await crearPedido(null);

    const res = await medir<{ pedido: { mesa: MesaConPedidos | null } }>(PEDIDOS_DE_LA_MESA, { id });

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido.mesa).toBeNull();
    expect(res.consultas).toBe(1);
  });

  test('CA-5: trae como maximo los 20 pedidos mas nuevos de la mesa', async () => {
    const ids = await crearVarios(21, '9');

    const res = await medir<{ pedido: { mesa: MesaConPedidos } }>(PEDIDOS_DE_LA_MESA, { id: ids[0] });

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido.mesa.pedidos.map((p) => p.id)).toEqual(ids.slice(1).reverse());
  });

  test('CA-6: la cache no pasa de una peticion a otra', async () => {
    const [id] = await crearVarios(3, '4');
    const antes = await medir<{ pedido: { mesa: MesaConPedidos } }>(PEDIDOS_DE_LA_MESA, { id });
    expect(antes.data?.pedido.mesa.pedidos).toHaveLength(3);

    await crearPedido('4');
    const despues = await medir<{ pedido: { mesa: MesaConPedidos } }>(PEDIDOS_DE_LA_MESA, { id });
    expect(despues.data?.pedido.mesa.pedidos).toHaveLength(4);
  });
});

describe('F10 · cantidad fija de consultas SQL', () => {
  test('CA-7: dos filtros sobre la misma mesa salen en una sola consulta', async () => {
    const [primero, segundo] = await crearVarios(2, '4');
    await pedidos.cambiarEstado(segundo, 'preparando');

    const res = await medir<{ pedido: { mesa: { pendientes: { id: string }[]; todos: { id: string }[] } } }>(
      `query DosFiltros($id: ID!) {
        pedido(id: $id) { mesa { pendientes: pedidos(estado: PENDIENTE) { id } todos: pedidos { id } } }
      }`,
      { id: primero }
    );

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido.mesa).toEqual({
      pendientes: [{ id: primero }],
      todos: [{ id: segundo }, { id: primero }],
    });
    expect(res.consultas).toBe(2);
  });

  test('CA-8: con 2 pedidos y con 20 en 10 mesas se hacen las mismas 2 consultas', async () => {
    const LISTA = 'query Lista { pedidos { id mesa { numero pedidos { id } } } }';
    await crearPedido('1');
    await crearPedido('2');
    const dos = await medir<{ pedidos: { id: string; mesa: MesaConPedidos }[] }>(LISTA);

    for (let i = 2; i < 20; i++) await crearPedido(String((i % 10) + 1));
    const veinte = await medir<{ pedidos: { id: string; mesa: MesaConPedidos }[] }>(LISTA);

    expect(dos.errors).toBeUndefined();
    expect(veinte.errors).toBeUndefined();
    expect(veinte.data?.pedidos).toHaveLength(20);
    expect(veinte.data?.pedidos.every((p) => p.mesa.pedidos.length === 2)).toBe(true);
    expect(dos.consultas).toBe(2);
    expect(veinte.consultas).toBe(2);
  });
});
