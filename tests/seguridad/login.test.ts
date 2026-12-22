/**
 * =============================================================================
 * BATERÍA DE TESTS DE SEGURIDAD — login (archivo aislado)
 * =============================================================================
 *
 * Estos tests provocan LOGINS FALLIDOS a propósito (para intentar el bypass
 * por SQL y para comparar los mensajes de error). Por eso van en su propio
 * archivo: el rate limiting cuenta los intentos fallidos y, si compartieran
 * proceso con el resto de la suite, el bloqueo terminaría impediendo los
 * logins de los demás tests y los resultados serían inconsistentes.
 *
 * node --test ejecuta cada archivo en un proceso separado, así que este
 * archivo tiene su propio estado de rate limiting.
 * =============================================================================
 */

import { test, beforeAll, afterAll, describe } from 'vitest';
import assert from 'node:assert/strict';
import request from 'supertest';

import { postGraphql } from '../apoyo/graphql';
import {
  app,
  agente,
  prepararBase,
  login,
  crearUsuarioDePrueba,
  limpiarDatosDePrueba,
} from '../apoyo/rest';

describe('Seguridad · Login', () => {
  beforeAll(async () => {
    await prepararBase();
  });

  afterAll(async () => {
    // Borra los usuarios de prueba para no dejar basura en la base.
    await limpiarDatosDePrueba();
  });

  test('los mensajes de login son genéricos (sin enumeración de usuarios)', async () => {
    await crearUsuarioDePrueba('sec_enum', 'Sec_Clave_2024!', 'barista');

    const inexistente = await login(request(app), 'usuario-que-no-existe-xyz', 'x');
    const contraseñaIncorrecta = await login(request(app), 'sec_enum', 'contraseña-equivocada');
    const mensajeInexistente = inexistente.body.errors?.[0]?.message;
    const mensajeIncorrecta = contraseñaIncorrecta.body.errors?.[0]?.message;

    assert.ok(mensajeInexistente, 'El login de un usuario inexistente no devolvió error.');
    assert.equal(
      mensajeInexistente,
      mensajeIncorrecta,
      `Los mensajes distinguen entre "usuario inexistente" (${mensajeInexistente}) y ` +
        `"contraseña incorrecta" (${mensajeIncorrecta}): permite enumerar usuarios.`
    );
  });

  test('el login NO acepta el bypass con payload SQL', async () => {
    const http = agente();
    const res = await login(http, "' OR 1=1 --", 'cualquiera');

    assert.ok(
      !res.body.data?.login,
      'El login aceptó el payload "\' OR 1=1 --": la inyección SQL del login sigue abierta (services/usuarios.service.ts).'
    );

    const yo = await postGraphql(http, 'query Yo { yo { usuario } }');
    assert.equal(yo.body.data.yo, null, 'Quedó una sesión abierta tras un login inyectado.');
  });

  test('el login NO acepta el payload que comenta la contraseña', async () => {
    const res = await login(agente(), "admin'--", 'cualquiera');
    assert.ok(!res.body.data?.login, 'El login aceptó "admin\'--" sin contraseña válida.');
  });
});
