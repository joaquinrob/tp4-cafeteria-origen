import * as db from '../db';
import { calcularPrecio } from '../catalogo';
import { existeMesa } from '../mesas';
import {
  errorValidacion,
  validarEntero,
  validarId,
  validarTexto,
  MAX_CANTIDAD_ITEM,
  MAX_ITEMS_PEDIDO,
} from '../validacion';
import type { Pedido, PedidoConItems, PedidoItem, Producto } from '../tipos';

/** Un renglón del pedido, tal como llega en el cuerpo de la petición. */
export interface ItemPedido {
  productoId: number;
  cantidad: number;
}

/** Pedido nuevo, tal como llega en el cuerpo de la petición. */
export interface NuevoPedido {
  mesa: string;
  cliente: string;
  items: ItemPedido[];
}

/** Id tal como llega en la URL (texto) o ya convertido. */
type Id = number | string;

/**
 * Servicio de pedidos.
 *
 * Antes no se validaba nada del cuerpo: se podia mandar cantidad -5 y el
 * pedido quedaba con total negativo, o un texto y el total quedaba NaN.
 * Ahora se controla tipo, rango y longitud de cada campo en el servidor.
 */

interface FilaPedido {
  productoId: number;
  cantidad: number;
  precioUnitario: number;
}

function validarPedido(datos: Partial<NuevoPedido>) {
  const mesa = validarTexto(datos.mesa, 'mesa', 10);
  const cliente = validarTexto(datos.cliente, 'cliente', 60, false);
  const items = datos.items;

  if (!Array.isArray(items) || items.length === 0) {
    throw errorValidacion('El pedido tiene que tener al menos un producto.');
  }
  if (items.length > MAX_ITEMS_PEDIDO) {
    throw errorValidacion('El pedido tiene demasiados productos.');
  }

  const itemsValidos = items.map((item) => {
    const productoId = validarId(item && item.productoId);
    const cantidad = validarEntero(item && item.cantidad, 1, MAX_CANTIDAD_ITEM);
    if (!productoId) throw errorValidacion('Hay un producto invalido en el pedido.');
    if (!cantidad) {
      throw errorValidacion('La cantidad tiene que ser un entero entre 1 y ' + MAX_CANTIDAD_ITEM + '.');
    }
    return { productoId, cantidad };
  });

  return { mesa, cliente, items: itemsValidos };
}

export type ResultadoPedido =
  | { tipo: 'ok'; pedido: Pedido }
  | { tipo: 'mesa-inexistente' }
  | { tipo: 'producto-inexistente' };

/** Datos ya validados de un pedido nuevo. */
export interface PedidoValidado {
  mesa: string | null;
  cliente: string | null;
  items: ItemPedido[];
}

/**
 * Alta de un pedido, compartida por GraphQL (crearDesdeMesa) y por crear().
 *
 * 1. Trae los productos activos en UNA consulta; si falta alguno no escribe nada.
 * 2. Calcula cada precio con calcularPrecio() y el total.
 * 3. Guarda el pedido y sus items en UNA sentencia (atómica): db.query usa un
 *    pool y no ofrece transacciones, y así nunca queda un pedido sin items.
 */
export async function registrar({ mesa, cliente, items }: PedidoValidado): Promise<ResultadoPedido> {
  const ids = [...new Set(items.map((i) => i.productoId))];
  const { rows: productos } = await db.query<Producto>(
    'SELECT * FROM productos WHERE id = ANY($1::int[]) AND activo = true',
    [ids]
  );
  const porId = new Map(productos.map((p) => [p.id, p]));

  const filas: FilaPedido[] = [];
  for (const item of items) {
    const producto = porId.get(item.productoId);
    if (!producto) return { tipo: 'producto-inexistente' };
    filas.push({ productoId: producto.id, cantidad: item.cantidad, precioUnitario: calcularPrecio(producto) });
  }

  const total = filas.reduce((acc, f) => acc + f.precioUnitario * f.cantidad, 0);

  const { rows } = await db.query<Pedido>(
    `WITH nuevo AS (
       INSERT INTO pedidos (mesa, cliente, estado, total)
       VALUES ($1, $2, 'abierto', $3)
       RETURNING *
     ), renglones AS (
       INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario)
       SELECT nuevo.id, r.producto_id, r.cantidad, r.precio
         FROM nuevo,
              unnest($4::int[], $5::int[], $6::numeric[]) WITH ORDINALITY AS r(producto_id, cantidad, precio, orden)
        ORDER BY r.orden
     )
     SELECT * FROM nuevo`,
    [
      mesa,
      cliente,
      total,
      filas.map((f) => f.productoId),
      filas.map((f) => f.cantidad),
      filas.map((f) => f.precioUnitario),
    ]
  );
  return { tipo: 'ok', pedido: rows[0] };
}

