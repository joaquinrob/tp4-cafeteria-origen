import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';

import app from '../../src/app';
import config from '../../src/config';
import * as db from '../../src/db';
import * as pedidos from '../../src/services/pedidos.service';
import type { Rol } from '../../src/tipos';
import { crearUsuarioDePrueba, limpiarDatosDePrueba, login, prepararBase } from '../apoyo/rest';
import { postGraphql } from '../apoyo/graphql';

/** Spec: openspec/changes/migracion-seguridad-tp4 (CA-1 a CA-10 y CA-13). */

const CLAVE = 'Sec_Clave_2024!';
/** PNG real de 1x1 pixel. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const HTML = Buffer.from('<script>alert(1)</script><!-- relleno para pasar los 12 bytes -->').toString('base64');

const subidas: string[] = [];

function cookiesDe(res: request.Response): string[] {
  const setCookie = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  return setCookie.map((c) => c.split(';')[0]);
}

/** Inicia sesion por /graphql y pide el token CSRF de las rutas REST. */
async function sesionConToken(username: string, rol: Rol) {
  await crearUsuarioDePrueba(username, CLAVE, rol);
  const res = await login(request(app), username, CLAVE);
  const sesion = cookiesDe(res);
  const csrf = await request(app).get('/api/csrf-token').set('Cookie', sesion.join('; '));
  return { cookies: [...sesion, ...cookiesDe(csrf)].join('; '), token: String(csrf.body.token) };
}

function subir(cookies: string, token: string | null, nombre: string, contenidoBase64: string) {
  const peticion = request(app).post('/api/admin/imagenes').set('Cookie', cookies);
  if (token) peticion.set('X-CSRF-Token', token);
  return peticion.send({ nombre, contenidoBase64 });
}

function archivosEnUploads(): string[] {
  return fs.existsSync(config.uploadsDir) ? fs.readdirSync(config.uploadsDir) : [];
}

beforeAll(async () => {
  await prepararBase();
});

afterAll(async () => {
  for (const url of subidas) {
    const archivo = path.join(config.uploadsDir, path.basename(url));
    if (fs.existsSync(archivo)) fs.unlinkSync(archivo);
  }
  await limpiarDatosDePrueba();
});

describe('Rutas REST eliminadas', () => {
  test.each([
    ['post', '/api/auth/login'],
    ['post', '/api/auth/logout'],
    ['get', '/api/auth/yo'],
  ] as const)('CA-1: %s %s responde 404', async (metodo, ruta) => {
    const res = await request(app)[metodo](ruta).send({ username: 'admin', password: 'x' });
    expect(res.status).toBe(404);
  });

  test('CA-2: la administracion REST ya no existe, ni siquiera para un admin con token', async () => {
    const { cookies, token } = await sesionConToken('sec_rest_admin', 'admin');
    const conSesion = (peticion: request.Test) => peticion.set('Cookie', cookies).set('X-CSRF-Token', token);

    expect((await conSesion(request(app).get('/api/admin/usuarios'))).status).toBe(404);
    expect((await conSesion(request(app).put('/api/admin/usuarios/1')).send({ rol: 'cliente' })).status).toBe(404);
    expect((await conSesion(request(app).post('/api/admin/probar-conexion')).send({ host: 'localhost' })).status).toBe(404);
  });

  test('CA-3: no existe el diagnostico, ni por REST ni por GraphQL', async () => {
    const { cookies } = await sesionConToken('sec_rest_diag', 'admin');
    expect((await request(app).get('/api/_diagnostico')).status).toBe(404);
    expect((await request(app).get('/api/_diagnostico').set('Cookie', cookies)).status).toBe(404);

    const res = await postGraphql(request(app), 'query Q { __schema { queryType { fields { name } } } }');
    const campos: string[] = res.body.data.__schema.queryType.fields.map((f: { name: string }) => f.name);
    expect(campos.filter((c) => /diagn|debug|entorno|env/i.test(c))).toEqual([]);
  });

  test('CA-4: no existen las resenas por REST', async () => {
    expect((await request(app).get('/api/comentarios')).status).toBe(404);
    expect((await request(app).post('/api/comentarios').send({ texto: 'x' })).status).toBe(404);
  });

  test.each([
    ['get', '/api/productos'],
    ['get', '/api/productos/1'],
    ['post', '/api/pedidos'],
    ['get', '/api/pedidos'],
    ['get', '/api/pedidos/1'],
    ['patch', '/api/pedidos/1/estado'],
    ['get', '/api/reportes/facturacion'],
  ] as const)('CA-13: %s %s responde 404 y no toca los pedidos', async (metodo, ruta) => {
    const creado = await pedidos.crear({ mesa: '4', cliente: '', items: [{ productoId: 19, cantidad: 1 }] });
    if (!creado) throw new Error('no se creo el pedido');
    const foto = async () => (await db.query('SELECT id, estado FROM pedidos ORDER BY id')).rows;
    const antes = await foto();
    const csrf = await request(app).get('/api/csrf-token');

    const res = await request(app)
      [metodo](ruta.replace('pedidos/1', `pedidos/${creado.id}`))
      .set('Cookie', cookiesDe(csrf).join('; '))
      .set('X-CSRF-Token', String(csrf.body.token))
      .send({ mesa: '4', items: [{ productoId: 19, cantidad: 1 }], estado: 'listo' });

    expect(res.status).toBe(404);
    expect(await foto()).toEqual(antes);
  });

  test('CA-5: se conservan /api/salud y /api/csrf-token', async () => {
    expect((await request(app).get('/api/salud')).status).toBe(200);
    expect((await request(app).get('/api/csrf-token')).status).toBe(200);
  });
});

