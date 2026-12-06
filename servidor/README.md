# Servidor de la versión web

La versión web de Verso es la misma app que la de escritorio, compilada sin Tauri. Las canciones viven en el
navegador (IndexedDB), así que se puede escribir sin conexión, y se sincronizan con este servidor para ver lo
mismo en el notebook y en el iPad.

- **App:** los archivos que genera `npm run build`, servidos en `/`. Es instalable (PWA) y abre sin conexión.
- **API:** `/api/...`. Maneja la sesión y los `.verso`. Cada archivo se guarda con el mismo texto que tendría en
  disco, más un número de versión.
- **Sincronización:** el cliente sube cada cambio indicando de qué versión parte. Si otro dispositivo subió algo
  antes, el servidor responde 409 con lo suyo. El cliente combina sección por sección y vuelve a subir. Si la
  misma pieza cambió en los dos lados, gana el dispositivo que sube y la otra versión queda como copia,
  "Canción (otro dispositivo …)". Detalles en `src/persistencia/combinarVerso.ts` y
  `src/plataforma/web/sincronizacion.ts`.
- **Cuenta:** una sola, creada por línea de comandos. No hay registro público.

## Desarrollo (Windows, sin Docker)

```sh
cd servidor
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m app.admin crear --correo tu@correo.cl --nombre "Tu nombre" --preguntar
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

En otra terminal, `npm run dev` (desde la raíz) y abre `http://localhost:1420/`. Vite pasa `/api` al
servidor. Para probar lo compilado, `npm run build` y abre `http://localhost:8000/`: el servidor sirve `dist/`.

Pruebas: `.venv\Scripts\python -m pytest`.

## Despliegue en la Raspberry Pi

Es la misma Pi del evaluador, con el puerto **8079** (el evaluador usa el 8077 y ordenarlo el 8078). El
puerto se publica solo en la IP de Tailscale: `deploy.sh` la anota en `.env` como `VERSO_IP`.

**Primera vez**, en la Pi:

```sh
git clone https://github.com/carloabh/verso-editor.git ~/verso
bash ~/verso/servidor/deploy.sh
docker exec -it verso python -m app.admin crear --correo tu@correo.cl --nombre "Tu nombre" --preguntar
```

Con eso la app queda en `http://<IP de Tailscale de la Pi>:8079/`. Por `http://` funciona, pero sin el modo
sin conexión, que necesita HTTPS.

**Dominio público con Cloudflare Tunnel:**

1. En Cloudflare Zero Trust, ve a Networks → Tunnels → Create a tunnel (tipo Cloudflared) y nómbralo `verso`.
   Copia el token.
2. En la pestaña *Public Hostname*, agrega `verso.carloalarcon.cl` con servicio `http://verso:8000`.
3. En la Pi, agrega `TUNNEL_TOKEN=<token>` a `~/verso/servidor/.env` y vuelve a correr `deploy.sh`. Con el token
   presente, también se levanta el contenedor `verso-tunel`.

Cloudflare Access es opcional: la app ya exige iniciar sesión. Si lo activas, la app instalada en el iPad
tendrá que pasar también por el inicio de sesión de Access.

**Actualizar**, desde el notebook: `git push` y luego `ssh pi 'bash ~/verso/servidor/deploy.sh'`.

**Datos y secretos:** la base está en `~/verso/servidor/data/verso.db` y los secretos en `~/verso/servidor/.env`.
Ninguno de los dos se versiona. Para respaldar la base basta con copiar `data/`.

## Administración

```sh
docker exec -it verso python -m app.admin clave --correo tu@correo.cl --preguntar   # cambiar la clave
docker exec verso python -m app.admin listar
```

Cambiar la clave cierra todas las sesiones: cada dispositivo vuelve a pedirla. Lo que tenía sin subir no se
pierde, se sube después de ingresar.
