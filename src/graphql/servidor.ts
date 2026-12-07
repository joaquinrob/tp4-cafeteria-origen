import fs from 'fs';
import path from 'path';
import type { RequestHandler } from 'express';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';

import { crearContexto, type Contexto } from './contexto';
import { resolvers } from './resolvers';
import { formatearError, reglasDeValidacion } from './seguridad';

const typeDefs = fs.readFileSync(path.join(__dirname, 'schema.graphql'), 'utf8');

/**
 * Servidor Apollo de la API. Los tests de resolvers lo usan directamente con
 * `executeOperation`; la app lo monta en POST /graphql con `middlewareGraphql`.
 */
export function crearServidorApollo(): ApolloServer<Contexto> {
  return new ApolloServer<Contexto>({
    typeDefs,
    resolvers,
    formatError: formatearError,
    includeStacktraceInErrorResponses: false,
    // Falla 8 del TP4: exige Content-Type: application/json o un header
    // propio, así un formulario de otro sitio no puede disparar mutaciones.
    csrfPrevention: true,
    validationRules: reglasDeValidacion,
  });
}

/**
 * Middleware de Express para /graphql.
 *
 * `expressMiddleware` exige que el servidor ya haya arrancado, pero `app` se
 * exporta de forma sincrónica (los tests la importan directo). Por eso se
 * arranca acá y cada petición espera a que esté listo.
 */
export function middlewareGraphql(): RequestHandler {
  const servidor = crearServidorApollo();
  const listo = servidor.start().then(() => expressMiddleware(servidor, { context: crearContexto }));
  listo.catch((err: unknown) => console.error('[graphql] no se pudo iniciar Apollo:', err));

  return (req, res, next) => {
    listo.then((middleware) => middleware(req, res, next)).catch(next);
  };
}
