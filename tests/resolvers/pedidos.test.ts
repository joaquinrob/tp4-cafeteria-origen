import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import type { Contexto } from '../../src/graphql/contexto';
import type { Rol } from '../../src/tipos';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/** F4 y F5 · Crear y seguir un pedido. Spec: openspec/changes/f4-f5-pedidos. */

const CREAR_PEDIDO = /* GraphQL */ `
  mutation CrearPedido($input: NuevoPedidoInput!) {
    crearPedido(input: $input) {
      id
      estado
      total
      creadoEn
      mesa { id numero }
      items { cantidad subtotal producto { id nombre precio } }
    }
  }
`;

const PEDIDO = /* GraphQL */ `
  query Pedido($id: ID!) {
    pedido(id: $id) {
      id
      estado
      total
      creadoEn
      mesa { id numero }
      items { cantidad subtotal producto { id nombre precio } }
    }
  }
`;

const AVANZAR = /* GraphQL */ `
  mutation Avanzar($id: ID!, $estado: EstadoPedido!) {
    cambiarEstadoPedido(id: $id, estado: $estado) { id estado }
  }
`;

interface ItemRespuesta {
  cantidad: number;
  subtotal: number;
  producto: { id: string; nombre: string; precio: number };
}

interface PedidoRespuesta {
  id: string;
  estado: string;
  total: number;
  creadoEn: string;
  mesa: { id: string; numero: number } | null;
  items: ItemRespuesta[];
}

interface ItemEntrada {
  productoId: string;
  cantidad: number;
}

const EJEMPLO = {
  mesaId: 4,
  items: [
    { productoId: '5', cantidad: 2 },
    { productoId: '19', cantidad: 1 },
  ],
};

/** Los cuatro contextos con los que se prueba la autorizacion. */
const CONTEXTOS: (Rol | null)[] = [null, 'cliente', 'barista', 'admin'];

let servidor: ApolloServer<Contexto>;
let idDesactivado: string;

function crear(input: Record<string, unknown>, rol: Rol | null = null) {
  return ejecutar<{ crearPedido: PedidoRespuesta }>(servidor, CREAR_PEDIDO, { input }, contextoDePrueba(rol));
}

function consultar(id: string, rol: Rol | null = null) {
  return ejecutar<{ pedido: PedidoRespuesta | null }>(servidor, PEDIDO, { id }, contextoDePrueba(rol));
}

async function crearOk(input: Record<string, unknown>): Promise<PedidoRespuesta> {
  const res = await crear(input);
  expect(res.errors).toBeUndefined();
  const pedido = res.data?.crearPedido;
  if (!pedido) throw new Error('no se creo el pedido');
  return pedido;
}

/** Cantidad de pedidos y de items guardados, para comprobar que no se guardo nada. */
async function filasGuardadas(): Promise<{ pedidos: number; items: number }> {
  const { rows } = await db.query<{ pedidos: number; items: number }>(
    'SELECT (SELECT count(*)::int FROM pedidos) AS pedidos, (SELECT count(*)::int FROM pedido_items) AS items'
  );
  return rows[0];
}

/** Ejecuta la creacion y comprueba que falla con BAD_USER_INPUT sin guardar nada. */
async function rechazaSinGuardar(input: Record<string, unknown>): Promise<string | undefined> {
  const antes = await filasGuardadas();
  const res = await crear(input);
  expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
  expect(res.data?.crearPedido ?? null).toBeNull();
  expect(await filasGuardadas()).toEqual(antes);
  return res.errors?.[0]?.message;
}

function muffins(renglones: number, cantidad = 1): ItemEntrada[] {
  return Array.from({ length: renglones }, () => ({ productoId: '19', cantidad }));
}

