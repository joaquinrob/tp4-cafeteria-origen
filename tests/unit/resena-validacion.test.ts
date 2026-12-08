import { describe, expect, test } from 'vitest';
import { GraphQLError } from 'graphql';

import { esquemaResena } from '../../src/graphql/resolvers/resena';
import { validar } from '../../src/graphql/validacion';

function codigo(fn: () => unknown): unknown {
  try {
    fn();
  } catch (err) {
    if (err instanceof GraphQLError) return err.extensions.code;
    throw err;
  }
  return undefined;
}

describe('F7 · validacion de la resena (Zod)', () => {
  test('acepta una resena valida', () => {
    expect(validar(esquemaResena, { texto: 'Muy rico', puntaje: 5 })).toEqual({ texto: 'Muy rico', puntaje: 5 });
  });

  test.each(['', '   ', '\n\t'])('CA-5: rechaza el texto %j con BAD_USER_INPUT', (texto) => {
    expect(codigo(() => validar(esquemaResena, { texto, puntaje: 4 }))).toBe('BAD_USER_INPUT');
  });

  test('CA-6: acepta 500 caracteres y rechaza 501', () => {
    expect(codigo(() => validar(esquemaResena, { texto: 'a'.repeat(500), puntaje: 4 }))).toBeUndefined();
    expect(codigo(() => validar(esquemaResena, { texto: 'a'.repeat(501), puntaje: 4 }))).toBe('BAD_USER_INPUT');
  });

  test.each([0, 6, -1, 2.5])('CA-7: rechaza el puntaje %d', (puntaje) => {
    expect(codigo(() => validar(esquemaResena, { texto: 'Bien', puntaje }))).toBe('BAD_USER_INPUT');
  });

  test.each([1, 5])('CA-7: acepta el puntaje %d', (puntaje) => {
    expect(codigo(() => validar(esquemaResena, { texto: 'Bien', puntaje }))).toBeUndefined();
  });

  test('CA-9: el mensaje de error no repite el texto recibido', () => {
    try {
      validar(esquemaResena, { texto: '<script>' + 'x'.repeat(500), puntaje: 3 });
      expect.unreachable('tenia que fallar');
    } catch (err) {
      expect(err).toBeInstanceOf(GraphQLError);
      expect((err as GraphQLError).message).not.toContain('<script>');
    }
  });
});
