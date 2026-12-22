import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { buildSchema, parse, validate } from 'graphql';

import { MAX_PROFUNDIDAD, limiteDeProfundidad } from '../../src/graphql/seguridad';

/** Falla 27. Spec: openspec/changes/falla-27-28-profundidad-y-costo (CA-3 y CA-6). */

const esquema = buildSchema(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'graphql', 'schema.graphql'), 'utf8'));
const MENSAJE = 'La consulta es demasiado profunda (máximo 6 niveles).';

function errores(documento: string): string[] {
  return validate(esquema, parse(documento), [limiteDeProfundidad()]).map((e) => e.message);
}

describe('limiteDeProfundidad', () => {
  test('el maximo es 6', () => {
    expect(MAX_PROFUNDIDAD).toBe(6);
  });

  test('CA-3: los fragmentos no suman niveles, pero sus campos si cuentan', () => {
    const seis = `
      query Seis { pedido(id: "1") { ...DelPedido } }
      fragment DelPedido on Pedido { mesa { pedidos { ...ConMesa } } }
      fragment ConMesa on Pedido { mesa { ... on Mesa { pedidos { mesa { numero } } } } }
    `;
    const siete = `
      query Siete { pedido(id: "1") { ...DelPedido } }
      fragment DelPedido on Pedido { mesa { pedidos { ...ConMesa } } }
      fragment ConMesa on Pedido { mesa { ... on Mesa { pedidos { mesa { pedidos { id } } } } } }
    `;
    expect(errores(seis)).toEqual([]);
    expect(errores(siete)).toEqual([MENSAJE]);
  });

  test('CA-6: 30 fragmentos que usan dos veces al siguiente se validan en menos de un segundo', () => {
    const fragmentos = Array.from({ length: 30 }, (_, i) =>
      i === 29 ? 'fragment F29 on Query { __typename }' : `fragment F${i} on Query { ...F${i + 1} ...F${i + 1} }`
    );
    const inicio = performance.now();
    expect(errores(`query Encadenada { ...F0 } ${fragmentos.join('\n')}`)).toEqual([]);
    expect(performance.now() - inicio).toBeLessThan(1000);
  });
});
