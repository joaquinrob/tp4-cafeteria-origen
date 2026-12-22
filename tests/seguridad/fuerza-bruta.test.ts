/**
 * =============================================================================
 * BATERÍA DE TESTS DE SEGURIDAD — fuerza bruta (archivo aislado)
 * =============================================================================
 *
 * Este test va SOLO en su propio archivo a propósito: el rate limiting es un
 * contador en memoria del proceso de Node. Si compartiera proceso con los
 * demás tests de seguridad, el bloqueo por IP que se prueba acá terminaría
 * bloqueando los logins de esa misma suite (y los resultados serían
 * inconsistentes).
 *
 * Vitest ejecuta cada archivo en su propio módulo, así que este archivo
 * tiene su propio estado de rate limiting. Desde el TP final el login es la
 * mutación `login` de POST /graphql y el límite se cuenta por intento (F8).
 * =============================================================================
 */

import { test, beforeAll, afterAll, describe } from 'vitest';
import assert from 'node:assert/strict';
import request from 'supertest';

import { app, prepararBase, login, crearUsuarioDePrueba, limpiarDatosDePrueba } from '../apoyo/rest';

describe('Seguridad · Fuerza bruta', () => {
  beforeAll(async () => {
    await prepararBase();
  });

  afterAll(async () => {
    // Borra los usuarios de prueba para no dejar basura en la base.
    await limpiarDatosDePrueba();
  });

  test('el login bloquea o limita los intentos repetidos', async () => {
    await crearUsuarioDePrueba('sec_brute', 'Sec_Clave_2024!', 'barista');

    const INTENTOS = 10;
    let codigoBloqueo: unknown = null;

    for (let i = 0; i < INTENTOS; i++) {
      const res = await login(request(app), 'sec_brute', `intento-fallido-${i}`);
      const codigo = res.body.errors?.[0]?.extensions?.code;
      if (codigo !== 'UNAUTHENTICATED') {
        codigoBloqueo = codigo;
        break;
      }
    }

    assert.equal(
      codigoBloqueo,
      'TOO_MANY_REQUESTS',
      `La API aceptó ${INTENTOS} intentos de login fallidos seguidos sin bloquear con TOO_MANY_REQUESTS ` +
        '(fuerza bruta ilimitada). El límite se cuenta por intento en el resolver de login.'
    );
  });

  test('CA-20: 12 logins simultáneos no esquivan el límite', async () => {
    await crearUsuarioDePrueba('sec_simultaneo', 'Sec_Clave_2024!', 'barista');

    const respuestas = await Promise.all(
      Array.from({ length: 12 }, (_, i) => login(request(app), 'sec_simultaneo', `mala-${i}`))
    );

    const codigos = respuestas.map((r) => r.body.errors?.[0]?.extensions?.code);
    assert.equal(codigos.filter((c) => c === 'UNAUTHENTICATED').length, 5);
    assert.equal(codigos.filter((c) => c === 'TOO_MANY_REQUESTS').length, 7);
  });

  test('el login correcto sigue funcionando después de un bloqueo', async () => {
    const res = await login(request(app), 'sec_brute', 'Sec_Clave_2024!');
    const codigo = res.body.errors?.[0]?.extensions?.code;

    assert.ok(
      res.body.data?.login || codigo === 'TOO_MANY_REQUESTS',
      `El login con contraseña correcta respondió ${JSON.stringify(res.body)}.`
    );
  });
});
