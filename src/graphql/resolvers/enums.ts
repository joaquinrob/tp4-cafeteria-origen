import type { Resolvers } from '../generated/tipos';

/**
 * Traducción entre los enums de GraphQL y los valores que guarda la base.
 * Tiene que coincidir con `enumValues` de codegen.ts (el typecheck lo controla).
 *
 * Gracias a esto los resolvers y los servicios trabajan siempre con los
 * valores internos ('espresso', 'abierto', 'admin') y Apollo los convierte
 * al entrar y al salir.
 */
export const enumsResolvers: Resolvers = {
  TipoProducto: { EXPRESO: 'espresso', FILTRADO: 'filtrado', PASTELERIA: 'pasteleria' },
  EstadoPedido: {
    PENDIENTE: 'abierto',
    EN_PREPARACION: 'preparando',
    LISTO: 'listo',
    ENTREGADO: 'entregado',
    CANCELADO: 'cancelado',
  },
  Rol: { ADMIN: 'admin', BARISTA: 'barista', MOZO: 'mozo', CLIENTE: 'cliente' },
};
