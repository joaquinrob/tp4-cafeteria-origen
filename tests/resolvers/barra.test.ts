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
  });

  test('CA-5: un cliente recibe FORBIDDEN', async () => {
    const res = await listar({}, 'cliente');
    expect(codigoDeError(res)).toBe('FORBIDDEN');
  });

  test.each(['mozo', 'admin'] as const)('CA-6: el rol %s puede listar', async (rol) => {
    const res = await listar({}, rol);
    expect(res.errors).toBeUndefined();
    expect(Array.isArray(res.data?.pedidos)).toBe(true);
  });

  test('CA-7: una mesa invalida devuelve BAD_USER_INPUT', async () => {
    const res = await listar({ mesaId: 0 }, 'barista');
    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
  });
});

describe('F6 · Mutation.cambiarEstadoPedido', () => {
  test('CA-8: la barista pasa un pedido PENDIENTE a EN_PREPARACION', async () => {
    const id = await crearPedido('3');

    const res = await cambiar(id, 'EN_PREPARACION', 'barista');

    expect(res.errors).toBeUndefined();
    expect(res.data?.cambiarEstadoPedido).toEqual({ id, estado: 'EN_PREPARACION' });
    expect(await estadoEnLaBase(id)).toBe('preparando');
  });

  test('CA-9: recorrido EN_PREPARACION -> LISTO -> ENTREGADO', async () => {
    const id = await crearPedido('3', 'preparando');

    const listo = await cambiar(id, 'LISTO', 'barista');
    expect(listo.errors).toBeUndefined();
    expect(listo.data?.cambiarEstadoPedido.estado).toBe('LISTO');

    const entregado = await cambiar(id, 'ENTREGADO', 'barista');
    expect(entregado.errors).toBeUndefined();
    expect(entregado.data?.cambiarEstadoPedido.estado).toBe('ENTREGADO');
    expect(await estadoEnLaBase(id)).toBe('entregado');
  });

  test('CA-10: un admin cancela un pedido PENDIENTE', async () => {
    const id = await crearPedido('2');

    const res = await cambiar(id, 'CANCELADO', 'admin');

    expect(res.errors).toBeUndefined();
    expect(res.data?.cambiarEstadoPedido.estado).toBe('CANCELADO');
  });

  test.each([
    ['abierto', 'LISTO'],
    ['preparando', 'CANCELADO'],
    ['entregado', 'PENDIENTE'],
  ])('CA-11: rechaza pasar de %s a %s con BAD_USER_INPUT sin cambiar el estado', async (desde, hasta) => {
    const id = await crearPedido('8', desde);

    const res = await cambiar(id, hasta, 'barista');

    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
    expect(res.errors?.[0]?.message).not.toContain(hasta);
    expect(await estadoEnLaBase(id)).toBe(desde);
  });

  test('CA-12: un pedido inexistente devuelve NOT_FOUND', async () => {
    const res = await cambiar('999999', 'EN_PREPARACION', 'barista');
    expect(codigoDeError(res)).toBe('NOT_FOUND');
  });

  test('CA-13: un id mal formado devuelve BAD_USER_INPUT sin repetirlo', async () => {
    const res = await cambiar('<b>abc</b>', 'EN_PREPARACION', 'barista');
    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
    expect(res.errors?.[0]?.message).not.toContain('abc');
  });

  test.each([
    [null, 'UNAUTHENTICATED'],
    ['cliente', 'FORBIDDEN'],
    ['mozo', 'FORBIDDEN'],
  ] as const)('CA-14: el rol %s recibe %s y el estado no cambia', async (rol, codigo) => {
    const id = await crearPedido('9');

    const res = await cambiar(id, 'EN_PREPARACION', rol);

    expect(codigoDeError(res)).toBe(codigo);
    expect(await estadoEnLaBase(id)).toBe('abierto');
  });
});
