import { z } from 'zod';

import type { Resolvers } from '../generated/tipos';
import { validar } from '../validacion';
import { calcularPrecio, NOTAS_ORIGEN } from '../../catalogo';
import * as catalogo from '../../services/catalogo.service';

/**
 * Resolvers de Producto y las queries productos/producto (F2, F3).
 * Dueño: Bamberger. Spec: openspec/changes/f2-f3-catalogo.
 *
 * Las dos queries son públicas. Los resolvers validan la entrada con Zod y
 * llaman a catalogo.service; el precio sale siempre de calcularPrecio().
 */

const MAX_TEXTO_FILTRO = 50;

function textoDelFiltro(mensaje: string) {
  return z.string().trim().max(MAX_TEXTO_FILTRO, mensaje).nullish();
}

export const esquemaFiltroProductos = z.object({
  // Apollo ya tradujo el enum (EXPRESO -> 'espresso'), ver enums.ts.
  tipo: z.enum(['espresso', 'filtrado', 'pasteleria']).nullish(),
  origen: textoDelFiltro('El origen puede tener hasta 50 caracteres.'),
  texto: textoDelFiltro('La búsqueda puede tener hasta 50 caracteres.'),
  precioMax: z.number().int().min(1, 'El precio máximo tiene que ser mayor que cero.').nullish(),
});

export const esquemaIdProducto = z.object({
  id: z.string().regex(/^\d{1,9}$/, 'El producto no es válido.').transform(Number),
});

export const productoResolvers: Resolvers = {
  Query: {
    productos: (_padre, args) => {
      const filtro = validar(esquemaFiltroProductos, args.filtro ?? {});
      return catalogo.listar({
        tipo: filtro.tipo ?? undefined,
        variedad: filtro.origen ?? undefined,
        q: filtro.texto ?? undefined,
        precioMax: filtro.precioMax ?? undefined,
      });
    },

    producto: (_padre, args) => {
      const { id } = validar(esquemaIdProducto, { id: args.id });
      return catalogo.obtenerActivo(id);
    },
  },

  Producto: {
    tamanio: (fila) => fila.tamano,
    gramosCafe: (fila) => fila.gramos,
    variedad: (fila) => (fila.variedad ? { nombre: fila.variedad, descripcion: NOTAS_ORIGEN[fila.variedad] ?? '' } : null),
    precio: (fila) => calcularPrecio(fila),
  },
};
