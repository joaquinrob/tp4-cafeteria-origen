import { expect, type APIRequestContext, type Page, type Request } from '@playwright/test';

/** Usuarios de la carga inicial (src/inicializar.ts). */
export const USUARIOS = {
  cliente: { usuario: 'cliente', contrasena: 'Cliente_Web_24!' },
  barista: { usuario: 'barista', contrasena: 'Barista_Cafe_24!' },
};

/** Deja la base siempre igual antes de cada test: resetear + sembrar. */
export async function prepararDatos(request: APIRequestContext): Promise<void> {
  for (const operacion of ['mutation Resetear { resetear }', 'mutation Sembrar { sembrar }']) {
    const res = await request.post('/graphql', {
      headers: { 'Content-Type': 'application/json' },
      data: { query: operacion },
    });
    expect(res.ok()).toBe(true);
    const cuerpo = (await res.json()) as { errors?: unknown[] };
    expect(cuerpo.errors).toBeUndefined();
  }
}

/** Nombre de la operacion GraphQL de una peticion, o null. */
export function operacionDe(peticion: Request): string | null {
  if (!peticion.url().endsWith('/graphql') || peticion.method() !== 'POST') return null;
  try {
    const cuerpo = peticion.postDataJSON() as { operationName?: string } | null;
    return cuerpo?.operationName ?? null;
  } catch {
    return null;
  }
}

/** Falla el test si la pagina abre un alert (por ejemplo, por un XSS). */
export function prohibirDialogos(page: Page): void {
  page.on('dialog', async (dialogo) => {
    await dialogo.dismiss();
    throw new Error('la pagina abrio un dialogo inesperado: ' + dialogo.message());
  });
}

/** Agrega un producto del menu al carrito tantas veces como se pida. */
export async function agregarAlCarrito(page: Page, nombre: string, veces = 1): Promise<void> {
  const tarjeta = page.locator('.product-card', { has: page.getByRole('heading', { name: nombre, exact: true }) });
  for (let i = 0; i < veces; i++) {
    await tarjeta.getByRole('button', { name: 'Agregar' }).click();
  }
}
