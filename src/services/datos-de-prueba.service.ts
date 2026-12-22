import * as db from '../db';
import { inicializarBase, USUARIOS_INICIALES } from '../inicializar';
import { sesiones } from '../middleware/sesion';
import { reiniciarLimiteLogin } from './limite-login.service';
import * as pedidos from './pedidos.service';

/**
 * Datos de prueba para los E2E (solo NODE_ENV=test).
 *
 * No se usa TRUNCATE ni ALTER SEQUENCE porque origen_app no tiene esos
 * permisos (falla 24): los ids siguen creciendo entre un test y otro.
 */

export function esEntornoDeTest(): boolean {
  return process.env.NODE_ENV === 'test';
}

function exigirEntornoDeTest(): void {
  if (!esEntornoDeTest()) throw new Error('resetear y sembrar solo existen con NODE_ENV=test');
}

/** Borra pedidos y resenas, restaura los roles, cierra las sesiones y olvida los intentos de login. */
export async function resetear(): Promise<void> {
  exigirEntornoDeTest();
  await db.query('DELETE FROM pedido_items');
  await db.query('DELETE FROM pedidos');
  await db.query('DELETE FROM comentarios');
  for (const usuario of USUARIOS_INICIALES) {
    await db.query('UPDATE usuarios SET rol = $1 WHERE username = $2', [usuario.rol, usuario.username]);
  }
  sesiones.clear();
  reiniciarLimiteLogin();
}

async function idDeProducto(nombre: string): Promise<number> {
  const { rows } = await db.query<{ id: number }>('SELECT id FROM productos WHERE nombre = $1', [nombre]);
  if (!rows[0]) throw new Error('falta un producto del catalogo de ejemplo');
  return rows[0].id;
}

/** Carga catalogo y usuarios (si faltan), una resena y el pedido de ejemplo del TP3. */
export async function sembrar(): Promise<void> {
  exigirEntornoDeTest();
  await inicializarBase();

  await db.query('INSERT INTO comentarios (autor, texto, calificacion) VALUES ($1, $2, $3)', [
    'Ana',
    'El filtrado de Etiopia es una maravilla.',
    5,
  ]);

  // Mesa 4: dos expresos medianos de Colombia ($7.360) y un muffin ($2.500) = $17.220
  await pedidos.crear({
    mesa: '4',
    cliente: '',
    items: [
      { productoId: await idDeProducto('Espresso Mediano Colombia'), cantidad: 2 },
      { productoId: await idDeProducto('Muffin de chocolate'), cantidad: 1 },
    ],
  });
}
