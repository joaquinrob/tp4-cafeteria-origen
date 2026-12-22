import { test, beforeAll, describe } from 'vitest';
import assert from 'node:assert/strict';
import { agente, crearUsuarioDePrueba, login, prepararBase, productoPorNombre, type Agente } from '../apoyo/rest';
import { postGraphql } from '../apoyo/graphql';

const CREAR = `
  mutation CrearPedido($input: NuevoPedidoInput!) {
    crearPedido(input: $input) { id estado total mesa { numero } items { cantidad subtotal producto { nombre } } }
  }
`;

/** Hace un pedido como un cliente sin sesion y devuelve lo que responde la API. */
async function pedir(mesaId: number, items: { productoId: string; cantidad: number }[]) {
  const res = await postGraphql(agente(), CREAR, { input: { mesaId, items } });
  assert.equal(res.status, 200);
  assert.equal(res.body.errors, undefined);
  return res.body.data.crearPedido;
}

describe('Pedidos', () => {
  let barista: Agente;

  beforeAll(async () => {
    await prepararBase();
    await crearUsuarioDePrueba('barista_pedidos', 'Clave_De_Prueba_1!', 'barista');
    barista = agente();
    await login(barista, 'barista_pedidos', 'Clave_De_Prueba_1!');
  });

  test('crearPedido calcula el total del pedido', async () => {
    const espresso = await productoPorNombre('Espresso Pocillo Colombia'); // $5740
    const muffin = await productoPorNombre('Muffin de chocolate'); // $2500

    const pedido = await pedir(3, [
      { productoId: espresso.id, cantidad: 2 },
      { productoId: muffin.id, cantidad: 1 },
    ]);

    assert.equal(pedido.mesa.numero, 3);
    assert.equal(pedido.estado, 'PENDIENTE');
    // 5740 x 2 + 2500 x 1 = 13980
    assert.equal(pedido.total, 13980);
    assert.equal(pedido.items.length, 2);
  });

  test('el total es la suma de calcularPrecio() por cantidad', async () => {
    const filtrado = await productoPorNombre('Filtrado Taza grande Brasil'); // $6700
    const pedido = await pedir(1, [{ productoId: filtrado.id, cantidad: 3 }]);
    assert.equal(pedido.total, 6700 * 3);
  });

  test('pedidos lista los pedidos de todas las mesas', async () => {
    const res = await postGraphql(barista, 'query Pedidos { pedidos { id mesa { numero } } }');
    assert.equal(res.body.errors, undefined);
    const mesas = res.body.data.pedidos.map((p: { mesa: { numero: number } }) => p.mesa.numero);
    assert.ok(mesas.includes(3) && mesas.includes(1));
  });

  test('pedido(id) devuelve el pedido con sus items', async () => {
    const etiopia = await productoPorNombre('Espresso Taza grande Etiopía'); // $11140
    const { id } = await pedir(7, [{ productoId: etiopia.id, cantidad: 1 }]);

    const res = await postGraphql(
      agente(),
      'query MiPedido($id: ID!) { pedido(id: $id) { total mesa { numero } items { producto { nombre } } } }',
      { id }
    );
    assert.equal(res.body.errors, undefined);
    assert.deepEqual(res.body.data.pedido, {
      total: 11140,
      mesa: { numero: 7 },
      items: [{ producto: { nombre: 'Espresso Taza grande Etiopía' } }],
    });
  });

  test('el estado de un pedido se puede actualizar', async () => {
    const colombia = await productoPorNombre('Espresso Pocillo Colombia');
    const { id } = await pedir(2, [{ productoId: colombia.id, cantidad: 1 }]);

    const res = await postGraphql(
      barista,
      'mutation Avanzar($id: ID!) { cambiarEstadoPedido(id: $id, estado: EN_PREPARACION) { estado } }',
      { id }
    );
    assert.equal(res.body.errors, undefined);
    assert.equal(res.body.data.cambiarEstadoPedido.estado, 'EN_PREPARACION');
  });
});
