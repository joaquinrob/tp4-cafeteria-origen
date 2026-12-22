import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import request from 'supertest';

import app from '../../src/app';
import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import { postGraphql } from '../apoyo/graphql';

/**
 * F2 · Los filtros del catalogo no permiten inyectar SQL (fallas 1-4 del TP4).
 * Spec: openspec/changes/f2-f3-catalogo (CA-8, CA-9). Por HTTP, como el front.
 */

const MENU = 'query Menu($filtro: FiltroProductos) { productos(filtro: $filtro) { id nombre } }';
const INYECCION = "Colombia' OR '1'='1";

interface Respuesta {
  data?: { productos: { id: string; nombre: string }[] } | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

async function menu(filtro: Record<string, unknown>): Promise<Respuesta> {
  const res = await postGraphql(request(app), MENU, { filtro });
  expect(res.status).toBe(200);
  return res.body as Respuesta;
}

beforeAll(async () => {
  await inicializarBase();
});

afterAll(async () => {
  await db.cerrar();
});

describe('F2 · inyeccion SQL en los filtros del catalogo', () => {
  test('CA-8: un origen con SQL devuelve una lista vacia, sin errores', async () => {
    const cuerpo = await menu({ origen: INYECCION });
    expect(cuerpo.errors).toBeUndefined();
    expect(cuerpo.data?.productos).toEqual([]);
  });

  test('CA-8: un texto con SQL devuelve una lista vacia, sin errores', async () => {
    const cuerpo = await menu({ texto: INYECCION });
    expect(cuerpo.errors).toBeUndefined();
    expect(cuerpo.data?.productos).toEqual([]);
  });

  test.each(['%', '_'])('CA-9: el comodin %j se busca literal y no trae el catalogo', async (texto) => {
    const cuerpo = await menu({ texto });
    expect(cuerpo.errors).toBeUndefined();
    expect(cuerpo.data?.productos).toEqual([]);
  });
});
