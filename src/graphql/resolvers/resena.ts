import { z } from 'zod';

import type { Resolvers } from '../generated/tipos';
import { requiereSesion } from '../autorizacion';
import { esquemaPagina, validar } from '../validacion';
import * as comentarios from '../../services/comentarios.service';

/**
 * Resolvers de Resena, resenas y crearResena (F7).
 * Duenio: Robles. Spec: openspec/changes/f7-resenas.
 *
 * Resolvers delgados: validan la entrada (validar + Zod), controlan la sesion
 * y llaman a src/services/. El texto se guarda tal cual: el escape se hace al
 * mostrarlo con textContent (falla 6 del TP4).
 */

const MENSAJE_PUNTAJE = 'El puntaje tiene que estar entre 1 y 5.';

export const esquemaResena = z.object({
  texto: z
    .string()
    .refine((t) => t.trim().length > 0, 'La resena no puede estar vacia.')
    .refine((t) => t.length <= comentarios.MAX_LONGITUD_TEXTO, 'La resena puede tener hasta 500 caracteres.'),
  puntaje: z.number().int(MENSAJE_PUNTAJE).min(1, MENSAJE_PUNTAJE).max(5, MENSAJE_PUNTAJE),
});

const esquemaListado = esquemaPagina(20);

export const resenaResolvers: Resolvers = {
  Query: {
    resenas: (_padre, args) => comentarios.listar(validar(esquemaListado, { limit: args.limit, offset: args.offset })),
  },

  Mutation: {
    crearResena: (_padre, args, ctx) => {
      const usuario = requiereSesion(ctx);
      const { texto, puntaje } = validar(esquemaResena, { texto: args.texto, puntaje: args.puntaje });
      const autor = (usuario.nombre || usuario.username).slice(0, comentarios.MAX_LONGITUD_AUTOR);
      return comentarios.crear({ autor, texto, calificacion: puntaje });
    },
  },

  Resena: {
    autor: (fila) => fila.autor ?? 'Anonimo',
    texto: (fila) => fila.texto ?? '',
    puntaje: (fila) => fila.calificacion ?? 0,
    creadaEn: (fila) => new Date(fila.creado_en).toISOString(),
  },
};
