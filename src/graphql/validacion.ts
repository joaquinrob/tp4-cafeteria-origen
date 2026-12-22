import { z } from 'zod';

import { errorEntrada } from './errores';

// Los mensajes por defecto de Zod, en castellano. Igual conviene que cada
// esquema traiga su propio mensaje: "La cantidad debe estar entre 1 y 20".
z.config(z.locales.es());

/** Falla 28: tamanio maximo de una pagina y desplazamiento maximo. */
export const MAX_LIMIT = 100;
export const MAX_OFFSET = 10_000;

const MENSAJE_LIMIT = `El límite tiene que estar entre 1 y ${MAX_LIMIT}.`;
const MENSAJE_OFFSET = `El desplazamiento tiene que estar entre 0 y ${MAX_OFFSET}.`;

/**
 * `limit` y `offset` de una lista paginada. El `nullish` hace falta porque un
 * null explicito no usa el valor por defecto del esquema.
 */
export function esquemaPagina(limitPorDefecto: number) {
  return z.object({
    limit: z
      .number()
      .int(MENSAJE_LIMIT)
      .min(1, MENSAJE_LIMIT)
      .max(MAX_LIMIT, MENSAJE_LIMIT)
      .nullish()
      .transform((valor) => valor ?? limitPorDefecto),
    offset: z
      .number()
      .int(MENSAJE_OFFSET)
      .min(0, MENSAJE_OFFSET)
      .max(MAX_OFFSET, MENSAJE_OFFSET)
      .nullish()
      .transform((valor) => valor ?? 0),
  });
}

/**
 * Valida la entrada de una mutación con un esquema de Zod.
 *
 * Devuelve los datos ya validados (y transformados, si el esquema lo hace).
 * Si no cumplen, lanza BAD_USER_INPUT con el mensaje del primer problema.
 *
 *   const datos = validar(esquemaNuevoPedido, args.input);
 */
export function validar<T extends z.ZodType>(esquema: T, datos: unknown): z.output<T> {
  const resultado = esquema.safeParse(datos);
  if (resultado.success) return resultado.data;
  const primero = resultado.error.issues[0];
  throw errorEntrada(primero ? primero.message : 'Los datos enviados no son válidos.');
}
