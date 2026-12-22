import { beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';

import { app, prepararBase } from '../apoyo/rest';

/**
 * Fallas 5-7 · Los errores que arma graphql no repiten los valores recibidos.
 * Spec: openspec/changes/f1-endpoint-unico (CA-11 y CA-12). Por HTTP, como el front.
 */

const ATAQUE = '<script>alert(1)</script>';
const CREAR = 'mutation Crear($input: NuevoPedidoInput!) { crearPedido(input: $input) { id } }';

async function errorDe(cuerpo: Record<string, unknown>): Promise<{ mensaje: string; codigo: unknown }> {
  const res = await request(app).post('/graphql').set('Content-Type', 'application/json').send(cuerpo);
  expect(JSON.stringify(res.body)).not.toContain('<script>');
  const [error] = res.body.errors as { message: string; extensions: { code: string } }[];
  return { mensaje: error.message, codigo: error.extensions.code };
}

beforeAll(async () => {
  await prepararBase();
});

describe('Errores de la consulta', () => {
  test('CA-11: una variable de tipo equivocado da BAD_USER_INPUT sin repetir el valor', async () => {
    const error = await errorDe({ query: CREAR, variables: { input: { mesaId: ATAQUE, items: [] } } });
    expect(error).toEqual({ codigo: 'BAD_USER_INPUT', mensaje: 'Los datos enviados no son válidos.' });
  });

  test('CA-11: una variable obligatoria que falta da el mismo mensaje', async () => {
    const error = await errorDe({ query: CREAR });
    expect(error).toEqual({ codigo: 'BAD_USER_INPUT', mensaje: 'Los datos enviados no son válidos.' });
  });

  test.each([
    ['un literal de tipo equivocado', { query: `query Q { productos(filtro: { precioMax: "${ATAQUE}" }) { id } }` }, 'GRAPHQL_VALIDATION_FAILED'],
    ['un enum con otro valor', { query: `query Q { productos(filtro: { tipo: "${ATAQUE}" }) { id } }` }, 'GRAPHQL_VALIDATION_FAILED'],
    ['un objeto donde va un texto', { query: `query Q { producto(id: { a: "${ATAQUE}" }) { id } }` }, 'GRAPHQL_VALIDATION_FAILED'],
    ['un error de sintaxis', { query: `query Q { "${ATAQUE}" }` }, 'GRAPHQL_PARSE_FAILED'],
    ['una operacion inexistente', { query: 'query Q { __typename }', operationName: ATAQUE }, 'OPERATION_RESOLUTION_FAILURE'],
  ])('CA-12: %s no se repite en el mensaje', async (_caso, cuerpo, codigo) => {
    const error = await errorDe(cuerpo);
    expect(error.codigo).toBe(codigo);
    expect(error.mensaje).toMatch(/^(Un valor de la consulta|La consulta tiene|La operación pedida)/);
  });
});