describe('POST /api/admin/imagenes', () => {
  test('CA-6: un admin sube un PNG y recibe una URL con nombre generado', async () => {
    const { cookies, token } = await sesionConToken('sec_img_admin', 'admin');
    const res = await subir(cookies, token, 'logo.png', PNG);

    expect(res.status).toBe(200);
    subidas.push(res.body.url);
    expect(res.body.url).toMatch(/^\/uploads\/[a-f0-9]{32}\.png$/);
  });

  test('CA-7: un anonimo o un barista no pueden subir', async () => {
    const antes = archivosEnUploads().length;
    const anonimo = await request(app).get('/api/csrf-token');
    const sinSesion = await subir(cookiesDe(anonimo).join('; '), String(anonimo.body.token), 'logo.png', PNG);
    expect([401, 403]).toContain(sinSesion.status);

    const { cookies, token } = await sesionConToken('sec_img_barista', 'barista');
    const barista = await subir(cookies, token, 'logo.png', PNG);
    expect([401, 403]).toContain(barista.status);
    expect(archivosEnUploads().length).toBe(antes);
  });

  test('CA-8: sin token CSRF responde 403', async () => {
    const { cookies } = await sesionConToken('sec_img_csrf', 'admin');
    const res = await subir(cookies, null, 'logo.png', PNG);
    expect(res.status).toBe(403);
  });

  test.each([
    ['prueba.html', HTML],
    ['disfrazado.png', HTML],
  ])('CA-9: %s se rechaza con 400 y no se guarda', async (nombre, contenido) => {
    const { cookies, token } = await sesionConToken('sec_img_html', 'admin');
    const antes = archivosEnUploads().length;
    const res = await subir(cookies, token, nombre, contenido);

    expect(res.status).toBe(400);
    expect(archivosEnUploads().length).toBe(antes);
  });

  test('CA-10: un nombre con ../ no escribe fuera de uploads', async () => {
    const { cookies, token } = await sesionConToken('sec_img_ruta', 'admin');
    const res = await subir(cookies, token, '../../pwned-prueba.png', PNG);

    if (res.status === 200) {
      subidas.push(res.body.url);
      expect(res.body.url).toMatch(/^\/uploads\/[a-f0-9]{32}\.png$/);
    }
    expect(fs.existsSync(path.join(config.uploadsDir, '..', '..', 'pwned-prueba.png'))).toBe(false);
    expect(fs.existsSync(path.join(config.uploadsDir, '..', 'pwned-prueba.png'))).toBe(false);
  });
});
