import { describe, expect, test } from 'vitest';
import { GraphQLError } from 'graphql';
import { z } from 'zod';

import { validar } from '../../src/graphql/validacion';

const esquema = z.object({
  cantidad: z.number().int().min(1, 'La cantidad debe estar entre 1 y 20').max(20, 'La cantidad debe estar entre 1 y 20'),
});

describe('validar (Zod → BAD_USER_INPUT)', () => {
  test('devuelve los datos ya validados', () => {
    expect(validar(esquema, { cantidad: 3 })).toEqual({ cantidad: 3 });
  });

  test('un error de Zod se convierte en BAD_USER_INPUT con el mensaje del esquema', () => {
    try {
      validar(esquema, { cantidad: 0 });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(GraphQLError);
      expect((err as GraphQLError).extensions.code).toBe('BAD_USER_INPUT');
      expect((err as GraphQLError).message).toBe('La cantidad debe estar entre 1 y 20');
    }
  });

  test('sin mensaje propio, el mensaje por defecto está en castellano y no repite la entrada', () => {
    const texto = z.object({ texto: z.string().max(5) });
    const entrada = '<script>alert(1)</script>';
    try {
      validar(texto, { texto: entrada });
      expect.unreachable();
    } catch (err) {
      const mensaje = (err as GraphQLError).message;
      expect((err as GraphQLError).extensions.code).toBe('BAD_USER_INPUT');
      expect(mensaje).not.toContain(entrada);
      expect(mensaje).toMatch(/demasiado grande|máximo|como máximo/i);
    }
  });
});
