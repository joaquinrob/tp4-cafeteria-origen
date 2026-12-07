/**
 * Helpers para testear la API GraphQL.
 *
 *  - Tests de resolvers: `crearServidorDePrueba()` + `ejecutar()` usan
 *    `server.executeOperation`, sin HTTP, con el contexto que se elija:
 *    `contextoDePrueba(null)` es un anónimo y `contextoDePrueba('admin')`
 *    un admin. Los ids coinciden con los usuarios de la carga inicial
 *    (src/inicializar.ts) sobre una base recién creada.
 *  - Tests de integración HTTP: `postGraphql()` manda un POST /graphql con
 *    Content-Type: application/json, igual que el front.
 */

import assert from 'node:assert/strict';
import type { ApolloServer } from '@apollo/server';
import type { GraphQLFormattedError } from 'graphql';
import type request from 'supertest';

import { crearServidorApollo } from '../../src/graphql/servidor';
import { crearLoaders } from '../../src/graphql/loaders';
import type { Contexto } from '../../src/graphql/contexto';
import type { Rol, UsuarioSesion } from '../../src/tipos';

/** Usuarios de la carga inicial, en el orden en que se insertan. */
export const USUARIOS_DE_PRUEBA: Record<Rol, UsuarioSesion> = {
  admin: { id: 1, username: 'admin', rol: 'admin', nombre: 'Administración' },
  barista: { id: 3, username: 'barista', rol: 'barista', nombre: 'Barista' },
  mozo: { id: 4, username: 'mozo', rol: 'mozo', nombre: 'Mozo de sala' },
  cliente: { id: 5, username: 'cliente', rol: 'cliente', nombre: 'Cliente' },
};

/** Contexto con el que se registran los cambios de sesión (login/logout). */
export interface ContextoDePrueba extends Contexto {
  /** Usuarios con los que se llamó a `sesion.iniciar()`, en orden. */
  sesionesIniciadas: UsuarioSesion[];
  /** Veces que se llamó a `sesion.cerrar()`. */
  sesionesCerradas: number;
}

/** Contexto de un anónimo (`null`) o de un usuario con ese rol. */
export function contextoDePrueba(rol: Rol | null, ip = '127.0.0.1'): ContextoDePrueba {
  const contexto: ContextoDePrueba = {
    usuario: rol ? { ...USUARIOS_DE_PRUEBA[rol] } : null,
    ip,
    loaders: crearLoaders(),
    sesionesIniciadas: [],
    sesionesCerradas: 0,
    sesion: {
      iniciar(usuario) {
        contexto.sesionesIniciadas.push(usuario);
        contexto.usuario = usuario;
      },
      cerrar() {
        contexto.sesionesCerradas++;
        contexto.usuario = null;
      },
    },
  };
  return contexto;
}

export function crearServidorDePrueba(): ApolloServer<Contexto> {
  return crearServidorApollo();
}

export interface Resultado<TData> {
  data: TData | null | undefined;
  errors: readonly GraphQLFormattedError[] | undefined;
}

/** Ejecuta una operación contra el servidor, sin HTTP. */
export async function ejecutar<TData = Record<string, unknown>>(
  servidor: ApolloServer<Contexto>,
  query: string,
  variables: Record<string, unknown> = {},
  contexto: Contexto = contextoDePrueba(null)
): Promise<Resultado<TData>> {
  const res = await servidor.executeOperation<TData>({ query, variables }, { contextValue: contexto });
  assert.equal(res.body.kind, 'single', 'se esperaba una respuesta única (no incremental)');
  if (res.body.kind !== 'single') throw new Error('respuesta incremental');
  return { data: res.body.singleResult.data, errors: res.body.singleResult.errors };
}

/** Código (`extensions.code`) del primer error, o `undefined` si no hubo. */
export function codigoDeError(res: { errors?: readonly GraphQLFormattedError[] }): unknown {
  return res.errors?.[0]?.extensions?.code;
}

type Agente = ReturnType<typeof request.agent> | ReturnType<typeof request>;

/** POST /graphql como lo hace el front (JSON). */
export function postGraphql(agente: Agente, query: string, variables: Record<string, unknown> = {}) {
  return agente.post('/graphql').set('Content-Type', 'application/json').send({ query, variables });
}
