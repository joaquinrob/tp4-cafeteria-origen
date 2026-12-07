import type { Resolvers } from '../generated/tipos';

/**
 * Resolvers de Usuario, yo, usuarios, login, logout y cambiarRol (F8, F9).
 * Dueño: García. Ver PLAN-DE-TRABAJO.md.
 *
 * Resolvers delgados: validan la entrada (validar + Zod), controlan el rol
 * (requiereRol) y llaman a src/services/. La lógica de negocio no va acá.
 */
export const usuarioResolvers: Resolvers = {};
