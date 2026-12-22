import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import type { ApolloServer } from '@apollo/server';

import app from '../../src/app';
import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import * as pedidos from '../../src/services/pedidos.service';
import type { Contexto } from '../../src/graphql/contexto';
import type { Rol } from '../../src/tipos';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar, postGraphql } from '../apoyo/graphql';

/**
 * Falla 28 · Consultas costosas: maximo 10.000 objetos por operacion.
 * Spec: openspec/changes/falla-27-28-profundidad-y-costo (CA-9 a CA-12, CA-22 y CA-24).
 */

const MENSAJE = 'La consulta es demasiado costosa (máximo 10000).';

let servidor: ApolloServer<Contexto>;
let id: string;

function como(rol: Rol | null, query: string, variables: Record<string, unknown> = {}) {
  db.reiniciarContadorConsultas();
  return ejecutar(servidor, query, variables, contextoDePrueba(rol));
}

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

beforeEach(async () => {
  await db.query('DELETE FROM pedido_items');
  await db.query('DELETE FROM pedidos');
  const resultado = await pedidos.registrar({ mesa: '4', cliente: null, items: [{ productoId: 19, cantidad: 1 }] });
  if (resultado.tipo !== 'ok') throw new Error('no se pudo crear el pedido de prueba');
  id = String(resultado.pedido.id);
});

afterAll(async () => {
  await db.cerrar();
});

describe('Falla 28 · costo maximo por operacion', () => {
  test('CA-9: una operacion de mas de 10.000 se rechaza sin consultar la base', async () => {
    const res = await como(
      'barista',
      'query Cara($id: ID!) { pedido(id: $id) { mesa { pedidos(limit: 100) { mesa { pedidos(limit: 100) { id } } } } } }',
      { id }
    );
    expect(codigoDeError(res)).toBe('TOO_MANY_REQUESTS');
    expect(res.errors?.map((e) => e.message)).toEqual([MENSAJE]);
    expect(res.data ?? null).toBeNull();
    expect(db.contadorConsultas()).toBe(0);
  });

  test('CA-10: el limit que llega en las variables tambien cuenta', async () => {
    const consulta =
      'query Cara($id: ID!, $limit: Int) { pedido(id: $id) { mesa { pedidos(limit: $limit) { mesa { pedidos(limit: $limit) { id } } } } } }';
    expect(codigoDeError(await como('barista', consulta, { id, limit: 100 }))).toBe('TOO_MANY_REQUESTS');
    expect((await como('barista', consulta, { id, limit: 20 })).errors).toBeUndefined();
  });

  test('CA-10: el valor por defecto de la variable tampoco esquiva el costo', async () => {
    const consulta =
      'query Cara($id: ID!, $limit: Int = 100) { pedido(id: $id) { mesa { pedidos(limit: $limit) { mesa { pedidos(limit: $limit) { id } } } } } }';
    expect(codigoDeError(await como('barista', consulta, { id }))).toBe('TOO_MANY_REQUESTS');
  });

  test('CA-11: cada alias suma su costo', async () => {
    const lista = 'pedidos { items { producto { nombre } } }';
    expect((await como('barista', `query Dos { a: ${lista} b: ${lista} }`)).errors).toBeUndefined();
    expect(codigoDeError(await como('barista', `query Tres { a: ${lista} b: ${lista} c: ${lista} }`))).toBe('TOO_MANY_REQUESTS');
  });

  test('CA-12: una mutacion demasiado costosa no guarda nada', async () => {
    const res = await como(
      null,
      `mutation Crear($input: NuevoPedidoInput!) {
        crearPedido(input: $input) { id mesa { pedidos(limit: 100) { mesa { pedidos(limit: 100) { id } } } } }
      }`,
      { input: { mesaId: 4, items: [{ productoId: '19', cantidad: 1 }] } }
    );
    expect(codigoDeError(res)).toBe('TOO_MANY_REQUESTS');

    const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM pedidos');
    expect(rows[0].n).toBe(1);
  });

  test('CA-24: por HTTP responde 429 y no 500', async () => {
    const lista = 'pedidos { items { producto { nombre } } }';
    const res = await postGraphql(request(app), `query Tres { a: ${lista} b: ${lista} c: ${lista} }`);
    expect(res.status).toBe(429);
    expect(codigoDeError(res.body)).toBe('TOO_MANY_REQUESTS');
  });
});

describe('Falla 28 · las pantallas reales', () => {
  /** Saca del front el texto de una operacion, tal como lo manda la pantalla. */
  function operacionDelFront(archivo: string, nombre: string): string {
    const fuente = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'public', 'js', archivo), 'utf8');
    const operacion = [...fuente.matchAll(/`([^`]*)`/g)].map((m) => m[1]).find((t) => new RegExp(`query ${nombre}\\b`).test(t));
    if (!operacion) throw new Error(`No se encontro ${nombre} en ${archivo}`);
    return operacion;
  }

  test.each<[string, string, Rol | null]>([
    ['app.js', 'Menu', null],
    ['app.js', 'Resenas', null],
    ['barra.js', 'ColaDeLaBarra', 'barista'],
    ['admin.js', 'PedidosDelPanel', 'admin'],
    ['admin.js', 'CatalogoDelPanel', 'admin'],
    ['admin.js', 'UsuariosDelPanel', 'admin'],
    ['admin.js', 'ReportePorOrigen', 'admin'],
  ])('CA-22: %s puede mandar %s', async (archivo, nombre, rol) => {
    const res = await como(rol, operacionDelFront(archivo, nombre));
    expect(res.errors).toBeUndefined();
  });
});
