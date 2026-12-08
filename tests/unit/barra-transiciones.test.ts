import { describe, expect, test } from 'vitest';

import { esTransicionValida, TRANSICIONES } from '../../src/services/barra.service';

// Valores internos de la base (ver src/graphql/resolvers/enums.ts):
// PENDIENTE = abierto, EN_PREPARACION = preparando, LISTO = listo,
// ENTREGADO = entregado, CANCELADO = cancelado.

describe('F6 · transiciones de estado del pedido', () => {
  test.each([
    ['abierto', 'preparando'],
    ['preparando', 'listo'],
    ['listo', 'entregado'],
    ['abierto', 'cancelado'],
  ])('CA-8/CA-9/CA-10: acepta %s -> %s', (desde, hasta) => {
    expect(esTransicionValida(desde, hasta)).toBe(true);
  });

  test.each([
    ['abierto', 'listo'],
    ['abierto', 'entregado'],
    ['preparando', 'cancelado'],
    ['preparando', 'abierto'],
    ['listo', 'preparando'],
    ['listo', 'cancelado'],
    ['entregado', 'abierto'],
    ['entregado', 'cancelado'],
    ['cancelado', 'abierto'],
    ['cancelado', 'preparando'],
  ])('CA-11: rechaza %s -> %s', (desde, hasta) => {
    expect(esTransicionValida(desde, hasta)).toBe(false);
  });

  test('CA-11: rechaza quedarse en el mismo estado', () => {
    for (const estado of Object.keys(TRANSICIONES)) {
      expect(esTransicionValida(estado, estado)).toBe(false);
    }
  });

  test('CA-11: rechaza estados que no existen', () => {
    expect(esTransicionValida('abierto', 'volando')).toBe(false);
    expect(esTransicionValida('volando', 'listo')).toBe(false);
    expect(esTransicionValida('__proto__', 'listo')).toBe(false);
  });

  test('ENTREGADO y CANCELADO son estados finales', () => {
    expect(TRANSICIONES.entregado).toEqual([]);
    expect(TRANSICIONES.cancelado).toEqual([]);
  });
});