/** Pedido nuevo desde GraphQL: mesa opcional (null = retira en la barra). */
export async function crearDesdeMesa(datos: { mesaId: number | null; items: ItemPedido[] }): Promise<ResultadoPedido> {
  if (datos.mesaId !== null && !existeMesa(datos.mesaId)) return { tipo: 'mesa-inexistente' };
  return registrar({
    mesa: datos.mesaId === null ? null : String(datos.mesaId),
    cliente: null,
    items: datos.items,
  });
}

/**
 * Crea un pedido a partir de una lista de items { productoId, cantidad }.
 * Total = suma de calcularPrecio(producto) x cantidad. La usan la ruta REST
 * (mientras exista), `sembrar` y los tests; conserva su validación y sus mensajes.
 */
export async function crear(datos: Partial<NuevoPedido>): Promise<PedidoConItems | null> {
  const resultado = await registrar(validarPedido(datos || {}));
  if (resultado.tipo !== 'ok') throw errorValidacion('Uno de los productos no existe.');
  return obtenerConItems(resultado.pedido.id);
}

/** Lista pedidos (con filtro opcional por mesa). */
export async function listar(mesa?: unknown): Promise<Pedido[]> {
  if (mesa !== undefined && mesa !== '') {
    if (typeof mesa !== 'string' || mesa.length > 10) return [];
    const { rows } = await db.query<Pedido>(
      'SELECT * FROM pedidos WHERE mesa = $1 ORDER BY id DESC',
      [mesa]
    );
    return rows;
  }
  const { rows } = await db.query<Pedido>('SELECT * FROM pedidos ORDER BY id DESC');
  return rows;
}

/** Devuelve la fila de un pedido, sin sus items, o null si no existe. */
export async function obtener(id: number): Promise<Pedido | null> {
  const { rows } = await db.query<Pedido>('SELECT * FROM pedidos WHERE id = $1', [id]);
  return rows[0] ?? null;
}

/** Items de varios pedidos en UNA consulta (DataLoader), en el orden en que se pidieron. */
export async function itemsDePedidos(ids: readonly number[]): Promise<PedidoItem[]> {
  const { rows } = await db.query<PedidoItem>(
    `SELECT pi.*, pr.nombre AS producto_nombre
       FROM pedido_items pi
       JOIN productos pr ON pr.id = pi.producto_id
      WHERE pi.pedido_id = ANY($1::int[])
      ORDER BY pi.id`,
    [[...ids]]
  );
  return rows;
}

/** Mesa, estado (null = todos) y pagina de los pedidos que se piden (F10 y falla 28). */
export interface ClavePedidosDeMesa {
  mesa: number;
  estado: string | null;
  limit: number;
  offset: number;
}

/** Fila de `pedidos` con la posicion (desde 1) de la clave a la que responde. */
export type FilaPedidoDeMesa = Pedido & { orden: number };

/**
 * Pedidos de varias mesas en UNA consulta (DataLoader), del mas nuevo al mas
 * viejo. La pagina se aplica a cada mesa y no al total. Las claves viajan como
 * arreglos paralelos, siempre como parametros.
 */
export async function pedidosDeMesas(claves: readonly ClavePedidosDeMesa[]): Promise<FilaPedidoDeMesa[]> {
  const { rows } = await db.query<FilaPedidoDeMesa>(
    `SELECT *
       FROM (SELECT p.*, k.orden::int AS orden, k.desde, k.cantidad,
                    ROW_NUMBER() OVER (PARTITION BY k.orden ORDER BY p.id DESC) AS n
               FROM unnest($1::text[], $2::text[], $3::int[], $4::int[])
                    WITH ORDINALITY AS k(mesa, estado, cantidad, desde, orden)
               JOIN pedidos p ON p.mesa = k.mesa
                             AND (k.estado IS NULL OR p.estado = k.estado)) t
      WHERE n > desde AND n <= desde + cantidad
      ORDER BY orden, id DESC`,
    [
      claves.map((c) => String(c.mesa)),
      claves.map((c) => c.estado),
      claves.map((c) => c.limit),
      claves.map((c) => c.offset),
    ]
  );
  return rows;
}

/** Devuelve un pedido con sus items. */
export async function obtenerConItems(id: Id): Promise<PedidoConItems | null> {
  const { rows: pedidos } = await db.query<Pedido>(
    'SELECT * FROM pedidos WHERE id = $1',
    [id]
  );
  const pedido = pedidos[0];
  if (!pedido) return null;

  const { rows: items } = await db.query<PedidoItem>(
    `SELECT pi.*, pr.nombre AS producto_nombre
       FROM pedido_items pi
       JOIN productos pr ON pr.id = pi.producto_id
      WHERE pi.pedido_id = $1`,
    [id]
  );

  return { ...pedido, items };
}

/** Cambia el estado de un pedido. */
export async function cambiarEstado(id: Id, estado: string): Promise<Pedido | null> {
  const { rows } = await db.query<Pedido>(
    'UPDATE pedidos SET estado = $1 WHERE id = $2 RETURNING *',
    [estado, id]
  );
  return rows[0] || null;
}
