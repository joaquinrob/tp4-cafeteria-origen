import type { Resolvers } from '../generated/tipos';

/**
 * Resolvers de Mesa y Pedido.mesa / Mesa.pedidos (F10, falla 30).
 * Dueño: Bamberger. Ver PLAN-DE-TRABAJO.md.
 *
 * Resolvers delgados: validan la entrada (validar + Zod), controlan el rol
 * (requiereRol) y llaman a src/services/. La lógica de negocio no va acá.
 */
export const mesaResolvers: Resolvers = {};
