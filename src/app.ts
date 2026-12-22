import path from 'path';
import express from 'express';
import helmet from 'helmet';

import config from './config';
import { rutaNoEncontrada, manejadorErrores } from './middleware/errores';
import { entregarTokenCsrf, verificarCsrf } from './middleware/csrf';
import adminRoutes from './routes/admin.routes';
import { middlewareGraphql } from './graphql/servidor';

const app = express();

// Cabeceras de seguridad (CSP, nosniff, X-Frame-Options, Referrer-Policy...)
// El sitio no usa scripts ni estilos inline, asi que la CSP puede ser estricta.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        // en local se usa http, si se fuerza https la pagina no carga
        upgradeInsecureRequests: null,
      },
    },
  })
);

// --- API GraphQL ------------------------------------------------------------
// Toda la API vive en POST /graphql, con su propio parser de JSON
// (100 KB, falla 32). La protección CSRF la hace Apollo (csrfPrevention).
app.use('/graphql', ...middlewareGraphql());

// La subida de imagenes viene en base64, necesita un limite mas grande.
// Para el resto alcanza con 100kb.
app.use('/api/admin/imagenes', express.json({ limit: '3mb' }));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

// Archivos subidos por el panel (solo imagenes, ver admin.routes.ts)
app.use('/uploads', express.static(config.uploadsDir, { dotfiles: 'deny', index: false }));

// Sitio web estático
app.use(express.static(path.join(__dirname, 'public')));

// --- API REST ---------------------------------------------------------------
// Solo quedan /api/salud (healthcheck de Docker), /api/admin/imagenes y
// /api/csrf-token, que entrega el token que exige la subida de imagenes.
app.get('/api/salud', (req, res) => {
  res.json({ ok: true, servicio: 'cafeteria-origen', hora: new Date().toISOString() });
});

// Token anti-CSRF y verificacion en todo lo que cambia estado
app.get('/api/csrf-token', entregarTokenCsrf);
// El token se verifica en el router (no en todo /api): asi una ruta que ya no
// existe responde 404 y no 403.
app.use('/api/admin', verificarCsrf, adminRoutes);

app.use('/api', rutaNoEncontrada);

app.use(manejadorErrores);

export default app;
