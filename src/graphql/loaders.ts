import DataLoader from 'dataloader';

import * as catalogo from '../services/catalogo.service';
import * as pedidos from '../services/pedidos.service';
import type { PedidoItem, Producto } from '../tipos';

/**
 * DataLoaders de la API (F10: sin N+1).
 *
 * Se crea un juego nuevo de loaders POR PETICIÓN (en `crearContexto`), así la
 * caché de un loader nunca mezcla datos de dos usuarios distintos.
 *
 * Cada loader hace UNA consulta con `= ANY($1)` y devuelve los resultados en
 * el mismo orden que los ids que recibió.
 */
export interface Loaders {
  /** Items de cada pedido (F5), `[]` si no tiene. */
  itemsPorPedido: DataLoader<number, PedidoItem[]>;
  /** Producto por id, activo o no (F5), `null` si no existe. */
  productoPorId: DataLoader<number, Producto | null>;
}

export function crearLoaders(): Loaders {
  return {
    itemsPorPedido: new DataLoader<number, PedidoItem[]>(async (ids) => {
      const items = await pedidos.itemsDePedidos(ids);
      const porPedido = new Map<number, PedidoItem[]>();
      for (const item of items) {
        const lista = porPedido.get(item.pedido_id) ?? [];
        lista.push(item);
        porPedido.set(item.pedido_id, lista);
      }
      return ids.map((id) => porPedido.get(id) ?? []);
    }),

    productoPorId: new DataLoader<number, Producto | null>(async (ids) => {
      const productos = await catalogo.porIds(ids);
      const porId = new Map(productos.map((p) => [p.id, p]));
      return ids.map((id) => porId.get(id) ?? null);
    }),
  };
}
