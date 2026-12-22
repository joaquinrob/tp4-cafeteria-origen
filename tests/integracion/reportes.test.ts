import { test, beforeAll, describe } from 'vitest';
import assert from 'node:assert/strict';
import { agente, crearUsuarioDePrueba, login, prepararBase, productoPorNombre, type Agente } from '../apoyo/rest';
import { postGraphql } from '../apoyo/graphql';

/**
 * El unico reporte del esquema es reportePorOrigen (F7). Los REST de
 * facturacion total, cantidad vendida y mas vendido no se migran: no tienen
 * operacion en GraphQL y ninguna pantalla los usa.
 */

interface Fila {
  origen: string;
  unidades: number;
  facturado: number;
}

describe('Reportes', () => {
  let admin: Agente;

  async function reporte(): Promise<Fila[]> {
    const res = await postGraphql(admin, 'query R { reportePorOrigen { origen unidades facturado } }');
    assert.equal(res.status, 200);
    assert.equal(res.body.errors, undefined);
    return res.body.data.reportePorOrigen;
  }

  beforeAll(async () => {
    await prepararBase();
    await crearUsuarioDePrueba('admin_reportes', 'Clave_De_Prueba_1!', 'admin');
    admin = agente();
    await login(admin, 'admin_reportes', 'Clave_De_Prueba_1!');
  });

  test('la facturación de un origen crece al crear un pedido', async () => {
    const deBrasil = (filas: Fila[]) => filas.find((f) => f.origen === 'Brasil') ?? { unidades: 0, facturado: 0 };
    const brasil = await productoPorNombre('Espresso Pocillo Brasil'); // $5020
    const antes = deBrasil(await reporte());

    const pedido = await postGraphql(
      agente(),
      'mutation C($input: NuevoPedidoInput!) { crearPedido(input: $input) { total } }',
      { input: { mesaId: 9, items: [{ productoId: brasil.id, cantidad: 2 }] } }
    );
    assert.equal(pedido.body.data.crearPedido.total, 5020 * 2);

    const despues = deBrasil(await reporte());
    assert.equal(despues.unidades, antes.unidades + 2);
    assert.equal(despues.facturado, antes.facturado + 5020 * 2);
  });

  test('el reporte agrupa por origen: una fila por cada uno', async () => {
    const origenes = (await reporte()).map((f) => f.origen);
    assert.equal(new Set(origenes).size, origenes.length);
  });
});

describe('Sitio web', () => {
  test('la página principal se sirve', async () => {
    const res = await agente().get('/');
    assert.equal(res.status, 200);
    assert.ok(res.text.includes('Origen'));
  });

  test('el panel de administración se sirve', async () => {
    const res = await agente().get('/admin.html');
    assert.equal(res.status, 200);
  });

  test('GET /api/salud responde ok', async () => {
    const res = await agente().get('/api/salud');
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
  });
});
