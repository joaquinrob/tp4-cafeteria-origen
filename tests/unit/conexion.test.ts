import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const spawn = vi.hoisted(() => vi.fn());
vi.mock('child_process', () => ({ spawn, default: { spawn } }));

import { probar } from '../../src/services/conexion.service';

/** Spec: openspec/changes/f9-administracion (CA-13). */

function procesoQueTermina(codigo: number | null, evento: 'close' | 'error' = 'close') {
  const proceso = new EventEmitter();
  setTimeout(() => (evento === 'close' ? proceso.emit('close', codigo) : proceso.emit('error', new Error('ENOENT'))), 0);
  return proceso;
}

describe('conexion.probar', () => {
  beforeEach(() => {
    spawn.mockReset();
  });

  test('CA-13: ejecuta ping con spawn, argumentos separados y sin shell', async () => {
    spawn.mockReturnValue(procesoQueTermina(0));
    await expect(probar('localhost')).resolves.toBe(true);

    expect(spawn).toHaveBeenCalledTimes(1);
    const [comando, argumentos, opciones] = spawn.mock.calls[0] as [string, string[], { shell?: boolean }];
    expect(comando).toBe('ping');
    expect(Array.isArray(argumentos)).toBe(true);
    expect(argumentos[argumentos.length - 1]).toBe('localhost');
    expect(opciones.shell).toBe(false);
  });

  test('CA-13: devuelve false si el ping no responde', async () => {
    spawn.mockReturnValue(procesoQueTermina(1));
    await expect(probar('localhost')).resolves.toBe(false);
  });

  test('CA-13: devuelve false si no se pudo ejecutar ping', async () => {
    spawn.mockReturnValue(procesoQueTermina(null, 'error'));
    await expect(probar('localhost')).resolves.toBe(false);
  });
});
