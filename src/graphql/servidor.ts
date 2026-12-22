import fs from 'fs';
import path from 'path';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled';

import { crearContexto, type Contexto } from './contexto';
import { combinarResolvers, resolvers } from './resolvers';
import { testResolvers } from './resolvers/test';
import { formatearError, limiteDeCosto, reglasDeValidacion } from './seguridad';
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
  const enProduccion = process.env.NODE_ENV === 'production';
  return new ApolloServer<Contexto>({
    typeDefs: enTest ? [typeDefs, typeDefsDeTest] : typeDefs,
    resolvers: enTest ? combinarResolvers([resolvers, testResolvers]) : resolvers,
    formatError: formatearError,
    // Falla 25: en produccion nadie descarga el esquema con __schema / __type.
    introspection: !enProduccion,
    // Falla 31: en produccion los errores no sugieren nombres ("Did you mean ...?").
    hideSchemaDetailsFromClientErrors: enProduccion,
    includeStacktraceInErrorResponses: false,
    // Falla 8 del TP4: exige Content-Type: application/json o un header
    // propio, así un formulario de otro sitio no puede disparar mutaciones.
    csrfPrevention: true,
    // Falla 29: un arreglo de operaciones en un solo POST se rechaza con 400.
    allowBatchedHttpRequests: false,
    // F1: nunca se sirve el Sandbox ni otra pagina en /graphql.
    // Falla 28: limiteDeCosto rechaza las operaciones demasiado costosas.
    plugins: [ApolloServerPluginLandingPageDisabled(), limiteDeCosto],
    // Fallas 26 y 27: limite de alias y de profundidad.
    validationRules: reglasDeValidacion,
  });
}

/** Falla 32: tamano maximo del body de /graphql. */
export const LIMITE_BODY = '100kb';

function errorGraphql(codigo: string, mensaje: string) {
  return { errors: [{ message: mensaje, extensions: { code: codigo } }] };
}

/** F1: toda la API vive en POST /graphql. */
const soloPost: RequestHandler = (req, res, next) => {
  if (req.method === 'POST') return next();
  res.set('Allow', 'POST');
  res.status(405).json(errorGraphql('METHOD_NOT_ALLOWED', 'La API solo acepta POST /graphql.'));
};

/** Errores del parser de JSON, en formato GraphQL y sin repetir el contenido. */
const erroresDelBody: ErrorRequestHandler = (err: { status?: number; type?: string }, _req, res, next) => {
  if (err.type === 'entity.too.large' || err.status === 413) {
    res.status(413).json(errorGraphql('PAYLOAD_TOO_LARGE', 'La peticion supera los 100 KB.'));
    return;
  }
  if (err.status && err.status >= 400 && err.status < 500) {
    res.status(400).json(errorGraphql('BAD_REQUEST', 'El cuerpo de la peticion no es un JSON valido.'));
    return;
  }
  next(err);
};

/**
 * Middlewares de Express para /graphql: solo POST, body de hasta 100 KB y
 * despues Apollo.
 *
 * `expressMiddleware` exige que el servidor ya haya arrancado, pero `app` se
 * exporta de forma sincrónica (los tests la importan directo). Por eso se
 * arranca acá y cada petición espera a que esté listo.
 */
export function middlewareGraphql(): (RequestHandler | ErrorRequestHandler)[] {
  const servidor = crearServidorApollo();
  const listo = servidor.start().then(() => expressMiddleware(servidor, { context: crearContexto }));
  listo.catch((err: unknown) => console.error('[graphql] no se pudo iniciar Apollo:', err));

  const apollo: RequestHandler = (req, res, next) => {
    listo.then((middleware) => middleware(req, res, next)).catch(next);
  };

  return [soloPost, express.json({ limit: LIMITE_BODY }), erroresDelBody, apollo];
}
