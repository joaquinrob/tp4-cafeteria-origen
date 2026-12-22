import type { ApolloServerPlugin } from '@apollo/server';
import {
  GraphQLError,
  Kind,
  getNamedType,
  getNullableType,
  isCompositeType,
  isInterfaceType,
  isListType,
  isObjectType,
  type DocumentNode,
  type FragmentDefinitionNode,
  type GraphQLField,
  type GraphQLFormattedError,
  type GraphQLNamedType,
  type GraphQLSchema,
  type FieldNode,
  type OperationDefinitionNode,
  type SelectionSetNode,
  type ValidationRule,
} from 'graphql';

import type { Contexto } from './contexto';
import { CODIGOS, demasiadosIntentos } from './errores';
import { MAX_LIMIT } from './validacion';
import { MAX_PRODUCTOS } from '../services/catalogo.service';
import { MAX_ITEMS_PEDIDO } from '../validacion';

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

/** Falla 27: niveles maximos de una operacion. El campo raiz es el nivel 0. */
export const MAX_PROFUNDIDAD = 6;

/**
 * Regla de validacion que rechaza las operaciones demasiado profundas.
 *
 * Los fragmentos no suman niveles: sus campos cuentan donde se usan. La
 * profundidad de cada uno se guarda, asi se recorre una sola vez aunque se use
 * muchas. Los ciclos y los fragmentos inexistentes cuentan 0 y los informan
 * las reglas propias de graphql.
 */
export function limiteDeProfundidad(maximo = MAX_PROFUNDIDAD): ValidationRule {
  return (contexto) => {
    const porFragmento = new Map<string, number>();

    function deFragmento(nombre: string): number {
      const conocida = porFragmento.get(nombre);
      if (conocida !== undefined) return conocida;
      porFragmento.set(nombre, 0); // si se vuelve a entrar es un ciclo
      const fragmento = contexto.getFragment(nombre);
      const resultado = fragmento ? profundidad(fragmento.selectionSet) : 0;
      porFragmento.set(nombre, resultado);
      return resultado;
    }

    function profundidad(seleccion: SelectionSetNode): number {
      let maxima = 0;
      for (const nodo of seleccion.selections) {
        if (nodo.kind === Kind.FRAGMENT_SPREAD) maxima = Math.max(maxima, deFragmento(nodo.name.value));
        else if (nodo.kind === Kind.INLINE_FRAGMENT) maxima = Math.max(maxima, profundidad(nodo.selectionSet));
        else if (nodo.selectionSet && !nodo.name.value.startsWith('__')) {
          maxima = Math.max(maxima, 1 + profundidad(nodo.selectionSet));
        }
      }
      return maxima;
    }

    return {
      OperationDefinition(nodo) {
        if (profundidad(nodo.selectionSet) <= maximo) return;
        contexto.reportError(
          new GraphQLError(`La consulta es demasiado profunda (máximo ${maximo} niveles).`, { nodes: [nodo] })
        );
      },
    };
  };
}

export const reglasDeValidacion: ValidationRule[] = [limiteDeAlias(), limiteDeProfundidad()];

/** Falla 28: cantidad maxima de objetos que puede devolver una operacion. */
export const MAX_COSTO = 10_000;

/** Tamanio maximo de las listas que no tienen `limit`. */
export const TAMANIO_DE_LISTAS: Readonly<Record<string, number>> = {
  'Query.productos': MAX_PRODUCTOS,
  'Query.usuarios': 100, // estimado
  'Query.reportePorOrigen': 20, // estimado: una fila por origen
  'Pedido.items': MAX_ITEMS_PEDIDO,
};

type Campo = GraphQLField<unknown, unknown>;

function esLista(campo: Campo): boolean {
  return isListType(getNullableType(campo.type));
}

function limitDelEsquema(campo: Campo) {
  return campo.args.find((arg) => arg.name === 'limit');
}

/** Listas de objetos sin `limit` ni entrada en TAMANIO_DE_LISTAS. */
export function listasSinTamanio(schema: GraphQLSchema): string[] {
  const faltan: string[] = [];
  for (const tipo of Object.values(schema.getTypeMap())) {
    if (!isObjectType(tipo) || tipo.name.startsWith('__')) continue;
    for (const campo of Object.values(tipo.getFields())) {
      const clave = `${tipo.name}.${campo.name}`;
      if (!esLista(campo) || !isCompositeType(getNamedType(campo.type))) continue;
      if (!limitDelEsquema(campo) && !(clave in TAMANIO_DE_LISTAS)) faltan.push(clave);
    }
  }
  return faltan;
}

/**
 * Costo de una operacion: cuantos objetos puede devolver como maximo. Un
 * escalar vale 0, un objeto 1 mas lo que tiene adentro, y una lista multiplica
 * eso por su tamanio maximo.
 */
