import type { Resolvers } from '../generated/tipos';
import * as datos from '../../services/datos-de-prueba.service';

/**
 * Mutaciones resetear y sembrar (solo NODE_ENV=test).
 * Duenio: Robles. Spec: openspec/changes/entorno-de-test.
 *
 * No estan en schema.graphql sino en schema.test.graphql, asi que codegen no
 * genera sus tipos. servidor.ts solo carga estos resolvers en test; el
 * servicio igual vuelve a controlar NODE_ENV antes de tocar la base.
 */

interface MutacionesDeTest {
  resetear: () => Promise<boolean>;
  sembrar: () => Promise<boolean>;
}

const mutaciones: MutacionesDeTest = {
  resetear: async () => {
    await datos.resetear();
    return true;
  },
  sembrar: async () => {
    await datos.sembrar();
    return true;
  },
};

export const testResolvers = { Mutation: mutaciones } as Resolvers;
