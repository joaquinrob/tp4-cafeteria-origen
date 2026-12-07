import type { Resolvers } from '../generated/tipos';

/**
 * Resolvers de reportePorOrigen y probarConexion (F9).
 * Dueño: García. Ver PLAN-DE-TRABAJO.md.
 *
 * Resolvers delgados: validan la entrada (validar + Zod), controlan el rol
 * (requiereRol) y llaman a src/services/. La lógica de negocio no va acá.
 */
export const reporteResolvers: Resolvers = {};
