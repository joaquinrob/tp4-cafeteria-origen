/**
 * Mesas de la cafetería (F4). Spec: openspec/changes/f4-f5-pedidos.
 *
 * No hay tabla de mesas: una mesa es su número, y `pedidos.mesa` guarda ese
 * número como texto. Si algún día una mesa tiene más datos, solo cambia esto.
 */
export const CANTIDAD_DE_MESAS = 20;

export function existeMesa(numero: number): boolean {
  return Number.isInteger(numero) && numero >= 1 && numero <= CANTIDAD_DE_MESAS;
}
