import pytest
from fastapi.testclient import TestClient

from app import admin, seguridad

CORREO = "persona@ejemplo.cl"
CLAVE = "una-clave-larga-de-prueba"
H = {"X-Verso": "1"}
RUTA = "/documentos/VersoEditor/Álbum/Canción.verso"


@pytest.fixture()
def cliente(tmp_path, monkeypatch):
    monkeypatch.setenv("VERSO_DB", str(tmp_path / "verso.db"))
    monkeypatch.setenv("VERSO_WEB", str(tmp_path / "no-hay-web"))
    seguridad.LIMITE._fallos.clear()
    monkeypatch.setattr(admin.getpass, "getpass", lambda _="": CLAVE)
    assert admin.main(["crear", "--correo", CORREO, "--nombre", "Persona", "--preguntar"]) == 0
    from app.main import app
    with TestClient(app) as c:
        yield c


def entrar(c: TestClient) -> None:
    r = c.post("/api/sesion", json={"correo": CORREO.upper(), "clave": CLAVE}, headers=H)
    assert r.status_code == 200, r.text


def test_sin_sesion_no_hay_datos(cliente):
    assert cliente.get("/api/yo").status_code == 401
    assert cliente.get("/api/archivos").status_code == 401


def test_clave_incorrecta_y_limite_de_intentos(cliente):
    for _ in range(5):
        assert cliente.post("/api/sesion", json={"correo": CORREO, "clave": "mala-clave-123"}, headers=H).status_code == 401
    assert cliente.post("/api/sesion", json={"correo": CORREO, "clave": CLAVE}, headers=H).status_code == 429


def test_modificar_exige_cabecera_csrf(cliente):
    entrar(cliente)
    r = cliente.put("/api/archivo", json={"ruta": RUTA, "contenido": "{}", "version_base": 0})
    assert r.status_code == 403


def test_subir_bajar_y_conflicto(cliente):
    entrar(cliente)
    assert cliente.get("/api/yo").json()["correo"] == CORREO

    r = cliente.put("/api/archivo", json={"ruta": RUTA, "contenido": "{\"v\":1}", "version_base": 0}, headers=H)
    assert r.json()["version"] == 1

    # Otro dispositivo que parte de la versión 0: choca y recibe lo del servidor.
    r = cliente.put("/api/archivo", json={"ruta": RUTA, "contenido": "{\"v\":\"otro\"}", "version_base": 0}, headers=H)
    assert r.status_code == 409
    assert r.json() == {"ruta": RUTA, "contenido": "{\"v\":1}", "version": 1}

    r = cliente.put("/api/archivo", json={"ruta": RUTA, "contenido": "{\"v\":2}", "version_base": 1}, headers=H)
    assert r.json()["version"] == 2

    todo = cliente.get("/api/archivos?desde=0").json()
    assert todo["archivos"] == [{"ruta": RUTA, "contenido": "{\"v\":2}", "version": 2}]
    assert cliente.get(f"/api/archivos?desde={todo['cursor']}").json()["archivos"] == []


def test_borrar_deja_marca_para_los_demas(cliente):
    entrar(cliente)
    cliente.put("/api/archivo", json={"ruta": RUTA, "contenido": "{}", "version_base": 0}, headers=H)
    cursor = cliente.get("/api/archivos").json()["cursor"]
    r = cliente.put("/api/archivo", json={"ruta": RUTA, "contenido": None, "version_base": 1}, headers=H)
    assert r.json()["version"] == 2
    assert cliente.get(f"/api/archivos?desde={cursor}").json()["archivos"] == [{"ruta": RUTA, "contenido": None, "version": 2}]


@pytest.mark.parametrize("ruta", ["relativa.verso", "/a/../b.verso", "/config/config.json", "/a\nb.verso"])
def test_rutas_invalidas(cliente, ruta):
    entrar(cliente)
    r = cliente.put("/api/archivo", json={"ruta": ruta, "contenido": "{}", "version_base": 0}, headers=H)
    assert r.status_code == 422


def test_cerrar_sesion(cliente):
    entrar(cliente)
    assert cliente.delete("/api/sesion", headers=H).status_code == 200
    assert cliente.get("/api/yo").status_code == 401


def test_cambiar_clave_cierra_sesiones(cliente, monkeypatch):
    entrar(cliente)
    monkeypatch.setattr(admin.getpass, "getpass", lambda _="": "otra-clave-bien-larga")
    assert admin.main(["clave", "--correo", CORREO, "--preguntar"]) == 0
    assert cliente.get("/api/yo").status_code == 401


def test_salud(cliente):
    assert cliente.get("/salud").json() == {"estado": "ok"}
