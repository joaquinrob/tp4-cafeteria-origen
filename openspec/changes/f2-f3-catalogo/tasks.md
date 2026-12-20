# Tareas · F2 y F3 Catálogo

- [ ] 1. Validación del filtro y del id con Zod (CA-10, CA-13)
  - Test: `tests/unit/catalogo-validacion.test.ts`
- [ ] 2. Campos de `Producto` y `Variedad` (CA-17, CA-18)
  - Test: `tests/resolvers/catalogo.test.ts`
- [ ] 3. `Query.productos` pública, con filtros por tipo, origen y texto (CA-1 a CA-5)
  - Test: `tests/resolvers/catalogo.test.ts`
- [ ] 4. `precioMax` en `catalogo.listar`, sobre `calcularPrecio()` (CA-6, CA-7)
  - Test: `tests/resolvers/catalogo.test.ts`
- [ ] 5. `catalogo.obtenerActivo` y `Query.producto` (CA-11, CA-12)
  - Test: `tests/resolvers/catalogo.test.ts`
- [ ] 6. Errores de entrada desde la API (CA-10, CA-13)
  - Test: `tests/resolvers/catalogo.test.ts`
- [ ] 7. `Producto.precio` sale de `calcularPrecio()` (CA-14, CA-15)
  - Test: `tests/resolvers/catalogo.test.ts`
- [ ] 8. Nadie más repite la regla de precios (CA-16)
  - Test: `tests/unit/precio-unico.test.ts`
- [ ] 9. Los filtros no permiten inyectar SQL ni comodines (CA-8, CA-9)
  - Test: `tests/seguridad/catalogo.test.ts`
