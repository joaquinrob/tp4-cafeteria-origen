/**
 * Limite de intentos de login (fallas 12 y 26).
 *
 * En el TP4 el limite lo ponia express-rate-limit sobre la ruta, o sea que se
 * contaba por PETICION HTTP. En GraphQL una sola peticion puede traer muchos
 * `login` con alias, asi que el contador se llama desde el resolver: cuenta
 * cada intento de login, no cada peticion.
 *
 * Ventana deslizante de 15 minutos: 5 fallos por IP + usuario y 30 por IP.
 * Los logins correctos no cuentan.
 *
 * El resolver registra el fallo ANTES de comparar la contrasena y lo anula si
 * el login es correcto: asi muchas peticiones simultaneas no pasan el control
 * antes de que se cuente la primera (CA-20 de F8).
 *
 * El contador vive en memoria del proceso. Con varias instancias del servidor
 * haria falta guardarlo en un almacenamiento compartido (por ejemplo Redis).
 */

export const LIMITE_POR_CUENTA = 5;
export const LIMITE_POR_IP = 30;
export const VENTANA_MS = 15 * 60 * 1000;

const fallosPorCuenta = new Map<string, number[]>();
const fallosPorIp = new Map<string, number[]>();

function claveCuenta(ip: string, usuario: string): string {
  return `${ip}|${usuario.toLowerCase()}`;
}

/** Devuelve los fallos que siguen dentro de la ventana (y limpia los viejos). */
function vigentes(mapa: Map<string, number[]>, clave: string): number[] {
  const desde = Date.now() - VENTANA_MS;
  const fallos = (mapa.get(clave) ?? []).filter((instante) => instante > desde);
  if (fallos.length > 0) mapa.set(clave, fallos);
  else mapa.delete(clave);
  return fallos;
}

export function estaBloqueado(ip: string, usuario: string): boolean {
  return (
    vigentes(fallosPorCuenta, claveCuenta(ip, usuario)).length >= LIMITE_POR_CUENTA ||
    vigentes(fallosPorIp, ip).length >= LIMITE_POR_IP
  );
}

export function registrarFallo(ip: string, usuario: string): void {
  const ahora = Date.now();
  const cuenta = claveCuenta(ip, usuario);
  fallosPorCuenta.set(cuenta, [...vigentes(fallosPorCuenta, cuenta), ahora]);
  fallosPorIp.set(ip, [...vigentes(fallosPorIp, ip), ahora]);
}

/** Descuenta el ultimo fallo registrado: el intento termino siendo correcto. */
export function anularFallo(ip: string, usuario: string): void {
  fallosPorCuenta.get(claveCuenta(ip, usuario))?.pop();
  fallosPorIp.get(ip)?.pop();
}

/** Borra todos los contadores (tests y `resetear` del entorno de test). */
export function reiniciarLimiteLogin(): void {
  fallosPorCuenta.clear();
  fallosPorIp.clear();
}
