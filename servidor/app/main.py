"""Servidor de la versión web de Verso.

- /          la app (los archivos que genera `npm run build`, en VERSO_WEB)
- /api/...   sesión y archivos .verso (api.py)
- /salud     estado, para el chequeo de Docker (sin datos)
"""

import mimetypes
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from .api import api
from .db import migrar
from .seguridad import desde_tunel

RAIZ_REPO = Path(__file__).resolve().parents[2]
WEB = Path(os.environ.get("VERSO_WEB", RAIZ_REPO / "dist"))
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("text/javascript", ".js")


@asynccontextmanager
async def ciclo(_app: FastAPI):
    migrar()
    yield


app = FastAPI(title="Verso", docs_url=None, redoc_url=None, openapi_url=None, lifespan=ciclo)


@app.middleware("http")
async def cabeceras(request: Request, call_next):
    """Los archivos con hash en el nombre (assets/) no cambian nunca: se guardan un año. El resto de la app se
    revalida siempre, para que tras un despliegue se use la versión nueva (sin conexión responde el service
    worker). La API nunca se guarda."""
    r = await call_next(request)
    ruta = request.url.path
    if "cache-control" not in r.headers:
        if ruta.startswith("/assets/"):
            r.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        else:
            r.headers["Cache-Control"] = "no-store" if ruta.startswith("/api/") else "no-cache"
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["Referrer-Policy"] = "same-origin"
    return r


@app.middleware("http")
async def solo_https_por_el_tunel(request: Request, call_next):
    """Por el dominio público (Cloudflare Tunnel) todo va por HTTPS: http:// se redirige y las respuestas llevan
    HSTS. Por Tailscale (http://100.x) no aplica: esas visitas no pasan por el túnel."""
    if desde_tunel(request):
        proto = request.headers.get("x-forwarded-proto", "").lower()
        if proto == "http":
            return RedirectResponse(str(request.url.replace(scheme="https")), status_code=301)
        if proto == "https":
            r = await call_next(request)
            r.headers["Strict-Transport-Security"] = "max-age=31536000"
            return r
    return await call_next(request)


app.include_router(api)


@app.get("/salud", include_in_schema=False)
def salud() -> dict:
    return {"estado": "ok"}


if WEB.is_dir():
    app.mount("/", StaticFiles(directory=WEB, html=True), name="web")
