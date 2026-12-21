import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { buildSchema, parse, validate } from 'graphql';

import { MAX_ALIAS, limiteDeAlias } from '../../src/graphql/seguridad';

/** Falla 26. Spec: openspec/changes/fallas-25-26-31 (CA-8 a CA-10). */

const esquema = buildSchema(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'graphql', 'schema.graphql'), 'utf8'));

function errores(documento: string): string[] {
  return validate(esquema, parse(documento), [limiteDeAlias()]).map((e) => e.message);
}

function alias(cantidad: number, prefijo = 'a'): string {
  return Array.from({ length: cantidad }, (_, i) => `${prefijo}${i}: __typename`).join('\n');
}

describe('limiteDeAlias', () => {
  test('el maximo es 10', () => {
    expect(MAX_ALIAS).toBe(10);
  });

  test('CA-8: hasta 10 alias pasan la validacion', () => {
    expect(errores(`query Diez { ${alias(10)} }`)).toEqual([]);
  });

  test('CA-9: 11 alias se rechazan con un mensaje fijo', () => {
    expect(errores(`query Once { ${alias(11)} }`)).toEqual(['La operacion tiene demasiados alias (maximo 10).']);
  });

  test('CA-10: los alias dentro de fragmentos tambien cuentan', () => {
    const documento = `
      query ConFragmento { ${alias(6)} ...Mas }
      fragment Mas on Query { ${alias(6, 'b')} }
    `;
    expect(errores(documento)).toHaveLength(1);
  });

  test('los campos sin alias no cuentan', () => {
    expect(errores(`query SinAlias { yo { id usuario rol } resenas { id texto } }`)).toEqual([]);
  });
});
