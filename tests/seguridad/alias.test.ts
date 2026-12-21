import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import { inicializarBase, USUARIOS_INICIALES } from '../../src/inicializar';
import type { Contexto } from '../../src/graphql/contexto';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/** Falla 26 · Abuso de alias. Spec: openspec/changes/fallas-25-26-31 (CA-8, CA-9, CA-11). */

const barista = USUARIOS_INICIALES.find((u) => u.username === 'barista')!;
const LOGIN = 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { usuario } }';

let servidor: ApolloServer<Contexto>;

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

function loginsConAlias(cantidad: number): string {
  const campos = Array.from(
    { length: cantidad },
    (_, i) => `intento${i}: login(usuario: "${barista.username}", contrasena: "mala-${i}") { id }`
  ).join('\n');
  return `mutation Alias { ${campos} }`;
}

describe('Falla 26 · limite de alias', () => {
  test('CA-8: una operacion con 10 alias se ejecuta', async () => {
    const campos = Array.from({ length: 10 }, (_, i) => `a${i}: __typename`).join(' ');
    const res = await ejecutar(servidor, `query Diez { ${campos} }`);
    expect(res.errors).toBeUndefined();
  });

  test('CA-9: 11 login con alias se rechazan sin contar ningun intento', async () => {
    const ip = '10.26.0.1';
    const res = await ejecutar(servidor, loginsConAlias(11), {}, contextoDePrueba(null, ip));
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(res.errors?.[0]?.message).toBe('La operacion tiene demasiados alias (maximo 10).');

    // Con 4 fallos mas, un solo intento contado por la operacion rechazada bloquearia la cuenta.
    for (let i = 0; i < 4; i++) {
      await ejecutar(servidor, LOGIN, { usuario: barista.username, contrasena: `otra-${i}` }, contextoDePrueba(null, ip));
    }
    const correcto = await ejecutar(
      servidor,
      LOGIN,
      { usuario: barista.username, contrasena: barista.password },
      contextoDePrueba(null, ip)
    );
    expect(correcto.errors).toBeUndefined();
  });

  test('CA-11: la cola de la barra (2 alias) pasa la validacion', async () => {
    const res = await ejecutar(
      servidor,
      `query ColaDeLaBarra {
        pendientes: pedidos(estado: PENDIENTE) { id }
        enPreparacion: pedidos(estado: EN_PREPARACION) { id }
      }`,
      {},
      contextoDePrueba('barista')
    );
    expect(codigoDeError(res)).not.toBe('GRAPHQL_VALIDATION_FAILED');
  });
});
