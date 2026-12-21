import { GraphQLError } from 'graphql';

/**
 * Errores esperados de la API. Cada uno lleva su `extensions.code` y un
 * mensaje en castellano que se puede mostrar tal cual al cliente.
 *
 * Regla: un error esperado NUNCA termina como INTERNAL_SERVER_ERROR. Si un
 * resolver detecta una entrada inválida, un recurso inexistente o un permiso
 * que no alcanza, lanza uno de estos. Cualquier otra cosa que explote
 * (un error de SQL, un bug) la convierte `formatearError` en un mensaje
 * genérico.
 *
 * Los mensajes NO repiten la entrada del usuario (fallas 5-7 del TP4).
 */

/** Códigos que se le muestran al cliente, con su equivalente REST. */
export const CODIGOS = [
  'BAD_USER_INPUT', // 400
  'NOT_FOUND', // 404
  'UNAUTHENTICATED', // 401
  'FORBIDDEN', // 403
  'TOO_MANY_REQUESTS', // 429
] as const;

export type CodigoError = (typeof CODIGOS)[number];

function error(codigo: CodigoError, mensaje: string): GraphQLError {
  return new GraphQLError(mensaje, { extensions: { code: codigo } });
}

/** Entrada inválida: cantidad fuera de rango, mesa inexistente, texto vacío. */
export function errorEntrada(mensaje: string): GraphQLError {
  return error('BAD_USER_INPUT', mensaje);
}

/** El recurso pedido por id no existe. */
export function noEncontrado(mensaje: string): GraphQLError {
  return error('NOT_FOUND', mensaje);
}

/** La operación requiere sesión y no hay una. */
export function noAutenticado(): GraphQLError {
  return error('UNAUTHENTICATED', 'Necesitás iniciar sesión.');
}

/** Hay sesión, pero el rol no alcanza. */
export function prohibido(mensaje = 'No tenés permisos para esta operación.'): GraphQLError {
  return error('FORBIDDEN', mensaje);
}

/** Se superó el límite de intentos o de costo. */
export function demasiadosIntentos(mensaje = 'Demasiados intentos. Probá de nuevo más tarde.'): GraphQLError {
  return error('TOO_MANY_REQUESTS', mensaje);
}
