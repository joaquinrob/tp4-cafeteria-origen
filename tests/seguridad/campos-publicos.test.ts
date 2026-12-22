import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { buildSchema, getNamedType, isObjectType, type GraphQLSchema } from 'graphql';

/**
 * Falla 30 · Inventario de los campos que alcanza una operacion abierta.
 * Spec: openspec/changes/falla-30-autorizacion-por-campo (CA-9 y CA-10).
 *
 * Si este test falla porque aparecio un campo nuevo, hay que decidir en una
 * spec si es publico o solo del personal. En el segundo caso lleva su control
 * de rol en el resolver, ademas de la entrada en esta lista.
 */

const SDL = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'graphql', 'schema.graphql'), 'utf8');

/** Las operaciones que puede llamar un anonimo o un cliente. */
const ABIERTAS = {
  Query: ['productos', 'producto', 'pedido', 'resenas', 'yo'],
  Mutation: ['login', 'logout', 'crearPedido', 'crearResena'],
};

const PUBLICOS = [
  'Producto.id', 'Producto.tipo', 'Producto.nombre', 'Producto.tamanio', 'Producto.gramosCafe', 'Producto.variedad', 'Producto.precio',
  'Variedad.nombre', 'Variedad.descripcion',
  'ItemPedido.producto', 'ItemPedido.cantidad', 'ItemPedido.subtotal',
  'Pedido.id', 'Pedido.mesa', 'Pedido.estado', 'Pedido.items', 'Pedido.total', 'Pedido.creadoEn',
  'Resena.id', 'Resena.autor', 'Resena.texto', 'Resena.puntaje', 'Resena.creadaEn',
  'Usuario.id', 'Usuario.usuario', 'Usuario.rol',
  'Mesa.id', 'Mesa.numero',
];

const SOLO_PERSONAL = ['Mesa.pedidos'];

/** Todos los `Tipo.campo` a los que se llega desde las operaciones abiertas. */
function alcanzables(schema: GraphQLSchema): string[] {
  const campos = new Set<string>();
  const visitados = new Set<string>();
  const pendientes = [
    ...ABIERTAS.Query.map((nombre) => schema.getQueryType()?.getFields()[nombre]),
    ...ABIERTAS.Mutation.map((nombre) => schema.getMutationType()?.getFields()[nombre]),
  ].map((campo) => {
    if (!campo) throw new Error('Falta una operacion abierta en el esquema.');
    return getNamedType(campo.type);
  });

  for (let tipo = pendientes.pop(); tipo; tipo = pendientes.pop()) {
    // Pedido -> Mesa -> Pedido es un ciclo: cada tipo se visita una sola vez.
    if (!isObjectType(tipo) || visitados.has(tipo.name)) continue;
    visitados.add(tipo.name);
    for (const campo of Object.values(tipo.getFields())) {
      campos.add(`${tipo.name}.${campo.name}`);
      pendientes.push(getNamedType(campo.type));
    }
  }
  return [...campos].sort();
}

function sinRevisar(schema: GraphQLSchema): string[] {
  return alcanzables(schema).filter((campo) => !PUBLICOS.includes(campo) && !SOLO_PERSONAL.includes(campo));
}

describe('Falla 30 · inventario de campos', () => {
  test('CA-9: desde una operacion abierta solo se alcanzan campos revisados', () => {
    const schema = buildSchema(SDL);
    expect(sinRevisar(schema)).toEqual([]);
    expect(alcanzables(schema)).toEqual([...PUBLICOS, ...SOLO_PERSONAL].sort());
  });

  test('CA-10: un campo nuevo sin revisar aparece en el inventario', () => {
    const schema = buildSchema(`${SDL}\nextend type Pedido { cliente: String }`);
    expect(sinRevisar(schema)).toEqual(['Pedido.cliente']);
  });
});
