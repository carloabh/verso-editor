"""API de Verso: sesión y archivos .verso con versión.

El servidor no interpreta los .verso: guarda el texto tal cual y lleva la versión de cada archivo. Combinar
cambios de dos dispositivos es trabajo del cliente (src/persistencia/combinarVerso.ts): ante una subida que no
parte de la versión actual, se responde 409 con lo que hay, y el cliente combina y vuelve a subir.
"""

import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from .db import conexion
from .seguridad import (
    COOKIE, LIMITE, ahora, borrar_cookie, cerrar_sesion, crear_sesion, exigir_cabecera, ip_cliente, iso,
    poner_cookie, usuario_actual, verificar_clave,
)

api = APIRouter(prefix="/api", dependencies=[Depends(exigir_cabecera)])
Db = Depends(conexion)
Yo = Depends(usuario_actual)

MAX_CONTENIDO = 5 * 1024 * 1024  # un .verso con análisis prosódico completo anda en decenas de KB
MAX_RUTA = 1024


class Login(BaseModel):
    correo: str = Field(max_length=320)
    clave: str = Field(max_length=1024)

    @field_validator("correo")
    @classmethod
    def normalizar(cls, v: str) -> str:
        return v.strip().lower()


class Subida(BaseModel):
    ruta: str = Field(min_length=2, max_length=MAX_RUTA)
    contenido: str | None = Field(default=None, max_length=MAX_CONTENIDO)
    version_base: int = Field(ge=0)

    @field_validator("ruta")
    @classmethod
    def ruta_valida(cls, v: str) -> str:
        if not v.startswith("/") or any(ord(c) < 32 for c in v) or "/../" in v or v.endswith("/.."):
            raise ValueError("Ruta inválida")
        if not v.lower().endswith(".verso"):
            raise ValueError("Solo se sincronizan archivos .verso")
        return v


# ---------- sesión ----------

@api.post("/sesion")
def iniciar_sesion(datos: Login, request: Request, response: Response, db: sqlite3.Connection = Db) -> dict:
    claves = (f"correo:{datos.correo}", f"ip:{ip_cliente(request)}")
    if LIMITE.bloqueado(*claves):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Demasiados intentos. Espera 15 minutos.")
    fila = db.execute("SELECT * FROM usuario WHERE correo = ?", (datos.correo,)).fetchone()
    ok = verificar_clave(fila["clave_hash"] if fila else None, datos.clave)
    if not ok or not fila["activo"]:
        LIMITE.fallo(*claves)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Correo o clave incorrectos")
    LIMITE.limpiar(claves[0])
    db.execute("UPDATE usuario SET ultimo_acceso = ? WHERE id = ?", (iso(ahora()), fila["id"]))
    poner_cookie(response, crear_sesion(db, fila["id"]), request)
    return {"id": fila["id"], "correo": fila["correo"], "nombre": fila["nombre"]}


@api.delete("/sesion")
def salir(request: Request, response: Response, db: sqlite3.Connection = Db) -> dict:
    cerrar_sesion(db, request.cookies.get(COOKIE))
    borrar_cookie(response, request)
    return {"ok": True}


@api.get("/yo")
def yo(u: dict = Yo) -> dict:
    return u


# ---------- archivos ----------

@api.get("/archivos")
def cambios(desde: int = Query(0, ge=0), u: dict = Yo, db: sqlite3.Connection = Db) -> dict:
    """Los archivos de la cuenta que cambiaron después del cursor `desde` (0 = todos), y el cursor nuevo."""
    filas = db.execute(
        "SELECT ruta, contenido, version, cambio FROM archivo WHERE usuario_id = ? AND cambio > ? ORDER BY cambio",
        (u["id"], desde)).fetchall()
    cursor = max((f["cambio"] for f in filas), default=desde)
    return {"cursor": cursor,
            "archivos": [{"ruta": f["ruta"], "contenido": f["contenido"], "version": f["version"]} for f in filas]}


@api.put("/archivo")
def subir(datos: Subida, u: dict = Yo, db: sqlite3.Connection = Db):
    """Guarda el archivo (contenido null = borrarlo) solo si el servidor sigue en `version_base`. Si no,
    responde 409 con la versión del servidor para que el cliente combine."""
    db.execute("BEGIN IMMEDIATE")
    try:
        fila = db.execute("SELECT contenido, version FROM archivo WHERE usuario_id = ? AND ruta = ?",
                          (u["id"], datos.ruta)).fetchone()
        version_actual = fila["version"] if fila else 0
        if version_actual != datos.version_base:
            db.execute("ROLLBACK")
            return JSONResponse(status_code=status.HTTP_409_CONFLICT, content={
                "ruta": datos.ruta, "contenido": fila["contenido"] if fila else None, "version": version_actual})

        cambio = db.execute("SELECT COALESCE(MAX(cambio), 0) + 1 FROM archivo WHERE usuario_id = ?",
                            (u["id"],)).fetchone()[0]
        version = version_actual + 1
        db.execute(
            "INSERT INTO archivo (usuario_id, ruta, contenido, version, cambio, actualizado) VALUES (?, ?, ?, ?, ?, ?) "
            "ON CONFLICT (usuario_id, ruta) DO UPDATE SET contenido = excluded.contenido, version = excluded.version, "
            "cambio = excluded.cambio, actualizado = excluded.actualizado",
            (u["id"], datos.ruta, datos.contenido, version, cambio, iso(ahora())))
        db.execute("COMMIT")
    except Exception:
        if db.in_transaction:
            db.execute("ROLLBACK")
        raise
    return {"version": version, "cambio": cambio}
