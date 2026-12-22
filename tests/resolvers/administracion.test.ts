import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ApolloServer } from '@apollo/server';

const probar = vi.hoisted(() => vi.fn(async () => true));
vi.mock('../../src/services/conexion.service', () => ({ probar }));

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import { sesiones } from '../../src/middleware/sesion';
import * as pedidos from '../../src/services/pedidos.service';
import type { Contexto } from '../../src/graphql/contexto';
import type { Rol } from '../../src/tipos';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar, USUARIOS_DE_PRUEBA } from '../apoyo/graphql';

/** Spec: openspec/changes/f9-administracion. */

const USUARIOS = 'query Usuarios { usuarios { id usuario rol } }';
const CAMBIAR_ROL = 'mutation CambiarRol($usuarioId: ID!, $rol: Rol!) { cambiarRol(usuarioId: $usuarioId, rol: $rol) { id usuario rol } }';
const REPORTE = 'query Reporte($desde: String, $hasta: String) { reportePorOrigen(desde: $desde, hasta: $hasta) { origen unidades facturado } }';
const PROBAR = 'mutation Probar($host: String!) { probarConexion(host: $host) }';

interface UsuarioRespuesta {
  id: string;
  usuario: string;
  rol: string;
}
interface FilaReporte {
  origen: string;
  unidades: number;
  facturado: number;
}

let servidor: ApolloServer<Contexto>;

async function idProducto(nombre: string): Promise<number> {
  const { rows } = await db.query<{ id: number }>('SELECT id FROM productos WHERE nombre = $1', [nombre]);
  return rows[0].id;
}

