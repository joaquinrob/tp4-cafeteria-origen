import { beforeAll, describe, expect, test } from 'vitest';

import * as db from '../../src/db';
import * as pedidos from '../../src/services/pedidos.service';
import { agente, crearUsuarioDePrueba, login, prepararBase, type Agente } from '../apoyo/rest';
import { postGraphql } from '../apoyo/graphql';

/**
 * F10 · Sin N+1, de punta a punta: POST /graphql con la cookie de la barista.
 * Spec: openspec/changes/f10-sin-n-mas-1 (CA-9 y CA-10).
 */

const COLA_COMPLETA = /* GraphQL */ `
  query ColaCompleta {
    pedidos { id mesa { numero } items { cantidad producto { nombre precio } } }
  }
`;

const COLA_CON_MESAS = /* GraphQL */ `
  query ColaConMesas {
    pedidos { id mesa { numero pedidos { id } } items { cantidad producto { nombre precio } } }
  }
`;

interface PedidoDeLaCola {
  id: string;
  mesa: { numero: number; pedidos?: { id: string }[] };
  items: { cantidad: number; producto: { nombre: string; precio: number } }[];
}

let barista: Agente;

/** Crea pedidos de 3 items distintos, uno por mesa, hasta llegar a `total`. */
async function completarPedidos(total: number): Promise<void> {
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM pedidos');
  for (let i = rows[0].n; i < total; i++) {
    await pedidos.crear({
      mesa: String(i + 1),
      cliente: '',
      items: [
        { productoId: (i % 18) + 1, cantidad: 1 },
        { productoId: ((i + 5) % 18) + 1, cantidad: 2 },
        { productoId: 19, cantidad: 1 },
      ],
    });
  }
}

/** El contador se reinicia despues del login: mide solo la consulta. */
async function medir(query: string): Promise<{ consultas: number; cola: PedidoDeLaCola[] }> {
  db.reiniciarContadorConsultas();
  const res = await postGraphql(barista, query);
  const consultas = db.contadorConsultas();
  expect(res.status).toBe(200);
  expect(res.body.errors).toBeUndefined();
  return { consultas, cola: res.body.data.pedidos };
}

beforeAll(async () => {
  await prepararBase();
  await crearUsuarioDePrueba('barista_n1', 'Clave_De_Prueba_1!', 'barista');
  barista = agente();
  const res = await login(barista, 'barista_n1', 'Clave_De_Prueba_1!');
  expect(res.body.errors).toBeUndefined();
});

describe('F10 · sin N+1 por HTTP', () => {
  test('CA-10: con 2 pedidos, sumar Mesa.pedidos hace 4 consultas', async () => {
    await completarPedidos(2);
    const { consultas, cola } = await medir(COLA_CON_MESAS);
    expect(cola).toHaveLength(2);
    expect(consultas).toBe(4);
  });

  test('CA-9: 20 pedidos con sus items, productos y mesas son 3 consultas', async () => {
    await completarPedidos(20);
    const { consultas, cola } = await medir(COLA_COMPLETA);
    expect(cola).toHaveLength(20);
    expect(cola.flatMap((p) => p.items)).toHaveLength(60);
    expect(new Set(cola.map((p) => p.mesa.numero)).size).toBe(20);
    expect(consultas).toBe(3);
  });

  test('CA-10: con 20 pedidos, sumar Mesa.pedidos sigue haciendo 4 consultas', async () => {
    await completarPedidos(20);
    const { consultas, cola } = await medir(COLA_CON_MESAS);
    expect(cola).toHaveLength(20);
    expect(cola.every((p) => p.mesa.pedidos?.length === 1)).toBe(true);
    expect(consultas).toBe(4);
  });
});
