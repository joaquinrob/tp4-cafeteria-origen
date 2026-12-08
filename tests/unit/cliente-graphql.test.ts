import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, test } from 'vitest';

/**
 * public/js/graphql.js es un script del navegador (sin modulos). Se carga en
 * un contexto de vm con un window y un fetch falsos, y se prueba lo que
 * expone en window.OrigenGraphQL.
 */

const RUTA = path.join(__dirname, '..', '..', 'src', 'public', 'js', 'graphql.js');

interface LlamadaFetch {
  url: string;
  opciones: { method?: string; headers?: Record<string, string>; credentials?: string; body?: string };
}

interface ErrorDelCliente {
  name: string;
  message: string;
  codigo: string;
}

interface ClienteGraphQL {
  consultar(operacion: string, variables?: Record<string, unknown>): Promise<unknown>;
}

type FetchFalso = (url: string, opciones: LlamadaFetch['opciones']) => Promise<unknown>;

function respuesta(status: number, cuerpo: unknown, comoTexto = false) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => (comoTexto ? Promise.reject(new SyntaxError('no es JSON')) : Promise.resolve(cuerpo)),
  };
}

function cargarCliente(fetchFalso: FetchFalso): { cliente: ClienteGraphQL; llamadas: LlamadaFetch[] } {
  const llamadas: LlamadaFetch[] = [];
  const ventana: Record<string, unknown> = {};
  const contexto = vm.createContext({
    window: ventana,
    fetch: (url: string, opciones: LlamadaFetch['opciones']) => {
      llamadas.push({ url, opciones });
      return fetchFalso(url, opciones);
    },
    Promise,
    JSON,
    Error,
  });
  vm.runInContext(fs.readFileSync(RUTA, 'utf8'), contexto);
  return { cliente: ventana.OrigenGraphQL as ClienteGraphQL, llamadas };
}

async function errorDe(promesa: Promise<unknown>): Promise<ErrorDelCliente> {
  try {
    await promesa;
  } catch (err) {
    return err as ErrorDelCliente;
  }
  throw new Error('se esperaba que la promesa fallara');
}

describe('Frontend · graphql.js', () => {
  test('CA-1: hace un unico POST /graphql con JSON y el nombre de la operacion', async () => {
    const { cliente, llamadas } = cargarCliente(() => Promise.resolve(respuesta(200, { data: { productos: [] } })));
    const operacion = 'query Menu($filtro: FiltroProductos) { productos(filtro: $filtro) { id } }';

    const data = await cliente.consultar(operacion, { filtro: { tipo: 'EXPRESO' } });

    expect(data).toEqual({ productos: [] });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].url).toBe('/graphql');
    expect(llamadas[0].opciones.method).toBe('POST');
    expect(llamadas[0].opciones.credentials).toBe('same-origin');
    expect(llamadas[0].opciones.headers?.['Content-Type']).toBe('application/json');
    expect(JSON.parse(llamadas[0].opciones.body ?? '{}')).toEqual({
      query: operacion,
      variables: { filtro: { tipo: 'EXPRESO' } },
      operationName: 'Menu',
    });
  });

  test('CA-1: sin variables manda un objeto vacio', async () => {
    const { cliente, llamadas } = cargarCliente(() => Promise.resolve(respuesta(200, { data: { yo: null } })));

    await cliente.consultar('query Yo { yo { id } }');

    expect(JSON.parse(llamadas[0].opciones.body ?? '{}').variables).toEqual({});
  });

  test('CA-2: rechaza con el mensaje y el codigo del primer error aunque el HTTP sea 200', async () => {
    const { cliente } = cargarCliente(() =>
      Promise.resolve(
        respuesta(200, {
          data: null,
          errors: [{ message: 'La cantidad debe estar entre 1 y 20', extensions: { code: 'BAD_USER_INPUT' } }],
        })
      )
    );

    const error = await errorDe(cliente.consultar('mutation CrearPedido { crearPedido { id } }'));

    expect(error.name).toBe('ErrorGraphQL');
    expect(error.message).toBe('La cantidad debe estar entre 1 y 20');
    expect(error.codigo).toBe('BAD_USER_INPUT');
  });

  test('CA-3: un error de red se informa con un mensaje propio', async () => {
    const { cliente } = cargarCliente(() => Promise.reject(new TypeError('Failed to fetch')));

    const error = await errorDe(cliente.consultar('query Yo { yo { id } }'));

    expect(error.message).toBe('No pudimos conectar con el servidor.');
    expect(error.codigo).toBe('RED');
  });

  test('CA-4: una respuesta que no es JSON da un error generico', async () => {
    const { cliente } = cargarCliente(() => Promise.resolve(respuesta(500, null, true)));

    const error = await errorDe(cliente.consultar('query Yo { yo { id } }'));

    expect(error.codigo).toBe('INTERNAL_SERVER_ERROR');
    expect(error.message).not.toMatch(/JSON|Syntax/i);
  });

  test.each(['{ productos { id } }', 'query { productos { id } }', 'mutation { logout }'])(
    'CA-5: rechaza la operacion sin nombre %j sin hacer fetch',
    async (operacion) => {
      const { cliente, llamadas } = cargarCliente(() => Promise.resolve(respuesta(200, { data: {} })));

      await errorDe(cliente.consultar(operacion));

      expect(llamadas).toHaveLength(0);
    }
  );
});
