"""Administración de la cuenta por línea de comandos (no hay registro público).

En la Pi:
  docker exec -it verso python -m app.admin crear --correo tu@correo.cl --nombre "Tu nombre" --preguntar
  docker exec -it verso python -m app.admin clave --correo tu@correo.cl --preguntar
  docker exec verso python -m app.admin listar
Sin --preguntar se genera una clave temporal y se muestra una sola vez.
"""

import argparse
import getpass
import sys

from fastapi import HTTPException

from .db import abrir, migrar
from .seguridad import ahora, clave_temporal, hash_clave, iso, nuevo_id, validar_clave_nueva


def _clave(preguntar: bool) -> tuple[str, bool]:
    """(clave, es_temporal)."""
    if not preguntar:
        return clave_temporal(), True
    clave = getpass.getpass("Clave nueva: ")
    if getpass.getpass("Repite la clave: ") != clave:
        raise HTTPException(422, "Las claves no coinciden")
    return clave, False


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m app.admin")
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("crear", help="crear la cuenta")
    c.add_argument("--correo", required=True)
    c.add_argument("--nombre", required=True)
    c.add_argument("--preguntar", action="store_true", help="escribir la clave en vez de generar una temporal")
    k = sub.add_parser("clave", help="cambiar la clave (cierra todas las sesiones)")
    k.add_argument("--correo", required=True)
    k.add_argument("--preguntar", action="store_true", help="escribir la clave en vez de generar una temporal")
    sub.add_parser("listar", help="listar cuentas")
    a = ap.parse_args(argv)

    migrar()
    db = abrir()
    try:
        if a.cmd == "crear":
            correo = a.correo.strip().lower()
            if db.execute("SELECT 1 FROM usuario WHERE correo = ?", (correo,)).fetchone():
                print("Ya existe una cuenta con ese correo", file=sys.stderr)
                return 1
            clave, temporal = _clave(a.preguntar)
            validar_clave_nueva(clave)
            db.execute("INSERT INTO usuario (id, correo, nombre, clave_hash, creado) VALUES (?, ?, ?, ?, ?)",
                       (nuevo_id(), correo, a.nombre.strip(), hash_clave(clave), iso(ahora())))
            print(f"Cuenta creada: {correo}")
            if temporal:
                print(f"Clave temporal: {clave}")
        elif a.cmd == "clave":
            fila = db.execute("SELECT id FROM usuario WHERE correo = ?", (a.correo.strip().lower(),)).fetchone()
            if not fila:
                print("No existe esa cuenta", file=sys.stderr)
                return 1
            clave, temporal = _clave(a.preguntar)
            validar_clave_nueva(clave)
            db.execute("UPDATE usuario SET clave_hash = ? WHERE id = ?", (hash_clave(clave), fila["id"]))
            db.execute("DELETE FROM sesion WHERE usuario_id = ?", (fila["id"],))
            print("Clave cambiada; se cerraron todas las sesiones.")
            if temporal:
                print(f"Clave temporal: {clave}")
        else:
            for f in db.execute("SELECT correo, nombre, activo, ultimo_acceso FROM usuario ORDER BY nombre"):
                print(f"{f['correo']:<35} {f['nombre']:<30} {'' if f['activo'] else 'inactiva':<9}"
                      f"último acceso: {f['ultimo_acceso'] or '—'}")
        return 0
    except HTTPException as e:
        print(e.detail, file=sys.stderr)
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
