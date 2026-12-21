import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import * as pedidos from '../../src/services/pedidos.service';
import type { Contexto } from '../../src/graphql/contexto';
import { contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/**
 * F5 · Sin N+1 en los campos de Pedido e ItemPedido.
 * Spec: openspec/changes/f4-f5-pedidos (CA-21).
 */

const COLA = /* GraphQL */ `
  query Cola {
    pedidos {
      id
      mesa { numero }
      items { cantidad producto { nombre } }
    }
  }
`;

interface PedidoDeLaCola {
  id: string;
  mesa: { numero: number } | null;
  items: { cantidad: number; producto: { nombre: string } }[];
}

let servidor: ApolloServer<Contexto>;

/** Crea pedidos de 3 items, con productos distintos, hasta llegar a `total`. */
async function completarPedidos(total: number): Promise<void> {
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM pedidos');
  for (let i = rows[0].n; i < total; i++) {
    await pedidos.crear({
      mesa: String((i % 20) + 1),
      cliente: '',
      items: [
        { productoId: (i % 18) + 1, cantidad: 1 },
        { productoId: ((i + 5) % 18) + 1, cantidad: 2 },
        { productoId: 19, cantidad: 1 },
      ],
    });
  }
}

async function consultasDeLaCola(): Promise<{ consultas: number; cola: PedidoDeLaCola[] }> {
  db.reiniciarContadorConsultas();
  const res = await ejecutar<{ pedidos: PedidoDeLaCola[] }>(servidor, COLA, {}, contextoDePrueba('barista'));
  const consultas = db.contadorConsultas();
  expect(res.errors).toBeUndefined();
  return { consultas, cola: res.data?.pedidos ?? [] };
}

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

describe('F5 · sin N+1', () => {
  test('CA-21: con 2 pedidos y con 10 se hacen las mismas 3 consultas SQL', async () => {
    await completarPedidos(2);
    const dos = await consultasDeLaCola();
    expect(dos.cola).toHaveLength(2);
    expect(dos.cola.every((p) => p.items.length === 3 && p.mesa !== null)).toBe(true);

    await completarPedidos(10);
    const diez = await consultasDeLaCola();
    expect(diez.cola).toHaveLength(10);
    expect(diez.cola.flatMap((p) => p.items)).toHaveLength(30);

    expect(dos.consultas).toBe(3);
    expect(diez.consultas).toBe(3);
  });
});
