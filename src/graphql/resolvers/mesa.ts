import type { Resolvers } from '../generated/tipos';
import { requiereRol, ROLES_PERSONAL } from '../autorizacion';
import type { MesaModelo } from '../modelos';
import { esquemaPagina, validar } from '../validacion';

/**
 * Resolvers de Mesa y Pedido.mesa / Mesa.pedidos (F4, F10, falla 30).
 * Dueño: Bamberger. Specs: openspec/changes/f4-f5-pedidos (Pedido.mesa) y
 * openspec/changes/f10-sin-n-mas-1 (Mesa.pedidos) y
 * openspec/changes/falla-30-autorizacion-por-campo (quien puede verlos).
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

const esquemaListado = esquemaPagina(20);

export const mesaResolvers: Resolvers = {
  Pedido: {
    mesa: (fila) => mesaDelPedido(fila.mesa),
  },

  Mesa: {
    pedidos: (mesa, args, ctx) => {
      // Falla 30: pedido(id) y crearPedido son publicos y llegan hasta aca. Va
      // antes del load: si no, la consulta SQL se hace igual.
      requiereRol(ctx, ...ROLES_PERSONAL);
      const { limit, offset } = validar(esquemaListado, { limit: args.limit, offset: args.offset });
      return ctx.loaders.pedidosPorMesa.load({ mesa: mesa.numero, estado: args.estado ?? null, limit, offset });
    },
  },
};
