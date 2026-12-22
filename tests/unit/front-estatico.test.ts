import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';

/**
 * Revision estatica del front: reglas que se pueden comprobar leyendo los
 * archivos, sin navegador.
 */

const PUBLICO = path.join(__dirname, '..', '..', 'src', 'public');
const JS = path.join(PUBLICO, 'js');

function leer(...partes: string[]): string {
  return fs.readFileSync(path.join(PUBLICO, ...partes), 'utf8');
}

function scripts(): string[] {
  return fs.readdirSync(JS).filter((f) => f.endsWith('.js'));
}

/** Devuelve las operaciones GraphQL (query/mutation) que aparecen en un archivo. */
function operaciones(codigo: string): string[] {
  const encontradas: string[] = [];
  const patron = /(['"`])\s*(query|mutation)\s+[A-Za-z_]\w*[\s\S]*?\1/g;
  let m: RegExpExecArray | null;
  while ((m = patron.exec(codigo)) !== null) encontradas.push(m[0]);
  return encontradas;
}

describe('Frontend · reglas del cliente', () => {
  test('CA-6: solo graphql.js hace fetch o usa XMLHttpRequest', () => {
    for (const archivo of scripts()) {
      if (archivo === 'graphql.js') continue;
      const codigo = fs.readFileSync(path.join(JS, archivo), 'utf8');
      expect(codigo, archivo).not.toMatch(/\bfetch\s*\(/);
      expect(codigo, archivo).not.toMatch(/XMLHttpRequest/);
    }
  });

  test('CA-6: ninguna operacion se arma interpolando valores', () => {
    for (const archivo of scripts()) {
      const codigo = fs.readFileSync(path.join(JS, archivo), 'utf8');
      for (const op of operaciones(codigo)) {
        expect(op, archivo).not.toContain('${');
      }
    }
  });

  test('CA-6: ningun script pinta datos con innerHTML', () => {
    for (const archivo of scripts()) {
      const codigo = fs.readFileSync(path.join(JS, archivo), 'utf8');
      expect(codigo, archivo).not.toMatch(/\.innerHTML\s*=|insertAdjacentHTML|document\.write/);
    }
  });

  test.each(['index.html', 'admin.html', 'barra.html'])('cada pagina carga graphql.js antes de su script (%s)', (pagina) => {
    const html = leer(pagina);
    const cliente = html.indexOf('/js/graphql.js');
    expect(cliente).toBeGreaterThan(-1);
    const propio = html.lastIndexOf('<script src="/js/');
    expect(cliente).toBeLessThan(propio);
  });

  test('las pantallas ya no llaman a la API REST salvo la subida de imagenes', () => {
    for (const archivo of scripts()) {
      const codigo = fs.readFileSync(path.join(JS, archivo), 'utf8');
      const rutas = codigo.match(/['"]\/api\/[^'"]*['"]/g) ?? [];
      const permitidas = rutas.filter((r) => !/\/api\/(admin\/imagenes|csrf-token)/.test(r));
      expect(permitidas, archivo).toEqual([]);
    }
  });
});

describe('Frontend · operaciones de cada pantalla', () => {
  test('CA-7: el menu pide solo los campos que muestra (sin gramosCafe)', () => {
    const menu = operaciones(fs.readFileSync(path.join(JS, 'app.js'), 'utf8')).find((op) => /query\s+Menu\b/.test(op));
    expect(menu).toBeDefined();
    for (const campo of ['id', 'nombre', 'tipo', 'variedad', 'tamanio', 'precio']) {
      expect(menu).toMatch(new RegExp(`\\b${campo}\\b`));
    }
    expect(menu).not.toMatch(/gramosCafe/);
  });

  test('CA-11: la barra pide PENDIENTE y EN_PREPARACION con items y mesa en una sola operacion', () => {
    const cola = operaciones(fs.readFileSync(path.join(JS, 'barra.js'), 'utf8')).find((op) => /query\s+ColaDeLaBarra\b/.test(op));
    expect(cola).toBeDefined();
    expect(cola).toMatch(/pedidos\s*\(\s*estado:\s*PENDIENTE\s*\)/);
    expect(cola).toMatch(/pedidos\s*\(\s*estado:\s*EN_PREPARACION\s*\)/);
    expect(cola).toMatch(/\bitems\b/);
    expect(cola).toMatch(/\bmesa\b/);
  });

  test('CA-13: la barra se refresca cada 10 segundos', () => {
    expect(fs.readFileSync(path.join(JS, 'barra.js'), 'utf8')).toMatch(/REFRESCO_MS\s*=\s*10000/);
  });

  test('la lista de pedidos del panel no pide los items', () => {
    const lista = operaciones(fs.readFileSync(path.join(JS, 'admin.js'), 'utf8')).find((op) => /query\s+PedidosDelPanel\b/.test(op));
    expect(lista).toBeDefined();
    expect(lista).not.toMatch(/\bitems\b/);
  });
});
