import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import * as db from '../../src/db';
import { inicializarBase } from '../../src/inicializar';
import type { Contexto } from '../../src/graphql/contexto';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar, USUARIOS_DE_PRUEBA } from '../apoyo/graphql';

const RESENAS = /* GraphQL */ `
  query Resenas {
    resenas {
      id
      autor
      texto
      puntaje
      creadaEn
    }
  }
`;

const CREAR_RESENA = /* GraphQL */ `
  mutation CrearResena($texto: String!, $puntaje: Int!) {
    crearResena(texto: $texto, puntaje: $puntaje) {
      id
      autor
      texto
      puntaje
      creadaEn
    }
  }
`;

interface ResenaRespuesta {
  id: string;
  autor: string;
  texto: string;
  puntaje: number;
  creadaEn: string;
}

let servidor: ApolloServer<Contexto>;

function crear(texto: string, puntaje: number, rol: Parameters<typeof contextoDePrueba>[0] = 'cliente') {
  return ejecutar<{ crearResena: ResenaRespuesta }>(servidor, CREAR_RESENA, { texto, puntaje }, contextoDePrueba(rol));
}

function listar() {
  return ejecutar<{ resenas: ResenaRespuesta[] }>(servidor, RESENAS);
}

async function cantidadDeResenas(): Promise<number> {
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM comentarios');
  return rows[0].n;
}

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

describe('F7 · Query.resenas', () => {
  test('CA-1: un anonimo ve las resenas de la mas nueva a la mas vieja', async () => {
    await db.query("INSERT INTO comentarios (autor, texto, calificacion) VALUES ('Ana', 'Primera', 4)");
    await db.query("INSERT INTO comentarios (autor, texto, calificacion) VALUES ('Beto', 'Segunda', 5)");

    const res = await listar();

    expect(res.errors).toBeUndefined();
    const textos = res.data?.resenas.map((r) => r.texto) ?? [];
    expect(textos.indexOf('Segunda')).toBeLessThan(textos.indexOf('Primera'));
    expect(res.data?.resenas.find((r) => r.texto === 'Primera')).toMatchObject({ autor: 'Ana', puntaje: 4 });
  });

  test('CA-2: creadaEn es una fecha ISO 8601', async () => {
    const res = await listar();
    const fecha = res.data?.resenas[0]?.creadaEn ?? '';
    expect(fecha).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    expect(Number.isNaN(Date.parse(fecha))).toBe(false);
  });
});

describe('F7 · Mutation.crearResena', () => {
  test('CA-3: un cliente logueado publica una resena firmada con su nombre', async () => {
    const res = await crear('Muy rico el filtrado', 5);

    expect(res.errors).toBeUndefined();
    expect(res.data?.crearResena).toMatchObject({
      autor: USUARIOS_DE_PRUEBA.cliente.nombre,
      texto: 'Muy rico el filtrado',
      puntaje: 5,
    });

    const lista = await listar();
    expect(lista.data?.resenas.map((r) => r.id)).toContain(res.data?.crearResena.id);
  });

  test('CA-4: un anonimo recibe UNAUTHENTICATED y no se guarda nada', async () => {
    const antes = await cantidadDeResenas();

    const res = await crear('Sin sesion', 3, null);

    expect(codigoDeError(res)).toBe('UNAUTHENTICATED');
    expect(await cantidadDeResenas()).toBe(antes);
  });

  test.each(['', '    '])('CA-5: el texto %j devuelve BAD_USER_INPUT', async (texto) => {
    const res = await crear(texto, 4);
    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
  });

  test('CA-6: 501 caracteres devuelve BAD_USER_INPUT y 500 se guarda', async () => {
    const largo = await crear('a'.repeat(501), 4);
    expect(codigoDeError(largo)).toBe('BAD_USER_INPUT');

    const justo = await crear('b'.repeat(500), 4);
    expect(justo.errors).toBeUndefined();
    expect(justo.data?.crearResena.texto).toHaveLength(500);
  });

  test.each([0, 6])('CA-7: el puntaje %d devuelve BAD_USER_INPUT', async (puntaje) => {
    const res = await crear('Bien', puntaje);
    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
  });

  test.each([1, 5])('CA-7: el puntaje %d se guarda', async (puntaje) => {
    const res = await crear('Bien', puntaje);
    expect(res.errors).toBeUndefined();
    expect(res.data?.crearResena.puntaje).toBe(puntaje);
  });

  test('CA-8: el texto con HTML se guarda y se devuelve tal cual', async () => {
    const texto = '<img src=x onerror=alert(1)>';

    const res = await crear(texto, 2, 'barista');

    expect(res.errors).toBeUndefined();
    expect(res.data?.crearResena.texto).toBe(texto);
    const { rows } = await db.query<{ texto: string }>('SELECT texto FROM comentarios WHERE id = $1', [
      res.data?.crearResena.id,
    ]);
    expect(rows[0].texto).toBe(texto);
  });

  test('CA-10: los espacios y saltos de linea se conservan', async () => {
    const texto = '  Muy rico\n\nVuelvo  \n';
    const res = await crear(texto, 5);
    expect(res.errors).toBeUndefined();
    expect(res.data?.crearResena.texto).toBe(texto);
  });

  test('CA-9: el mensaje de error no repite la entrada', async () => {
    const res = await crear('<script>' + 'x'.repeat(500), 3);
    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
    expect(res.errors?.[0]?.message).not.toContain('<script>');
  });
});
