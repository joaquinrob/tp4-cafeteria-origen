/**
 * Modelos internos que no tienen todavía una fila propia en src/tipos.ts.
 *
 * Hoy la base guarda la mesa como texto dentro de `pedidos.mesa` (no hay tabla
 * `mesas`). Quien implemente F4/F10 decide si se agrega la tabla; mientras
 * tanto, una mesa es su número.
 */
export interface MesaModelo {
  id: number;
  numero: number;
}
