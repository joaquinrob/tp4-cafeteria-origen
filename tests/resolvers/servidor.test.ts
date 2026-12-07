import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import type { Contexto } from '../../src/graphql/contexto';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

describe('Servidor Apollo (base común)', () => {
  let servidor: ApolloServer<Contexto>;

  beforeAll(async () => {
    servidor = crearServidorDePrueba();
    await servidor.start();
  });

  test('responde una consulta mínima', async () => {
    const res = await ejecutar<{ __typename: string }>(servidor, 'query Minima { __typename }');
    expect(res.errors).toBeUndefined();
    expect(res.data?.__typename).toBe('Query');
  });

  test('el esquema publica las operaciones de referencia', async () => {
    const res = await ejecutar<{ __schema: { queryType: { fields: { name: string }[] }; mutationType: { fields: { name: string }[] } } }>(
      servidor,
      'query Operaciones { __schema { queryType { fields { name } } mutationType { fields { name } } } }',
      {},
      contextoDePrueba('admin')
    );
    const queries = res.data?.__schema.queryType.fields.map((f) => f.name);
    const mutaciones = res.data?.__schema.mutationType.fields.map((f) => f.name);
    expect(queries).toEqual(
      expect.arrayContaining(['productos', 'producto', 'pedido', 'pedidos', 'resenas', 'reportePorOrigen', 'usuarios', 'yo'])
    );
    expect(mutaciones).toEqual(
      expect.arrayContaining(['login', 'logout', 'crearPedido', 'cambiarEstadoPedido', 'crearResena', 'cambiarRol', 'probarConexion'])
    );
  });

  test('una consulta mal escrita devuelve GRAPHQL_VALIDATION_FAILED', async () => {
    const res = await ejecutar(servidor, 'query Mala { noExiste }');
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
  });

  test('ningún error de la respuesta trae stacktrace', async () => {
    const res = await ejecutar(servidor, 'query Mala { noExiste }');
    expect(JSON.stringify(res.errors)).not.toContain('stacktrace');
  });
});
