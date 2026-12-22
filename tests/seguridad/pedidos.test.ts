import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';

import app from '../../src/app';
import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import * as pedidos from '../../src/services/pedidos.service';
import { postGraphql } from '../apoyo/graphql';

/**
 * F4 y F5 · El cliente no fija precios ni ve datos de otros clientes.
 * Spec: openspec/changes/f4-f5-pedidos (CA-3, CA-16). Por HTTP, como el front.
 */

const CREAR = 'mutation CrearPedido($input: NuevoPedidoInput!) { crearPedido(input: $input) { id total } }';

interface Respuesta {
  data?: Record<string, unknown> | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

async function pedidosGuardados(): Promise<number> {
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM pedidos');
  return rows[0].n;
}

beforeAll(async () => {
  await inicializarBase();
});

afterAll(async () => {
  await db.cerrar();
});

describe('F4 · el cliente no fija el precio', () => {
  test.each([
    ['un precio en el item', { mesaId: 4, items: [{ productoId: '19', cantidad: 1, precio: 1 }] }],
    ['el total', { mesaId: 4, items: [{ productoId: '19', cantidad: 1 }], total: 1 }],
    ['el estado', { mesaId: 4, items: [{ productoId: '19', cantidad: 1 }], estado: 'ENTREGADO' }],
  ])('CA-3: mandar %s devuelve BAD_USER_INPUT y no guarda nada', async (_caso, input) => {
    const antes = await pedidosGuardados();

    const res = await postGraphql(request(app), CREAR, { input });

    const cuerpo = res.body as Respuesta;
    expect(cuerpo.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    expect(cuerpo.data ?? null).toBeNull();
    expect(await pedidosGuardados()).toBe(antes);
  });

  test('CA-3: el total lo calcula el servidor', async () => {
    const res = await postGraphql(request(app), CREAR, { input: { mesaId: 4, items: [{ productoId: '19', cantidad: 3 }] } });

    const cuerpo = res.body as Respuesta;
    expect(cuerpo.errors).toBeUndefined();
    expect(cuerpo.data?.crearPedido).toMatchObject({ total: 7500 });
  });
});

describe('F5 · el pedido publico no expone al cliente', () => {
  test('CA-16: pedir el campo cliente devuelve GRAPHQL_VALIDATION_FAILED', async () => {
    const pedido = await pedidos.crear({ mesa: '4', cliente: 'Ana', items: [{ productoId: 19, cantidad: 1 }] });
    if (!pedido) throw new Error('no se creo el pedido');

    const res = await postGraphql(request(app), 'query Pedido($id: ID!) { pedido(id: $id) { id cliente } }', {
      id: String(pedido.id),
    });

    const cuerpo = res.body as Respuesta;
    expect(cuerpo.errors?.[0]?.extensions?.code).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(JSON.stringify(cuerpo)).not.toContain('Ana');
  });
});
