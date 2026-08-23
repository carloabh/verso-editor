/**
 * Guarda un texto generado (Markdown o texto plano) en un archivo:
 * dialogo nativo de guardado, recordando la ultima carpeta usada. En
 * modo de pruebas (`?e2e`, sin backend de Tauri) cae a una descarga de
 * navegador comun -- misma convencion que main.ts para no invocar un
 * puente de Tauri que no existe ahi.
 */
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { dirname } from "@tauri-apps/api/path";
import { estadoApp } from "../estado/estadoApp";
import { esModoE2E } from "../util/entornoE2E";
import { actualizarConfigApp, leerConfigApp } from "./configApp";

export interface OpcionesExportarArchivo {
  contenido: string;
  /** Nombre de archivo sugerido, con extension (p. ej. "Cancion.md"). */
  nombreSugerido: string;
  extension: string;
  /** Nombre del tipo de archivo mostrado en el filtro del dialogo. */
  nombreFiltro: string;
}

function descargarEnNavegador(contenido: string, nombreArchivo: string): void {
  const blob = new Blob([contenido], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}

/** true si se guardo (o descargo) el archivo; false si el usuario
 * cancelo el dialogo nativo. */
export async function exportarArchivo(opciones: OpcionesExportarArchivo): Promise<boolean> {
  if (esModoE2E()) {
    descargarEnNavegador(opciones.contenido, opciones.nombreSugerido);
    return true;
  }

  const config = await leerConfigApp();
  const carpetaInicial = config.ultimaCarpetaExportacion ?? estadoApp.obtener().album?.ruta ?? null;
  const defaultPath = carpetaInicial ? `${carpetaInicial}/${opciones.nombreSugerido}` : opciones.nombreSugerido;

  const ruta = await save({
    title: `Exportar ${opciones.nombreFiltro}`,
    defaultPath,
    filters: [{ name: opciones.nombreFiltro, extensions: [opciones.extension] }],
  });
  if (!ruta) return false;

  await writeTextFile(ruta, opciones.contenido);
  await actualizarConfigApp({ ultimaCarpetaExportacion: await dirname(ruta) });
  return true;
}
