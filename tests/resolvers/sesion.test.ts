import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';
import bcrypt from 'bcryptjs';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import type { Contexto } from '../../src/graphql/contexto';
import type { Rol } from '../../src/tipos';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/** Spec: openspec/changes/f8-sesion. */

const LOGIN = /* GraphQL */ `
  mutation Login($usuario: String!, $contrasena: String!) {
    login(usuario: $usuario, contrasena: $contrasena) {
      id
      usuario
      rol
    }
  }
`;
const YO = /* GraphQL */ `
  query Yo {
    yo {
      id
      usuario
      rol
    }
  }
`;
const LOGOUT = /* GraphQL */ `
  mutation Logout {
    logout
  }
`;

const CLAVE = 'Clave_Sesion_2026!';
const MENSAJE = 'Usuario o contrasena incorrectos.';

interface UsuarioRespuesta {
  id: string;
  usuario: string;
  rol: string;
}

let servidor: ApolloServer<Contexto>;
let ipLibre = 0;

/** Cada test usa su propia IP, asi el limite de uno no afecta a otro. */
function ipNueva(): string {
  ipLibre++;
  return `10.8.0.${ipLibre}`;
}

async function crearUsuario(username: string, rol: Rol): Promise<number> {
  const hash = await bcrypt.hash(CLAVE, 4);
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO usuarios (username, password, rol, nombre) VALUES ($1, $2, $3, $4)
     ON CONFLICT (username) DO UPDATE SET password = EXCLUDED.password, rol = EXCLUDED.rol
     RETURNING id`,
    [username, hash, rol, 'Usuario de sesion']
  );
  return rows[0].id;
}

function login(usuario: string, contrasena: string, contexto = contextoDePrueba(null, ipNueva())) {
  return ejecutar<{ login: UsuarioRespuesta }>(servidor, LOGIN, { usuario, contrasena }, contexto);
}

beforeAll(async () => {
  await inicializarBase();
  await crearUsuario('f8_barista', 'barista');
  await crearUsuario('f8_admin', 'admin');
  servidor = crearServidorDePrueba();
  await servidor.start();
});

describe('F8 · login', () => {
  test('CA-1: login correcto devuelve el usuario e inicia la sesion', async () => {
    const contexto = contextoDePrueba(null, ipNueva());
    const res = await login('f8_barista', CLAVE, contexto);

    expect(res.errors).toBeUndefined();
    expect(res.data?.login).toMatchObject({ usuario: 'f8_barista', rol: 'BARISTA' });
    expect(contexto.sesionesIniciadas).toHaveLength(1);
    expect(contexto.sesionesIniciadas[0]).toMatchObject({ username: 'f8_barista', rol: 'barista' });
  });

  test('CA-2: contrasena incorrecta da UNAUTHENTICATED sin iniciar sesion', async () => {
    const contexto = contextoDePrueba(null, ipNueva());
    const res = await login('f8_barista', 'equivocada', contexto);

    expect(codigoDeError(res)).toBe('UNAUTHENTICATED');
    expect(res.errors?.[0]?.message).toBe(MENSAJE);
    expect(contexto.sesionesIniciadas).toHaveLength(0);
  });

  test('CA-3: usuario inexistente da el mismo mensaje que contrasena incorrecta', async () => {
    const inexistente = await login('f8_no_existe', CLAVE);
    const equivocada = await login('f8_barista', 'equivocada');

    expect(codigoDeError(inexistente)).toBe('UNAUTHENTICATED');
    expect(inexistente.errors?.[0]?.message).toBe(equivocada.errors?.[0]?.message);
  });

  test.each(["' OR 1=1 --", "admin'--"])('CA-4: el payload SQL %s no inicia sesion', async (payload) => {
    const contexto = contextoDePrueba(null, ipNueva());
    const res = await login(payload, 'cualquiera', contexto);

    expect(codigoDeError(res)).toBe('UNAUTHENTICATED');
    expect(contexto.sesionesIniciadas).toHaveLength(0);
  });

  test('CA-5: usuario o contrasena vacios dan BAD_USER_INPUT', async () => {
    expect(codigoDeError(await login('', CLAVE))).toBe('BAD_USER_INPUT');
    expect(codigoDeError(await login('f8_barista', ''))).toBe('BAD_USER_INPUT');
  });

  test('CA-5: los datos vacios no cuentan como intento', async () => {
    const ip = ipNueva();
    for (let i = 0; i < 6; i++) await login('', CLAVE, contextoDePrueba(null, ip));
    const res = await login('f8_barista', CLAVE, contextoDePrueba(null, ip));
    expect(res.errors).toBeUndefined();
  });

  test('CA-6: datos demasiado largos dan UNAUTHENTICATED con el mensaje generico', async () => {
    const largoUsuario = await login('u'.repeat(51), CLAVE);
    const largaClave = await login('f8_barista', 'c'.repeat(73));

    expect(codigoDeError(largoUsuario)).toBe('UNAUTHENTICATED');
    expect(largoUsuario.errors?.[0]?.message).toBe(MENSAJE);
    expect(codigoDeError(largaClave)).toBe('UNAUTHENTICATED');
  });

  test('CA-7: el mensaje de error no repite la entrada', async () => {
    const res = await login('<script>alert(1)</script>', 'x');
    expect(res.errors?.[0]?.message).not.toContain('<script>');
  });
});

describe('F8 · limite por intento de login', () => {
  test('CA-8: despues de 5 fallos la cuenta queda bloqueada aunque la clave sea correcta', async () => {
    const ip = ipNueva();
    for (let i = 0; i < 5; i++) {
      expect(codigoDeError(await login('f8_admin', `mala-${i}`, contextoDePrueba(null, ip)))).toBe('UNAUTHENTICATED');
    }
    const contexto = contextoDePrueba(null, ip);
    const res = await login('f8_admin', CLAVE, contexto);

    expect(codigoDeError(res)).toBe('TOO_MANY_REQUESTS');
    expect(contexto.sesionesIniciadas).toHaveLength(0);
  });

  test('CA-9: despues de 30 fallos con usuarios distintos se bloquea la IP', async () => {
    const ip = ipNueva();
    for (let i = 0; i < 30; i++) await login(`f8_fantasma_${i}`, 'x', contextoDePrueba(null, ip));
    expect(codigoDeError(await login('f8_barista', CLAVE, contextoDePrueba(null, ip)))).toBe('TOO_MANY_REQUESTS');
  });

  test('CA-10: con alias, cada envio cuenta un intento y el sexto queda bloqueado', async () => {
    const campos = Array.from(
      { length: 10 },
      (_, i) => `intento${i}: login(usuario: "f8_barista", contrasena: "mala-${i}") { id }`
    ).join('\n');
    const ip = ipNueva();

    for (let envio = 0; envio < 5; envio++) {
      const res = await ejecutar(servidor, `mutation Alias { ${campos} }`, {}, contextoDePrueba(null, ip));
      const codigos = (res.errors ?? []).map((e) => [e.path?.[0], e.extensions?.code]);
      expect(codigos).toEqual([['intento0', 'UNAUTHENTICATED']]);
    }

    const sexto = await ejecutar(servidor, `mutation Alias { ${campos} }`, {}, contextoDePrueba(null, ip));
    expect(codigoDeError(sexto)).toBe('TOO_MANY_REQUESTS');
  });

  test('CA-21: los logins correctos no cuentan como intentos', async () => {
    const ip = ipNueva();
    for (let i = 0; i < 6; i++) {
      expect((await login('f8_barista', CLAVE, contextoDePrueba(null, ip))).errors).toBeUndefined();
    }
  });

  test('CA-12: otra IP puede iniciar sesion con la misma cuenta', async () => {
    const ip = ipNueva();
    for (let i = 0; i < 5; i++) await login('f8_barista', `mala-${i}`, contextoDePrueba(null, ip));
    const res = await login('f8_barista', CLAVE, contextoDePrueba(null, ipNueva()));
    expect(res.errors).toBeUndefined();
  });
});

describe('F8 · yo y logout', () => {
  test('CA-13: yo sin sesion devuelve null', async () => {
    const res = await ejecutar<{ yo: UsuarioRespuesta | null }>(servidor, YO, {}, contextoDePrueba(null));
    expect(res.errors).toBeUndefined();
    expect(res.data?.yo).toBeNull();
  });

  test('CA-14: yo con sesion devuelve el usuario y su rol', async () => {
    const res = await ejecutar<{ yo: UsuarioRespuesta | null }>(servidor, YO, {}, contextoDePrueba('admin'));
    expect(res.data?.yo).toEqual({ id: '1', usuario: 'admin', rol: 'ADMIN' });
  });

  test('CA-15: logout cierra la sesion y yo pasa a null', async () => {
    const contexto = contextoDePrueba('barista');
    const res = await ejecutar<{ logout: boolean }>(servidor, LOGOUT, {}, contexto);

    expect(res.data?.logout).toBe(true);
    expect(contexto.sesionesCerradas).toBe(1);
    const yo = await ejecutar<{ yo: UsuarioRespuesta | null }>(servidor, YO, {}, contexto);
    expect(yo.data?.yo).toBeNull();
  });

  test('CA-16: logout sin sesion devuelve true sin error', async () => {
    const res = await ejecutar<{ logout: boolean }>(servidor, LOGOUT, {}, contextoDePrueba(null));
    expect(res.errors).toBeUndefined();
    expect(res.data?.logout).toBe(true);
  });
});
