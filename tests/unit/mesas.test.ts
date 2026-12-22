import { describe, expect, test } from 'vitest';

import { CANTIDAD_DE_MESAS, existeMesa } from '../../src/mesas';

/** F4 · Mesas de la cafeteria. Spec: openspec/changes/f4-f5-pedidos (CA-4). */

describe('F4 · existeMesa', () => {
  test('CA-4: la cafeteria tiene 20 mesas', () => {
    expect(CANTIDAD_DE_MESAS).toBe(20);
  });

  test.each([1, 4, 20])('CA-4: la mesa %d existe', (numero) => {
    expect(existeMesa(numero)).toBe(true);
  });

  test.each([0, -1, 21, 1.5, Number.NaN])('CA-4: la mesa %d no existe', (numero) => {
    expect(existeMesa(numero)).toBe(false);
  });
});
