import { z } from 'zod';

import type { Resolvers } from '../generated/tipos';
import { errorEntrada, noEncontrado } from '../errores';
import { validar } from '../validacion';
import * as pedidos from '../../services/pedidos.service';
import { MAX_CANTIDAD_ITEM, MAX_ITEMS_PEDIDO } from '../../validacion';

/**
 * Resolvers de crearPedido, pedido, Pedido e ItemPedido (F4, F5).
 * Dueño: Bamberger. Spec: openspec/changes/f4-f5-pedidos.
 *
 * Query.pedidos y cambiarEstadoPedido son de F6 (barra.ts); Pedido.mesa está
 * en mesa.ts. Las dos operaciones de acá son públicas: conocer el id alcanza.
 */

const MENSAJE_ITEMS = `El pedido tiene que tener entre 1 y ${MAX_ITEMS_PEDIDO} productos.`;
const MENSAJE_CANTIDAD = `La cantidad debe estar entre 1 y ${MAX_CANTIDAD_ITEM}.`;

const idNumerico = (mensaje: string) => z.string().regex(/^\d{1,9}$/, mensaje).transform(Number);

export const esquemaNuevoPedido = z.object({
  mesaId: z.number().int('La mesa no existe.').nullish(),
  items: z
    .array(
      z.object({
        productoId: idNumerico('Hay un producto que no es válido.'),
        cantidad: z.number().int(MENSAJE_CANTIDAD).min(1, MENSAJE_CANTIDAD).max(MAX_CANTIDAD_ITEM, MENSAJE_CANTIDAD),
      })
    )
    .min(1, MENSAJE_ITEMS)
    .max(MAX_ITEMS_PEDIDO, MENSAJE_ITEMS),
});

export const esquemaIdPedido = z.object({
  id: idNumerico('El pedido no es válido.'),
});

export const pedidoResolvers: Resolvers = {
  Query: {
    pedido: async (_padre, args) => {
      const { id } = validar(esquemaIdPedido, { id: args.id });
      const pedido = await pedidos.obtener(id);
      if (!pedido) throw noEncontrado('El pedido no existe.');
      return pedido;
    },
  },

  Mutation: {
    crearPedido: async (_padre, args) => {
      const { mesaId, items } = validar(esquemaNuevoPedido, args.input);
      const resultado = await pedidos.crearDesdeMesa({ mesaId: mesaId ?? null, items });
      if (resultado.tipo === 'mesa-inexistente') throw errorEntrada('La mesa no existe.');
      if (resultado.tipo === 'producto-inexistente') throw errorEntrada('Uno de los productos no existe.');
      return resultado.pedido;
    },
  },

  Pedido: {
    items: (fila, _args, ctx) => ctx.loaders.itemsPorPedido.load(fila.id),
    total: (fila) => Number(fila.total),
    creadoEn: (fila) => new Date(fila.creado_en).toISOString(),
  },

  ItemPedido: {
    producto: async (fila, _args, ctx) => {
      const producto = await ctx.loaders.productoPorId.load(fila.producto_id);
      // pedido_items.producto_id es clave foránea y los productos no se borran.
      if (!producto) throw new Error('Falta el producto de un item del pedido.');
      return producto;
    },
    subtotal: (fila) => Number(fila.precio_unitario) * fila.cantidad,
  },
};
