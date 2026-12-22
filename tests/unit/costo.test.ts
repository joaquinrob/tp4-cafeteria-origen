import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { Kind, buildSchema, parse, type FragmentDefinitionNode, type GraphQLSchema, type OperationDefinitionNode } from 'graphql';

import { MAX_COSTO, calcularCosto, listasSinTamanio } from '../../src/graphql/seguridad';

/** Falla 28. Spec: openspec/changes/falla-27-28-profundidad-y-costo (CA-8, CA-13 y CA-14). */

const SDL = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'graphql', 'schema.graphql'), 'utf8');
const esquema = buildSchema(SDL);

function costo(documento: string, schema: GraphQLSchema = esquema): number {
  const { definitions } = parse(documento);
  const operacion = definitions.find((d): d is OperationDefinitionNode => d.kind === Kind.OPERATION_DEFINITION);
  if (!operacion) throw new Error('falta la operacion');
  const fragmentos: Record<string, FragmentDefinitionNode> = {};
  for (const d of definitions) if (d.kind === Kind.FRAGMENT_DEFINITION) fragmentos[d.name.value] = d;
  return calcularCosto(schema, operacion, fragmentos, {});
}

describe('calcularCosto', () => {
  test('el maximo es 10.000', () => {
    expect(MAX_COSTO).toBe(10_000);
  });

  test.each([
    ['un pedido', 'query Uno { pedido(id: "1") { id estado } }', 1],
    ['PedidosDelPanel', 'query PedidosDelPanel { pedidos { id estado total creadoEn mesa { numero } } }', 200],
    [
      'ColaDeLaBarra',
      `query ColaDeLaBarra {
        pendientes: pedidos(estado: PENDIENTE) { ...PedidoDeLaBarra }
        enPreparacion: pedidos(estado: EN_PREPARACION) { ...PedidoDeLaBarra }
      }
      fragment PedidoDeLaBarra on Pedido { id mesa { numero } items { cantidad producto { nombre } } }`,
      8_400,
    ],
    ['dos niveles de mesa', 'query Dos { pedido(id: "1") { mesa { pedidos { mesa { pedidos { id } } } } } }', 442],
    [
      'dos niveles con limit 100',
      'query Cara { pedido(id: "1") { mesa { pedidos(limit: 100) { mesa { pedidos(limit: 100) { id } } } } } }',
      10_202,
    ],
  ])('CA-8: %s', (_nombre, documento, esperado) => {
    expect(costo(documento)).toBe(esperado);
  });

  test('CA-13: todas las listas del esquema tienen un tamanio', () => {
    expect(listasSinTamanio(esquema)).toEqual([]);
  });

  test('CA-13: una lista nueva sin tamanio se informa y se rechaza siempre', () => {
    const conExtra = buildSchema(`${SDL}\nextend type Query { extra: [Producto!]! }`);
    expect(listasSinTamanio(conExtra)).toEqual(['Query.extra']);
    expect(costo('query Extra { extra { id } }', conExtra)).toBeGreaterThan(MAX_COSTO);
  });

  test('CA-14: 30 fragmentos que usan dos veces al siguiente se calculan en menos de un segundo', () => {
    const fragmentos = Array.from({ length: 30 }, (_, i) =>
      i === 29 ? 'fragment F29 on Query { __typename }' : `fragment F${i} on Query { ...F${i + 1} ...F${i + 1} }`
    );
    const inicio = performance.now();
    expect(costo(`query Encadenada { ...F0 } ${fragmentos.join('\n')}`)).toBe(0);
    expect(performance.now() - inicio).toBeLessThan(1000);
  });
});
