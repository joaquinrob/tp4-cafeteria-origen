import { GraphQLError } from 'graphql';
import { z } from 'zod';

import type { Resolvers } from '../generated/tipos';
import { requiereRol } from '../autorizacion';
import { demasiadosIntentos, noEncontrado, prohibido } from '../errores';
import { validar } from '../validacion';
import * as usuarios from '../../services/usuarios.service';
import * as limite from '../../services/limite-login.service';
import { cerrarSesionesDe } from '../../middleware/sesion';
import type { UsuarioSesion } from '../../tipos';

/**
 * Resolvers de Usuario, yo, login y logout (F8), usuarios y cambiarRol (F9).
 * Duenio: Garcia. Specs: openspec/changes/f8-sesion y f9-administracion.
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

const esquemaCambioRol = z.object({
  usuarioId: z
    .string()
    .regex(/^\d+$/, 'El id no es valido.')
    .transform(Number)
    .refine((n) => n > 0 && Number.isSafeInteger(n), 'El id no es valido.'),
});

function loginFallido(): GraphQLError {
  return new GraphQLError(MENSAJE_LOGIN_FALLIDO, { extensions: { code: 'UNAUTHENTICATED' } });
}

export const usuarioResolvers: Resolvers = {
  Query: {
    yo: (_padre, _args, ctx) => ctx.usuario,

    usuarios: (_padre, _args, ctx) => {
      requiereRol(ctx, 'admin');
      return usuarios.listar();
    },
  },

  Mutation: {
    login: async (_padre, args, ctx) => {
      const { usuario, contrasena } = validar(esquemaLogin, args);

      // Se controla antes de comparar la contrasena: bloqueado es bloqueado.
      if (limite.estaBloqueado(ctx.ip, usuario)) throw demasiadosIntentos();

      // El intento se cuenta antes del await: si no, muchas peticiones a la vez
      // pasarian el control de arriba. Si el login es correcto se descuenta.
      limite.registrarFallo(ctx.ip, usuario);
      if (usuario.length > MAX_USUARIO || contrasena.length > MAX_CONTRASENA) throw loginFallido();

      const fila = await usuarios.autenticar(usuario, contrasena);
      if (!fila) throw loginFallido();
      limite.anularFallo(ctx.ip, usuario);

      const datosSesion: UsuarioSesion = { id: fila.id, username: fila.username, rol: fila.rol, nombre: fila.nombre };
      ctx.sesion.iniciar(datosSesion);
      return datosSesion;
    },

    logout: (_padre, _args, ctx) => {
      ctx.sesion.cerrar();
      return true;
    },

    cambiarRol: async (_padre, args, ctx) => {
      const admin = requiereRol(ctx, 'admin');
      const { usuarioId } = validar(esquemaCambioRol, { usuarioId: args.usuarioId });
      // Falla 19: nadie se cambia su propio rol.
      if (usuarioId === admin.id) throw prohibido('No podes cambiar tu propio rol.');

      const fila = await usuarios.actualizar(usuarioId, { rol: args.rol });
      if (!fila) throw noEncontrado('El usuario no existe.');

      // La sesion guarda una copia del rol: las abiertas se cierran para que el cambio se aplique.
      cerrarSesionesDe(usuarioId);
      return fila;
    },
  },

  Usuario: {
    usuario: (fila) => fila.username,
  },
};
