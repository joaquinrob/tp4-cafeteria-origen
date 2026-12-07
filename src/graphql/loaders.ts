/**
 * DataLoaders de la API (F10: sin N+1).
 *
 * Se crea un juego nuevo de loaders POR PETICIÓN (en `crearContexto`), así la
 * caché de un loader nunca mezcla datos de dos usuarios distintos.
 *
 * Ejemplo de cómo agregar uno:
 *
 *   import DataLoader from 'dataloader';
 *   productoPorId: new DataLoader<number, Producto | null>(async (ids) => {
 *     const filas = await catalogo.porIds(ids);           // UNA consulta con = ANY($1)
 *     const porId = new Map(filas.map((p) => [p.id, p]));
 *     return ids.map((id) => porId.get(id) ?? null);       // mismo orden que ids
 *   }),
 */
// eslint-disable-next-line @typescript-eslint/no-empty-interface, @typescript-eslint/no-empty-object-type
export interface Loaders {}

export function crearLoaders(): Loaders {
  return {};
}
