import { expect, test } from '@playwright/test';

import { agregarAlCarrito, operacionDe, prepararDatos, prohibirDialogos, USUARIOS } from './apoyo';

test.beforeEach(async ({ request, page }) => {
  await prepararDatos(request);
  prohibirDialogos(page);
  await page.goto('/');
  await expect(page.locator('.product-card').first()).toBeVisible();
});

test('CA-9: un cliente arma y envia un pedido', async ({ page }) => {
  await agregarAlCarrito(page, 'Espresso Mediano Colombia', 2);
  await agregarAlCarrito(page, 'Muffin de chocolate');
  await page.getByLabel('Mesa').fill('4');

  await page.getByRole('button', { name: 'Enviar pedido a la barra' }).click();

  const aviso = page.locator('#pedido-feedback');
  await expect(aviso).toContainText(/Pedido #\d+ recibido/);
  // 2 x $7.360 + $2.500, calculado por el servidor
  await expect(aviso).toContainText('17.220');
  await expect(aviso).toContainText('mesa 4');
  await expect(page.locator('#carrito')).toContainText('El carrito esta vacio.');
});

test('CA-7: el menu se carga con una sola operacion que no pide gramosCafe', async ({ page }) => {
  const operaciones: string[] = [];
  const cuerpos: string[] = [];
  page.on('request', (peticion) => {
    const nombre = operacionDe(peticion);
    if (nombre === 'Menu') {
      operaciones.push(nombre);
      cuerpos.push(peticion.postData() ?? '');
    }
  });

  await page.reload();
  await expect(page.locator('.product-card').first()).toBeVisible();

  expect(operaciones).toHaveLength(1);
  expect(cuerpos[0]).not.toContain('gramosCafe');
});

test('CA-8: si la API rechaza el pedido, el carrito se conserva y el error se muestra como texto', async ({ page }) => {
  await page.route('**/graphql', async (ruta) => {
    if (operacionDe(ruta.request()) !== 'CrearPedido') return ruta.continue();
    await ruta.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: null,
        errors: [{ message: '<b>La mesa no existe</b>', extensions: { code: 'BAD_USER_INPUT' } }],
      }),
    });
  });

  await agregarAlCarrito(page, 'Muffin de chocolate', 3);
  await page.getByLabel('Mesa').fill('4');
  await page.getByRole('button', { name: 'Enviar pedido a la barra' }).click();

  const aviso = page.locator('#pedido-feedback');
  await expect(aviso).toContainText('<b>La mesa no existe</b>');
  await expect(aviso.locator('b')).toHaveCount(0);
  await expect(page.locator('.cart-item')).toHaveCount(1);
  await expect(page.locator('.cart-item-qty')).toHaveText('3');
});

test('CA-10: una resena con HTML se publica y se muestra como texto', async ({ page }) => {
  const ataque = '<img src=x onerror=alert(1)>';

  await page.locator('#login-usuario').fill(USUARIOS.cliente.usuario);
  await page.locator('#login-contrasena').fill(USUARIOS.cliente.contrasena);
  await page.getByRole('button', { name: 'Iniciar sesion' }).click();
  await expect(page.locator('#resena-usuario')).toContainText(USUARIOS.cliente.usuario);

  await page.locator('#resena-texto').fill(ataque);
  await page.locator('#resena-calificacion').selectOption('2');
  await page.getByRole('button', { name: 'Publicar reseña' }).click();

  await expect(page.locator('#resena-feedback')).toContainText('Gracias por tu resena!');
  await expect(page.locator('.review-text', { hasText: ataque })).toBeVisible();
  await expect(page.locator('#lista-resenas img')).toHaveCount(0);
});

test('sin sesion, el formulario de resenas pide iniciar sesion', async ({ page }) => {
  await expect(page.locator('#resena-login')).toBeVisible();
  await expect(page.locator('#form-resena')).toBeHidden();
});
