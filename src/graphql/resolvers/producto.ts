import type { Resolvers } from '../generated/tipos';

/**
 * Resolvers de Producto y las queries productos/producto (F2, F3).
 * Dueño: Bamberger. Ver PLAN-DE-TRABAJO.md.
 *
 * Resolvers delgados: validan la entrada (validar + Zod), controlan el rol
 * (requiereRol) y llaman a src/services/. La lógica de negocio no va acá.
 */
export const productoResolvers: Resolvers = {};
