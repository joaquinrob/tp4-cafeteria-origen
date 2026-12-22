import { test, beforeAll, describe } from 'vitest';
import assert from 'node:assert/strict';
import { agente, prepararBase, productoPorNombre } from '../apoyo/rest';
import { postGraphql } from '../apoyo/graphql';

interface ProductoDelMenu {
  id: string;
  tipo: string;
  nombre: string;
  precio: number;
  variedad: { nombre: string } | null;
}

const MENU = `
  query Menu($filtro: FiltroProductos) {
    productos(filtro: $filtro) { id tipo nombre precio variedad { nombre } }
  }
`;

async function menu(filtro?: Record<string, unknown>): Promise<ProductoDelMenu[]> {
  const res = await postGraphql(agente(), MENU, { filtro });
  assert.equal(res.status, 200);
  assert.equal(res.body.errors, undefined);
  return res.body.data.productos;
}

describe('Catálogo de productos', () => {
  beforeAll(async () => {
    await prepararBase();
  });

  test('productos devuelve el catálogo completo', async () => {
    assert.equal((await menu()).length, 20, 'el catálogo tiene 20 productos');
  });

  test('el catálogo incluye café de los tres orígenes y pastelería', async () => {
    const nombres = (await menu()).map((p) => p.nombre);

    assert.ok(nombres.includes('Espresso Pocillo Colombia'));
    assert.ok(nombres.includes('Espresso Pocillo Brasil'));
    assert.ok(nombres.includes('Filtrado Taza grande Etiopía'));
    assert.ok(nombres.includes('Muffin de chocolate'));
    assert.ok(nombres.includes('Porción de torta selva negra'));
  });

  test('el filtro tipo EXPRESO devuelve los 9 espressos', async () => {
    const productos = await menu({ tipo: 'EXPRESO' });
    assert.equal(productos.length, 9);
    assert.ok(productos.every((p) => p.tipo === 'EXPRESO'));
  });

  test('el filtro tipo PASTELERIA devuelve 2 productos', async () => {
    assert.equal((await menu({ tipo: 'PASTELERIA' })).length, 2);
  });

  test('el filtro origen Colombia filtra por origen', async () => {
    const productos = await menu({ origen: 'Colombia' });
    assert.equal(productos.length, 6, '3 tamaños de espresso + 3 de filtrado');
    assert.ok(productos.every((p) => p.variedad?.nombre === 'Colombia'));
  });

  test('el precio final se calcula como costo del café + precio base', async () => {
    // 18 g x $140 + $2500 de precio base
    assert.equal((await productoPorNombre('Espresso Pocillo Brasil')).precio, 5020);
  });

  test('los precios del parcial se respetan en todo el catálogo', async () => {
    const porNombre: Record<string, number> = {};
    for (const p of await menu()) porNombre[p.nombre] = p.precio;

    assert.equal(porNombre['Espresso Pocillo Brasil'], 5020);
    assert.equal(porNombre['Espresso Taza grande Etiopía'], 11140);
    assert.equal(porNombre['Filtrado Pocillo Brasil'], 4040);
    assert.equal(porNombre['Filtrado Taza grande Etiopía'], 9200);
    assert.equal(porNombre['Muffin de chocolate'], 2500);
    assert.equal(porNombre['Porción de torta selva negra'], 4200);
  });

  test('producto(id) devuelve un producto', async () => {
    const { id } = await productoPorNombre('Espresso Pocillo Brasil');
    const res = await postGraphql(agente(), 'query P($id: ID!) { producto(id: $id) { id tipo } }', { id });
    assert.deepEqual(res.body, { data: { producto: { id, tipo: 'EXPRESO' } } });
  });

  test('producto(id) inexistente devuelve null', async () => {
    const res = await postGraphql(agente(), 'query P { producto(id: "99999") { id } }');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { data: { producto: null } });
  });
});
