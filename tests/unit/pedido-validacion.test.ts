import { GraphQLError } from 'graphql';
import { describe, expect, test } from 'vitest';

import { validar } from '../../src/graphql/validacion';
import { esquemaIdPedido, esquemaNuevoPedido } from '../../src/graphql/resolvers/pedido';
import { MAX_CANTIDAD_ITEM, MAX_ITEMS_PEDIDO } from '../../src/validacion';

/** F4 y F5 · Validacion de la entrada de pedidos. Spec: openspec/changes/f4-f5-pedidos. */

const MENSAJE_CANTIDAD = 'La cantidad debe estar entre 1 y 20.';
const MENSAJE_ITEMS = 'El pedido tiene que tener entre 1 y 20 productos.';

/** Ejecuta `validar` y devuelve el error que lanza, o null si no lanza. */
function errorDe(accion: () => unknown): GraphQLError | null {
  try {
    accion();
    return null;
  } catch (err) {
    if (err instanceof GraphQLError) return err;
    throw err;
  }
}

function items(cantidad: number, porItem = 1) {
  return Array.from({ length: cantidad }, () => ({ productoId: '19', cantidad: porItem }));
}

describe('F4 · limites compartidos', () => {
  test('CA-7 y CA-9: los limites de items y de cantidad son 20', () => {
    expect(MAX_ITEMS_PEDIDO).toBe(20);
    expect(MAX_CANTIDAD_ITEM).toBe(20);
  });
});

describe('F4 · esquemaNuevoPedido', () => {
  test('CA-1: un pedido valido se convierte a numeros', () => {
    const datos = validar(esquemaNuevoPedido, {
      mesaId: 4,
      items: [
        { productoId: '5', cantidad: 2 },
        { productoId: '19', cantidad: 1 },
      ],
    });
    expect(datos).toEqual({
      mesaId: 4,
      items: [
        { productoId: 5, cantidad: 2 },
        { productoId: 19, cantidad: 1 },
      ],
    });
  });

  test.each([undefined, null])('CA-2: mesaId %s es valido (retira en la barra)', (mesaId) => {
    expect(errorDe(() => validar(esquemaNuevoPedido, { mesaId, items: items(1) }))).toBeNull();
  });

  test.each([0, -5, 21])('CA-7: la cantidad %d devuelve BAD_USER_INPUT con un mensaje en castellano', (cantidad) => {
    const error = errorDe(() => validar(esquemaNuevoPedido, { items: items(1, cantidad) }));
    expect(error?.extensions.code).toBe('BAD_USER_INPUT');
    expect(error?.message).toBe(MENSAJE_CANTIDAD);
  });

  test.each([1, 20])('CA-7: la cantidad %d es valida', (cantidad) => {
    expect(errorDe(() => validar(esquemaNuevoPedido, { items: items(1, cantidad) }))).toBeNull();
  });

  test('CA-8: una cantidad que no es entera devuelve BAD_USER_INPUT', () => {
    const error = errorDe(() => validar(esquemaNuevoPedido, { items: items(1, 2.5) }));
    expect(error?.extensions.code).toBe('BAD_USER_INPUT');
    expect(error?.message).toBe(MENSAJE_CANTIDAD);
  });

  test.each([0, 21])('CA-9: %d items devuelven BAD_USER_INPUT con un mensaje en castellano', (cantidad) => {
    const error = errorDe(() => validar(esquemaNuevoPedido, { items: items(cantidad) }));
    expect(error?.extensions.code).toBe('BAD_USER_INPUT');
    expect(error?.message).toBe(MENSAJE_ITEMS);
  });

  test('CA-9: 20 items son validos', () => {
    expect(errorDe(() => validar(esquemaNuevoPedido, { items: items(20) }))).toBeNull();
  });

  test.each(['<script>', 'abc', '', '-1', '1.5', '1234567890'])(
    'CA-10: el productoId %j devuelve BAD_USER_INPUT sin repetir la entrada',
    (productoId) => {
      const error = errorDe(() => validar(esquemaNuevoPedido, { items: [{ productoId, cantidad: 1 }] }));
      expect(error?.extensions.code).toBe('BAD_USER_INPUT');
      if (productoId !== '') expect(error?.message).not.toContain(productoId);
    }
  );
});

describe('F5 · esquemaIdPedido', () => {
  test.each(['abc', '', '-1', '1234567890', "1' OR '1'='1"])('CA-15: el id %j devuelve BAD_USER_INPUT sin repetirlo', (id) => {
    const error = errorDe(() => validar(esquemaIdPedido, { id }));
    expect(error?.extensions.code).toBe('BAD_USER_INPUT');
    if (id !== '') expect(error?.message).not.toContain(id);
  });

  test('CA-15: un id con solo digitos se convierte en numero', () => {
    expect(validar(esquemaIdPedido, { id: '31' })).toEqual({ id: 31 });
  });
});
