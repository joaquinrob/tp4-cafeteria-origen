import { GraphQLError } from 'graphql';
import { z } from 'zod';

import type { Resolvers } from '../generated/tipos';
import { demasiadosIntentos } from '../errores';
import { validar } from '../validacion';
import * as usuarios from '../../services/usuarios.service';
import * as limite from '../../services/limite-login.service';
import type { UsuarioSesion } from '../../tipos';

/**
 * Resolvers de Usuario, yo, login y logout (F8).
 * Duenio: Garcia. Spec: openspec/changes/f8-sesion.
 *
 * Resolvers delgados: validan la entrada (validar + Zod), controlan el limite
 * de intentos y llaman a usuarios.service. La sesion es la del TP4, a traves
 * de ctx.sesion.
 */

/** Mismo mensaje exista o no el usuario (falla 17). */
const MENSAJE_LOGIN_FALLIDO = 'Usuario o contrasena incorrectos.';
const MAX_USUARIO = 50;
const MAX_CONTRASENA = 72;

const esquemaLogin = z.object({
  usuario: z.string().min(1, 'Falta usuario o contrasena.'),
  contrasena: z.string().min(1, 'Falta usuario o contrasena.'),
});

function loginFallido(): GraphQLError {
  return new GraphQLError(MENSAJE_LOGIN_FALLIDO, { extensions: { code: 'UNAUTHENTICATED' } });
}

export const usuarioResolvers: Resolvers = {
  Query: {
    yo: (_padre, _args, ctx) => ctx.usuario,
  },

  Mutation: {
    login: async (_padre, args, ctx) => {
      const { usuario, contrasena } = validar(esquemaLogin, args);

      // Se controla antes de comparar la contrasena: bloqueado es bloqueado.
      if (limite.estaBloqueado(ctx.ip, usuario)) throw demasiadosIntentos();

      if (usuario.length > MAX_USUARIO || contrasena.length > MAX_CONTRASENA) {
        limite.registrarFallo(ctx.ip, usuario);
        throw loginFallido();
      }

      const fila = await usuarios.autenticar(usuario, contrasena);
      if (!fila) {
        limite.registrarFallo(ctx.ip, usuario);
        throw loginFallido();
      }

      const datosSesion: UsuarioSesion = { id: fila.id, username: fila.username, rol: fila.rol, nombre: fila.nombre };
      ctx.sesion.iniciar(datosSesion);
      return datosSesion;
    },

    logout: (_padre, _args, ctx) => {
      ctx.sesion.cerrar();
      return true;
    },
  },

  Usuario: {
    usuario: (fila) => fila.username,
  },
};
