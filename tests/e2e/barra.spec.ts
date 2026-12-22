import { expect, test, type Page } from '@playwright/test';

import { agregarAlCarrito, operacionDe, prepararDatos, prohibirDialogos, USUARIOS } from './apoyo';

async function entrarComoBarista(page: Page): Promise<void> {
  await page.locator('#login-usuario').fill(USUARIOS.barista.usuario);
  await page.locator('#login-contrasena').fill(USUARIOS.barista.contrasena);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('#vista-cola')).toBeVisible();
}

test.beforeEach(async ({ request, page }) => {
  await prepararDatos(request);
  prohibirDialogos(page);
});

test('CA-14: sin sesion se ve el login y ningun pedido', async ({ page }) => {
  await page.goto('/barra.html');

  await expect(page.locator('#vista-login')).toBeVisible();
  await expect(page.locator('#vista-cola')).toBeHidden();
  await expect(page.locator('.barra-pedido')).toHaveCount(0);
});

test('CA-11: una sola peticion trae la cola con items y mesa', async ({ page }) => {
  const colas: string[] = [];
  page.on('request', (peticion) => {
    if (operacionDe(peticion) === 'ColaDeLaBarra') colas.push(peticion.url());
  });

  await page.goto('/barra.html');
  await entrarComoBarista(page);

  // El pedido sembrado: mesa 4, 2 expresos medianos de Colombia y un muffin
  const pedido = page.locator('#lista-pendientes .barra-pedido').first();
  await expect(pedido).toContainText('Mesa 4');
  await expect(pedido).toContainText('2 x Espresso Mediano Colombia');
  await expect(pedido).toContainText('1 x Muffin de chocolate');
  expect(colas).toHaveLength(1);
});

test('CA-12: un cliente arma un pedido y la barista lo pasa a LISTO', async ({ page, browser }) => {
  // 1. El cliente arma y envia el pedido desde el sitio
  await page.goto('/');
  await agregarAlCarrito(page, 'Filtrado Taza grande Etiopía');
  await page.getByLabel('Mesa').fill('7');
  await page.getByRole('button', { name: 'Enviar pedido a la barra' }).click();
  const aviso = page.locator('#pedido-feedback');
  await expect(aviso).toContainText(/Pedido #\d+ recibido/);
  const id = /Pedido #(\d+)/.exec((await aviso.textContent()) ?? '')?.[1];
  expect(id).toBeDefined();

  // 2. La barista lo ve en la cola, en otra sesion del navegador
  const contexto = await browser.newContext();
  const barra = await contexto.newPage();
  prohibirDialogos(barra);
  await barra.goto('/barra.html');
  await entrarComoBarista(barra);

  const enPendientes = barra.locator(`#lista-pendientes [data-pedido="${id}"]`);
  await expect(enPendientes).toContainText('Mesa 7');

  // 3. Lo empieza a preparar
  await enPendientes.getByRole('button', { name: 'Empezar' }).click();
  const enPreparacion = barra.locator(`#lista-preparacion [data-pedido="${id}"]`);
  await expect(enPreparacion).toBeVisible();
  await expect(enPendientes).toHaveCount(0);

  // 4. Lo marca como listo y sale de la cola
  await enPreparacion.getByRole('button', { name: 'Listo' }).click();
  await expect(barra.locator(`[data-pedido="${id}"]`)).toHaveCount(0);
  await expect(barra.locator('#cola-feedback')).toContainText(`Pedido #${id} actualizado.`);

  await contexto.close();
});

test('CA-13: la cola se vuelve a pedir cada 10 segundos', async ({ page }) => {
  await page.clock.install();
  let colas = 0;
  page.on('request', (peticion) => {
    if (operacionDe(peticion) === 'ColaDeLaBarra') colas++;
  });

  const respuestaDeLaCola = () => page.waitForResponse((r) => operacionDe(r.request()) === 'ColaDeLaBarra');

  await page.goto('/barra.html');
  const primera = respuestaDeLaCola();
  await entrarComoBarista(page);
  await primera;
  expect(colas).toBe(1);

  // Se espera cada respuesta antes de adelantar el reloj otra vez
  for (const esperadas of [2, 3]) {
    const siguiente = respuestaDeLaCola();
    await page.clock.fastForward(10_000);
    await siguiente;
    expect(colas).toBe(esperadas);
  }
});
