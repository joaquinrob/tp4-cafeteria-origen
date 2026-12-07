import type { CodegenConfig } from '@graphql-codegen/cli';

/**
 * Genera los tipos de TypeScript de los resolvers a partir del esquema SDL.
 *
 *   npm run codegen   (también corre solo antes de `npm test` y `npm run typecheck`)
 *
 * El archivo generado no se commitea (.gitignore): se regenera siempre.
 *
 * - mappers: lo que DEVUELVE cada resolver es la fila de la base (src/tipos.ts),
 *   no el tipo GraphQL. Los campos que cambian de nombre o se calculan
 *   (precio, gramosCafe, creadoEn...) se resuelven en el resolver del tipo.
 * - enumValues: los enums de GraphQL se traducen a los valores que guarda la
 *   base (EXPRESO <-> 'espresso'). La traducción en ejecución está en
 *   src/graphql/resolvers/enums.ts.
 */
const config: CodegenConfig = {
  schema: 'src/graphql/schema.graphql',
  generates: {
    'src/graphql/generated/tipos.ts': {
      plugins: ['typescript', 'typescript-resolvers'],
      config: {
        useTypeImports: true,
        contextType: '../contexto#Contexto',
        // Las filas importadas se renombran (Producto -> ProductoFila) para no
        // chocar con los tipos GraphQL del mismo nombre.
        mapperTypeSuffix: 'Fila',
        enumsAsTypes: true,
        enumValues: {
          TipoProducto: { EXPRESO: 'espresso', FILTRADO: 'filtrado', PASTELERIA: 'pasteleria' },
          EstadoPedido: {
            PENDIENTE: 'abierto',
            EN_PREPARACION: 'preparando',
            LISTO: 'listo',
            ENTREGADO: 'entregado',
            CANCELADO: 'cancelado',
          },
          Rol: { ADMIN: 'admin', BARISTA: 'barista', MOZO: 'mozo', CLIENTE: 'cliente' },
        },
        mappers: {
          Producto: '../../tipos#Producto',
          Pedido: '../../tipos#Pedido',
          ItemPedido: '../../tipos#PedidoItem',
          Resena: '../../tipos#Comentario',
          Usuario: '../../tipos#UsuarioSesion',
          Mesa: '../modelos#MesaModelo',
        },
        scalars: {
          ID: { input: 'string', output: 'string | number' },
        },
        strictScalars: true,
      },
    },
  },
};

export default config;
