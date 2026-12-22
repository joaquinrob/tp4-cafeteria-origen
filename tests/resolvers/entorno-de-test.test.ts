import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import { estaBloqueado, registrarFallo } from '../../src/services/limite-login.service';
import { sesiones } from '../../src/middleware/sesion';
import type { Contexto } from '../../src/graphql/contexto';
import { contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

let servidor: ApolloServer<Contexto>;

async function contar(tabla: 'productos' | 'usuarios' | 'pedidos' | 'pedido_items' | 'comentarios'): Promise<number> {
  const consultas = {
    productos: 'SELECT count(*)::int AS n FROM productos',
    usuarios: 'SELECT count(*)::int AS n FROM usuarios',
    pedidos: 'SELECT count(*)::int AS n FROM pedidos',
    pedido_items: 'SELECT count(*)::int AS n FROM pedido_items',
    comentarios: 'SELECT count(*)::int AS n FROM comentarios',
  };
  const { rows } = await db.query<{ n: number }>(consultas[tabla]);
  return rows[0].n;
}

function resetear() {
  return ejecutar<{ resetear: boolean }>(servidor, 'mutation Resetear { resetear }', {}, contextoDePrueba(null));
}

function sembrar() {
  return ejecutar<{ sembrar: boolean }>(servidor, 'mutation Sembrar { sembrar }', {}, contextoDePrueba(null));
}

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

describe('Entorno de test · resetear', () => {
  test('CA-1: resetear borra pedidos, items y resenas', async () => {
    const { rows } = await db.query<{ id: number }>('SELECT id FROM productos ORDER BY id LIMIT 1');
    const pedido = await db.query<{ id: number }>("INSERT INTO pedidos (mesa, estado, total) VALUES ('1', 'abierto', 100) RETURNING id");
    await db.query('INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario) VALUES ($1, $2, 1, 100)', [
      pedido.rows[0].id,
      rows[0].id,
    ]);
    await db.query("INSERT INTO comentarios (autor, texto, calificacion) VALUES ('Ana', 'Rico', 5)");

    const res = await resetear();

    expect(res.errors).toBeUndefined();
    expect(res.data?.resetear).toBe(true);
    expect(await contar('pedidos')).toBe(0);
    expect(await contar('pedido_items')).toBe(0);
    expect(await contar('comentarios')).toBe(0);
  });

  test('CA-2: resetear devuelve a los usuarios iniciales su rol original', async () => {
    await db.query("UPDATE usuarios SET rol = 'admin' WHERE username = 'cliente'");

    await resetear();

    const { rows } = await db.query<{ rol: string }>("SELECT rol FROM usuarios WHERE username = 'cliente'");
    expect(rows[0].rol).toBe('cliente');
  });

  test('CA-8: resetear borra los intentos de login', async () => {
    for (let i = 0; i < 5; i++) registrarFallo('10.9.0.1', 'cliente');
    expect(estaBloqueado('10.9.0.1', 'cliente')).toBe(true);

    await resetear();

    expect(estaBloqueado('10.9.0.1', 'cliente')).toBe(false);
  });

  test('CA-3: resetear cierra las sesiones abiertas', async () => {
    sesiones.set('sesion-de-prueba', {
      usuario: { id: 5, username: 'cliente', rol: 'cliente', nombre: 'Cliente' },
      creadaEn: Date.now(),
      expiraEn: Date.now() + 60_000,
      ultimoUso: Date.now(),
    });

    await resetear();

    expect(sesiones.size).toBe(0);
  });
});

describe('Entorno de test · sembrar', () => {
  test('CA-4: sembrar carga el catalogo, una resena y el pedido de ejemplo del TP3', async () => {
    await resetear();

    const res = await sembrar();

    expect(res.errors).toBeUndefined();
    expect(res.data?.sembrar).toBe(true);
    expect(await contar('productos')).toBe(20);
    expect(await contar('comentarios')).toBe(1);

    const { rows } = await db.query<{ mesa: string; estado: string; total: string }>('SELECT mesa, estado, total FROM pedidos');
    expect(rows).toHaveLength(1);
    expect(rows[0].mesa).toBe('4');
    expect(rows[0].estado).toBe('abierto');
    expect(Number(rows[0].total)).toBe(17220);
  });

  test('CA-5: resetear y sembrar dejan siempre el mismo estado', async () => {
    await db.query("INSERT INTO comentarios (autor, texto, calificacion) VALUES ('Extra', 'Otra', 3)");

    await resetear();
    await sembrar();
    const primera = [await contar('productos'), await contar('usuarios'), await contar('pedidos'), await contar('comentarios')];

    await resetear();
    await sembrar();
    const segunda = [await contar('productos'), await contar('usuarios'), await contar('pedidos'), await contar('comentarios')];

    expect(segunda).toEqual(primera);
  });
});
