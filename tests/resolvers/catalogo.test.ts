import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import * as db from '../../src/db';
import { calcularPrecio } from '../../src/catalogo';
import { inicializarBase } from '../../src/inicializar';
import type { Contexto } from '../../src/graphql/contexto';
import type { Producto, Rol } from '../../src/tipos';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/** F2 y F3 · Catalogo y precio. Spec: openspec/changes/f2-f3-catalogo. */

const PRODUCTOS = /* GraphQL */ `
  query Productos($filtro: FiltroProductos) {
    productos(filtro: $filtro) {
      id
      tipo
      nombre
      tamanio
      gramosCafe
      variedad { nombre descripcion }
      precio
    }
  }
`;

const PRODUCTO = /* GraphQL */ `
  query Producto($id: ID!) {
    producto(id: $id) {
      id
      tipo
      nombre
      tamanio
      gramosCafe
      variedad { nombre descripcion }
      precio
    }
  }
`;

interface ProductoRespuesta {
  id: string;
  tipo: string;
  nombre: string;
  tamanio: string | null;
  gramosCafe: number | null;
  variedad: { nombre: string; descripcion: string } | null;
  precio: number;
}

type Filtro = Record<string, unknown>;

/** Los cuatro contextos con los que se prueba la autorizacion. */
const CONTEXTOS: (Rol | null)[] = [null, 'cliente', 'barista', 'admin'];

const NOMBRE_DESACTIVADO = 'Cafe de prueba desactivado';

let servidor: ApolloServer<Contexto>;
let idDesactivado: number;

function listar(filtro?: Filtro, rol: Rol | null = null) {
  return ejecutar<{ productos: ProductoRespuesta[] }>(servidor, PRODUCTOS, filtro ? { filtro } : {}, contextoDePrueba(rol));
}

function obtener(id: string, rol: Rol | null = null) {
  return ejecutar<{ producto: ProductoRespuesta | null }>(servidor, PRODUCTO, { id }, contextoDePrueba(rol));
}

function nombres(productos: ProductoRespuesta[] | undefined): string[] {
  return (productos ?? []).map((p) => p.nombre);
}

