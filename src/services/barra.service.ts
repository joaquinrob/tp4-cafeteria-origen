import * as db from '../db';
import type { Pedido } from '../tipos';

/**
 * Servicio de la cola de la barra (F6).
 *
 * Aca vive la regla de transiciones de estado del pedido. Los resolvers solo
 * controlan el rol y validan la entrada; la decision de si un cambio de
 * estado es valido se toma aca.
 *
 * Los estados son los valores internos de la base (ver resolvers/enums.ts):
 *   abierto = PENDIENTE, preparando = EN_PREPARACION, listo = LISTO,
 *   entregado = ENTREGADO, cancelado = CANCELADO.
 */

/** Estados a los que se puede pasar desde cada estado. */
export const TRANSICIONES: Readonly<Record<string, readonly string[]>> = {
  abierto: ['preparando', 'cancelado'],
  preparando: ['listo'],
  listo: ['entregado'],
  entregado: [],
  cancelado: [],
};

/** Tope de filas por pagina. El resolver ya lo valida; aca se asegura igual. */
const MAX_PEDIDOS = 100;

export function esTransicionValida(desde: string, hasta: string): boolean {
  if (!Object.prototype.hasOwnProperty.call(TRANSICIONES, desde)) return false;
  return TRANSICIONES[desde].includes(hasta);
}

export interface FiltroPedidos {
  mesa?: string | null;
  estado?: string | null;
  limit?: number;
  offset?: number;
}

/**
 * Lista pedidos del mas viejo al mas nuevo (orden de llegada a la barra).
 * La consulta es siempre la misma: un filtro en null no filtra.
 */
export async function listarPedidos(filtro: FiltroPedidos = {}): Promise<Pedido[]> {
  const { rows } = await db.query<Pedido>(
    `SELECT * FROM pedidos
      WHERE ($1::text IS NULL OR mesa = $1)
        AND ($2::text IS NULL OR estado = $2)
      ORDER BY id ASC
      LIMIT $3 OFFSET $4`,
    [filtro.mesa || null, filtro.estado || null, Math.min(filtro.limit ?? MAX_PEDIDOS, MAX_PEDIDOS), filtro.offset ?? 0]
  );
  return rows;
}

export type ResultadoCambio =
  | { tipo: 'ok'; pedido: Pedido }
  | { tipo: 'no-encontrado' }
  | { tipo: 'transicion-invalida' };

/**
 * Cambia el estado de un pedido si la transicion es valida.
 *
 * El UPDATE incluye el estado leido en el WHERE: si otra persona cambio el
 * pedido en el medio, no se pisa su cambio y se informa transicion invalida.
 */
export async function cambiarEstado(id: number, estado: string): Promise<ResultadoCambio> {
  const { rows: actuales } = await db.query<Pedido>('SELECT * FROM pedidos WHERE id = $1', [id]);
  const actual = actuales[0];
  if (!actual) return { tipo: 'no-encontrado' };
  if (!esTransicionValida(actual.estado, estado)) return { tipo: 'transicion-invalida' };

  const { rows } = await db.query<Pedido>(
    'UPDATE pedidos SET estado = $1 WHERE id = $2 AND estado = $3 RETURNING *',
    [estado, id, actual.estado]
  );
  const pedido = rows[0];
  if (!pedido) return { tipo: 'transicion-invalida' };
  return { tipo: 'ok', pedido };
}
