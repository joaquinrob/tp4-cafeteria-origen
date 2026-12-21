import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';

/**
 * F3 · La regla de precios existe solo en calcularPrecio() (src/catalogo.ts).
 * Spec: openspec/changes/f2-f3-catalogo (CA-16).
 */

const RAIZ = path.join(__dirname, '..', '..', 'src');
const COMPONENTES_DEL_PRECIO = /precio_base|precio_por_gramo|precioBase|precioPorGramo/;

function archivos(carpeta: string, extension: string): string[] {
  const completa = path.join(RAIZ, carpeta);
  return fs
    .readdirSync(completa)
    .filter((f) => f.endsWith(extension))
    .map((f) => path.join(completa, f));
}

describe('F3 · un solo calculo de precio', () => {
  test.each([
    ['public/js', '.js'],
    ['graphql/resolvers', '.ts'],
  ])('CA-16: ningun archivo de src/%s nombra los componentes del precio', (carpeta, extension) => {
    const revisados = archivos(carpeta, extension);
    expect(revisados.length).toBeGreaterThan(0);
    for (const archivo of revisados) {
      const codigo = fs.readFileSync(archivo, 'utf8');
      expect(codigo, path.relative(RAIZ, archivo)).not.toMatch(COMPONENTES_DEL_PRECIO);
    }
  });
});
