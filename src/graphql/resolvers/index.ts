import type { Resolvers } from '../generated/tipos';
import { barraResolvers } from './barra';
import { enumsResolvers } from './enums';
import { mesaResolvers } from './mesa';
import { pedidoResolvers } from './pedido';
import { productoResolvers } from './producto';
import { reporteResolvers } from './reporte';
import { resenaResolvers } from './resena';
import { usuarioResolvers } from './usuario';

/**
 * Junta los resolvers de cada archivo (uno por tipo, cada uno con su dueño).
 * Si dos archivos definen el mismo campo (por ejemplo Query.pedidos), el
 * servidor no arranca: así un merge no pisa en silencio el trabajo de otro.
 */
export function combinarResolvers(partes: Resolvers[]): Resolvers {
  const combinado: Record<string, Record<string, unknown>> = {};
  for (const parte of partes) {
    for (const [tipo, campos] of Object.entries(parte)) {
      const destino = (combinado[tipo] ??= {});
      for (const [campo, resolver] of Object.entries(campos as Record<string, unknown>)) {
        if (campo in destino) throw new Error(`El resolver ${tipo}.${campo} está definido dos veces.`);
        destino[campo] = resolver;
      }
    }
  }
  return combinado as Resolvers;
}

export const resolvers: Resolvers = combinarResolvers([
  enumsResolvers,
  productoResolvers,
  pedidoResolvers,
  mesaResolvers,
  usuarioResolvers,
  resenaResolvers,
  reporteResolvers,
  barraResolvers,
]);
