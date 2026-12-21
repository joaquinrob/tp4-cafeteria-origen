import { beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';

import app from '../../src/app';
import { inicializarBase, USUARIOS_INICIALES } from '../../src/inicializar';
import { postGraphql } from '../apoyo/graphql';

/** Falla 29 · Batching sin limite. Spec: openspec/changes/f1-endpoint-unico (CA-6, CA-7). */

const LOGIN = 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { usuario } }';
const barista = USUARIOS_INICIALES.find((u) => u.username === 'barista')!;

beforeAll(async () => {
  await inicializarBase();
});

describe('Falla 29 · batching deshabilitado', () => {
  test('CA-6: un arreglo de 2 operaciones responde 400 y no ejecuta ninguna', async () => {
    const res = await request(app)
      .post('/graphql')
      .set('Content-Type', 'application/json')
      .send([{ query: 'query A { __typename }' }, { query: 'query B { __typename }' }]);
    expect(res.status).toBe(400);
    expect(res.text).not.toContain('"data"');
  });

  test('CA-7: un arreglo de 500 login no cuenta ningun intento', async () => {
    const lote = Array.from({ length: 500 }, (_, i) => ({
      query: LOGIN,
      variables: { usuario: barista.username, contrasena: `mala-${i}` },
    }));
    const res = await request(app).post('/graphql').set('Content-Type', 'application/json').send(lote);
    expect(res.status).toBe(400);

    // Si se hubiera contado algun intento, despues de 5 la cuenta estaria bloqueada.
    const login = await postGraphql(request(app), LOGIN, { usuario: barista.username, contrasena: barista.password });
    expect(login.body.errors).toBeUndefined();
    expect(login.body.data.login).toEqual({ usuario: 'barista' });
  });
});
