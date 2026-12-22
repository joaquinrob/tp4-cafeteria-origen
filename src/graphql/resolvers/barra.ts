import { z } from 'zod';

import type { Resolvers } from '../generated/tipos';
import { requiereRol } from '../autorizacion';
import { errorEntrada, noEncontrado } from '../errores';
import { esquemaPagina, validar } from '../validacion';
import * as barra from '../../services/barra.service';

/**
 * Cola de la barra: Query.pedidos y Mutation.cambiarEstadoPedido (F6).
 * Duenio: Robles. Spec: openspec/changes/f6-cola-de-la-barra.
 *
 * Esta en su propio archivo para no pisar pedido.ts (F4 y F5). Los campos de
 * Pedido (items, mesa, total, creadoEn) se resuelven en pedido.ts y mesa.ts.
 *
 * El rol se controla antes de validar la entrada, asi un anonimo recibe
 * UNAUTHENTICATED aunque mande datos invalidos.
 */

// Pagina de 100 por defecto: la cola de la barra se ve entera (falla 28).
const esquemaFiltro = esquemaPagina(100).extend({
  mesaId: z.number().int().positive('La mesa no es valida.').max(9999, 'La mesa no es valida.').nullish(),
});

const esquemaCambio = z.object({
  id: z.string().regex(/^\d{1,9}$/, 'El pedido no es valido.').transform(Number),
});

export const barraResolvers: Resolvers = {
  Query: {
    pedidos: (_padre, args, ctx) => {
      requiereRol(ctx, 'barista', 'mozo', 'admin');
      const { mesaId, limit, offset } = validar(esquemaFiltro, {
        mesaId: args.mesaId,
        limit: args.limit,
        offset: args.offset,
      });
      return barra.listarPedidos({
        mesa: mesaId ? String(mesaId) : null,
        estado: args.estado ?? null,
        limit,
        offset,
      });
    },
  },

  Mutation: {
    cambiarEstadoPedido: async (_padre, args, ctx) => {
      requiereRol(ctx, 'barista', 'admin');
      const { id } = validar(esquemaCambio, { id: args.id });

      const resultado = await barra.cambiarEstado(id, args.estado);
      if (resultado.tipo === 'no-encontrado') throw noEncontrado('El pedido no existe.');
      if (resultado.tipo === 'transicion-invalida') {
        throw errorEntrada('El pedido no puede pasar a ese estado desde el estado actual.');
      }
      return resultado.pedido;
    },
  },
};
