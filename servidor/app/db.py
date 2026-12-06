"""Base de datos SQLite.

Una conexión por solicitud, en modo autocommit: lo que necesita ser atómico (subir un archivo) abre su propia
transacción con BEGIN IMMEDIATE. El esquema se crea y actualiza con migraciones numeradas (PRAGMA user_version).
La ruta sale de VERSO_DB (en Docker, /data/verso.db).
"""

import os
import sqlite3
from collections.abc import Iterator
from pathlib import Path


def ruta() -> Path:
    return Path(os.environ.get("VERSO_DB", Path(__file__).resolve().parents[1] / "data" / "verso.db"))


# Cada elemento es una migración; nunca se edita una ya publicada: se agrega otra al final.
MIGRACIONES = [
    """
    CREATE TABLE usuario (
      id TEXT PRIMARY KEY,
      correo TEXT NOT NULL UNIQUE COLLATE NOCASE,
      nombre TEXT NOT NULL,
      clave_hash TEXT NOT NULL,
      activo INTEGER NOT NULL DEFAULT 1,
      creado TEXT NOT NULL,
      ultimo_acceso TEXT
    );
    CREATE TABLE sesion (
      token_hash TEXT PRIMARY KEY,
      usuario_id TEXT NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
      creada TEXT NOT NULL,
      expira TEXT NOT NULL
    );
    CREATE INDEX sesion_usuario ON sesion(usuario_id);

    -- Un .verso por fila, con el mismo texto que tendría en disco. contenido NULL = borrado (se conserva para
    -- que los demás dispositivos se enteren). version sube en cada cambio del archivo; cambio es el número
    -- correlativo del último cambio de ESA cuenta, que los dispositivos usan como cursor para bajar lo nuevo.
    CREATE TABLE archivo (
      usuario_id TEXT NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
      ruta TEXT NOT NULL,
      contenido TEXT,
      version INTEGER NOT NULL,
      cambio INTEGER NOT NULL,
      actualizado TEXT NOT NULL,
      PRIMARY KEY (usuario_id, ruta)
    );
    CREATE INDEX archivo_cambio ON archivo(usuario_id, cambio);
    """,
]


def abrir() -> sqlite3.Connection:
    ruta().parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(ruta(), timeout=10, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("PRAGMA journal_mode = WAL")
    db.execute("PRAGMA busy_timeout = 10000")
    return db


def migrar() -> None:
    db = abrir()
    try:
        actual = db.execute("PRAGMA user_version").fetchone()[0]
        for numero, sql in enumerate(MIGRACIONES[actual:], start=actual + 1):
            db.executescript(f"BEGIN;\n{sql}\nPRAGMA user_version = {numero};\nCOMMIT;")
    finally:
        db.close()


def conexion() -> Iterator[sqlite3.Connection]:
    """Dependencia de FastAPI: una conexión por solicitud."""
    db = abrir()
    try:
        yield db
    finally:
        db.close()
