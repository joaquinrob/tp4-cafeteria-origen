import { test, beforeAll, describe } from 'vitest';
import assert from 'node:assert/strict';
import { agente, prepararBase, login, crearUsuarioDePrueba } from '../apoyo/rest';
import { postGraphql } from '../apoyo/graphql';

/**
 * Tests de autenticación del TP4, migrados a POST /graphql (F8).
 *
 * NO dependen de las contraseñas de la carga inicial: cada usuario de prueba
 * se crea con una contraseña conocida. Así el grupo puede cambiar las
 * credenciales de ejemplo sin romper la suite.
 */

const YO = 'query Yo { yo { usuario rol } }';

describe('Autenticación', () => {
  beforeAll(async () => {
    await prepararBase();
  });

  test('el login con credenciales válidas devuelve la sesión', async () => {
    await crearUsuarioDePrueba('func_admin', 'Clave_Funcional_2024!', 'admin');
    const res = await login(agente(), 'func_admin', 'Clave_Funcional_2024!');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.login.usuario, 'func_admin');
    assert.equal(res.body.data.login.rol, 'ADMIN');
  });

  test('yo devuelve el usuario de la sesión', async () => {
    await crearUsuarioDePrueba('func_barista', 'Clave_Funcional_2024!', 'barista');

    const http = agente();
    await login(http, 'func_barista', 'Clave_Funcional_2024!');

    const res = await postGraphql(http, YO);
    assert.deepEqual(res.body.data.yo, { usuario: 'func_barista', rol: 'BARISTA' });
  });

  test('un password incorrecto es rechazado', async () => {
    await crearUsuarioDePrueba('func_mal', 'Clave_Funcional_2024!', 'barista');
    const res = await login(agente(), 'func_mal', 'contraseña-equivocada');
    assert.equal(res.body.errors[0].extensions.code, 'UNAUTHENTICATED');
  });

  test('un usuario inexistente es rechazado', async () => {
    const res = await login(agente(), 'usuario-fantasma', 'loquesea');
    assert.equal(res.body.errors[0].extensions.code, 'UNAUTHENTICATED');
  });

  test('sin sesión, yo devuelve null', async () => {
    const res = await postGraphql(agente(), YO);
    assert.equal(res.body.data.yo, null);
  });

  test('el logout responde true', async () => {
    await crearUsuarioDePrueba('func_logout', 'Clave_Funcional_2024!', 'mozo');

    const http = agente();
    await login(http, 'func_logout', 'Clave_Funcional_2024!');

    const res = await postGraphql(http, 'mutation Logout { logout }');
    assert.equal(res.body.data.logout, true);
  });
});
