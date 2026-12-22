import type { Resolvers } from '../generated/tipos';
import type { MesaModelo } from '../modelos';

/**
 * Resolvers de Mesa y Pedido.mesa / Mesa.pedidos (F4, F10, falla 30).
 * Dueño: Bamberger. Specs: openspec/changes/f4-f5-pedidos (Pedido.mesa) y
 * openspec/changes/f10-sin-n-mas-1 (Mesa.pedidos).
 *
 * Una mesa es su número (ver src/mesas.ts): Pedido.mesa no consulta la base.
 * Mesa.pedidos pasa por un DataLoader: todas las mesas salen en una consulta.
 */

/** `pedidos.mesa` guarda el número como texto; lo que no es un número es null. */
function mesaDelPedido(mesa: string | null): MesaModelo | null {
  if (mesa === null || !/^[1-9]\d{0,3}$/.test(mesa)) return null;
  const numero = Number(mesa);
  return { id: numero, numero };
}

export const mesaResolvers: Resolvers = {
  Pedido: {
    mesa: (fila) => mesaDelPedido(fila.mesa),
  },

  Mesa: {
    pedidos: (mesa, args, ctx) =>
      ctx.loaders.pedidosPorMesa.load({ mesa: mesa.numero, estado: args.estado ?? null }),
  },
};
