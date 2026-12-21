import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  LIMITE_POR_CUENTA,
  LIMITE_POR_IP,
  VENTANA_MS,
  estaBloqueado,
  registrarFallo,
  reiniciarLimiteLogin,
} from '../../src/services/limite-login.service';

/** Spec: openspec/changes/f8-sesion (CA-8, CA-9, CA-11, CA-12). */
describe('Limite de intentos de login', () => {
  beforeEach(() => {
    reiniciarLimiteLogin();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('los limites son 5 por cuenta y 30 por IP en 15 minutos', () => {
    expect(LIMITE_POR_CUENTA).toBe(5);
    expect(LIMITE_POR_IP).toBe(30);
    expect(VENTANA_MS).toBe(15 * 60 * 1000);
  });

  test('CA-8: bloquea la cuenta despues de 5 fallos desde la misma IP', () => {
    for (let i = 0; i < 4; i++) registrarFallo('10.0.0.1', 'barista');
    expect(estaBloqueado('10.0.0.1', 'barista')).toBe(false);
    registrarFallo('10.0.0.1', 'barista');
    expect(estaBloqueado('10.0.0.1', 'barista')).toBe(true);
  });

  test('CA-8: el usuario se compara sin distinguir mayusculas', () => {
    for (let i = 0; i < 5; i++) registrarFallo('10.0.0.1', 'Barista');
    expect(estaBloqueado('10.0.0.1', 'BARISTA')).toBe(true);
  });

  test('CA-9: bloquea la IP despues de 30 fallos con usuarios distintos', () => {
    for (let i = 0; i < 29; i++) registrarFallo('10.0.0.2', `usuario${i}`);
    expect(estaBloqueado('10.0.0.2', 'otro')).toBe(false);
    registrarFallo('10.0.0.2', 'usuario29');
    expect(estaBloqueado('10.0.0.2', 'otro')).toBe(true);
  });

  test('CA-11: la ventana vence a los 15 minutos', () => {
    for (let i = 0; i < 5; i++) registrarFallo('10.0.0.3', 'mozo');
    expect(estaBloqueado('10.0.0.3', 'mozo')).toBe(true);
    vi.advanceTimersByTime(VENTANA_MS + 1);
    expect(estaBloqueado('10.0.0.3', 'mozo')).toBe(false);
  });

  test('CA-12: otra IP no queda bloqueada', () => {
    for (let i = 0; i < 5; i++) registrarFallo('10.0.0.4', 'admin');
    expect(estaBloqueado('10.0.0.5', 'admin')).toBe(false);
  });
});