async function crearUsuario(username: string, rol: Rol): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO usuarios (username, password, rol, nombre) VALUES ($1, 'x', $2, $3)
     ON CONFLICT (username) DO UPDATE SET rol = EXCLUDED.rol RETURNING id`,
    [username, rol, username]
  );
  return rows[0].id;
}

async function rolEnLaBase(id: number): Promise<string> {
  const { rows } = await db.query<{ rol: string }>('SELECT rol FROM usuarios WHERE id = $1', [id]);
  return rows[0].rol;
}

/** Crea un pedido y le fija la fecha de creacion. */
async function pedidoDelDia(fecha: string, items: { productoId: number; cantidad: number }[]): Promise<number> {
  const pedido = await pedidos.crear({ mesa: '9', cliente: '', items });
  if (!pedido) throw new Error('no se creo el pedido');
  await db.query('UPDATE pedidos SET creado_en = $1::timestamptz WHERE id = $2', [`${fecha}T12:00:00Z`, pedido.id]);
  return pedido.id;
}

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

beforeEach(() => {
  probar.mockClear();
});

describe('F9 · solo ADMIN', () => {
  const operaciones: [string, string, Record<string, unknown>][] = [
    ['usuarios', USUARIOS, {}],
    ['reportePorOrigen', REPORTE, {}],
    ['cambiarRol', CAMBIAR_ROL, { usuarioId: '5', rol: 'ADMIN' }],
    ['probarConexion', PROBAR, { host: 'localhost' }],
  ];

  test.each(operaciones)('CA-1: %s sin sesion da UNAUTHENTICATED', async (_nombre, operacion, variables) => {
    const res = await ejecutar(servidor, operacion, variables, contextoDePrueba(null));
    expect(codigoDeError(res)).toBe('UNAUTHENTICATED');
  });

  test.each(operaciones.flatMap(([nombre, op, vars]) => (['cliente', 'mozo', 'barista'] as const).map((rol) => [nombre, rol, op, vars] as const)))(
    'CA-2: %s con rol %s da FORBIDDEN',
    async (_nombre, rol, operacion, variables) => {
      const res = await ejecutar(servidor, operacion, variables, contextoDePrueba(rol));
      expect(codigoDeError(res)).toBe('FORBIDDEN');
    }
  );

  test('CA-2: un cliente no se puede dar el rol ADMIN', async () => {
    const cliente = USUARIOS_DE_PRUEBA.cliente;
    await ejecutar(servidor, CAMBIAR_ROL, { usuarioId: String(cliente.id), rol: 'ADMIN' }, contextoDePrueba('cliente'));
    expect(await rolEnLaBase(cliente.id)).toBe('cliente');
  });

  test('CA-2: un no-admin nunca ejecuta el ping', async () => {
    await ejecutar(servidor, PROBAR, { host: 'localhost' }, contextoDePrueba('barista'));
    expect(probar).not.toHaveBeenCalled();
  });
});

describe('F9 · usuarios', () => {
  test('CA-3: el admin ve los usuarios ordenados por id, con el rol como enum', async () => {
    const res = await ejecutar<{ usuarios: UsuarioRespuesta[] }>(servidor, USUARIOS, {}, contextoDePrueba('admin'));
    expect(res.errors).toBeUndefined();
    const lista = res.data?.usuarios ?? [];
    expect(lista.slice(0, 5)).toEqual([
      { id: '1', usuario: 'admin', rol: 'ADMIN' },
      { id: '2', usuario: 'valentina', rol: 'ADMIN' },
      { id: '3', usuario: 'barista', rol: 'BARISTA' },
      { id: '4', usuario: 'mozo', rol: 'MOZO' },
      { id: '5', usuario: 'cliente', rol: 'CLIENTE' },
    ]);
  });

  test('CA-3: el tipo Usuario no expone la contrasena', async () => {
    const res = await ejecutar(servidor, 'query Clave { usuarios { password } }', {}, contextoDePrueba('admin'));
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
  });
});

describe('F9 · cambiarRol', () => {
  test('CA-4: el admin cambia el rol y queda guardado', async () => {
    const id = await crearUsuario('f9_cliente', 'cliente');
    const res = await ejecutar<{ cambiarRol: UsuarioRespuesta }>(
      servidor,
      CAMBIAR_ROL,
      { usuarioId: String(id), rol: 'MOZO' },
      contextoDePrueba('admin')
    );
    expect(res.errors).toBeUndefined();
    expect(res.data?.cambiarRol).toEqual({ id: String(id), usuario: 'f9_cliente', rol: 'MOZO' });
    expect(await rolEnLaBase(id)).toBe('mozo');
  });

  test('CA-5: un admin no puede cambiar su propio rol', async () => {
    const admin = USUARIOS_DE_PRUEBA.admin;
    const res = await ejecutar(servidor, CAMBIAR_ROL, { usuarioId: String(admin.id), rol: 'CLIENTE' }, contextoDePrueba('admin'));
    expect(codigoDeError(res)).toBe('FORBIDDEN');
    expect(await rolEnLaBase(admin.id)).toBe('admin');
  });

  test('CA-6: usuario inexistente da NOT_FOUND', async () => {
    const res = await ejecutar(servidor, CAMBIAR_ROL, { usuarioId: '99999', rol: 'MOZO' }, contextoDePrueba('admin'));
    expect(codigoDeError(res)).toBe('NOT_FOUND');
  });

  test.each(['abc', '0', '-3', '1.5'])('CA-7: el id "%s" da BAD_USER_INPUT', async (usuarioId) => {
    const res = await ejecutar(servidor, CAMBIAR_ROL, { usuarioId, rol: 'MOZO' }, contextoDePrueba('admin'));
    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
  });

  test('CA-8: al cambiar el rol se cierran las sesiones del usuario', async () => {
    const id = await crearUsuario('f9_con_sesion', 'barista');
    const ahora = Date.now();
    sesiones.set('sid-de-prueba-f9', {
      usuario: { id, username: 'f9_con_sesion', rol: 'barista', nombre: null },
      creadaEn: ahora,
      expiraEn: ahora + 60_000,
      ultimoUso: ahora,
    });

    await ejecutar(servidor, CAMBIAR_ROL, { usuarioId: String(id), rol: 'CLIENTE' }, contextoDePrueba('admin'));
    expect(sesiones.has('sid-de-prueba-f9')).toBe(false);
  });
});

describe('F9 · reportePorOrigen', () => {
  test('CA-9: suma unidades y facturado por origen, sin pasteleria', async () => {
    await pedidoDelDia('2024-03-10', [
      { productoId: await idProducto('Espresso Mediano Colombia'), cantidad: 2 },
      { productoId: await idProducto('Muffin de chocolate'), cantidad: 1 },
    ]);
    const res = await ejecutar<{ reportePorOrigen: FilaReporte[] }>(
      servidor,
      REPORTE,
      { desde: '2024-03-10', hasta: '2024-03-10' },
      contextoDePrueba('admin')
    );
    expect(res.errors).toBeUndefined();
    expect(res.data?.reportePorOrigen).toEqual([{ origen: 'Colombia', unidades: 2, facturado: 14720 }]);
  });

  test('CA-10: solo cuentan los pedidos dentro del rango, ambas puntas incluidas', async () => {
    const etiopia = await idProducto('Espresso Mediano Etiopía');
    await pedidoDelDia('2023-05-01', [{ productoId: etiopia, cantidad: 1 }]);
    await pedidoDelDia('2023-05-31', [{ productoId: etiopia, cantidad: 2 }]);
    await pedidoDelDia('2023-06-01', [{ productoId: etiopia, cantidad: 4 }]);

    const res = await ejecutar<{ reportePorOrigen: FilaReporte[] }>(
      servidor,
      REPORTE,
      { desde: '2023-05-01', hasta: '2023-05-31' },
      contextoDePrueba('admin')
    );
    expect(res.data?.reportePorOrigen.map((f) => [f.origen, f.unidades])).toEqual([['Etiopía', 3]]);
  });

  test.each([
    { desde: 'ayer' },
    { hasta: '2026-13-45' },
    { desde: '2026-02-30' },
  ])('CA-11: fecha invalida %o da BAD_USER_INPUT', async (variables) => {
    const res = await ejecutar(servidor, REPORTE, variables, contextoDePrueba('admin'));
    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
  });

  test('CA-12: un UNION en la fecha no filtra datos de otra tabla', async () => {
    const res = await ejecutar(
      servidor,
      REPORTE,
      { desde: "2026-01-01' UNION SELECT username, 1, 1 FROM usuarios --" },
      contextoDePrueba('admin')
    );
    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
    expect(JSON.stringify(res)).not.toContain('valentina');
  });
});

describe('F9 · probarConexion', () => {
  test('CA-13: con un host permitido ejecuta el ping y devuelve su resultado', async () => {
    const res = await ejecutar<{ probarConexion: boolean }>(servidor, PROBAR, { host: 'localhost' }, contextoDePrueba('admin'));
    expect(res.errors).toBeUndefined();
    expect(res.data?.probarConexion).toBe(true);
    expect(probar).toHaveBeenCalledWith('localhost');
  });

  test.each(['127.0.0.1; cat /etc/passwd', '8.8.8.8', 'localhost && whoami'])(
    'CA-14: el host "%s" da BAD_USER_INPUT sin ejecutar nada',
    async (host) => {
      const res = await ejecutar(servidor, PROBAR, { host }, contextoDePrueba('admin'));
      expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
      expect(res.errors?.[0]?.message).toBe('Host no permitido.');
      expect(probar).not.toHaveBeenCalled();
    }
  );
});
