import { beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';

import app from '../../src/app';
import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import { postGraphql } from '../apoyo/graphql';

/** Spec: openspec/changes/f8-sesion (CA-17 a CA-19). */

const LOGIN = 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { usuario rol } }';
const YO = 'query Yo { yo { usuario rol } }';
const LOGOUT = 'mutation Logout { logout }';
const CLAVE = 'Clave_Http_2026!';

function cookieSid(res: request.Response): string {
  const cookies = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  const sid = cookies.find((c) => c.startsWith('sid='));
  if (!sid) throw new Error('la respuesta no trae la cookie sid');
  return sid;
}

function valorSid(cookie: string): string {
  return cookie.split(';')[0];
}

beforeAll(async () => {
  await inicializarBase();
  await db.query(
    `INSERT INTO usuarios (username, password, rol, nombre) VALUES ($1, $2, 'mozo', 'Mozo HTTP')
     ON CONFLICT (username) DO UPDATE SET password = EXCLUDED.password`,
    ['f8_http', await bcrypt.hash(CLAVE, 4)]
  );
});

describe('F8 · sesion por POST /graphql', () => {
  test('CA-17: el login setea la cookie sid HttpOnly y SameSite, y yo la reconoce', async () => {
    const agente = request.agent(app);
    const res = await postGraphql(agente, LOGIN, { usuario: 'f8_http', contrasena: CLAVE });

    expect(res.body.data.login).toEqual({ usuario: 'f8_http', rol: 'MOZO' });
    const cookie = cookieSid(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=(Lax|Strict)/i);

    const yo = await postGraphql(agente, YO);
    expect(yo.body.data.yo).toEqual({ usuario: 'f8_http', rol: 'MOZO' });
  });

  test('CA-18: despues del logout la cookie vieja ya no vale', async () => {
    const agente = request.agent(app);
    const login = await postGraphql(agente, LOGIN, { usuario: 'f8_http', contrasena: CLAVE });
    const vieja = valorSid(cookieSid(login));

    const salida = await postGraphql(agente, LOGOUT);
    expect(salida.body.data.logout).toBe(true);

    const yo = await postGraphql(request(app), YO).set('Cookie', vieja);
    expect(yo.body.data.yo).toBeNull();
  });

  test('CA-19: cada login entrega un sid nuevo y el anterior deja de valer', async () => {
    const agente = request.agent(app);
    const primero = valorSid(cookieSid(await postGraphql(agente, LOGIN, { usuario: 'f8_http', contrasena: CLAVE })));
    const segundo = valorSid(cookieSid(await postGraphql(agente, LOGIN, { usuario: 'f8_http', contrasena: CLAVE })));

    expect(segundo).not.toBe(primero);
    const conElViejo = await postGraphql(request(app), YO).set('Cookie', primero);
    expect(conElViejo.body.data.yo).toBeNull();
  });
});
