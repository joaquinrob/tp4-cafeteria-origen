import { describe, expect, test } from 'vitest';
import { GraphQLError } from 'graphql';

import { requiereRol, requiereSesion } from '../../src/graphql/autorizacion';
import { contextoDePrueba } from '../apoyo/graphql';

function codigo(fn: () => unknown): unknown {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(GraphQLError);
    return (err as GraphQLError).extensions.code;
  }
  throw new Error('se esperaba un error');
}

describe('requiereSesion', () => {
  test('sin sesión lanza UNAUTHENTICATED', () => {
    expect(codigo(() => requiereSesion(contextoDePrueba(null)))).toBe('UNAUTHENTICATED');
  });

  test('con sesión devuelve el usuario', () => {
    const usuario = requiereSesion(contextoDePrueba('cliente'));
    expect(usuario.rol).toBe('cliente');
  });
});

describe('requiereRol', () => {
  test('sin sesión lanza UNAUTHENTICATED, aunque el rol tampoco alcance', () => {
    expect(codigo(() => requiereRol(contextoDePrueba(null), 'admin'))).toBe('UNAUTHENTICATED');
  });

  test('con sesión pero sin el rol lanza FORBIDDEN', () => {
    expect(codigo(() => requiereRol(contextoDePrueba('cliente'), 'admin'))).toBe('FORBIDDEN');
    expect(codigo(() => requiereRol(contextoDePrueba('mozo'), 'barista', 'admin'))).toBe('FORBIDDEN');
  });

  test('con uno de los roles permitidos devuelve el usuario', () => {
    expect(requiereRol(contextoDePrueba('barista'), 'barista', 'admin').rol).toBe('barista');
    expect(requiereRol(contextoDePrueba('admin'), 'barista', 'admin').rol).toBe('admin');
  });
});
