import { afterEach, beforeAll, describe, expect, test } from 'vitest';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/**
 * resetear y sembrar borran y cargan datos: solo pueden existir con
 * NODE_ENV=test. El servidor decide que esquema publicar al construirse,
 * asi que cada test cambia NODE_ENV y arma un servidor nuevo.
 */

const entornoOriginal = process.env.NODE_ENV;

async function servidorCon(entorno: string) {
  process.env.NODE_ENV = entorno;
  const servidor = crearServidorDePrueba();
  await servidor.start();
  return servidor;
}

async function cantidadDeResenas(): Promise<number> {
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM comentarios');
  return rows[0].n;
}

beforeAll(async () => {
  await inicializarBase();
});

afterEach(() => {
  process.env.NODE_ENV = entornoOriginal;
});

describe('Entorno de test · las mutaciones no existen fuera de test', () => {
  test.each(['resetear', 'sembrar'])('CA-6: en produccion %s no esta en el esquema', async (mutacion) => {
    await db.query("INSERT INTO comentarios (autor, texto, calificacion) VALUES ('Ana', 'No me borres', 5)");
    const antes = await cantidadDeResenas();
    const servidor = await servidorCon('production');

    const res = await ejecutar(servidor, `mutation Peligrosa { ${mutacion} }`, {}, contextoDePrueba('admin'));

    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(await cantidadDeResenas()).toBe(antes);
    await servidor.stop();
  });

  test('CA-7: en desarrollo resetear tampoco esta en el esquema', async () => {
    const servidor = await servidorCon('development');

    const res = await ejecutar(servidor, 'mutation Peligrosa { resetear }', {}, contextoDePrueba('admin'));

    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
    await servidor.stop();
  });

  test('CA-6: en produccion el error no sugiere el nombre de la mutacion', async () => {
    const servidor = await servidorCon('production');

    const res = await ejecutar(servidor, 'mutation Peligrosa { resete }', {}, contextoDePrueba('admin'));

    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(JSON.stringify(res.errors)).not.toContain('resetear');
    await servidor.stop();
  });

  test('con NODE_ENV=test resetear si existe', async () => {
    const servidor = await servidorCon('test');

    const res = await ejecutar<{ resetear: boolean }>(servidor, 'mutation Resetear { resetear }');

    expect(res.errors).toBeUndefined();
    expect(res.data?.resetear).toBe(true);
    await servidor.stop();
  });
});
