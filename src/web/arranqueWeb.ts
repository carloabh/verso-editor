/*
 * Verso Editor -- editor de canciones y poemas en espanol.
 * Copyright (C) 2026 Carlo Alarcon
 *
 * Este programa es software libre: podes redistribuirlo y/o modificarlo bajo
 * los terminos de la Licencia Publica General GNU, version 3, publicada por
 * la Free Software Foundation. Se distribuye SIN NINGUNA GARANTIA.
 * Ver el archivo LICENSE en la raiz del proyecto.
 */
/**
 * Arranque de la version web, antes de abrir el album:
 * 1. carga los archivos guardados en este dispositivo;
 * 2. confirma la sesion (o pide ingresar). Sin conexion, si este
 *    dispositivo ya tenia una sesion, se sigue con lo guardado aca;
 * 3. sincroniza una vez, para abrir el album con lo ultimo del servidor;
 * 4. deja andando la sincronizacion, el indicador y los comandos web.
 */
import { estadoApp } from "../estado/estadoApp";
import * as autosave from "../persistencia/autosave";
import { iniciarCambiosExternos } from "../persistencia/cambiosExternos";
import { resolverConflictoVerso } from "../persistencia/combinarVerso";
import { abrirAlmacenIndexedDb } from "../plataforma/web/almacen";
import { prepararPlataformaWeb } from "../plataforma/web";
import { SinConexion, servidorHttp, type Usuario } from "../plataforma/web/servidor";
import { registrarComando } from "../ui/paletaComandosGlobales";
import { montarIndicadorSincronizacion } from "./indicadorSincronizacion";
import { activarArrastrarYSoltar, descargarCancionActual, elegirEImportar } from "./importarExportarVerso";
import { pedirIngreso } from "./pantallaIngreso";

const CLAVE_USUARIO = "usuario";
const INTERVALO_SINCRONIZACION_MS = 60_000;

type Web = Awaited<ReturnType<typeof prepararPlataformaWeb>>;

async function recordarUsuario(web: Web, usuario: Usuario): Promise<void> {
  const anterior = await web.almacen.leerMeta<Usuario>(CLAVE_USUARIO);
  // Otra cuenta en el mismo navegador: lo de la anterior no se mezcla.
  if (anterior && anterior.id !== usuario.id) await web.archivos.vaciar();
  await web.almacen.ponerMeta(CLAVE_USUARIO, usuario);
}

async function asegurarSesion(web: Web): Promise<void> {
  const conocido = await web.almacen.leerMeta<Usuario>(CLAVE_USUARIO);
  let usuario: Usuario;
  try {
    usuario = await servidorHttp.yo();
  } catch (error) {
    // Sin conexion pero con sesion previa en este dispositivo: se trabaja
    // con lo guardado aca y se sube al volver la conexion.
    if (error instanceof SinConexion && conocido) return;
    usuario = await pedirIngreso(
      servidorHttp,
      error instanceof SinConexion ? "No hay conexión con el servidor. Para el primer ingreso hace falta conexión." : undefined
    );
  }
  await recordarUsuario(web, usuario);
}

function registrarComandosWeb(web: Web): void {
  registrarComando({ id: "cmd-importar-verso", nombre: "Importar canciones (.verso)", etiqueta: "", accion: elegirEImportar });
  registrarComando({
    id: "cmd-descargar-verso",
    nombre: "Descargar canción actual (.verso)",
    etiqueta: "",
    accion: () => void descargarCancionActual(),
  });
  registrarComando({
    id: "cmd-sincronizar",
    nombre: "Sincronizar ahora",
    etiqueta: "",
    accion: () => void web.sincronizador.sincronizar(),
  });
  registrarComando({
    id: "cmd-cerrar-sesion",
    nombre: "Cerrar sesión",
    etiqueta: "",
    accion: () => {
      const salir = () =>
        void (async () => {
          try {
            await servidorHttp.cerrarSesion();
          } catch {
            // Sin conexion igual se borra lo local: la cookie vence sola.
          }
          await web.archivos.vaciar();
          location.reload();
        })();
      const pendientes = web.archivos.pendientes().length;
      estadoApp.pedirConfirmacion({
        titulo: "Cerrar sesión",
        mensaje:
          pendientes > 0
            ? `Hay ${pendientes} cambio(s) que todavía no llegan al servidor y se perderán. Las canciones ya sincronizadas siguen en el servidor.`
            : "Se borran de este dispositivo las canciones guardadas aquí. Siguen en el servidor.",
        textoConfirmar: "Cerrar sesión",
        peligroso: pendientes > 0,
        onConfirmar: salir,
      });
    },
  });
}

function registrarServiceWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  // Solo por HTTPS (o localhost): el navegador no lo permite de otro modo.
  if (location.protocol !== "https:" && location.hostname !== "localhost") return;
  navigator.serviceWorker.register("/sw.js").catch((error) => console.warn("Sin modo sin conexión:", error));
}

export async function arrancarWeb(): Promise<void> {
  const web = await prepararPlataformaWeb(await abrirAlmacenIndexedDb());
  web.sincronizador.configurarResolver(resolverConflictoVerso);

  await asegurarSesion(web);
  await web.sincronizador.sincronizar();

  let pidiendoSesion = false;
  const volverAIngresar = () => {
    if (pidiendoSesion) return;
    pidiendoSesion = true;
    void pedirIngreso(servidorHttp, "La sesión expiró. Lo escrito sigue guardado en este dispositivo.").then(async (usuario) => {
      pidiendoSesion = false;
      await recordarUsuario(web, usuario);
      await web.sincronizador.sincronizar();
    });
  };

  montarIndicadorSincronizacion(web.sincronizador, volverAIngresar);
  web.sincronizador.suscribirEstado((estado) => {
    if (estado === "sin-sesion") volverAIngresar();
  });
  iniciarCambiosExternos();
  registrarComandosWeb(web);
  activarArrastrarYSoltar();

  const sincronizar = () => void web.sincronizador.sincronizar();
  window.addEventListener("online", sincronizar);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") sincronizar();
    // Al pasar a otra app (iPad) o cerrar la pestaña: lo que esperaba el
    // segundo del autosave se escribe ya, para que no se pierda.
    else void autosave.guardarInmediato();
  });
  window.addEventListener("pagehide", () => void autosave.guardarInmediato());
  setInterval(() => {
    if (document.visibilityState === "visible") sincronizar();
  }, INTERVALO_SINCRONIZACION_MS);

  registrarServiceWorker();
}
