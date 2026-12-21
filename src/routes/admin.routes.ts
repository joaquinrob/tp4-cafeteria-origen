import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

import config from '../config';
import { requiereSesion, requiereRol } from '../middleware/auth';

const router = express.Router();

/**
 * Unica ruta REST del panel en el TP final: la subida de imagenes.
 * Subir archivos por GraphQL agrega riesgos que no vale la pena asumir.
 * El resto del panel (usuarios, roles, reporte, conexion) vive en /graphql.
 * Spec: openspec/changes/migracion-seguridad-tp4.
 *
 * Exige sesion y rol admin, y pasa por verificarCsrf (montado en /api).
 */
router.use(requiereSesion, requiereRol('admin'));

/**
 * POST /api/admin/imagenes
 *
 * Antes se guardaba cualquier archivo, de cualquier tamaño y con el nombre
 * que mandaba el cliente (se podía subir un .html con scripts o usar ../
 * para escribir fuera de uploads). Ahora:
 *  - solo imágenes png, jpg, gif o webp (lista blanca de extensiones)
 *  - se revisa el tipo MIME real mirando los primeros bytes del archivo
 *  - máximo 2 MB
 *  - el nombre lo genera el servidor, el del cliente solo se usa para la extensión
 */
const TAMANO_MAX = 2 * 1024 * 1024;

const EXTENSIONES_PERMITIDAS: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

// Detecta el tipo MIME real por la firma del archivo (magic numbers)
function detectarMime(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.subarray(0, 4).toString('ascii') === 'GIF8') return 'image/gif';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

router.post('/imagenes', (req, res, next) => {
  try {
    const { nombre, contenidoBase64 } = req.body || {};

    if (typeof nombre !== 'string' || typeof contenidoBase64 !== 'string' || !nombre || !contenidoBase64) {
      return res.status(400).json({ error: 'Falta el archivo.' });
    }

    const extension = path.extname(nombre).toLowerCase();
    const mimeEsperado = EXTENSIONES_PERMITIDAS[extension];
    if (!mimeEsperado) {
      return res.status(400).json({ error: 'Solo se permiten imágenes PNG, JPG, GIF o WEBP.' });
    }

    const buffer = Buffer.from(contenidoBase64, 'base64');
    if (buffer.length === 0 || buffer.length > TAMANO_MAX) {
      return res.status(400).json({ error: 'El archivo tiene que pesar menos de 2 MB.' });
    }

    if (detectarMime(buffer) !== mimeEsperado) {
      return res.status(400).json({ error: 'El contenido del archivo no coincide con su extensión.' });
    }

    const nombreFinal = crypto.randomBytes(16).toString('hex') + extension;
    fs.mkdirSync(config.uploadsDir, { recursive: true });
    fs.writeFileSync(path.join(config.uploadsDir, nombreFinal), buffer, { flag: 'wx' });

    res.json({
      mensaje: 'Archivo subido.',
      url: '/uploads/' + nombreFinal,
      bytes: buffer.length,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
