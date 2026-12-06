"""Cuenta y sesiones. Adaptado del Evaluador comparativo (mismo diseño, misma Pi).

- Claves con Argon2id (argon2-cffi). Nunca en texto ni en los logs.
- Sesión: token aleatorio en una cookie HttpOnly + SameSite=Lax (+ Secure por HTTPS). En la base se guarda solo
  el hash SHA-256 del token. Dura 60 días y se renueva con el uso: un iPad que se usa de vez en cuando no
  debería pedir la clave cada rato.
- Límite de intentos fallidos de inicio de sesión por correo y por IP.
- Las solicitudes que modifican algo exigen la cabecera X-Verso: 1 (protección CSRF: otro sitio no puede
  enviarla sin una consulta previa que este servidor no autoriza).
"""

import hashlib
import ipaddress
import os
import secrets
import sqlite3
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, HTTPException, Request, Response, status

from .db import conexion

COOKIE = "verso_sesion"
DURACION = timedelta(days=60)
MIN_CLAVE = 10
_PH = PasswordHasher()
_SIMULADO = _PH.hash("clave-que-no-existe-para-igualar-tiempos")


def ahora() -> datetime:
    return datetime.now(timezone.utc)


def iso(d: datetime) -> str:
    return d.astimezone(timezone.utc).isoformat(timespec="seconds")


def nuevo_id() -> str:
    return str(uuid.uuid4())


_RED_DOCKER = ipaddress.ip_network("172.16.0.0/12")


def desde_tunel(request: Request) -> bool:
    """La solicitud llega desde la red interna de Docker: el contenedor de Cloudflare Tunnel. Las visitas por
    Tailscale llegan con su IP real (100.x), así que no pueden falsificar las cabeceras de Cloudflare."""
    try:
        return request.client is not None and ipaddress.ip_address(request.client.host) in _RED_DOCKER
    except ValueError:
        return False


def ip_cliente(request: Request) -> str:
    if desde_tunel(request) and request.headers.get("cf-connecting-ip"):
        return request.headers["cf-connecting-ip"][:64]
    return request.client.host if request.client else "?"


def cookie_segura(request: Request | None = None) -> bool:
    """VERSO_COOKIE_SEGURA: '1' siempre, '0' nunca, 'auto' (por defecto) solo si la visita llegó por HTTPS."""
    modo = os.environ.get("VERSO_COOKIE_SEGURA", "auto")
    if modo in ("0", "1"):
        return modo == "1"
    if request is None:
        return True
    if desde_tunel(request) and request.headers.get("x-forwarded-proto", "").lower() == "https":
        return True
    return request.url.scheme == "https"


def hash_clave(clave: str) -> str:
    return _PH.hash(clave)


def verificar_clave(hash_: str | None, clave: str) -> bool:
    """Compara en tiempo similar exista o no la cuenta (para no revelar qué correos existen)."""
    try:
        return _PH.verify(hash_ or _SIMULADO, clave) and hash_ is not None
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def clave_temporal() -> str:
    alfabeto = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "-".join("".join(secrets.choice(alfabeto) for _ in range(4)) for _ in range(4))


def validar_clave_nueva(clave: str) -> None:
    if len(clave) < MIN_CLAVE:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"La clave debe tener al menos {MIN_CLAVE} caracteres")


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


# ---------- sesiones ----------

def crear_sesion(db: sqlite3.Connection, usuario_id: str) -> str:
    token = secrets.token_urlsafe(32)
    db.execute("INSERT INTO sesion (token_hash, usuario_id, creada, expira) VALUES (?, ?, ?, ?)",
               (_hash_token(token), usuario_id, iso(ahora()), iso(ahora() + DURACION)))
    db.execute("DELETE FROM sesion WHERE expira < ?", (iso(ahora()),))
    return token


def cerrar_sesion(db: sqlite3.Connection, token: str | None) -> None:
    if token:
        db.execute("DELETE FROM sesion WHERE token_hash = ?", (_hash_token(token),))


def poner_cookie(resp: Response, token: str, request: Request | None = None) -> None:
    resp.set_cookie(COOKIE, token, max_age=int(DURACION.total_seconds()), httponly=True,
                    secure=cookie_segura(request), samesite="lax", path="/")


def borrar_cookie(resp: Response, request: Request | None = None) -> None:
    resp.delete_cookie(COOKIE, path="/", httponly=True, secure=cookie_segura(request), samesite="lax")


def usuario_actual(request: Request, response: Response, db: sqlite3.Connection = Depends(conexion)) -> dict:
    """Dependencia: el usuario de la sesión, o 401. Renueva la sesión si ya pasó un día."""
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Inicia sesión")
    fila = db.execute(
        "SELECT s.token_hash, s.expira, u.id, u.correo, u.nombre, u.activo "
        "FROM sesion s JOIN usuario u ON u.id = s.usuario_id WHERE s.token_hash = ?",
        (_hash_token(token),)).fetchone()
    if not fila or not fila["activo"] or fila["expira"] < iso(ahora()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "La sesión expiró; inicia sesión de nuevo")
    if datetime.fromisoformat(fila["expira"]) - ahora() < DURACION - timedelta(days=1):
        db.execute("UPDATE sesion SET expira = ? WHERE token_hash = ?", (iso(ahora() + DURACION), fila["token_hash"]))
        poner_cookie(response, token, request)
    return {"id": fila["id"], "correo": fila["correo"], "nombre": fila["nombre"]}


def exigir_cabecera(request: Request) -> None:
    """Protección CSRF para las solicitudes que modifican algo."""
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("X-Verso") != "1":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Solicitud rechazada")


# ---------- límite de intentos ----------

class Limitador:
    """Cuenta intentos fallidos por clave (correo o IP) en una ventana de tiempo. En memoria: un solo proceso."""

    def __init__(self, maximo: int = 5, ventana_s: int = 15 * 60):
        self.maximo, self.ventana = maximo, ventana_s
        self._fallos: dict[str, deque] = defaultdict(deque)

    def _purgar(self, clave: str) -> deque:
        q, limite = self._fallos[clave], time.monotonic() - self.ventana
        while q and q[0] < limite:
            q.popleft()
        return q

    def bloqueado(self, *claves: str) -> bool:
        return any(len(self._purgar(c)) >= self.maximo for c in claves)

    def fallo(self, *claves: str) -> None:
        for c in claves:
            self._purgar(c).append(time.monotonic())

    def limpiar(self, *claves: str) -> None:
        for c in claves:
            self._fallos.pop(c, None)


LIMITE = Limitador()
