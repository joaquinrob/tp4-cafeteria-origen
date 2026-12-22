import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { getIntrospectionQuery } from 'graphql';
import type { ApolloServer } from '@apollo/server';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import * as pedidos from '../../src/services/pedidos.service';
import type { Contexto } from '../../src/graphql/contexto';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/**
 * Falla 27 · Consultas profundas: maximo 6 niveles.
 * Spec: openspec/changes/falla-27-28-profundidad-y-costo (CA-1 a CA-5 y CA-7).
 */

const MENSAJE = 'La consulta es demasiado profunda (máximo 6 niveles).';
const SEIS = 'query Seis($id: ID!) { pedido(id: $id) { mesa { pedidos { mesa { pedidos { mesa { numero } } } } } } }';
const SIETE = 'query Profunda($id: ID!) { pedido(id: $id) { mesa { pedidos { mesa { pedidos { mesa { pedidos { id } } } } } } } }';

let servidor: ApolloServer<Contexto>;
let id: string;

function comoBarista(query: string, variables: Record<string, unknown> = {}) {
  db.reiniciarContadorConsultas();
  return ejecutar(servidor, query, variables, contextoDePrueba('barista'));
}

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

beforeEach(async () => {
  await db.query('DELETE FROM pedido_items');
  await db.query('DELETE FROM pedidos');
  const resultado = await pedidos.registrar({ mesa: '4', cliente: null, items: [{ productoId: 19, cantidad: 1 }] });
  if (resultado.tipo !== 'ok') throw new Error('no se pudo crear el pedido de prueba');
  id = String(resultado.pedido.id);
});

afterAll(async () => {
  await db.cerrar();
});

describe('Falla 27 · profundidad maxima', () => {
  test('CA-1: seis niveles se aceptan', async () => {
    const res = await comoBarista(SEIS, { id });
    expect(res.errors).toBeUndefined();
    expect(res.data).toEqual({ pedido: { mesa: { pedidos: [{ mesa: { pedidos: [{ mesa: { numero: 4 } }] } }] } } });
  });

  test('CA-2: siete niveles se rechazan sin consultar la base', async () => {
    const res = await comoBarista(SIETE, { id });
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(res.errors?.map((e) => e.message)).toEqual([MENSAJE]);
    expect(res.data ?? null).toBeNull();
    expect(db.contadorConsultas()).toBe(0);
  });

  test('CA-3: repartir la consulta en fragmentos no esquiva el limite', async () => {
    const conFragmentos = (fondo: string) => `
      query Repartida($id: ID!) { pedido(id: $id) { ...DelPedido } }
      fragment DelPedido on Pedido { mesa { pedidos { ...ConMesa } } }
      fragment ConMesa on Pedido { mesa { ... on Mesa { pedidos { mesa { ${fondo} } } } } }
    `;
    const siete = await comoBarista(conFragmentos('pedidos { id }'), { id });
    expect(codigoDeError(siete)).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(siete.errors?.[0].message).toBe(MENSAJE);

    const seis = await comoBarista(conFragmentos('numero'), { id });
    expect(seis.errors).toBeUndefined();
  });

  test('CA-4: un ciclo de fragmentos se rechaza y el servidor sigue andando', async () => {
    const res = await comoBarista('query Q { ...A } fragment A on Query { ...B } fragment B on Query { ...A }');
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');

    const despues = await comoBarista('{ __typename }');
    expect(despues.data).toEqual({ __typename: 'Query' });
  });

  test('CA-5: un fragmento que no existe es un error de validacion', async () => {
    const res = await comoBarista('query Q { ...NoExiste }');
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
  });

  test('CA-7: la introspeccion sigue funcionando fuera de produccion', async () => {
    const res = await comoBarista(getIntrospectionQuery());
    expect(res.errors).toBeUndefined();
  });
});
