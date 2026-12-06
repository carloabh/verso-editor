# Imagen de la version web de Verso. Se construye desde la raiz del repo (ver docker-compose.yml):
# primero se compila la app con Node y despues se sirve con el servidor de Python.

# --- 1. La app (los mismos archivos que la de escritorio, sin Tauri) ---
FROM node:20-slim AS app
WORKDIR /src
COPY package.json package-lock.json ./
# --ignore-scripts: la CLI de Tauri no hace falta para compilar la web.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json tsconfig.node.json ./
COPY public ./public
COPY src ./src
RUN npx vite build

# --- 2. El servidor ---
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 VERSO_WEB=/srv/web VERSO_DB=/data/verso.db
WORKDIR /srv/servidor
COPY servidor/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY servidor/app ./app
COPY --from=app /src/dist /srv/web

# Usuario sin privilegios; /data guarda la base SQLite.
RUN useradd --uid 1000 --create-home verso && mkdir -p /data && chown verso /data
USER verso

EXPOSE 8000
# --no-access-log: las rutas llevan nombres de canciones y albumes.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
