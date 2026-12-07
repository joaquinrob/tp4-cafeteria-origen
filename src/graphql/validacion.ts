import { z } from 'zod';

import { errorEntrada } from './errores';

// Los mensajes por defecto de Zod, en castellano. Igual conviene que cada
// esquema traiga su propio mensaje: "La cantidad debe estar entre 1 y 20".
z.config(z.locales.es());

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
