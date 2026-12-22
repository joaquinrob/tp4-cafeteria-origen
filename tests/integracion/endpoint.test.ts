import { beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';

import app from '../../src/app';
import { inicializarBase, USUARIOS_INICIALES } from '../../src/inicializar';
import { postGraphql } from '../apoyo/graphql';

/** Spec: openspec/changes/f1-endpoint-unico (CA-1 a CA-5). */

const LOGIN = 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { usuario } }';
const YO = 'query Yo { yo { usuario } }';
const mozo = USUARIOS_INICIALES.find((u) => u.username === 'mozo')!;

beforeAll(async () => {
  await inicializarBase();
});

describe('F1 · solo POST /graphql', () => {
  test('CA-1: una consulta por POST con JSON responde 200', async () => {
    const res = await postGraphql(request(app), 'query Minima { __typename }');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { __typename: 'Query' } });
  });

  test('CA-2: una mutacion por GET responde 405 y no se ejecuta', async () => {
    const agente = request.agent(app);
    await postGraphql(agente, LOGIN, { usuario: mozo.username, contrasena: mozo.password });

    const res = await agente
      .get('/graphql')
      .query({ query: 'mutation Salir { logout }' })
      .set('apollo-require-preflight', 'true');
    expect(res.status).toBe(405);

    const yo = await postGraphql(agente, YO);
    expect(yo.body.data.yo).toEqual({ usuario: 'mozo' });
  });

  test('CA-3: una consulta por GET tambien responde 405 con Allow: POST', async () => {
    const res = await request(app)
      .get('/graphql')
      .query({ query: '{ __typename }' })
      .set('apollo-require-preflight', 'true');
    expect(res.status).toBe(405);
    expect(res.headers.allow).toBe('POST');
    expect(res.body.errors?.[0]?.extensions?.code).toBe('METHOD_NOT_ALLOWED');
  });

  test('CA-4: un navegador no recibe el Sandbox', async () => {
    const res = await request(app).get('/graphql').set('Accept', 'text/html');
    expect(res.status).toBe(405);
    expect(res.headers['content-type'] ?? '').not.toContain('text/html');
    expect(res.text).not.toMatch(/<html|sandbox|embeddable/i);
  });

  test('CA-5: un POST simple con text/plain se rechaza (csrfPrevention)', async () => {
    const agente = request.agent(app);
    await postGraphql(agente, LOGIN, { usuario: mozo.username, contrasena: mozo.password });

    const res = await agente
      .post('/graphql')
      .set('Content-Type', 'text/plain')
      .send(JSON.stringify({ query: 'mutation Salir { logout }' }));
    expect(res.status).toBe(400);

    const yo = await postGraphql(agente, YO);
    expect(yo.body.data.yo).toEqual({ usuario: 'mozo' });
  });
});
