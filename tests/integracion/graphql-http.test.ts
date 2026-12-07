import { describe, expect, test } from 'vitest';
import request from 'supertest';

import app from '../../src/app';
import { postGraphql } from '../apoyo/graphql';

describe('POST /graphql (base común)', () => {
  test('responde una consulta con Content-Type: application/json', async () => {
    const res = await postGraphql(request(app), 'query Minima { __typename }');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { __typename: 'Query' } });
  });

  test('csrfPrevention: un POST "simple" (text/plain) sin header propio se rechaza', async () => {
    const res = await request(app)
      .post('/graphql')
      .set('Content-Type', 'text/plain')
      .send(JSON.stringify({ query: 'query Minima { __typename }' }));
    expect(res.status).toBe(400);
    expect(res.text).not.toContain('"data"');
  });

  test('una mutación nunca se acepta por GET', async () => {
    const res = await request(app)
      .get('/graphql')
      .query({ query: 'mutation Salir { logout }' })
      .set('apollo-require-preflight', 'true');
    expect(res.status).toBe(405);
  });

  test('GET /api/salud se conserva para el healthcheck de Docker', async () => {
    const res = await request(app).get('/api/salud');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});
