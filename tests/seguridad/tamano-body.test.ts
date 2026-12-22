import { describe, expect, test } from 'vitest';
import request from 'supertest';

import app from '../../src/app';
import { postGraphql } from '../apoyo/graphql';

/** Falla 32 · Tamano de peticion sin limite. Spec: openspec/changes/f1-endpoint-unico (CA-8 a CA-10). */

function consultaDe(kilobytes: number): string {
  const relleno = 'x'.repeat(kilobytes * 1024);
  return `# ${relleno}\nquery Grande { __typename }`;
}

describe('Falla 32 · body maximo de 100 KB', () => {
  test('CA-8: un body de 150 KB responde 413 con PAYLOAD_TOO_LARGE', async () => {
    const res = await postGraphql(request(app), consultaDe(150));
    expect(res.status).toBe(413);
    expect(res.body.data).toBeUndefined();
    expect(res.body.errors?.[0]?.extensions?.code).toBe('PAYLOAD_TOO_LARGE');
    expect(res.body.errors?.[0]?.message).not.toContain('xxxx');
  });

  test('CA-9: despues del rechazo el servidor sigue atendiendo', async () => {
    await postGraphql(request(app), consultaDe(150));
    const res = await postGraphql(request(app), 'query Minima { __typename }');
    expect(res.status).toBe(200);
  });

  test('CA-10: un body de 90 KB no se rechaza por tamano', async () => {
    const res = await postGraphql(request(app), consultaDe(90));
    expect(res.status).not.toBe(413);
    expect(res.body.data).toEqual({ __typename: 'Query' });
  });
});
