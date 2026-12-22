import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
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

/** El total del pedido ajeno (51520) se busca despues en la respuesta. */
async function crearPedido(productoId: number, cantidad: number): Promise<string> {
  const resultado = await pedidos.registrar({ mesa: '4', cliente: null, items: [{ productoId, cantidad }] });
  if (resultado.tipo !== 'ok') throw new Error('no se pudo crear el pedido de prueba');
  return String(resultado.pedido.id);
}

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

beforeEach(async () => {
  await db.query('DELETE FROM pedido_items');
  await db.query('DELETE FROM pedidos');
  propio = await crearPedido(19, 1); // $2.500
  ajeno = await crearPedido(5, 7); // $51.520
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
    expect(res.data?.pedido.id).toBe(propio);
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
    db.reiniciarContadorConsultas();
    const res = await ejecutar(
      servidor,
      'query Espiar($id: ID!) { pedido(id: $id) { mesa { pedidos { id } } } }',
      { id: propio },
      contextoDePrueba(null)
    );

    expect(codigoDeError(res)).toBe('UNAUTHENTICATED');
    expect(db.contadorConsultas()).toBe(1);
  });

  test('CA-7: el numero de mesa sigue siendo publico', async () => {
    const res = await ejecutar(
      servidor,
      'query Numero($id: ID!) { pedido(id: $id) { mesa { numero } } }',
      { id: propio },
      contextoDePrueba(null)
    );

    expect(res.errors).toBeUndefined();
    expect(res.data).toEqual({ pedido: { mesa: { numero: 4 } } });
  });

  test('CA-8: por HTTP, sin cookie no se ve la mesa y con la cookie de la barista si', async () => {
    const sinCookie = await postGraphql(request(app), PEDIDO_Y_MESA, { id: propio });
    expect(sinCookie.body.data.pedido.mesa).toBeNull();
    expect(codigoDeError(sinCookie.body)).toBe('UNAUTHENTICATED');

    await crearUsuarioDePrueba('barista_f30', 'Clave_De_Prueba_1!', 'barista');
    const barista = request.agent(app);
    await login(barista, 'barista_f30', 'Clave_De_Prueba_1!');
    const conCookie = await postGraphql(barista, PEDIDO_Y_MESA, { id: propio });
    expect(conCookie.body.errors).toBeUndefined();
    expect(conCookie.body.data.pedido.mesa.pedidos).toHaveLength(2);
  });
});
