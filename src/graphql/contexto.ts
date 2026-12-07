import type { Request, Response } from 'express';

import { borrarCookieSesion, crearSesion, destruirSesion, obtenerSesion } from '../middleware/sesion';
import type { UsuarioSesion } from '../tipos';
import { crearLoaders, type Loaders } from './loaders';

/**
 * Lo que recibe cada resolver como tercer argumento.
 *
 * La sesión es la misma del TP4 (cookie `sid`, middleware/sesion.ts). Los
 * resolvers no tocan `req` ni `res`: para iniciar o cerrar sesión usan
 * `ctx.sesion`, así se pueden testear con `server.executeOperation` sin HTTP
 * (ver tests/apoyo/graphql.ts).
 */
export interface Contexto {
  /** Usuario logueado, o null si es anónimo. */
  usuario: UsuarioSesion | null;
  /** IP del cliente (para el límite de intentos de login). */
  ip: string;
  /** Inicia o cierra la sesión con cookie. */
  sesion: {
    iniciar(usuario: UsuarioSesion): void;
    cerrar(): void;
  };
  /** DataLoaders de esta petición. */
  loaders: Loaders;
}

/** Arma el contexto de una petición HTTP a /graphql. */
export async function crearContexto({ req, res }: { req: Request; res: Response }): Promise<Contexto> {
  const contexto: Contexto = {
    usuario: obtenerSesion(req)?.usuario ?? null,
    ip: req.ip ?? '',
    loaders: crearLoaders(),
    sesion: {
      iniciar(usuario) {
        crearSesion(req, res, usuario);
        contexto.usuario = usuario;
      },
      cerrar() {
        destruirSesion(req);
        borrarCookieSesion(res);
        contexto.usuario = null;
      },
    },
  };
  return contexto;
}
