import fs from 'fs';
import path from 'path';
import { Pool, type QueryResult, type QueryResultRow } from 'pg';
import config from './config';

/**
 * Acceso a la base de datos.
 *
 * Hay dos motores detrás de la misma función `query()`:
 *  - `pg`     : PostgreSQL real (Docker). Es el motor por defecto.
 *  - `pglite` : PostgreSQL compilado a WebAssembly, en memoria. Lo usan los
 *               tests (`npm test` no necesita Docker). Se elige con
 *               DB_DRIVER=pglite.
 *
 * Los servicios no saben cuál de los dos se usa: siempre llaman a `query()`
 * con consultas parametrizadas ($1, $2, ...).
 */

interface Motor {
  query<T extends QueryResultRow>(text: string, params: unknown[]): Promise<QueryResult<T>>;
  cerrar(): Promise<void>;
}

const ESQUEMA_SQL = path.join(__dirname, '..', 'docker', 'initdb', '01-esquema.sql');

function crearMotorPg(): Motor {
  const pool = new Pool({
    host: config.db.host,
    port: config.db.port,
    database: config.db.database,
    user: config.db.user,
    password: config.db.password,
    max: 10,
    idleTimeoutMillis: 30000,
  });

  pool.on('error', (err) => {
    console.error('[db] error inesperado en el pool:', err.message);
  });

  return {
    query: <T extends QueryResultRow>(text: string, params: unknown[]) => pool.query<T>(text, params),
    cerrar: () => pool.end(),
  };
}

/**
 * Separa un script SQL simple (sin bloques DO ni funciones) en sentencias,
 * descartando los comentarios de línea.
 */
function separarSentencias(script: string): string[] {
  return script
    .replace(/--[^\n]*/g, '')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function crearMotorPglite(): Motor {
  // Se carga la primera vez que se usa: en producción ni siquiera se importa.
  const listo = (async () => {
    const { PGlite } = await import('@electric-sql/pglite');
    const base = new PGlite();
    // Igual que en Docker (02-usuario-aplicacion.sql), la app no usa el
    // superusuario: después de crear el esquema pasa al rol origen_app.
    const sentencias = [
      ...separarSentencias(fs.readFileSync(ESQUEMA_SQL, 'utf8')),
      'CREATE ROLE origen_app NOLOGIN',
      'GRANT USAGE ON SCHEMA public TO origen_app',
      'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO origen_app',
      'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO origen_app',
      'SET ROLE origen_app',
    ];
    for (const sentencia of sentencias) {
      await base.query(sentencia);
    }
    return base;
  })();

  return {
    async query<T extends QueryResultRow>(text: string, params: unknown[]): Promise<QueryResult<T>> {
      const base = await listo;
      const res = await base.query<T>(text, params);
      return {
        rows: res.rows,
        rowCount: res.affectedRows ?? res.rows.length,
        command: '',
        oid: 0,
        fields: res.fields.map((f) => ({
          name: f.name,
          dataTypeID: f.dataTypeID,
          tableID: 0,
          columnID: 0,
          dataTypeSize: 0,
          dataTypeModifier: 0,
          format: 'text',
        })),
      };
    },
    async cerrar() {
      const base = await listo;
      await base.close();
    },
  };
}

const motor: Motor = process.env.DB_DRIVER === 'pglite' ? crearMotorPglite() : crearMotorPg();

/**
 * Cantidad de consultas ejecutadas desde que arrancó el proceso (o desde el
 * último `reiniciarContadorConsultas()`). Lo usa el test de N+1.
 */
let consultas = 0;

export function contadorConsultas(): number {
  return consultas;
}

export function reiniciarContadorConsultas(): void {
  consultas = 0;
}

/**
 * Ejecuta una consulta y devuelve el resultado de `pg`.
 * @param text   Consulta SQL (siempre parametrizada: $1, $2, ...)
 * @param params Valores de los parámetros
 *
 * El tipo `T` describe la forma de cada fila: `db.query<Producto>(...)`.
 * Sin `T`, cada fila es un registro de valores desconocidos.
 */
export async function query<T extends QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  consultas++;
  return motor.query<T>(text, params);
}

/** Cierra las conexiones (los tests lo llaman al terminar). */
export function cerrar(): Promise<void> {
  return motor.cerrar();
}
