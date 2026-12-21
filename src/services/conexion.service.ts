import { spawn } from 'child_process';

/**
 * Prueba de conexion con el proveedor (falla 20 del TP4).
 *
 * Antes se armaba "ping -c 3 " + host y se ejecutaba con exec, que pasa por
 * /bin/sh: con "127.0.0.1; cat /etc/passwd" se ejecutaba cualquier cosa.
 * Ahora el host llega ya validado contra la lista blanca (resolvers/reporte.ts) y
 * el ping se ejecuta con spawn, los argumentos separados y sin shell.
 */

const TIEMPO_MAXIMO_MS = 10_000;

/** Un solo paquete: en Windows la opcion es -n, en Linux (Docker) es -c. */
function argumentosPing(host: string): string[] {
  return process.platform === 'win32' ? ['-n', '1', '-w', '2000', host] : ['-c', '1', '-W', '2', host];
}

/** Devuelve true si el host respondio al ping. */
export function probar(host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const proceso = spawn('ping', argumentosPing(host), { shell: false, timeout: TIEMPO_MAXIMO_MS });
    proceso.on('error', () => resolve(false));
    proceso.on('close', (codigo: number | null) => resolve(codigo === 0));
  });
}
