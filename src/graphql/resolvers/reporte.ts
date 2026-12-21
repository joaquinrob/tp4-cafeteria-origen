import { z } from 'zod';

import type { Resolvers } from '../generated/tipos';
import { requiereRol } from '../autorizacion';
import { errorEntrada } from '../errores';
import { validar } from '../validacion';
import * as conexion from '../../services/conexion.service';
import * as reportes from '../../services/reportes.service';

/**
 * Resolvers de reportePorOrigen y probarConexion (F9).
 * Duenio: Garcia. Spec: openspec/changes/f9-administracion.
 *
 * El rol se controla antes de validar la entrada: un no-admin no aprende nada
 * sobre el formato que se espera.
 */

/** Falla 20: unicos hosts con los que se puede probar la conexion. */
export const HOSTS_PERMITIDOS = ['proveedor.origen.com', 'localhost'];

const MENSAJE_FECHA = 'La fecha tiene que tener el formato AAAA-MM-DD.';

/** true si "AAAA-MM-DD" es una fecha que existe (descarta 2026-02-30). */
function esFechaReal(texto: string): boolean {
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
}

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, MENSAJE_FECHA).refine(esFechaReal, MENSAJE_FECHA);

const esquemaRango = z.object({
  desde: fecha.nullish(),
  hasta: fecha.nullish(),
});

export const reporteResolvers: Resolvers = {
  Query: {
    reportePorOrigen: (_padre, args, ctx) => {
      requiereRol(ctx, 'admin');
      const { desde, hasta } = validar(esquemaRango, args);
      return reportes.porOrigen(desde ?? null, hasta ?? null);
    },
  },

  Mutation: {
    probarConexion: (_padre, args, ctx) => {
      requiereRol(ctx, 'admin');
      // Falla 20: lista blanca. El mensaje no repite el host ni dice cuales se aceptan.
      if (!HOSTS_PERMITIDOS.includes(args.host)) throw errorEntrada('Host no permitido.');
      return conexion.probar(args.host);
    },
  },
};
