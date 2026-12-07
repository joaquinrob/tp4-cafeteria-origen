import type { Resolvers } from '../generated/tipos';

/**
 * Resolvers de Pedido, ItemPedido, pedido/pedidos, crearPedido y cambiarEstadoPedido (F4, F5, F6).
 * Dueño: Bamberger (F4, F5) y Robles (F6). Ver PLAN-DE-TRABAJO.md.
 *
 * Resolvers delgados: validan la entrada (validar + Zod), controlan el rol
 * (requiereRol) y llaman a src/services/. La lógica de negocio no va acá.
 */
export const pedidoResolvers: Resolvers = {};
