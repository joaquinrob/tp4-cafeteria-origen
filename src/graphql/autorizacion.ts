import type { Contexto } from './contexto';
import { noAutenticado, prohibido } from './errores';
import type { Rol, UsuarioSesion } from '../tipos';

/**
 * Control de acceso dentro de los resolvers (fallas 18-19 y 30).
 *
 * Se llama en el resolver de CADA campo sensible, no solo en la query raíz:
 *
 *   usuarios: (_p, _a, ctx) => {
 *     requiereRol(ctx, 'admin');
 *     return usuariosService.listar();
 *   }
 *
 * El front puede esconder botones, pero la decisión se toma acá.
 */

/** Roles que pueden ver los pedidos de todas las mesas. */
export const ROLES_PERSONAL: readonly Rol[] = ['barista', 'mozo', 'admin'];

/** Devuelve el usuario de la sesión o lanza UNAUTHENTICATED. */
export function requiereSesion(ctx: Pick<Contexto, 'usuario'>): UsuarioSesion {
  if (!ctx.usuario) throw noAutenticado();
  return ctx.usuario;
}

/**
 * Devuelve el usuario si tiene alguno de los roles indicados.
 * Sin sesión lanza UNAUTHENTICATED; con sesión y otro rol, FORBIDDEN.
 */
export function requiereRol(ctx: Pick<Contexto, 'usuario'>, ...roles: Rol[]): UsuarioSesion {
  const usuario = requiereSesion(ctx);
  if (!roles.includes(usuario.rol)) throw prohibido();
  return usuario;
}
