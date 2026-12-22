import { describe, expect, test, vi } from 'vitest';
import { GraphQLError, type GraphQLFormattedError } from 'graphql';

import { formatearError } from '../../src/graphql/seguridad';
import { errorEntrada } from '../../src/graphql/errores';

/** Simula lo que Apollo le pasa a formatError: la versión formateada y el error original. */
function formatear(error: GraphQLError): GraphQLFormattedError {
  const formateado: GraphQLFormattedError = {
    ...error.toJSON(),
    extensions: { ...error.extensions, stacktrace: ['Error: algo', '    at /app/src/services/pedidos.service.ts:42'] },
  };
  return formatearError(formateado, error);
}

describe('formatearError', () => {
  test('un error esperado conserva su mensaje y su código, sin stacktrace', () => {
    const res = formatear(errorEntrada('La cantidad debe estar entre 1 y 20'));
    expect(res.message).toBe('La cantidad debe estar entre 1 y 20');
    expect(res.extensions?.code).toBe('BAD_USER_INPUT');
    expect(res.extensions).not.toHaveProperty('stacktrace');
  });

  test('un error no previsto se vuelve INTERNAL_SERVER_ERROR con mensaje genérico', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const original = new Error('relation "pedidos" does not exist en SELECT * FROM pedidos WHERE id = 1');
    const res = formatear(new GraphQLError(original.message, { originalError: original, path: ['pedido'] }));

    expect(res.message).toBe('Error interno del servidor.');
    expect(res.extensions?.code).toBe('INTERNAL_SERVER_ERROR');
    expect(JSON.stringify(res)).not.toMatch(/SELECT|pedidos\.service|stacktrace/);
    expect(res.path).toEqual(['pedido']);
  });

  test('un código inventado no se acepta como público', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = formatear(new GraphQLError('detalle interno', { extensions: { code: 'DATABASE_ERROR' } }));
    expect(res.extensions?.code).toBe('INTERNAL_SERVER_ERROR');
    expect(res.message).toBe('Error interno del servidor.');
  });

  test('los errores de sintaxis y validación de la consulta conservan su mensaje', () => {
    const res = formatear(
      new GraphQLError('Cannot query field "foo" on type "Query".', {
        extensions: { code: 'GRAPHQL_VALIDATION_FAILED' },
      })
    );
    expect(res.extensions?.code).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(res.message).toContain('foo');
    expect(res.extensions).not.toHaveProperty('stacktrace');
  });
});
