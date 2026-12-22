import { GraphQLError } from 'graphql';
import { describe, expect, test } from 'vitest';

import { validar } from '../../src/graphql/validacion';
import { esquemaFiltroProductos, esquemaIdProducto } from '../../src/graphql/resolvers/producto';

/** F2 y F3 · Validacion de la entrada del catalogo. Spec: openspec/changes/f2-f3-catalogo. */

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

describe('F2 · esquemaFiltroProductos', () => {
  test.each([0, -1])('CA-10: precioMax %d devuelve BAD_USER_INPUT sin repetir el valor', (precioMax) => {
    const error = errorDe(() => validar(esquemaFiltroProductos, { precioMax }));
    expect(error?.extensions.code).toBe('BAD_USER_INPUT');
    expect(error?.message).not.toContain(String(precioMax));
  });

  test('CA-10: precioMax 1 es valido', () => {
    expect(validar(esquemaFiltroProductos, { precioMax: 1 })).toMatchObject({ precioMax: 1 });
  });

  test('CA-10: un texto de 51 caracteres devuelve BAD_USER_INPUT sin repetir la entrada', () => {
    const texto = '<script>' + 'x'.repeat(43);
    expect(texto).toHaveLength(51);
    const error = errorDe(() => validar(esquemaFiltroProductos, { texto }));
    expect(error?.extensions.code).toBe('BAD_USER_INPUT');
    expect(error?.message).not.toContain('<script>');
  });

  test('CA-10: un texto de 50 caracteres es valido', () => {
    const texto = 'a'.repeat(50);
    expect(validar(esquemaFiltroProductos, { texto })).toMatchObject({ texto });
  });

  test('CA-10: un origen de 51 caracteres devuelve BAD_USER_INPUT sin repetir la entrada', () => {
    const origen = '<script>' + 'x'.repeat(43);
    const error = errorDe(() => validar(esquemaFiltroProductos, { origen }));
    expect(error?.extensions.code).toBe('BAD_USER_INPUT');
    expect(error?.message).not.toContain('<script>');
  });

  test('CA-10: un origen de 50 caracteres es valido', () => {
    const origen = 'o'.repeat(50);
    expect(validar(esquemaFiltroProductos, { origen })).toMatchObject({ origen });
  });

  test('CA-10: sin filtros (o con null) no hay error', () => {
    expect(errorDe(() => validar(esquemaFiltroProductos, {}))).toBeNull();
    expect(
      errorDe(() => validar(esquemaFiltroProductos, { tipo: null, origen: null, texto: null, precioMax: null }))
    ).toBeNull();
  });
});

describe('F3 · esquemaIdProducto', () => {
  test.each(['abc', '', '-1', '1.5', '1234567890', "5' OR '1'='1"])(
    'CA-13: el id %j devuelve BAD_USER_INPUT sin repetirlo',
    (id) => {
      const error = errorDe(() => validar(esquemaIdProducto, { id }));
      expect(error?.extensions.code).toBe('BAD_USER_INPUT');
      if (id !== '') expect(error?.message).not.toContain(id);
    }
  );

  test('CA-13: un id con solo digitos se convierte en numero', () => {
    expect(validar(esquemaIdProducto, { id: '5' })).toEqual({ id: 5 });
  });
});
