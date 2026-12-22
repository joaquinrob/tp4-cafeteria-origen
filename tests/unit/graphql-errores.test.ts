import { describe, expect, test } from 'vitest';
import { GraphQLError } from 'graphql';

import {
  CODIGOS,
  errorEntrada,
  noAutenticado,
  noEncontrado,
  prohibido,
  demasiadosIntentos,
} from '../../src/graphql/errores';

describe('Errores de GraphQL con extensions.code', () => {
  test.each([
    [errorEntrada('La cantidad debe estar entre 1 y 20'), 'BAD_USER_INPUT', 'La cantidad debe estar entre 1 y 20'],
    [noEncontrado('El pedido no existe.'), 'NOT_FOUND', 'El pedido no existe.'],
    [noAutenticado(), 'UNAUTHENTICATED', 'Necesitás iniciar sesión.'],
    [prohibido(), 'FORBIDDEN', 'No tenés permisos para esta operación.'],
    [demasiadosIntentos(), 'TOO_MANY_REQUESTS', 'Demasiados intentos. Probá de nuevo más tarde.'],
  ])('%#: arma un GraphQLError con el código %s', (error, codigo, mensaje) => {
    expect(error).toBeInstanceOf(GraphQLError);
    expect(error.extensions.code).toBe(codigo);
    expect(error.message).toBe(mensaje);
  });

  test('los cinco códigos esperados están listados como públicos', () => {
    expect(CODIGOS).toEqual([
      'BAD_USER_INPUT',
      'NOT_FOUND',
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'TOO_MANY_REQUESTS',
    ]);
  });
});
