import type { Resolvers } from '../generated/tipos';

/**
 * Resolvers de Resena, resenas y crearResena (F7).
 * Dueño: Robles. Ver PLAN-DE-TRABAJO.md.
 *
 * Resolvers delgados: validan la entrada (validar + Zod), controlan el rol
 * (requiereRol) y llaman a src/services/. La lógica de negocio no va acá.
 */
export const resenaResolvers: Resolvers = {};