beforeAll(async () => {
  await inicializarBase();
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO productos (nombre, tipo, precio_base, precio_por_gramo, descripcion, activo)
     VALUES ('Alfajor discontinuado', 'pasteleria', 1500, 0, 'Ya no se vende', false)
     RETURNING id`
  );
  idDesactivado = String(rows[0].id);
  servidor = crearServidorDePrueba();
  await servidor.start();
});

describe('F4 · Mutation.crearPedido', () => {
  test('CA-1: el pedido de ejemplo queda PENDIENTE, en la mesa 4 y con total 17220', async () => {
    const pedido = await crearOk(EJEMPLO);

    expect(pedido).toMatchObject({ estado: 'PENDIENTE', total: 17220, mesa: { id: '4', numero: 4 } });
    expect(pedido.items.map((i) => [i.producto.id, i.cantidad, i.subtotal])).toEqual([
      ['5', 2, 14720],
      ['19', 1, 2500],
    ]);

    const { rows } = await db.query<{ mesa: string; estado: string; total: string }>(
      'SELECT mesa, estado, total FROM pedidos WHERE id = $1',
      [pedido.id]
    );
    expect(rows[0]).toEqual({ mesa: '4', estado: 'abierto', total: '17220.00' });
  });

  test.each(CONTEXTOS)('CA-1: crear un pedido es publico (contexto %s)', async (rol) => {
    const res = await crear(EJEMPLO, rol);
    expect(res.errors).toBeUndefined();
    expect(res.data?.crearPedido.total).toBe(17220);
  });

  test.each([{}, { mesaId: null }])('CA-2: sin mesa (%j) el pedido es para retirar en la barra', async (mesa) => {
    const pedido = await crearOk({ ...mesa, items: muffins(1) });

    expect(pedido.mesa).toBeNull();
    const { rows } = await db.query<{ mesa: string | null }>('SELECT mesa FROM pedidos WHERE id = $1', [pedido.id]);
    expect(rows[0].mesa).toBeNull();
  });

  test.each([
    ['precio en un item', { mesaId: 4, items: [{ productoId: '19', cantidad: 1, precio: 1 }] }],
    ['total', { mesaId: 4, items: muffins(1), total: 1 }],
    ['estado', { mesaId: 4, items: muffins(1), estado: 'ENTREGADO' }],
  ])('CA-3: el cliente no puede mandar %s', async (_caso, input) => {
    await rechazaSinGuardar(input);
  });

  test.each([0, -1, 21])('CA-4: la mesa %d no existe', async (mesaId) => {
    await rechazaSinGuardar({ mesaId, items: muffins(1) });
  });

  test.each([1, 20])('CA-4: la mesa %d existe', async (mesaId) => {
    const pedido = await crearOk({ mesaId, items: muffins(1) });
    expect(pedido.mesa?.numero).toBe(mesaId);
  });

  test('CA-5: un producto inexistente rechaza todo el pedido', async () => {
    await rechazaSinGuardar({
      mesaId: 4,
      items: [
        { productoId: '5', cantidad: 1 },
        { productoId: '99999', cantidad: 1 },
      ],
    });
  });

  test('CA-6: un producto desactivado da el mismo error que uno inexistente', async () => {
    const inexistente = await rechazaSinGuardar({ items: [{ productoId: '99999', cantidad: 1 }] });
    const desactivado = await rechazaSinGuardar({ items: [{ productoId: idDesactivado, cantidad: 1 }] });
    expect(desactivado).toBe(inexistente);
  });

  test.each([0, -5, 21])('CA-7: la cantidad %d devuelve BAD_USER_INPUT', async (cantidad) => {
    const mensaje = await rechazaSinGuardar({ mesaId: 4, items: muffins(1, cantidad) });
    expect(mensaje).toBe('La cantidad debe estar entre 1 y 20.');
  });

  test.each([1, 20])('CA-7: la cantidad %d se acepta', async (cantidad) => {
    const pedido = await crearOk({ mesaId: 4, items: muffins(1, cantidad) });
    expect(pedido.total).toBe(2500 * cantidad);
  });

  test.each([2.5, 'muchos'])('CA-8: la cantidad %j devuelve BAD_USER_INPUT', async (cantidad) => {
    await rechazaSinGuardar({ mesaId: 4, items: [{ productoId: '19', cantidad }] });
  });

  test.each([0, 21])('CA-9: %d items devuelven BAD_USER_INPUT', async (renglones) => {
    const mensaje = await rechazaSinGuardar({ mesaId: 4, items: muffins(renglones) });
    expect(mensaje).toBe('El pedido tiene que tener entre 1 y 20 productos.');
  });

  test('CA-9: 20 items se aceptan', async () => {
    const pedido = await crearOk({ mesaId: 4, items: muffins(20) });
    expect(pedido.items).toHaveLength(20);
    expect(pedido.total).toBe(2500 * 20);
  });

  test('CA-10: un productoId mal formado devuelve BAD_USER_INPUT sin repetir la entrada', async () => {
    const mensaje = await rechazaSinGuardar({ mesaId: 4, items: [{ productoId: '<script>', cantidad: 1 }] });
    expect(mensaje).not.toContain('<script>');
  });

  test('CA-11: el mismo producto en dos renglones queda en dos items, en orden', async () => {
    const pedido = await crearOk({
      mesaId: 4,
      items: [
        { productoId: '19', cantidad: 1 },
        { productoId: '19', cantidad: 2 },
      ],
    });

    expect(pedido.items.map((i) => [i.producto.id, i.cantidad, i.subtotal])).toEqual([
      ['19', 1, 2500],
      ['19', 2, 5000],
    ]);
    expect(pedido.total).toBe(7500);
  });
});

describe('F5 · Query.pedido', () => {
  test.each(CONTEXTOS)('CA-12: cualquiera consulta un pedido con su id (contexto %s)', async (rol) => {
    const creado = await crearOk(EJEMPLO);

    const res = await consultar(creado.id, rol);

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido).toMatchObject({ id: creado.id, estado: 'PENDIENTE', total: 17220 });
    expect(res.data?.pedido?.items.map((i) => [i.producto.nombre, i.cantidad, i.subtotal])).toEqual([
      ['Espresso Mediano Colombia', 2, 14720],
      ['Muffin de chocolate', 1, 2500],
    ]);
  });

  test('CA-13: el cliente ve el avance que hizo la barista', async () => {
    const creado = await crearOk(EJEMPLO);
    const avance = await ejecutar(servidor, AVANZAR, { id: creado.id, estado: 'EN_PREPARACION' }, contextoDePrueba('barista'));
    expect(avance.errors).toBeUndefined();

    const res = await consultar(creado.id);

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido?.estado).toBe('EN_PREPARACION');
  });

  test('CA-14: un pedido inexistente devuelve NOT_FOUND', async () => {
    const res = await consultar('99999');

    expect(codigoDeError(res)).toBe('NOT_FOUND');
    expect(res.data?.pedido).toBeNull();
  });

  test('CA-15: un id mal formado devuelve BAD_USER_INPUT sin repetir el id', async () => {
    const res = await consultar('abc');

    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
    expect(res.errors?.[0]?.message).not.toContain('abc');
  });
});

describe('F5 · Campos de Pedido e ItemPedido', () => {
  test('CA-17: creadoEn es una fecha ISO 8601', async () => {
    const creado = await crearOk(EJEMPLO);

    const res = await consultar(creado.id);

    const fecha = res.data?.pedido?.creadoEn ?? '';
    expect(fecha).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    expect(Number.isNaN(Date.parse(fecha))).toBe(false);
  });

  test('CA-18: un cambio de precio no toca los pedidos ya hechos', async () => {
    const creado = await crearOk(EJEMPLO);
    await db.query('UPDATE productos SET precio_base = precio_base + 500 WHERE id = 5');
    try {
      const res = await consultar(creado.id);

      expect(res.errors).toBeUndefined();
      expect(res.data?.pedido?.total).toBe(17220);
      const espresso = res.data?.pedido?.items[0];
      expect(espresso?.subtotal).toBe(14720);
      expect(espresso?.producto.precio).toBe(7860);
    } finally {
      await db.query('UPDATE productos SET precio_base = precio_base - 500 WHERE id = 5');
    }
  });

  test('CA-19: un producto desactivado despues sigue apareciendo en el pedido', async () => {
    const { rows } = await db.query<{ id: number }>(
      `INSERT INTO productos (nombre, tipo, precio_base, precio_por_gramo, descripcion)
       VALUES ('Budin de limon', 'pasteleria', 3000, 0, 'Por tiempo limitado')
       RETURNING id`
    );
    const creado = await crearOk({ items: [{ productoId: String(rows[0].id), cantidad: 1 }] });
    await db.query('UPDATE productos SET activo = false WHERE id = $1', [rows[0].id]);

    const res = await consultar(creado.id);

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido?.items[0]?.producto.nombre).toBe('Budin de limon');
  });

  test('CA-20: una mesa vieja que no es un numero se devuelve como null', async () => {
    const { rows } = await db.query<{ id: number }>(
      "INSERT INTO pedidos (mesa, cliente, estado, total) VALUES ('Barra', NULL, 'abierto', 0) RETURNING id"
    );

    const res = await consultar(String(rows[0].id));

    expect(res.errors).toBeUndefined();
    expect(res.data?.pedido?.mesa).toBeNull();
  });
});
