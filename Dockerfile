# Imagen de la plataforma SGS.
#
# El contexto es la raíz del repositorio, no app/, porque el arranque necesita
# también las migraciones y la semilla que viven en db/, y la interfaz que vive
# en web/.

# ---------------------------------------------------------------------------
# 1. El front: Next en modo export estático
# ---------------------------------------------------------------------------
#
# Va en una etapa aparte para que las herramientas de construcción (Next,
# TypeScript, React) no viajen en la imagen final: de todo esto solo sale una
# carpeta de archivos sueltos, que es lo único que el servidor necesita.
FROM node:22-slim AS front

WORKDIR /build
COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web ./
RUN npm run build

# Si el export no quedó, el servidor arrancaría con el cliente de referencia
# viejo y nadie se enteraría hasta abrirlo. Mejor que falle el despliegue.
RUN test -f out/index.html \
 && test -f out/sw.js \
 && test -f out/csp-script-hashes.json \
 || (echo "El build del front no produjo out/ completo" && exit 1)

# ---------------------------------------------------------------------------
# 2. La aplicación
# ---------------------------------------------------------------------------
FROM node:22-slim

WORKDIR /srv

# Dependencias primero: cambian mucho menos que el código.
COPY app/package.json app/package-lock.json ./app/
RUN cd app && npm ci --omit=dev && npm cache clean --force

COPY app ./app
COPY db ./db

# TypeScript solo hace falta para compilar, no para correr.
RUN cd app && npm install --no-save typescript@5.7.2 @types/node@22.10.2 \
      @types/express@4.17.21 @types/pg@8.11.10 \
 && npx tsc -p tsconfig.json \
 && npm prune --omit=dev

# La interfaz, ya construida. El servidor la sirve como archivos estáticos desde
# /srv/web/out, y el service worker hace que quede guardada en la compu del
# barco para poder abrirla sin internet.
COPY --from=front /build/out ./web/out

ENV NODE_ENV=production
ENV ATTACHMENTS_DIR=/data/attachments
WORKDIR /srv/app

# Prepara la base (migraciones, rol de la aplicación, semilla si está vacía) y
# recién entonces levanta el servidor.
CMD ["sh", "-c", "node dist/scripts/deploy-bootstrap.js && node dist/server.js"]
