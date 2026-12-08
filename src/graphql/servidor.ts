import fs from 'fs';
import path from 'path';
import type { RequestHandler } from 'express';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';

import { crearContexto, type Contexto } from './contexto';
import { combinarResolvers, resolvers } from './resolvers';
import { testResolvers } from './resolvers/test';
import { formatearError, reglasDeValidacion } from './seguridad';
import { esEntornoDeTest } from '../services/datos-de-prueba.service';

const typeDefs = fs.readFileSync(path.join(__dirname, 'schema.graphql'), 'utf8');
// resetear y sembrar: solo se cargan con NODE_ENV=test (ver schema.test.graphql)
const typeDefsDeTest = fs.readFileSync(path.join(__dirname, 'schema.test.graphql'), 'utf8');

/**
 * Servidor Apollo de la API. Los tests de resolvers lo usan directamente con
 * `executeOperation`; la app lo monta en POST /graphql con `middlewareGraphql`.
 */
export function crearServidorApollo(): ApolloServer<Contexto> {
  const enTest = esEntornoDeTest();
  return new ApolloServer<Contexto>({
    typeDefs: enTest ? [typeDefs, typeDefsDeTest] : typeDefs,
    resolvers: enTest ? combinarResolvers([resolvers, testResolvers]) : resolvers,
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
