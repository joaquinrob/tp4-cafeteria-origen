import { describe, expect, test } from 'vitest';

import { esquemaPagina } from '../../src/graphql/validacion';

/** Falla 28. Spec: openspec/changes/falla-27-28-profundidad-y-costo (CA-19 y CA-20). */

const pagina = esquemaPagina(20);

function mensaje(datos: unknown): string | undefined {
  return pagina.safeParse(datos).error?.issues[0]?.message;
}

describe('esquemaPagina', () => {
  test.each([0, -1, 101, 1.5])('CA-19: rechaza limit %s', (limit) => {
    expect(mensaje({ limit })).toBe('El límite tiene que estar entre 1 y 100.');
  });

  test.each([-1, 10_001])('CA-19: rechaza offset %s', (offset) => {
    expect(mensaje({ offset })).toBe('El desplazamiento tiene que estar entre 0 y 10000.');
  });

  test('CA-19: acepta los extremos', () => {
    expect(pagina.parse({ limit: 1, offset: 0 })).toEqual({ limit: 1, offset: 0 });
    expect(pagina.parse({ limit: 100, offset: 10_000 })).toEqual({ limit: 100, offset: 10_000 });
  });

  test('CA-20: null o ausente usan el valor por defecto', () => {
    expect(pagina.parse({ limit: null, offset: null })).toEqual({ limit: 20, offset: 0 });
    expect(pagina.parse({})).toEqual({ limit: 20, offset: 0 });
  });
});
