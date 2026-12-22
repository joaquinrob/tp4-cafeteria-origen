# =============================================================================
# Imagen de la aplicación Cafetería Origen
# =============================================================================
FROM node:22-alpine

# Descripción de la imagen y usuario no root para reducir privilegios.
LABEL org.opencontainers.image.title="Cafetería Origen" \
      org.opencontainers.image.description="Sitio web + API para el práctico de Ciberseguridad"

WORKDIR /app

# El proceso no corre como root: se usa el usuario node que trae la imagen.
# Se cambia antes de instalar, así node_modules ya queda a su nombre y no hace
# falta un `chown -R` de miles de archivos (tardaba varios minutos).
RUN mkdir -p /app/uploads && chown node:node /app /app/uploads
USER node

# Dependencias primero (capa cacheable). Se instalan también las de desarrollo
# porque `npm test` se ejecuta DENTRO del contenedor (npm test debe quedar en
# verde tal como se pide en la consigna del parcial).
COPY --chown=node:node package.json package-lock.json tsconfig.json ./
RUN npm ci --no-audit --no-fund

# Código de la aplicación (TypeScript: lo ejecuta tsx, sin paso de compilación)
COPY --chown=node:node src ./src
COPY --chown=node:node scripts ./scripts
COPY --chown=node:node tests ./tests
# Los tests usan estos archivos: codegen, niveles de Vitest y el esquema SQL
COPY --chown=node:node codegen.ts vitest.config.ts ./
COPY --chown=node:node docker ./docker

# Archivos de infraestructura: el checklist de seguridad los revisa también
# (configuración de Docker, mínimos privilegios en la base de datos).
COPY --chown=node:node docker-compose.yml Dockerfile ./

EXPOSE 3000

# Liveness del contenedor: /api/salud
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/salud || exit 1

CMD ["node", "--import", "tsx", "src/server.ts"]