export function calcularCosto(
  schema: GraphQLSchema,
  operacion: OperationDefinitionNode,
  fragmentos: Readonly<Record<string, FragmentDefinitionNode>>,
  variables: Readonly<Record<string, unknown>>
): number {
  const porFragmento = new Map<string, number>();

  /** Lo que mando el cliente, o el valor por defecto que declara la operacion. */
  function valorDeVariable(nombre: string): unknown {
    if (variables[nombre] !== undefined) return variables[nombre];
    const declarada = operacion.variableDefinitions?.find((v) => v.variable.name.value === nombre)?.defaultValue;
    return declarada?.kind === Kind.INT ? Number(declarada.value) : undefined;
  }

  function tamanio(nodo: FieldNode, campo: Campo, clave: string): number {
    const definicion = limitDelEsquema(campo);
    // Una lista sin tamanio conocido se rechaza siempre.
    if (!definicion) return TAMANIO_DE_LISTAS[clave] ?? MAX_COSTO + 1;

    const enviado = nodo.arguments?.find((arg) => arg.name.value === 'limit')?.value;
    let limit: unknown;
    if (enviado?.kind === Kind.INT) limit = Number(enviado.value);
    else if (enviado?.kind === Kind.VARIABLE) limit = valorDeVariable(enviado.name.value);
    limit ??= definicion.defaultValue;

    // Fuera de rango cuenta como el maximo; despues el resolver lo rechaza.
    const valido = typeof limit === 'number' && Number.isInteger(limit) && limit >= 1 && limit <= MAX_LIMIT;
    return valido ? (limit as number) : MAX_LIMIT;
  }

  function deCampo(nodo: FieldNode, tipo: GraphQLNamedType): number {
    if (!nodo.selectionSet || nodo.name.value.startsWith('__')) return 0;
    if (!isObjectType(tipo) && !isInterfaceType(tipo)) return 0;
    const campo = tipo.getFields()[nodo.name.value];
    if (!campo) return 0;
    const uno = 1 + deSeleccion(nodo.selectionSet, getNamedType(campo.type));
    return esLista(campo) ? tamanio(nodo, campo, `${tipo.name}.${campo.name}`) * uno : uno;
  }

  function deFragmento(nombre: string): number {
    const conocido = porFragmento.get(nombre);
    if (conocido !== undefined) return conocido;
    const fragmento = fragmentos[nombre];
    const tipo = fragmento && schema.getType(fragmento.typeCondition.name.value);
    const costo = tipo ? deSeleccion(fragmento.selectionSet, tipo) : 0;
    porFragmento.set(nombre, costo);
    return costo;
  }

  function deSeleccion(seleccion: SelectionSetNode, tipo: GraphQLNamedType): number {
    let total = 0;
    for (const nodo of seleccion.selections) {
      if (nodo.kind === Kind.FIELD) total += deCampo(nodo, tipo);
      else if (nodo.kind === Kind.FRAGMENT_SPREAD) total += deFragmento(nodo.name.value);
      else {
        const condicion = nodo.typeCondition && schema.getType(nodo.typeCondition.name.value);
        total += deSeleccion(nodo.selectionSet, condicion ?? tipo);
      }
    }
    return total;
  }

  const raiz = schema.getRootType(operacion.operation);
  return raiz ? deSeleccion(operacion.selectionSet, raiz) : 0;
}

function fragmentosDe(documento: DocumentNode): Record<string, FragmentDefinitionNode> {
  const fragmentos: Record<string, FragmentDefinitionNode> = {};
  for (const nodo of documento.definitions) {
    if (nodo.kind === Kind.FRAGMENT_DEFINITION) fragmentos[nodo.name.value] = nodo;
  }
  return fragmentos;
}

/**
 * Plugin de Apollo que rechaza las operaciones demasiado costosas. No es una
 * regla de validacion porque necesita las variables (por ahi llega `limit`) y
 * porque el codigo tiene que ser TOO_MANY_REQUESTS. Corre antes de ejecutar:
 * una mutacion rechazada no guarda nada.
 */
export const limiteDeCosto: ApolloServerPlugin<Contexto> = {
  async requestDidStart() {
    return {
      async didResolveOperation({ schema, document, operation, request }) {
        if (!operation) return;
        const costo = calcularCosto(schema, operation, fragmentosDe(document), request.variables ?? {});
        if (costo <= MAX_COSTO) return;
        const error = demasiadosIntentos(`La consulta es demasiado costosa (máximo ${MAX_COSTO}).`);
        // Antes de ejecutar, Apollo responde 500 si el error no dice otra cosa.
        error.extensions.http = { status: 429 };
        throw error;
      },
    };
  },
};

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
 * Mensaje de los errores que arma graphql. Los que copian un valor recibido se
 * reemplazan por uno en castellano (fallas 5-7); los demas se conservan porque
 * solo nombran campos o tipos, que no pueden contener HTML.
 */
function mensajePublico(mensaje: string, codigo: unknown): string {
  if (codigo === 'BAD_USER_INPUT' && mensaje.startsWith('Variable "$')) return 'Los datos enviados no son válidos.';
  if (codigo === 'GRAPHQL_PARSE_FAILED') return 'La consulta tiene un error de sintaxis.';
  if (codigo === 'OPERATION_RESOLUTION_FAILURE') return 'La operación pedida no está en la consulta.';
  if (codigo === 'GRAPHQL_VALIDATION_FAILED' && /cannot represent|^Expected value of type/.test(mensaje)) {
    return 'Un valor de la consulta no es del tipo esperado.';
  }
  return mensaje;
}

/**
 * formatError de Apollo (fallas 21-22 del TP4).
 *
 * - Nunca sale un stacktrace.
 * - Los errores esperados (CODIGOS) conservan su mensaje; los de la consulta
 *   tambien, salvo que repitan un valor recibido (ver mensajePublico).
 * - Cualquier otro error se registra en el log del servidor y al cliente le
 *   llega "Error interno del servidor." con INTERNAL_SERVER_ERROR: nada de
 *   SQL, rutas ni nombres de tablas.
 */
export function formatearError(formateado: GraphQLFormattedError, error: unknown): GraphQLFormattedError {
  const codigo = formateado.extensions?.code;

  if (CODIGOS_PUBLICOS.has(codigo)) {
    return {
      message: mensajePublico(formateado.message, codigo),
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