beforeAll(async () => {
  await inicializarBase();
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO productos (nombre, tipo, variedad, tamano, gramos, precio_base, precio_por_gramo, descripcion, activo)
     VALUES ($1, 'espresso', 'Colombia', 'Pocillo', 18, 1, 1, 'No se vende mas', false)
     RETURNING id`,
    [NOMBRE_DESACTIVADO]
  );
  idDesactivado = rows[0].id;
  servidor = crearServidorDePrueba();
  await servidor.start();
});

describe('F2 · Query.productos', () => {
  test.each(CONTEXTOS)('CA-1: el catalogo es publico y lista los 20 productos activos (contexto %s)', async (rol) => {
    const res = await listar(undefined, rol);

    expect(res.errors).toBeUndefined();
    expect(res.data?.productos).toHaveLength(20);
    expect(nombres(res.data?.productos)).not.toContain(NOMBRE_DESACTIVADO);
  });

  test('CA-2: el filtro por tipo PASTELERIA devuelve el muffin y la torta', async () => {
    const res = await listar({ tipo: 'PASTELERIA' });

    expect(res.errors).toBeUndefined();
    expect(nombres(res.data?.productos).sort()).toEqual(['Muffin de chocolate', 'Porción de torta selva negra']);
    expect(res.data?.productos.every((p) => p.tipo === 'PASTELERIA')).toBe(true);
  });

  test('CA-3: el filtro por origen Colombia devuelve 6 productos de Colombia', async () => {
    const res = await listar({ origen: 'Colombia' });

    expect(res.errors).toBeUndefined();
    expect(res.data?.productos).toHaveLength(6);
    expect(res.data?.productos.every((p) => p.variedad?.nombre === 'Colombia')).toBe(true);
  });

  test('CA-4: un origen que no esta en la carta devuelve una lista vacia sin errores', async () => {
    const res = await listar({ origen: 'Kenia' });

    expect(res.errors).toBeUndefined();
    expect(res.data?.productos).toEqual([]);
  });

  test('CA-5: el texto busca en el nombre sin distinguir mayusculas', async () => {
    const res = await listar({ texto: 'MUFFIN' });

    expect(res.errors).toBeUndefined();
    expect(nombres(res.data?.productos)).toEqual(['Muffin de chocolate']);
  });

  test('CA-5: el texto busca tambien en la descripcion', async () => {
    const res = await listar({ texto: 'cereza' });

    expect(res.errors).toBeUndefined();
    expect(nombres(res.data?.productos)).toEqual(['Porción de torta selva negra']);
  });

  test('CA-6: precioMax 4200 devuelve 3 productos e incluye el maximo', async () => {
    const res = await listar({ precioMax: 4200 });

    expect(res.errors).toBeUndefined();
    const precios = Object.fromEntries((res.data?.productos ?? []).map((p) => [p.nombre, p.precio]));
    expect(precios).toEqual({
      'Filtrado Pocillo Brasil': 4040,
      'Muffin de chocolate': 2500,
      'Porción de torta selva negra': 4200,
    });
  });

  test('CA-7: tipo, origen y precioMax se combinan', async () => {
    const res = await listar({ tipo: 'EXPRESO', origen: 'Colombia', precioMax: 7360 });

    expect(res.errors).toBeUndefined();
    const precios = Object.fromEntries((res.data?.productos ?? []).map((p) => [p.nombre, p.precio]));
    expect(precios).toEqual({ 'Espresso Pocillo Colombia': 5740, 'Espresso Mediano Colombia': 7360 });
  });

  test.each([{ precioMax: 0 }, { precioMax: -1 }, { texto: 'a'.repeat(51) }, { origen: 'o'.repeat(51) }])(
    'CA-10: el filtro %j devuelve BAD_USER_INPUT',
    async (filtro) => {
      const res = await listar(filtro);
      expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
    }
  );

  test('CA-10: el mensaje de error no repite la entrada', async () => {
    const res = await listar({ texto: '<script>' + 'x'.repeat(43) });
    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
    expect(res.errors?.[0]?.message).not.toContain('<script>');
  });

  test('CA-10: un texto de 50 caracteres no da error', async () => {
    const res = await listar({ texto: 'a'.repeat(50) });
    expect(res.errors).toBeUndefined();
    expect(res.data?.productos).toEqual([]);
  });
});

describe('F2 · Query.producto', () => {
  test.each(CONTEXTOS)('CA-11: producto(id: "5") es publico y vale 7360 (contexto %s)', async (rol) => {
    const res = await obtener('5', rol);

    expect(res.errors).toBeUndefined();
    expect(res.data?.producto).toMatchObject({ id: '5', nombre: 'Espresso Mediano Colombia', precio: 7360 });
  });

  test('CA-12: un producto inexistente devuelve null sin errores', async () => {
    const res = await obtener('99999');

    expect(res.errors).toBeUndefined();
    expect(res.data?.producto).toBeNull();
  });

  test('CA-12: un producto desactivado devuelve null sin errores', async () => {
    const res = await obtener(String(idDesactivado));

    expect(res.errors).toBeUndefined();
    expect(res.data?.producto).toBeNull();
  });

  test('CA-13: un id mal formado devuelve BAD_USER_INPUT sin repetir el id', async () => {
    const res = await obtener('abc');

    expect(codigoDeError(res)).toBe('BAD_USER_INPUT');
    expect(res.errors?.[0]?.message).not.toContain('abc');
  });
});

describe('F3 · Precio del dominio', () => {
  test('CA-14: el precio de cada producto es el de calcularPrecio()', async () => {
    const res = await listar();
    const { rows } = await db.query<Producto>('SELECT * FROM productos WHERE activo = true');
    const esperado = Object.fromEntries(rows.map((fila) => [String(fila.id), calcularPrecio(fila)]));

    expect(res.errors).toBeUndefined();
    const recibido = Object.fromEntries((res.data?.productos ?? []).map((p) => [p.id, p.precio]));
    expect(recibido).toEqual(esperado);
  });

  test('CA-15: si cambia el precio base, cambian el precio y el filtro por precioMax', async () => {
    const { rows } = await db.query<{ precio_base: string }>('SELECT precio_base FROM productos WHERE id = 5');
    const original = rows[0].precio_base;
    await db.query('UPDATE productos SET precio_base = 3000 WHERE id = 5');
    try {
      const uno = await obtener('5');
      expect(uno.errors).toBeUndefined();
      expect(uno.data?.producto?.precio).toBe(7860);

      const filtrados = await listar({ precioMax: 7360 });
      expect(filtrados.errors).toBeUndefined();
      expect(nombres(filtrados.data?.productos)).not.toContain('Espresso Mediano Colombia');
    } finally {
      await db.query('UPDATE productos SET precio_base = $1 WHERE id = 5', [original]);
    }
  });
});

describe('F2 · Campos de Producto y Variedad', () => {
  test('CA-17: un cafe trae todos sus campos', async () => {
    const res = await obtener('5');

    expect(res.errors).toBeUndefined();
    expect(res.data?.producto).toEqual({
      id: '5',
      tipo: 'EXPRESO',
      nombre: 'Espresso Mediano Colombia',
      tamanio: 'Mediano',
      gramosCafe: 27,
      variedad: { nombre: 'Colombia', descripcion: 'Acidez media, cuerpo equilibrado, notas cítricas y florales.' },
      precio: 7360,
    });
  });

  test('CA-18: la pasteleria no tiene tamanio, gramos ni variedad', async () => {
    const res = await obtener('19');

    expect(res.errors).toBeUndefined();
    expect(res.data?.producto).toEqual({
      id: '19',
      tipo: 'PASTELERIA',
      nombre: 'Muffin de chocolate',
      tamanio: null,
      gramosCafe: null,
      variedad: null,
      precio: 2500,
    });
  });
});
