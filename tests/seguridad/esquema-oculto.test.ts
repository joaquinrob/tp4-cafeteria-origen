import { afterEach, describe, expect, test } from 'vitest';

import { codigoDeError, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/** Fallas 25 y 31. Spec: openspec/changes/fallas-25-26-31 (CA-1 a CA-7). */

const entornoOriginal = process.env.NODE_ENV;

afterEach(() => {
  process.env.NODE_ENV = entornoOriginal;
});

/** El servidor decide al construirse: se arma uno nuevo con el entorno pedido. */
async function servidorCon(entorno: string) {
  process.env.NODE_ENV = entorno;
  const servidor = crearServidorDePrueba();
  await servidor.start();
  return servidor;
}

describe('Falla 25 · introspeccion', () => {
  test('CA-1: en produccion __schema se rechaza y no filtra operaciones', async () => {
    const res = await ejecutar(await servidorCon('production'), 'query Esquema { __schema { types { name } } }');
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(JSON.stringify(res)).not.toMatch(/cambiarRol|probarConexion/);
  });

  test('CA-2: en produccion __type se rechaza', async () => {
    const res = await ejecutar(await servidorCon('production'), 'query Tipo { __type(name: "Mutation") { fields { name } } }');
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
  });

  test.each(['development', 'test'])('CA-3: con NODE_ENV=%s la introspeccion sigue abierta', async (entorno) => {
    const res = await ejecutar<{ __schema: { queryType: { name: string } } }>(
      await servidorCon(entorno),
      'query Esquema { __schema { queryType { name } } }'
    );
    expect(res.errors).toBeUndefined();
    expect(res.data?.__schema.queryType.name).toBe('Query');
  });

  test('CA-4: en produccion __typename sigue funcionando', async () => {
    const res = await ejecutar<{ __typename: string }>(await servidorCon('production'), 'query Minima { __typename }');
    expect(res.data?.__typename).toBe('Query');
  });
});

describe('Falla 31 · sugerencias', () => {
  test('CA-5: en produccion un campo mal escrito no revela el nombre real', async () => {
    const res = await ejecutar(await servidorCon('production'), 'mutation M { cambiarRo }');
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
    const mensaje = res.errors?.[0]?.message ?? '';
    expect(mensaje).not.toMatch(/Did you mean/i);
    expect(mensaje).not.toContain('cambiarRol');
  });

  test('CA-6: en produccion un argumento mal escrito tampoco', async () => {
    const res = await ejecutar(await servidorCon('production'), 'query Q { productos(filtr: {}) { id } }');
    const mensajes = (res.errors ?? []).map((e) => e.message).join(' ');
    expect(mensajes).not.toMatch(/Did you mean/i);
    expect(mensajes).not.toContain('"filtro"');
  });

  test('CA-7: en desarrollo la sugerencia ayuda', async () => {
    const res = await ejecutar(await servidorCon('development'), 'mutation M { cambiarRo }');
    expect(res.errors?.[0]?.message).toContain('cambiarRol');
  });
});
