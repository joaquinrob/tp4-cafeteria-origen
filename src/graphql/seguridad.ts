import { GraphQLError, type GraphQLFormattedError, type ValidationRule } from 'graphql';

import { CODIGOS } from './errores';

/**
 * Seguridad propia de GraphQL: profundidad, costo, alias y formatError.
 *
 * Cada falla nueva (25 a 32) se agrega acá con su test en tests/seguridad/.
 */

/**
 * Reglas de validación que corren antes de ejecutar cada operación
 * (límite de profundidad, de costo, de alias...). Se agregan acá.
 */
/** Falla 26: cantidad maxima de alias en un documento. */
export const MAX_ALIAS = 10;

/**
 * Regla de validacion que rechaza los documentos con demasiados alias
 * (en operaciones y fragmentos). Corre antes de ejecutar: una operacion
 * rechazada no llega a ningun resolver, asi que tampoco cuenta intentos de
 * login.
 */
export function limiteDeAlias(maximo = MAX_ALIAS): ValidationRule {
  return (contexto) => {
    let alias = 0;
    let reportado = false;
    return {
      Field(nodo) {
        if (!nodo.alias) return;
        alias++;
        if (alias > maximo && !reportado) {
          reportado = true;
          contexto.reportError(new GraphQLError(`La operacion tiene demasiados alias (maximo ${maximo}).`, { nodes: [nodo] }));
        }
      },
    };
  };
}

export const reglasDeValidacion: ValidationRule[] = [limiteDeAlias()];

/** Errores de la propia consulta (sintaxis, campos inexistentes, variables). */
const CODIGOS_DE_CONSULTA = [
  'GRAPHQL_PARSE_FAILED',
  'GRAPHQL_VALIDATION_FAILED',
  'BAD_REQUEST',
  'OPERATION_RESOLUTION_FAILURE',
  'PERSISTED_QUERY_NOT_FOUND',
  'PERSISTED_QUERY_NOT_SUPPORTED',
];

const CODIGOS_PUBLICOS = new Set<unknown>([...CODIGOS, ...CODIGOS_DE_CONSULTA]);

/**
 * formatError de Apollo (fallas 21-22 del TP4).
 *
 * - Nunca sale un stacktrace.
 * - Los errores esperados (CODIGOS) y los de la consulta conservan su mensaje.
 * - Cualquier otro error se registra en el log del servidor y al cliente le
 *   llega "Error interno del servidor." con INTERNAL_SERVER_ERROR: nada de
 *   SQL, rutas ni nombres de tablas.
 */
export function formatearError(formateado: GraphQLFormattedError, error: unknown): GraphQLFormattedError {
  const codigo = formateado.extensions?.code;

  if (CODIGOS_PUBLICOS.has(codigo)) {
    return {
      message: formateado.message,
      ...(formateado.locations && { locations: formateado.locations }),
      ...(formateado.path && { path: formateado.path }),
      extensions: { code: codigo },
    };
  }

  const original = error instanceof GraphQLError ? (error.originalError ?? error) : error;
  console.error('[graphql] error no previsto en', formateado.path?.join('.') ?? '(sin path)', original);

  return {
    message: 'Error interno del servidor.',
    ...(formateado.path && { path: formateado.path }),
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  };
}
